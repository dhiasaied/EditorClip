import { $$, h } from '../core/dom.js';
import { before, end, find, isAudioRow, MIN_LENGTH, onRow, place, ROW_NAMES, ROWS, setSpeed, timecode, trim } from '../core/project.js';
import { JOINS } from '../engine/joins.js';
import { LOOKS } from '../engine/looks.js';
import { TEXT_STYLES } from '../engine/text.js';
import { swatch } from './shelf.js';

const INKS = ['#ffffff', '#ffb627', '#ff6b57', '#3ed6a5', '#55b8ff', '#c9c0ff', '#6554e5', '#190b2b'];
const percent = (v) => `${Math.round(v * 100)}%`;
const signed = (v) => (v > 0 ? '+' : '') + Math.round(v * 100);

/** The settings panel on the right. It follows the selection. */
export class Inspector {
    #refresh = [];
    #shape = null;

    constructor(root, studio) {
        Object.assign(this, { root, studio });
        studio.store.on('select', () => this.render());
        studio.store.on('open', () => { this.#shape = null; });
        studio.store.on('change', () => this.update());
    }

    /** Rebuilds only when the kind of controls changes; otherwise values are refreshed in place, so sliders keep their focus. */
    update() {
        const clip = this.studio.store.clip;
        const shape = clip ? [clip.id, clip.row, clip.source].join() : `none:${this.studio.store.project.clips.map((c) => `${c.id}${c.start}${c.row}${c.name}`).join()}`;
        shape === this.#shape ? this.#refresh.forEach((refresh) => refresh()) : this.render(shape);
    }

    render(shape) {
        const clip = this.studio.store.clip;
        this.#refresh = [];
        this.#shape = shape ?? null;
        this.root.replaceChildren(...(clip ? this.#clip(clip) : this.#project()).filter(Boolean));
        this.#refresh.forEach((refresh) => refresh());
        shape || this.update();
    }

    get clip() {
        return this.studio.store.clip;
    }

    #edit(change, key) {
        const id = this.studio.store.selected;
        this.studio.store.edit((project) => { const clip = find(project, id); clip && change(clip, project); }, key && `${key}-${id}`);
    }

    #slider(label, { min, max, step = 0.01, get, set, show = percent, reset }) {
        const input = h('input', { type: 'range', min, max, step, 'aria-label': label });
        const output = h('output');
        input.oninput = () => this.#edit((clip, project) => set(clip, Number(input.value), project), label);
        reset !== undefined && input.addEventListener('dblclick', () => this.#edit((clip, project) => set(clip, reset, project)));
        this.#refresh.push(() => {
            const clip = this.clip;
            if (clip) {
                const value = get(clip);
                input.value = value;
                input.style.setProperty('--fill', `${((value - min) / (max - min)) * 100}%`);
                output.textContent = show(value);
            }
        });
        return h('label.slider', {}, h('span', {}, label), output, input);
    }

    #seconds(label, get, set) {
        const input = h('input', { type: 'number', step: 0.1, min: 0, inputMode: 'decimal' });
        input.onchange = () => {
            const value = Number(input.value);
            Number.isFinite(value) && input.value !== '' && this.#edit((clip, project) => set(clip, value, project));
            this.#refresh.forEach((refresh) => refresh());
        };
        this.#refresh.push(() => { this.clip && document.activeElement !== input && (input.value = get(this.clip).toFixed(2)); });
        return h('label.seconds', {}, label, input);
    }

    #choices(label, options, get, set) {
        const group = h('div.chips', { role: 'group', 'aria-label': label }, options.map(([value, name]) => h('button.chip', { type: 'button', data: { value: String(value) }, onclick: () => this.#edit((clip, project) => set(clip, value, project)) }, name)));
        this.#refresh.push(() => this.clip && $$('.chip', group).forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.value === String(get(this.clip))))));
        return group;
    }

    #section(title, ...children) {
        return h('section', {}, h('h3', {}, title), ...children);
    }

    #project() {
        const { player, store } = this.studio;
        const { project } = store;
        const rows = ROWS.map((row) => [row, onRow(project, row)]).filter(([, clips]) => clips.length);
        return [
            h('h2', {}, 'Clips'),
            rows.length ? h('p.hint', {}, 'Choose a clip here or on the desk to change it.') : h('p.hint', {}, 'Clips you add are listed here.'),
            ...rows.map(([row, clips]) => h('section', {}, h('h3', {}, ROW_NAMES[row]), h('ol.cliplist', { data: { row } }, clips.map((clip) => h('li', {}, h('button', { type: 'button', onclick: () => { store.select(clip.id); player.playing || player.seek(clip.start + Math.min(0.6, clip.length / 2)); } },
                h('span', {}, clip.text?.content.replace(/\n/g, ' ') || clip.name || this.studio.library.source(clip.source).name), h('small', {}, `${timecode(clip.start)} to ${timecode(end(clip))}`))))))),
        ];
    }

    #clip(clip) {
        const { library, store } = this.studio;
        const source = library.source(clip.source);
        const sounds = isAudioRow(clip.row) || source.kind === 'video';
        const picture = Boolean(clip.adjust);
        const sticker = source.kind === 'sticker';
        return [
            h('h2', {}, clip.row === 'text' ? 'Text' : clip.name || source.name),
            clip.row === 'text' && this.#words(),
            picture && !sticker && this.#section('Look', this.#choices('Look', Object.entries(LOOKS).map(([key, look]) => [key, look.name]), (c) => c.look, (c, v) => { c.look = v; })),
            picture && !sticker && this.#section('Colour', ...[['Light', 'light'], ['Contrast', 'contrast'], ['Colour', 'colour'], ['Warmth', 'warmth']].map(([label, key]) => this.#slider(label, { min: -1, max: 1, get: (c) => c.adjust[key], set: (c, v) => { c.adjust[key] = v; }, show: signed, reset: 0 }))),
            sounds && this.#section('Sound', this.#slider('Volume', { min: 0, max: 1, get: (c) => c.volume, set: (c, v) => { c.volume = v; }, reset: 1 })),
            this.#section('Fade',
                this.#slider('Fade in', { min: 0, max: 3, step: 0.1, get: (c) => c.fadeIn, set: (c, v) => { c.fadeIn = Math.min(v, c.length); }, show: (v) => `${v.toFixed(1)} s`, reset: 0 }),
                this.#slider('Fade out', { min: 0, max: 3, step: 0.1, get: (c) => c.fadeOut, set: (c, v) => { c.fadeOut = Math.min(v, c.length); }, show: (v) => `${v.toFixed(1)} s`, reset: 0 })),
            clip.frame && this.#section('Frame',
                this.#slider('Size', { min: 0.1, max: 3, get: (c) => c.frame.scale, set: (c, v) => { c.frame.scale = v; }, reset: 1 }),
                this.#slider('Turn', { min: -180, max: 180, step: 1, get: (c) => c.frame.turn, set: (c, v) => { c.frame.turn = v; }, show: (v) => `${Math.round(v)}°`, reset: 0 }),
                this.#slider('Opacity', { min: 0, max: 1, get: (c) => c.frame.opacity, set: (c, v) => { c.frame.opacity = v; }, reset: 1 }),
                this.#slider('Across', { min: -0.7, max: 0.7, get: (c) => c.frame.x, set: (c, v) => { c.frame.x = v; }, show: signed, reset: 0 }),
                this.#slider('Down', { min: -0.7, max: 0.7, get: (c) => c.frame.y, set: (c, v) => { c.frame.y = v; }, show: signed, reset: 0 }),
                picture && !sticker && this.#choices('Fit', [['fill', 'Fill the frame'], ['fit', 'Show everything']], (c) => c.frame.fit, (c, v) => { c.frame.fit = v; }),
                picture && this.#choices('Mirror', [[true, 'Mirrored'], [false, 'As shot']], (c) => c.frame.flip, (c, v) => { c.frame.flip = v; })),
            clip.row === 'video' && before(store.project, clip) && this.#section('Transition in',
                this.#choices('Transition', [['', 'None'], ...Object.entries(JOINS).map(([key, join]) => [key, join.name])], (c) => c.join?.type ?? '', (c, v) => { c.join = v ? { type: v, length: c.join?.length ?? 0.8 } : null; }),
                this.#slider('Length', { min: 0.2, max: 2, step: 0.1, get: (c) => c.join?.length ?? 0.8, set: (c, v) => { c.join && (c.join.length = v); }, show: (v) => `${v.toFixed(1)} s` })),
            this.#section('Time',
                clip.row !== 'text' && source.kind !== 'color' && source.kind !== 'image' && this.#choices('Speed', [[0.5, '0.5×'], [1, '1×'], [1.5, '1.5×'], [2, '2×'], [4, '4×']], (c) => c.speed, (c, v, project) => setSpeed(project, c, v)),
                h('div.pair', {},
                    this.#seconds('Starts at', (c) => c.start, (c, v, project) => place(project, c, Math.max(0, v))),
                    this.#seconds('Lasts', (c) => c.length, (c, v, project) => trim(project, c, 'end', c.start + Math.max(MIN_LENGTH, v), source.duration)))),
        ];
    }

    #words() {
        const area = h('textarea', { rows: 3, maxLength: 500, 'aria-label': 'Words' });
        area.oninput = () => this.#edit((clip) => { clip.text.content = area.value; }, 'words');
        this.#refresh.push(() => { this.clip?.text && document.activeElement !== area && (area.value = this.clip.text.content); });
        const inks = h('div.swatches', { role: 'group', 'aria-label': 'Text colour' });
        this.#refresh.push(() => { const now = this.clip?.text?.color; now && inks.dataset.now !== now && (inks.dataset.now = now, inks.replaceChildren(...INKS.map((ink) => swatch(ink, () => this.#edit((clip) => { clip.text.color = ink; }), ink === now)))); });
        return this.#section('Words', area, this.#choices('Style', Object.entries(TEXT_STYLES).map(([key, style]) => [key, style.name]), (c) => c.text.style, (c, v) => { c.text.style = v; }), inks);
    }
}
