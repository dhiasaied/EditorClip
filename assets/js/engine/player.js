import { Emitter } from '../core/emitter.js';
import { before, end } from '../core/project.js';
import { loadSounds, schedule } from './mixer.js';

/** The clock of the studio: playback, scrubbing, sound and the video elements behind imported clips. */
export class Player extends Emitter {
    time = 0;
    playing = false;
    loop = false;
    muted = false;
    level = 0;
    #anchor = null;
    #ctx = null;
    #master = null;
    #meter = null;
    #stopSounds = null;
    #run = 0;
    #videos = new Map();

    constructor(store, library) {
        super();
        this.store = store;
        this.library = library;
        store.on('open', () => { this.pause(); this.#dropVideos(); this.seek(0); });
        store.on('change', ({ live } = {}) => {
            this.#syncVideos();
            if (this.playing && !live) {
                clearTimeout(this.pending);
                this.pending = setTimeout(() => this.playing && this.#restart(), 140);
            }
        });
        library.on('change', () => this.#dropVideos());
    }

    /** Must be called from a click or a key press: browsers only allow sound after one. */
    unlock() {
        if (!this.#ctx) {
            this.#ctx = new AudioContext({ latencyHint: 'interactive' });
            this.#master = this.#ctx.createGain();
            this.#meter = this.#ctx.createAnalyser();
            this.#meter.fftSize = 512;
            this.#master.connect(this.#meter).connect(this.#ctx.destination);
            this.#samples = new Float32Array(512);
        }
        this.#master.gain.value = this.muted ? 0 : 1;
        return this.#ctx.resume();
    }
    #samples = null;

    async play() {
        const length = this.store.length;
        if (this.playing || !length) {
            return;
        }
        if (this.time >= length - 0.02) {
            this.seek(0);
        }
        this.playing = true;
        this.emit('state');
        await this.#restart();
    }

    pause() {
        this.#run++;
        this.#stopSounds?.();
        this.#stopSounds = null;
        this.#anchor = null;
        this.level = 0;
        if (this.playing) {
            this.playing = false;
            this.emit('state');
        }
        this.#syncVideos();
    }

    toggle() {
        this.unlock();
        return this.playing ? this.pause() : this.play();
    }

    seek(time) {
        this.time = Math.max(0, Math.min(this.store.length, time));
        this.emit('time');
        if (this.playing) {
            this.#restart();
        } else {
            this.#syncVideos();
        }
    }

    setMuted(muted) {
        this.muted = muted;
        this.#master?.gain.setTargetAtTime(muted ? 0 : 1, this.#ctx.currentTime, 0.03);
        this.emit('state');
    }

    /** One short sound from the library, outside the timeline. */
    async preview(source, seconds = 6) {
        this.pause();
        this.stopPreview();
        await this.unlock();
        const buffer = await this.library.audio(source);
        if (!buffer) {
            return;
        }
        const node = this.#ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(this.#master);
        node.start(0, 0, seconds);
        node.onended = () => { if (this.previewing === source) { this.previewing = null; this.emit('preview'); } };
        this.#previewNode = node;
        this.previewing = source;
        this.emit('preview');
    }
    #previewNode = null;

    /** A short interface sound, only once the visitor has allowed sound. */
    async blip(source) {
        if (this.muted || this.#ctx?.state !== 'running') {
            return;
        }
        const buffer = await this.library.audio(source);
        const node = this.#ctx.createBufferSource();
        const gain = this.#ctx.createGain();
        gain.gain.value = 0.35;
        node.buffer = buffer;
        node.connect(gain).connect(this.#master);
        node.start();
    }

    get audible() {
        return this.#ctx?.state === 'running' && !this.muted;
    }

    stopPreview() {
        this.previewing = null;
        this.#previewNode?.stop();
        this.#previewNode = null;
        this.emit('preview');
    }

    async #restart() {
        const run = ++this.#run;
        this.#stopSounds?.();
        this.#stopSounds = null;
        this.#anchor = { wall: performance.now(), from: this.time };
        this.#syncVideos();
        if (this.#ctx?.state !== 'running') {
            return;
        }
        const sounds = await loadSounds(this.store.project, this.library);
        if (run === this.#run && this.playing) {
            this.#anchor = { wall: performance.now(), from: this.time, audio: this.#ctx.currentTime };
            this.#stopSounds = schedule(this.#ctx, this.#master, this.store.project, sounds, this.time);
        }
    }

    /** Called on every rendered frame. Returns true while the picture is moving. */
    tick() {
        if (!this.playing || !this.#anchor) {
            return false;
        }
        const { wall, from, audio } = this.#anchor;
        this.time = from + (audio !== undefined ? this.#ctx.currentTime - audio : (performance.now() - wall) / 1000);
        const length = this.store.length;
        if (this.time >= length) {
            if (this.loop && length) {
                this.time = 0;
                this.#restart();
            } else {
                this.time = length;
                this.pause();
            }
        }
        if (this.#meter && this.#anchor?.audio !== undefined) {
            this.#meter.getFloatTimeDomainData(this.#samples);
            let sum = 0;
            for (const s of this.#samples) { sum += s * s; }
            this.level += (Math.min(1, Math.sqrt(sum / 512) * 4) - this.level) * 0.35;
        } else {
            this.level = this.playing ? 0.35 : 0;
        }
        this.#syncVideos();
        this.emit('time');
        return true;
    }

    /** The current picture of an imported video clip. */
    frameOf(clip) {
        const video = this.#videos.get(clip.id);
        return video && video.readyState >= 2 ? video : null;
    }

    #dropVideos() {
        this.#videos.forEach((video) => { video.pause(); video.removeAttribute('src'); video.load(); });
        this.#videos.clear();
        this.#syncVideos();
    }

    #syncVideos() {
        const { project } = this.store;
        const wanted = new Set();
        for (const clip of project.clips) {
            const source = clip.source.startsWith('media:') && clip.frame ? this.library.source(clip.source) : null;
            if (source?.kind !== 'video') {
                continue;
            }
            const next = project.clips.find((other) => other.join && before(project, other) === clip);
            const until = end(clip) + (next ? next.join.length : 0);
            if (this.time < clip.start - 1.5 || this.time > until) {
                continue;
            }
            wanted.add(clip.id);
            let video = this.#videos.get(clip.id);
            if (!video) {
                video = document.createElement('video');
                Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: source.item.url });
                ['seeked', 'loadeddata'].forEach((name) => video.addEventListener(name, () => this.emit('picture')));
                this.#videos.set(clip.id, video);
            }
            const live = this.playing && this.time >= clip.start;
            const at = Math.min(source.duration - 0.04, Math.max(0, clip.offset + Math.max(0, this.time - clip.start) * clip.speed));
            video.playbackRate !== clip.speed && (video.playbackRate = clip.speed);
            if (live && at < source.duration - 0.05) {
                Math.abs(video.currentTime - at) > 0.2 && (video.currentTime = at);
                video.paused && video.play().catch(() => {});
            } else {
                video.paused || video.pause();
                !video.seeking && Math.abs(video.currentTime - at) > 0.02 && (video.currentTime = at);
            }
        }
        for (const [id, video] of this.#videos) {
            if (!wanted.has(id)) {
                video.pause();
                video.removeAttribute('src');
                video.load();
                this.#videos.delete(id);
            }
        }
    }
}
