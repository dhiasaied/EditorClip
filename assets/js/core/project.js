/** The project document and every pure operation on it. Nothing here touches the DOM or the 3D scene. */

export const ROWS = ['text', 'overlay', 'video', 'music', 'voice'];
export const ROW_NAMES = { text: 'Text', overlay: 'Overlay', video: 'Video', music: 'Music', voice: 'Sound' };
export const RATIOS = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5 };
export const MIN_LENGTH = 0.2;

export const isAudioRow = (row) => row === 'music' || row === 'voice';
export const end = (clip) => clip.start + clip.length;
export const round = (n) => Math.round(n * 1000) / 1000;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

export function makeClip(fields) {
    const clip = {
        id: newId(), row: 'video', source: 'color:#6554e5', name: '', start: 0, length: 5,
        offset: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, ...fields,
    };
    if (isAudioRow(clip.row)) {
        return clip;
    }
    clip.frame = { x: 0, y: 0, scale: 1, turn: 0, opacity: 1, flip: false, fit: 'fill', ...fields.frame };
    if (clip.row === 'text') {
        clip.text = { content: 'Your text', style: 'title', color: '#ffffff', ...fields.text };
    } else {
        clip.look = fields.look ?? 'none';
        clip.adjust = { light: 0, contrast: 0, colour: 0, warmth: 0, ...fields.adjust };
        clip.join = fields.join ?? null;
    }
    return clip;
}

export const lengthOf = (project) => project.clips.reduce((max, clip) => Math.max(max, end(clip)), 0);
export const onRow = (project, row) => project.clips.filter((clip) => clip.row === row).sort((a, b) => a.start - b.start);
export const clipAt = (project, row, time) => project.clips.find((clip) => clip.row === row && time >= clip.start && time < end(clip));
export const find = (project, id) => project.clips.find((clip) => clip.id === id);

/** The clip that ends exactly where this one starts, if any: transitions need both. */
export function before(project, clip) {
    return project.clips.find((other) => other !== clip && other.row === clip.row && Math.abs(end(other) - clip.start) < 0.03);
}

export function after(project, clip) {
    return project.clips.find((other) => other !== clip && other.row === clip.row && Math.abs(other.start - end(clip)) < 0.03);
}

/** Drops a clip at a time on its row and pushes later clips along so that nothing overlaps. */
export function place(project, clip, start = clip.start) {
    const others = onRow(project, clip.row).filter((other) => other !== clip);
    let at = Math.max(0, start);
    const under = others.find((other) => at >= other.start && at < end(other));
    if (under) {
        at = at < under.start + under.length / 2 ? under.start : end(under);
    }
    clip.start = round(at);
    let edge = end(clip);
    for (const other of others.filter((o) => o.start >= clip.start - 0.001)) {
        if (other.start >= edge - 0.001) {
            break;
        }
        other.start = round(edge);
        edge = end(other);
    }
}

/** Cuts a clip in two at a time. Returns the new right-hand clip, or null when the cut is too close to an edge. */
export function split(project, clip, time) {
    const head = round(time - clip.start);
    if (head < MIN_LENGTH || clip.length - head < MIN_LENGTH) {
        return null;
    }
    const tail = structuredClone(clip);
    tail.id = newId();
    tail.start = round(clip.start + head);
    tail.length = round(clip.length - head);
    tail.offset = round(clip.offset + head * clip.speed);
    tail.fadeIn = 0;
    if ('join' in tail) {
        tail.join = null;
    }
    clip.length = head;
    clip.fadeOut = 0;
    clip.fadeIn = Math.min(clip.fadeIn, head);
    tail.fadeOut = Math.min(tail.fadeOut, tail.length);
    project.clips.push(tail);
    return tail;
}

/**
 * Moves one edge of a clip. `available` is the length of the source in seconds
 * (Infinity for footage that never ends).
 */
export function trim(project, clip, side, time, available = Infinity) {
    const others = onRow(project, clip.row).filter((other) => other !== clip);
    if (side === 'start') {
        const wall = Math.max(0, ...others.filter((o) => end(o) <= clip.start + 0.001).map(end));
        const earliest = Number.isFinite(available) ? clip.start - clip.offset / clip.speed : 0;
        const at = clamp(time, Math.max(wall, earliest), end(clip) - MIN_LENGTH);
        const moved = at - clip.start;
        clip.length = round(clip.length - moved);
        clip.offset = round(Math.max(0, clip.offset + moved * clip.speed));
        clip.start = round(at);
    } else {
        const wall = Math.min(Infinity, ...others.filter((o) => o.start >= end(clip) - 0.001).map((o) => o.start));
        const latest = clip.start + (available - clip.offset) / clip.speed;
        clip.length = round(clamp(time, clip.start + MIN_LENGTH, Math.max(clip.start + MIN_LENGTH, Math.min(wall, latest))) - clip.start);
    }
    clip.fadeIn = Math.min(clip.fadeIn, clip.length);
    clip.fadeOut = Math.min(clip.fadeOut, clip.length);
}

/** Changes the speed and keeps the same piece of footage on screen. */
export function setSpeed(project, clip, speed) {
    const footage = clip.length * clip.speed;
    clip.speed = speed;
    clip.length = round(Math.max(MIN_LENGTH, footage / speed));
    clip.fadeIn = Math.min(clip.fadeIn, clip.length);
    clip.fadeOut = Math.min(clip.fadeOut, clip.length);
    place(project, clip, clip.start);
}

/** Removes a clip; on the video row the gap closes, as in most editors. */
export function remove(project, id) {
    const clip = find(project, id);
    if (!clip) {
        return;
    }
    const next = after(project, clip);
    project.clips = project.clips.filter((other) => other !== clip);
    if (clip.row === 'video' && next) {
        for (const other of onRow(project, 'video')) {
            if (other.start >= next.start - 0.001) {
                other.start = round(other.start - clip.length);
            }
        }
    }
}

/** Splits a script into captions whose length follows the number of words. */
export function captions(script, from, wordsPerMinute = 160) {
    const lines = [];
    for (const sentence of script.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/)) {
        const words = sentence.split(' ').filter(Boolean);
        while (words.length) {
            const take = words.length > 7 && words.length < 11 ? Math.ceil(words.length / 2) : 7;
            lines.push(words.splice(0, take).join(' '));
        }
    }
    let at = from;
    return lines.map((content) => {
        const length = round(Math.max(1, (content.split(' ').length / wordsPerMinute) * 60));
        const clip = makeClip({ row: 'text', source: 'text', name: content, start: round(at), length, text: { content, style: 'caption' }, frame: { y: 0.34 } });
        at += length;
        return clip;
    });
}

export function timecode(seconds, frames = false) {
    const t = Math.max(0, seconds);
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = String(Math.floor(t % 60)).padStart(2, '0');
    return frames ? `${mm}:${ss}.${String(Math.floor((t % 1) * 100)).padStart(2, '0')}` : `${mm}:${ss}`;
}
