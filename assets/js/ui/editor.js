import gsap from 'gsap';
import { api } from '../core/api.js';
import { $, $$, delegate, icon } from '../core/dom.js';
import { Emitter } from '../core/emitter.js';
import { before, clipAt, end, find, isAudioRow, makeClip, newId, onRow, place, remove, split, timecode } from '../core/project.js';
import { ExportDialog } from './exportDialog.js';
import { Inspector } from './inspector.js';
import { Shelf } from './shelf.js';

const SAVE_MS = 900;
const typing = (target) => target.closest?.('input:not([type=range]), textarea, select, [contenteditable]');

/** The editor: panels, toolbar, shortcuts, import and saving, around the shared 3D desk. */
export class Editor extends Emitter {
    #timer = 0;
    #unsaved = false;
    #saving = Promise.resolve();

    constructor(root, studio) {
        super();
        Object.assign(this, { root, studio });
        this.shelf = new Shelf($('[data-shelf]', root), this);
        this.inspector = new Inspector($('[data-inspector]', root), studio);
        this.exporter = new ExportDialog($('[data-export]', root), $('[data-export-body]', root), studio);
        this.small = matchMedia('(max-width: 860px)');
        this.#toolbar();
        this.#files();
        this.#listen();
    }

    show(duration) {
        const { root, studio } = this;
        root.hidden = false;
        document.body.classList.add('editing');
        studio.world.paused = false;
        studio.viewName = 'desk';
        studio.enter(true, duration || 0.01);
        this.#place(duration);
        studio.deck.fit();
        this.small.matches ? this.#sheet(null) : this.#tab(studio.store.project.clips.length ? 'footage' : 'media');
        this.#reflect();
        this.#saved('');
        if (duration) {
            gsap.from(['.topbar', '.rail', '.shelf', '.inspector', '.strip'], { autoAlpha: 0, y: 14, duration: 0.6, stagger: 0.06, delay: duration * 0.5, ease: 'power3.out', clearProps: 'all' });
        }
    }

    async hide() {
        this.shelf.discardRecording();
        this.studio.player.pause();
        this.studio.player.stopPreview();
        await this.save();
        this.root.hidden = true;
        document.body.classList.remove('sheeted');
    }

    /** Adds something to the project, at the playhead or at the end of the film. */
    add(fields, at = null) {
        const { library, player, store } = this.studio;
        const source = library.source(fields.source);
        const row = fields.row ?? (source.kind === 'audio' ? 'voice' : 'video');
        const length = fields.length ?? (Number.isFinite(source.duration) ? source.duration : isAudioRow(row) ? Math.max(8, store.length) : 4);
        const clip = makeClip({ name: fields.name ?? (row === 'text' ? '' : source.name), ...fields, row, length });
        const film = onRow(store.project, 'video');
        const start = at ?? (row === 'video' ? (film.length ? end(film.at(-1)) : 0) : fields.source.startsWith('music:') ? (onRow(store.project, 'music').length ? end(onRow(store.project, 'music').at(-1)) : 0) : player.time);
        store.edit((project) => { project.clips.push(clip); place(project, clip, start); });
        store.select(clip.id);
        this.studio.sound('pop');
        // Titles and stickers animate in, so the playhead goes to where they are readable.
        player.playing || player.seek(clip.start + Math.min(1, clip.length / 2));
        const { deck } = this.studio;
        if (deck.timeToX(end(clip)) > deck.x1) {
            deck.fit();
        }
        this.small.matches && this.#sheet(null);
        return clip;
    }

    setJoin(type) {
        const { player, store } = this.studio;
        const { project, clip } = store;
        const cuts = onRow(project, 'video').filter((c) => before(project, c));
        const target = clip && cuts.includes(clip) ? clip : cuts.sort((a, b) => Math.abs(a.start - player.time) - Math.abs(b.start - player.time))[0];
        if (!target) {
            this.studio.say('Put two video clips side by side first.');
            return;
        }
        store.edit((p) => { find(p, target.id).join = type ? { type, length: Math.min(0.8, target.length) } : null; });
        if (type) {
            player.unlock();
            player.pause();
            player.seek(Math.max(0, target.start - 0.6));
            player.play();
            clearTimeout(this.joinTimer);
            this.joinTimer = setTimeout(() => player.pause(), 2100);
        }
    }

    pickFiles() {
        $('[data-files]', this.root).click();
    }

    async importFiles(files, at = null) {
        for (const file of files) {
            this.studio.say(`Reading ${file.name}`);
            try {
                const item = await this.studio.library.import(file);
                this.add({ source: `media:${item.id}`, name: item.name }, at);
                this.studio.say(item.stored ? `${item.name} is on the desk.` : `${item.name} is on the desk, but this browser will forget it when the tab closes.`);
            } catch (error) {
                this.studio.say(error.message);
            }
        }
    }

    #files() {
        const input = $('[data-files]', this.root);
        input.onchange = () => { this.importFiles([...input.files]); input.value = ''; };
        const zone = $('[data-dropzone]', this.root);
        const carriesFiles = (e) => this.studio.editing && e.dataTransfer?.types.includes('Files');
        addEventListener('dragover', (e) => { if (carriesFiles(e)) { e.preventDefault(); zone.hidden = false; } });
        addEventListener('dragleave', (e) => { e.relatedTarget || (zone.hidden = true); });
        addEventListener('drop', (e) => { if (carriesFiles(e)) { e.preventDefault(); zone.hidden = true; this.importFiles([...e.dataTransfer.files]); } });
    }

    actions = {
        undo: () => this.studio.store.undo(),
        redo: () => this.studio.store.redo(),
        help: () => $('[data-keys]', this.root).showModal(),
        export: () => this.exporter.open(),
        cut: () => this.#setTool(this.studio.deck.tool === 'cut' ? 'select' : 'cut'),
        split: () => this.#split(),
        copy: () => this.#copy(),
        delete: () => { const { store } = this.studio; store.selected ? store.edit((project) => remove(project, store.selected)) : this.studio.say('Choose a clip first.'); },
        start: () => this.studio.player.seek(0),
        play: () => { this.studio.store.length ? this.studio.player.toggle() : this.studio.say('Put a clip on the desk to play it.'); },
        mute: () => { this.studio.player.unlock(); this.studio.player.setMuted(!this.studio.player.muted); },
        in: () => this.studio.deck.zoom(1.35, this.#focus()),
        out: () => this.studio.deck.zoom(1 / 1.35, this.#focus()),
        fit: () => this.studio.deck.fit(),
        tune: () => this.#sheet(this.root.dataset.sheet === 'inspector' ? null : 'inspector'),
    };

    #focus() {
        const { deck, player } = this.studio;
        return player.time >= deck.scroll && player.time <= deck.scroll + deck.visibleSeconds ? player.time : undefined;
    }

    #setTool(tool) {
        const { deck, world } = this.studio;
        deck.tool = tool;
        deck.razor.pointer = false;
        world.invalidate(2, true);
        $('[data-do=cut]', this.root).setAttribute('aria-pressed', String(tool === 'cut'));
    }

    #split() {
        const { deck, player, store } = this.studio;
        const time = player.time;
        const under = (clip) => clip && time > clip.start && time < end(clip);
        const clip = under(store.clip) ? store.clip : clipAt(store.project, 'video', time);
        if (!clip || time - clip.start < 0.2 || end(clip) - time < 0.2) {
            this.studio.say(clip ? 'Too close to the edge to split here.' : 'Move the playhead over a clip to split it.');
            return;
        }
        deck.chop(deck.timeToX(time), clip.row, () => store.edit((project) => split(project, find(project, clip.id), time)));
        this.studio.sound('shutter');
    }

    #copy() {
        const { store } = this.studio;
        if (!store.clip) {
            this.studio.say('Choose a clip first.');
            return;
        }
        const twin = { ...structuredClone(store.clip), id: newId() };
        store.edit((project) => { project.clips.push(twin); place(project, twin, end(store.clip)); });
        store.select(twin.id);
    }

    #nudge(by) {
        const { store } = this.studio;
        store.clip && store.edit((project) => { const clip = find(project, store.selected); place(project, clip, clip.start + by); }, 'nudge');
    }

    #toolbar() {
        delegate(this.root, 'click', '[data-do]', (button) => { this.actions[button.dataset.do](); });
        delegate(this.root, 'click', '[data-tab]', (button) => {
            if (this.small.matches && this.root.dataset.sheet === 'shelf' && this.shelf.tab === button.dataset.tab) {
                this.#sheet(null);
                return;
            }
            this.#tab(button.dataset.tab);
            this.small.matches && this.#sheet('shelf');
        });
        delegate(this.root, 'keydown', '[data-tab]', (button, e) => {
            const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
            if (step) {
                e.preventDefault();
                e.stopPropagation();
                const tabs = $$('[data-tab]', this.root);
                const next = tabs.at((tabs.indexOf(button) + step) % tabs.length);
                next.focus();
                this.#tab(next.dataset.tab);
            }
        });
        delegate(this.root, 'click', '[data-view]', (button) => this.studio.look(button.dataset.view));
        $('[data-home]', this.root).onclick = (e) => { if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); this.emit('home'); } };
        const name = $('[data-name]', this.root);
        name.onchange = () => { const value = name.value.trim() || 'Untitled video'; name.value = value; this.studio.store.edit((project) => { project.name = value; }); document.title = `${value} | EditorClip`; };
        name.onkeydown = (e) => e.key === 'Enter' && name.blur();
        $('[data-ratio-select]', this.root).onchange = (e) => this.studio.store.edit((project) => { project.ratio = e.target.value; });
        $$('dialog', this.root).forEach((dialog) => dialog.addEventListener('click', (e) => e.target === dialog && !$('progress', dialog) && dialog.close()));
    }

    #tab(tab) {
        $$('[data-tab]', this.root).forEach((button) => { const on = button.dataset.tab === tab; button.setAttribute('aria-selected', String(on)); button.tabIndex = on ? 0 : -1; });
        this.shelf.open(tab);
    }

    /** On small screens, panels open as a sheet over the lower half. */
    #sheet(name) {
        name ? (this.root.dataset.sheet = name) : delete this.root.dataset.sheet;
        name === 'shelf' || !this.small.matches || $$('[data-tab]', this.root).forEach((button) => { button.setAttribute('aria-selected', 'false'); button.tabIndex = 0; });
        this.#place(0.45);
    }

    /** Tells the camera which part of the window is free. */
    #place(duration = 0) {
        const { studio } = this;
        const sheet = this.small.matches && this.root.dataset.sheet;
        studio.setInset(this.small.matches ? { t: 60, b: sheet ? innerHeight * 0.44 : 80 } : { t: 54, b: 6 }, duration);
    }

    #listen() {
        const { player, store, world } = this.studio;
        const time = $('[data-time]', this.root);
        player.on('time', () => { this.studio.editing && (time.textContent = timecode(player.time, true)); });
        player.on('state', () => {
            const swap = (action, name, label) => { const button = $(`[data-do=${action}]`, this.root); button.replaceChildren(icon(name)); button.setAttribute('aria-label', label); };
            swap('play', player.playing ? 'pause' : 'play', player.playing ? 'Pause' : 'Play');
            swap('mute', player.muted ? 'mute' : 'sound', player.muted ? 'Turn sound on' : 'Mute');
        });
        store.on('change', ({ live, saved } = {}) => {
            if (!this.studio.editing) {
                return;
            }
            this.#reflect();
            if (!live && !saved) {
                this.#unsaved = true;
                this.#saved('Saving');
                clearTimeout(this.#timer);
                this.#timer = setTimeout(() => this.save(), SAVE_MS);
            }
        });
        store.on('select', () => this.#reflect());
        this.studio.on('view', () => {
            this.root.dataset.camera = this.studio.viewName;
            $$('[data-view]', this.root).forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === this.studio.viewName)));
        });
        this.studio.on('layout', () => { if (this.studio.editing) { this.#place(); this.studio.look(this.studio.viewName, 0.01); } });
        world.onFrame(() => this.studio.editing && !world.paused && this.#dock());
        this.small.addEventListener('change', () => { if (this.studio.editing) { delete this.root.dataset.sheet; this.shelf.tab || this.#tab('footage'); this.#place(); } });
        addEventListener('keydown', (e) => this.#key(e));
        addEventListener('beforeunload', (e) => { if (this.#unsaved || this.shelf.recording) { e.preventDefault(); } });
    }

    /** Keeps the toolbar between the monitor and the back edge of the desk. */
    #dock() {
        const strip = $('[data-strip]', this.root);
        const { height } = this.studio.world;
        const top = Math.round(Math.max(this.studio.viewName === 'timeline' ? 66 : 120, Math.min(height - 160, this.studio.deckTop - strip.offsetHeight - 6)));
        if (top !== this.stripTop) {
            this.stripTop = top;
            this.root.style.setProperty('--strip', `${top}px`);
        }
    }

    #reflect() {
        const { project, clip, canUndo, canRedo, length } = this.studio.store;
        const name = $('[data-name]', this.root);
        document.activeElement !== name && (name.value = project.name);
        $('[data-ratio-select]', this.root).value = project.ratio;
        $('[data-length]', this.root).textContent = `/ ${timecode(length)}`;
        $('[data-do=undo]', this.root).disabled = !canUndo;
        $('[data-do=redo]', this.root).disabled = !canRedo;
        ['copy', 'delete'].forEach((action) => { $(`[data-do=${action}]`, this.root).disabled = !clip; });
        $('[data-nudge]', this.root).hidden = project.clips.length > 0;
    }

    #saved(text) {
        $('[data-saved]', this.root).textContent = text;
    }

    /** Saves run one after the other, so an older version can never overwrite a newer one. */
    save() {
        clearTimeout(this.#timer);
        if (!this.#unsaved) {
            return this.#saving;
        }
        this.#unsaved = false;
        const project = structuredClone(this.studio.store.project);
        this.#saving = this.#saving.then(() => api.save(project)).then(
            () => this.#unsaved || this.#saved('Saved'),
            (error) => {
                this.#unsaved = true;
                this.#saved('Not saved');
                this.studio.say(`${error.message} Your changes are still here.`);
                this.#timer = setTimeout(() => this.studio.editing && this.save(), 8000);
            },
        );
        return this.#saving;
    }

    #key(e) {
        if (!this.studio.editing || typing(e.target) || $('dialog[open]', this.root)) {
            return;
        }
        const { player, store } = this.studio;
        const key = e.key.toLowerCase();
        const mod = e.ctrlKey || e.metaKey;
        if (key === ' ' && e.target.closest('button, a')) {
            return; // Space presses the focused button.
        }
        if (e.target.type === 'range' && key.startsWith('arrow')) {
            return;
        }
        const arrow = { arrowleft: -1, arrowright: 1 }[key];
        const run = mod
            ? { z: e.shiftKey ? this.actions.redo : this.actions.undo, y: this.actions.redo, d: this.actions.copy, s: () => { this.save(); } }[key]
            : arrow ? () => (e.altKey ? this.#nudge(arrow * 0.1) : player.seek(player.time + arrow * (e.shiftKey ? 1 : 1 / 30)))
                : { ' ': this.actions.play, s: this.actions.split, b: this.actions.cut, delete: this.actions.delete, backspace: this.actions.delete, home: this.actions.start, end: () => player.seek(store.length), '+': this.actions.in, '=': this.actions.in, '-': this.actions.out, 0: this.actions.fit, 1: () => this.studio.look('desk'), 2: () => this.studio.look('timeline'), 3: () => this.studio.look('console'), '?': this.actions.help, escape: () => { this.#setTool('select'); store.select(null); } }[key];
        if (run) {
            e.preventDefault();
            run();
        }
    }
}
