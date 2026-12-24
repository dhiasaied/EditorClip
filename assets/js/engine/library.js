import { Emitter } from '../core/emitter.js';
import { newId } from '../core/project.js';
import { FOOTAGE, STICKERS } from './footage.js';
import { EFFECTS, MUSIC, synth } from './music.js';

const MAX_SECONDS = 20 * 60;
const MAX_BYTES = 600 * 1024 * 1024;
export const PEAKS_PER_SECOND = 24;

const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const event = (target, name, ms = 15000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    target.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
    target.addEventListener('error', () => { clearTimeout(timer); reject(target.error ?? new Error('error')); }, { once: true });
});

/** Everything a clip can point to: drawn footage, stickers, colours, synthesised sound and the visitor's own files. */
export class Library extends Emitter {
    /** Imported files, by id. They live in IndexedDB and never leave the browser. */
    media = new Map();
    #db = null;
    #audio = new Map();
    #peaks = new Map();

    async load() {
        try {
            const open = indexedDB.open('editorclip', 1);
            open.onupgradeneeded = () => open.result.createObjectStore('media', { keyPath: 'id' });
            this.#db = await request(open);
            const rows = await request(this.#db.transaction('media').objectStore('media').getAll());
            for (const row of rows) {
                await this.#register(row);
            }
        } catch {
            this.#db = null; // Private windows may refuse storage: files then last until the tab closes.
        }
        this.emit('change');
    }

    async import(file) {
        const type = file.type.split('/')[0];
        if (!['video', 'audio', 'image'].includes(type)) {
            throw new Error(`${file.name} is not a video, sound or picture.`);
        }
        if (file.size > MAX_BYTES) {
            throw new Error(`${file.name} is larger than 600 MB.`);
        }
        const row = { id: `${newId()}-${newId()}`, name: file.name.replace(/\.[^.]+$/, ''), type, blob: file, addedAt: Date.now() };
        const item = await this.#register(row).catch(() => { throw new Error(`This browser cannot read ${file.name}.`); });
        if (type !== 'image' && item.duration > MAX_SECONDS) {
            this.media.delete(row.id);
            URL.revokeObjectURL(item.url);
            throw new Error(`${file.name} is longer than 20 minutes.`);
        }
        let stored = false;
        if (this.#db) {
            const { id, name, blob, addedAt, duration, width, height } = { ...row, ...item };
            stored = await request(this.#db.transaction('media', 'readwrite').objectStore('media').put({ id, name, type, blob, addedAt, duration, width, height })).then(() => true, () => false);
        }
        this.emit('change');
        return { ...item, stored };
    }

    async forget(id) {
        const item = this.media.get(id);
        if (!item) {
            return;
        }
        URL.revokeObjectURL(item.url);
        this.media.delete(id);
        this.#audio.delete(`media:${id}`);
        this.#peaks.delete(`media:${id}`);
        this.#db && await request(this.#db.transaction('media', 'readwrite').objectStore('media').delete(id));
        this.emit('change');
    }

    async #register(row) {
        const item = { ...row, url: URL.createObjectURL(row.blob) };
        if (row.type === 'image') {
            item.element = new Image();
            item.element.src = item.url;
            await item.element.decode();
            Object.assign(item, { width: item.element.naturalWidth || 800, height: item.element.naturalHeight || 800, duration: Infinity });
        } else if (row.duration === undefined || row.type === 'video') {
            const probe = document.createElement(row.type);
            probe.preload = 'auto';
            probe.muted = true;
            probe.playsInline = true;
            probe.src = item.url;
            await event(probe, 'loadedmetadata');
            // Recordings made in the browser do not declare a length until they are read to the end.
            if (!Number.isFinite(probe.duration)) {
                probe.currentTime = 1e7;
                await event(probe, 'seeked').catch(() => {});
                const known = Number.isFinite(probe.duration) ? probe.duration : probe.currentTime;
                probe.currentTime = 0;
                item.duration = known;
            } else {
                item.duration = probe.duration;
            }
            item.width = probe.videoWidth || 0;
            item.height = probe.videoHeight || 0;
            if (row.type === 'video') {
                if (!item.width) {
                    throw new Error('no picture');
                }
                item.poster = await this.#poster(probe, item);
            }
        }
        this.media.set(item.id, item);
        return item;
    }

    /** A handful of small frames, used for the filmstrip on the 3D clip and the media grid. */
    async #poster(video, item) {
        const frames = [];
        const height = 90;
        const width = Math.max(40, Math.round(height * item.width / item.height));
        for (let i = 0; i < 6; i++) {
            video.currentTime = Math.min(item.duration * (i + 0.2) / 6, Math.max(0, item.duration - 0.05));
            await event(video, 'seeked', 4000).catch(() => {});
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            canvas.getContext('2d').drawImage(video, 0, 0, width, height);
            frames.push(canvas);
        }
        video.removeAttribute('src');
        video.load();
        return frames;
    }

    /** What a clip points to: { kind, name, duration, draw?, item? }. */
    source(source) {
        const [kind, key] = [source.slice(0, source.indexOf(':')), source.slice(source.indexOf(':') + 1)];
        switch (kind) {
            case 'stock': return { kind, name: FOOTAGE[key]?.name ?? 'Footage', duration: Infinity, draw: (FOOTAGE[key] ?? FOOTAGE.dunes).draw };
            case 'sticker': return { kind, name: STICKERS[key]?.name ?? 'Sticker', duration: Infinity, draw: (STICKERS[key] ?? STICKERS.burst).draw };
            case 'color': return { kind, name: 'Colour', duration: Infinity, draw: (c, w, h) => { c.fillStyle = key; c.fillRect(0, 0, w, h); } };
            case 'music': return { kind, name: MUSIC[key]?.name ?? 'Music', duration: Infinity, loops: true };
            case 'sfx': return { kind, name: EFFECTS[key]?.name ?? 'Effect', duration: EFFECTS[key]?.length ?? 1 };
            case 'media': {
                const item = this.media.get(key);
                return item ? { kind: item.type, name: item.name, duration: item.duration, item } : { kind: 'missing', name: 'Missing file', duration: Infinity };
            }
            default: return { kind: 'text', name: 'Text', duration: Infinity };
        }
    }

    /** Decoded sound of a source, or null when it is silent. */
    audio(source) {
        if (!this.#audio.has(source)) {
            this.#audio.set(source, this.#decode(source).catch(() => null).then((buffer) => {
                this.#audio.set(source, buffer);
                return buffer;
            }));
        }
        return this.#audio.get(source);
    }

    async #decode(source) {
        const [kind, name] = source.split(':');
        if (kind === 'music' && MUSIC[name] || kind === 'sfx' && EFFECTS[name]) {
            return synth(kind, name);
        }
        const item = kind === 'media' ? this.media.get(name) : null;
        if (!item || item.type === 'image') {
            return null;
        }
        const ctx = new OfflineAudioContext(2, 1, 44100);
        return ctx.decodeAudioData(await item.blob.arrayBuffer());
    }

    /** Loudness of a source, PEAKS_PER_SECOND values per second. Null until it is ready. */
    async peaks(source) {
        if (!this.#peaks.has(source)) {
            const buffer = await this.audio(source);
            if (!buffer) {
                return null;
            }
            const data = buffer.getChannelData(0);
            const step = Math.floor(buffer.sampleRate / PEAKS_PER_SECOND);
            const peaks = new Float32Array(Math.max(1, Math.floor(data.length / step)));
            let top = 0.05;
            for (let i = 0; i < peaks.length; i++) {
                let loudest = 0;
                for (let k = i * step; k < (i + 1) * step; k += 8) {
                    loudest = Math.max(loudest, Math.abs(data[k]));
                }
                peaks[i] = loudest;
                top = Math.max(top, loudest);
            }
            this.#peaks.set(source, peaks.map((p) => p / top));
        }
        return this.#peaks.get(source);
    }
}
