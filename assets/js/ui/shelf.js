import { $$, h, icon } from '../core/dom.js';
import { captions, end, onRow, timecode } from '../core/project.js';
import { FOOTAGE, STICKERS } from '../engine/footage.js';
import { JOINS } from '../engine/joins.js';
import { EFFECTS, MUSIC } from '../engine/music.js';
import { drawText, TEXT_STYLES } from '../engine/text.js';
import { record, RECORDINGS } from './recorder.js';

const COLOURS = ['#6554e5', '#0c0818', '#ffffff', '#ffb627', '#ff6b57', '#3ed6a5', '#55b8ff', '#2a1346'];

/** The library panel on the left: everything that can be put on the desk. */
export class Shelf {
    tab = null;
    #recording = null;

    constructor(root, editor) {
        Object.assign(this, { root, editor, studio: editor.studio });
        this.studio.library.on('change', () => this.tab === 'media' && this.open('media'));
        this.studio.player.on('preview', () => this.#previewing());
    }

    open(tab) {
        if (tab !== this.tab) {
            this.studio.player.previewing && this.studio.player.stopPreview();
        }
        this.tab = tab;
        this.root.setAttribute('aria-labelledby', `tab-${tab}`);
        this.root.replaceChildren(...this[`_${tab}`]());
        this.root.scrollTop = 0;
    }

    /** A picture tile. The drawing plays while the pointer is over it. */
    #tile(name, note, draw, onclick, ratio = 16 / 9) {
        const canvas = h('canvas', { width: 240, height: Math.round(240 / ratio), 'aria-hidden': 'true' });
        const c = canvas.getContext('2d');
        const paint = (t) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, canvas.width, canvas.height); c.save(); draw(c, canvas.width, canvas.height, t); c.restore(); };
        paint(2);
        let timer = 0;
        const start = (e) => { if (e.pointerType !== 'touch') { const from = performance.now() - 2000; cancelAnimationFrame(timer); const run = () => { paint((performance.now() - from) / 1000); timer = requestAnimationFrame(run); }; run(); } };
        return h('button.tile', { type: 'button', onclick, onpointerenter: start, onpointerleave: () => cancelAnimationFrame(timer) }, canvas, h('span', {}, name), note && h('small', {}, note));
    }

    _media() {
        const { library } = this.studio;
        const items = [...library.media.values()].sort((a, b) => b.addedAt - a.addedAt);
        return [
            h('h2', {}, 'Your files'),
            h('button.drop', { type: 'button', onclick: () => this.editor.pickFiles() }, icon('media'), h('strong', {}, 'Add files'), h('span', {}, 'Video, sound or pictures. They stay on this device.')),
            items.length ? h('ul.files', {}, items.map((item) => h('li', {},
                h('button.file', { type: 'button', onclick: () => this.editor.add({ source: `media:${item.id}`, name: item.name }) },
                    this.#thumb(item), h('span', {}, h('strong', {}, item.name), h('small', {}, item.type === 'image' ? 'Picture' : `${item.type === 'video' ? 'Video' : 'Sound'}, ${timecode(item.duration)}`))),
                h('button.round.tiny', { type: 'button', 'aria-label': `Remove ${item.name}`, title: 'Remove', onclick: () => this.#forget(item) }, icon('trash')))))
                : h('p.hint', {}, 'No files yet. Footage and Music have clips to practise with.'),
        ];
    }

    #thumb(item) {
        const canvas = h('canvas', { width: 96, height: 60, 'aria-hidden': 'true' });
        const c = canvas.getContext('2d');
        c.fillStyle = item.type === 'audio' ? '#3ed6a5' : '#130c26';
        c.fillRect(0, 0, 96, 60);
        const picture = item.type === 'image' ? item.element : item.poster?.[0];
        if (picture) {
            const s = Math.max(96 / item.width, 60 / item.height);
            c.drawImage(picture, 48 - item.width * s / 2, 30 - item.height * s / 2, item.width * s, item.height * s);
        } else {
            c.fillStyle = '#0c3b2c';
            [14, 30, 20, 40, 26, 36, 16].forEach((bar, i) => c.fillRect(16 + i * 10, 30 - bar / 2, 5, bar));
        }
        return canvas;
    }

    #forget(item) {
        const used = this.studio.store.project.clips.some((clip) => clip.source === `media:${item.id}`);
        if (used) {
            this.studio.say(`${item.name} is on the desk. Delete its clips first.`);
            return;
        }
        this.studio.library.forget(item.id);
    }

    _footage() {
        return [
            h('h2', {}, 'Footage'),
            h('p.hint', {}, 'Animated scenes drawn by the app. They run as long as you need, at any size.'),
            h('div.tiles', {}, Object.entries(FOOTAGE).map(([key, scene]) => this.#tile(scene.name, scene.tag, (c, w, hh, t) => scene.draw(c, w, hh, t, Math.min(w, hh) / 100), () => this.editor.add({ source: `stock:${key}` })))),
            h('h3', {}, 'Plain colours'),
            h('div.swatches', {}, COLOURS.map((color) => swatch(color, () => this.editor.add({ source: `color:${color}`, length: 3 })))),
        ];
    }

    _text() {
        return [
            h('h2', {}, 'Text'),
            h('p.hint', {}, 'Titles land at the playhead. Drag them on the monitor to move them.'),
            h('div.tiles', {}, Object.entries(TEXT_STYLES).map(([key, style]) => this.#tile(style.name, null, (c, w, hh, t) => {
                c.fillStyle = '#4a3a9e';
                c.fillRect(0, 0, w, hh);
                c.translate(w / 2, hh / 2);
                c.scale(1.35, 1.35);
                drawText(c, w * 0.95, hh, { content: style.sample, style: key, color: key === 'marker' ? '#ffb627' : '#ffffff' }, t % 3.4, 9);
            }, () => this.editor.add({ row: 'text', source: 'text', length: 3.5, text: { content: style.sample, style: key, color: key === 'marker' ? '#ffb627' : '#ffffff' }, frame: key === 'lower' ? { x: -0.26, y: 0.32 } : key === 'caption' ? { y: 0.34 } : {} })))),
        ];
    }

    _music() {
        const row = (source, name, note, fields) => h('li', {},
            h('button.round.tiny', { type: 'button', data: { preview: source }, 'aria-label': `Listen to ${name}`, onclick: () => { const { player } = this.studio; player.previewing === source ? player.stopPreview() : player.preview(source, 8); } }, icon('play')),
            h('button.sound', { type: 'button', onclick: () => this.editor.add({ source, ...fields }) }, h('strong', {}, name), h('small', {}, note)));
        return [
            h('h2', {}, 'Music'),
            h('p.hint', {}, 'Composed in code for this app. Loops for as long as the clip lasts.'),
            h('ul.sounds', {}, Object.entries(MUSIC).map(([key, track]) => row(`music:${key}`, track.name, track.mood, { row: 'music', volume: 0.8 }))),
            h('h3', {}, 'Sound effects'),
            h('ul.sounds', {}, Object.entries(EFFECTS).map(([key, effect]) => row(`sfx:${key}`, effect.name, `${effect.length.toFixed(1)} s`, { row: 'voice', length: effect.length }))),
        ];
    }

    #previewing() {
        $$('[data-preview]', this.root).forEach((button) => button.replaceChildren(icon(button.dataset.preview === this.studio.player.previewing ? 'pause' : 'play')));
    }

    _overlay() {
        return [
            h('h2', {}, 'Overlays'),
            h('p.hint', {}, 'Drawn on top of your video. Move them on the monitor.'),
            h('div.tiles', {}, Object.entries(STICKERS).map(([key, sticker]) => this.#tile(sticker.name, null, (c, w, hh, t) => {
                c.fillStyle = '#2f2360';
                c.fillRect(0, 0, w, hh);
                sticker.draw(c, w, hh, t % 4, Math.min(w, hh) / 100);
            }, () => this.editor.add({ row: 'overlay', source: `sticker:${key}`, length: 3 })))),
            h('h3', {}, 'Picture in picture'),
            h('p.hint', {}, 'Drag any video clip onto the blue Overlay lane, then set its size in the settings.'),
        ];
    }

    _join() {
        const { library } = this.studio;
        const [a, b] = [library.source('stock:dunes'), library.source('stock:cabin')];
        return [
            h('h2', {}, 'Transitions'),
            h('p.hint', {}, 'Applied where the selected clip meets the one before it. With nothing selected, the cut nearest the playhead is used.'),
            h('div.tiles', {}, Object.entries(JOINS).map(([key, join]) => this.#tile(join.name, null, (c, w, hh, t) => {
                const u = Math.min(w, hh) / 100;
                const p = Math.min(1, Math.max(0, ((t + 0.1) % 2.4) - 0.2) / 1.6 || 0);
                const at = t === 2 ? 0.5 : p;
                const paint = (source) => () => { c.save(); source.draw(c, w, hh, 3, u); c.restore(); };
                at >= 1 ? paint(b)() : join.draw(c, w, hh, at, paint(a), paint(b));
            }, () => this.editor.setJoin(key)))),
            h('button.wide', { type: 'button', onclick: () => this.editor.setJoin(null) }, 'Remove the transition'),
        ];
    }

    _captions() {
        const script = h('textarea', { rows: 7, maxLength: 6000, placeholder: 'Paste or type what is said in the video.', id: 'script' });
        const pace = h('input', { type: 'range', min: 100, max: 220, value: 160, id: 'pace' });
        const label = h('output', {}, '160 words a minute');
        pace.oninput = () => { label.textContent = `${pace.value} words a minute`; };
        const { player, store } = this.studio;
        return [
            h('h2', {}, 'Captions'),
            h('p.hint', {}, 'EditorClip splits your script into short lines and times them by reading speed, starting at the playhead.'),
            h('label.field', { htmlFor: 'script' }, 'Script'), script,
            h('label.field', { htmlFor: 'pace' }, 'Speaking pace ', label), pace,
            h('button.wide.main', { type: 'button', onclick: () => {
                if (!script.value.trim()) {
                    script.focus();
                    this.studio.say('Write or paste the script first.');
                    return;
                }
                const lines = captions(script.value, player.time, Number(pace.value));
                const until = end(lines.at(-1));
                store.edit((project) => {
                    // New captions replace older ones in the same stretch; titles are left alone and block nothing.
                    project.clips = project.clips.filter((clip) => !(clip.text?.style === 'caption' && clip.start < until && end(clip) > lines[0].start));
                    project.clips.push(...lines);
                });
                this.studio.say(`${lines.length} ${lines.length === 1 ? 'caption' : 'captions'} added.`);
            } }, 'Make captions'),
            onRow(store.project, 'text').some((clip) => clip.text.style === 'caption') && h('button.wide', { type: 'button', onclick: () => { store.edit((project) => { project.clips = project.clips.filter((clip) => clip.text?.style !== 'caption'); }); this.open('captions'); } }, 'Remove all captions'),
        ];
    }

    _record() {
        const supported = 'MediaRecorder' in window && navigator.mediaDevices;
        const stage = h('div.booth');
        const buttons = h('div.stack', {}, Object.entries(RECORDINGS).map(([kind, { label }]) => h('button.wide', {
            type: 'button', disabled: !supported || (kind === 'screen' && !navigator.mediaDevices.getDisplayMedia),
            onclick: () => this.#record(kind, stage, buttons),
        }, `Record ${label.toLowerCase()}`)));
        return [
            h('h2', {}, 'Record'),
            h('p.hint', {}, supported ? 'Your browser will ask for permission. The recording is added at the playhead and stays on this device.' : 'This browser cannot record. Try a recent version of Chrome, Edge, Firefox or Safari.'),
            stage, buttons,
        ];
    }

    async #record(kind, stage, buttons) {
        if (this.#recording) {
            return;
        }
        this.studio.player.pause();
        this.studio.player.stopPreview();
        try {
            const at = this.studio.player.time;
            this.#recording = await record(kind, async (file) => {
                clearInterval(clock);
                this.#recording = null;
                stage.replaceChildren();
                buttons.hidden = false;
                file && this.editor.importFiles([file], at);
            });
            buttons.hidden = true;
            const from = performance.now();
            const time = h('b', {}, '00:00');
            const clock = setInterval(() => { time.textContent = timecode((performance.now() - from) / 1000); }, 250);
            const view = this.#recording.video && h('video', { muted: true, autoplay: true, playsInline: true, srcObject: this.#recording.stream });
            stage.replaceChildren(...[view, h('p.live', { role: 'status' }, 'Recording ', time),
                h('button.wide.main', { type: 'button', onclick: () => this.#recording?.stop() }, 'Stop and add to the desk'),
                h('button.wide', { type: 'button', onclick: () => this.#recording?.discard() }, 'Discard')].filter(Boolean));
        } catch (error) {
            this.#recording = null;
            this.studio.say(error.name === 'NotAllowedError' ? 'Recording was not allowed. You can change that in the address bar.' : 'No device to record from was found.');
        }
    }

    get recording() {
        return Boolean(this.#recording);
    }

    discardRecording() {
        this.#recording?.discard();
    }
}

export function swatch(color, onclick, pressed) {
    const button = h('button.swatch', { type: 'button', 'aria-label': `Colour ${color}`, title: color, onclick, 'aria-pressed': pressed === undefined ? undefined : String(pressed) });
    button.style.background = color;
    return button;
}
