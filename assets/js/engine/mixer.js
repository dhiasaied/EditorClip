import { end } from '../core/project.js';

/** Every source a project needs, decoded and ready. Resolves to a Map of source → AudioBuffer. */
export async function loadSounds(project, library) {
    const sources = [...new Set(project.clips.filter((clip) => clip.row !== 'text').map((clip) => clip.source))]
        .filter((source) => /^(music|sfx|media):/.test(source));
    const buffers = await Promise.all(sources.map((source) => library.audio(source)));
    return new Map(sources.map((source, i) => [source, buffers[i]]).filter(([, buffer]) => buffer));
}

/**
 * Schedules the sound of a project from a given moment. Works for live playback and for
 * offline rendering alike. Returns a function that stops everything.
 */
export function schedule(ctx, out, project, sounds, from, at = ctx.currentTime) {
    const nodes = [];
    for (const clip of project.clips) {
        const buffer = sounds.get(clip.source);
        if (!buffer || clip.volume === 0 || end(clip) <= from) {
            continue;
        }
        const skipped = Math.max(0, from - clip.start);
        const begins = at + Math.max(0, clip.start - from);
        const lasts = clip.length - skipped;
        const loops = clip.source.startsWith('music:');
        let offset = clip.offset + skipped * clip.speed;
        if (loops) {
            offset %= buffer.duration;
        } else if (offset >= buffer.duration) {
            continue;
        }
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.loop = loops;
        node.playbackRate.value = clip.speed;
        const gain = ctx.createGain();
        const level = (local) => clip.volume
            * (clip.fadeIn ? Math.min(1, local / clip.fadeIn) : 1)
            * (clip.fadeOut ? Math.min(1, (clip.length - local) / clip.fadeOut) : 1);
        gain.gain.setValueAtTime(level(skipped), begins);
        for (const point of [clip.fadeIn, clip.length - clip.fadeOut, clip.length]) {
            point > skipped && gain.gain.linearRampToValueAtTime(level(point), begins + point - skipped);
        }
        node.connect(gain).connect(out);
        node.start(begins, offset);
        node.stop(begins + lasts);
        nodes.push(node);
    }
    return () => nodes.forEach((node) => { try { node.stop(); } catch { /* already ended */ } });
}
