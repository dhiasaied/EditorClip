import { clipAt, end, before, lengthOf, RATIOS } from '../core/project.js';
import { Compositor } from './compositor.js';
import { loadSounds, schedule } from './mixer.js';

const even = (n) => Math.round(n / 2) * 2;

export function sizeOf(ratio, short) {
    const r = RATIOS[ratio];
    return r >= 1 ? { width: even(short * r), height: short } : { width: short, height: even(short / r) };
}

export const canExport = () => 'VideoEncoder' in window && 'AudioEncoder' in window;

/** Renders a project to an MP4 file, frame by frame, inside the browser. */
export async function exportVideo({ project, library, short = 1080, fps = 30, signal, onProgress }) {
    const { AudioBufferSource, BufferTarget, CanvasSource, canEncodeAudio, canEncodeVideo, Mp4OutputFormat, Output } = await import('mediabunny');
    const { width, height } = sizeOf(project.ratio, short);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d', { alpha: false });
    const length = lengthOf(project);
    const frames = Math.max(1, Math.round(length * fps));

    const bitrate = Math.round(width * height * fps * 0.12);
    const codecs = ['avc', 'hevc', 'vp9', 'av1'];
    let codec = null;
    for (const name of codecs) {
        if (await canEncodeVideo(name, { width, height, bitrate })) {
            codec = name;
            break;
        }
    }
    if (!codec) {
        throw new Error('This browser cannot encode video at this size. Try a smaller one.');
    }

    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 });
    output.addVideoTrack(video, { frameRate: fps });

    const sounds = await loadSounds(project, library);
    const audible = project.clips.some((clip) => sounds.has(clip.source) && clip.volume > 0);
    const audioCodec = audible ? (await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }) ? 'aac' : 'opus') : null;
    const audio = audioCodec && new AudioBufferSource({ codec: audioCodec, bitrate: 192000 });
    audio && output.addAudioTrack(audio);

    const reels = new Reels(project, library);
    const compositor = new Compositor(library, (clip) => reels.pictureOf(clip));
    try {
        await output.start();
        if (audio) {
            const offline = new OfflineAudioContext(2, Math.ceil(length * 48000), 48000);
            schedule(offline, offline.destination, project, sounds, 0, 0);
            await audio.add(await offline.startRendering());
            audio.close();
        }
        for (let i = 0; i < frames; i++) {
            signal?.throwIfAborted();
            const time = i / fps;
            await reels.prepare(time);
            compositor.render(c, width, height, project, time);
            await video.add(time, 1 / fps);
            if (i % 3 === 0) {
                onProgress?.((i + 1) / frames, canvas);
                await new Promise((resolve) => setTimeout(resolve));
            }
        }
        await output.finalize();
        onProgress?.(1, canvas);
        return new Blob([output.target.buffer], { type: 'video/mp4' });
    } catch (error) {
        await output.cancel().catch(() => {});
        throw error;
    } finally {
        reels.close();
    }
}

/** Frame-accurate access to the imported videos of a project during export. */
class Reels {
    #videos = new Map();

    constructor(project, library) {
        this.project = project;
        this.library = library;
    }

    pictureOf(clip) {
        return this.#videos.get(clip.id) ?? null;
    }

    async prepare(time) {
        const active = this.project.clips.filter((clip) => clip.frame && clip.row !== 'text' && time >= clip.start && time < end(clip));
        const main = clipAt(this.project, 'video', time);
        const leaving = main?.join && time - main.start < main.join.length && before(this.project, main);
        leaving && active.push(leaving);
        await Promise.all(active.map((clip) => this.#seek(clip, time)));
        for (const [id, video] of this.#videos) {
            if (!active.some((clip) => clip.id === id)) {
                video.removeAttribute('src');
                video.load();
                this.#videos.delete(id);
            }
        }
    }

    async #seek(clip, time) {
        const source = this.library.source(clip.source);
        if (source.kind !== 'video') {
            return;
        }
        let video = this.#videos.get(clip.id);
        if (!video) {
            video = document.createElement('video');
            Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: source.item.url });
            this.#videos.set(clip.id, video);
            await once(video, 'loadeddata');
        }
        const at = Math.min(source.duration - 0.03, clip.offset + (time - clip.start) * clip.speed);
        if (Math.abs(video.currentTime - at) > 0.004) {
            const done = once(video, 'seeked');
            video.currentTime = at;
            await done;
        }
    }

    close() {
        this.#videos.forEach((video) => { video.removeAttribute('src'); video.load(); });
        this.#videos.clear();
    }
}

const once = (video, name) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('An imported video could not be read.')), 10000);
    video.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
});
