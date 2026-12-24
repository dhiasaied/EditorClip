import { h } from '../core/dom.js';
import { timecode } from '../core/project.js';
import { canExport, exportVideo, sizeOf } from '../engine/exporter.js';

/** Choosing a size, watching the render and saving the file. */
export class ExportDialog {
    #abort = null;
    #url = null;

    constructor(dialog, body, studio) {
        Object.assign(this, { dialog, body, studio });
        this.short = 720;
        this.fps = 30;
        dialog.addEventListener('close', () => { this.#abort?.abort(); this.#release(); this.studio.world.paused = false; this.studio.world.invalidate(3); });
        dialog.addEventListener('cancel', (e) => this.#abort && e.preventDefault());
    }

    open() {
        const { library, player, store } = this.studio;
        player.pause();
        if (!store.length) {
            this.studio.say('Put a clip on the desk before exporting.');
            return;
        }
        this.dialog.showModal();
        if (!canExport()) {
            this.body.replaceChildren(h('p', {}, 'This browser cannot encode video. EditorClip exports in recent versions of Chrome, Edge, Firefox and Safari on a secure (https) address.'));
            return;
        }
        const missing = store.project.clips.filter((clip) => library.source(clip.source).kind === 'missing').length;
        this.#choose(missing);
    }

    #choose(missing) {
        const { store } = this.studio;
        const note = h('p.hint');
        const refresh = () => {
            const { width, height } = sizeOf(store.project.ratio, this.short);
            note.textContent = `MP4, ${width} × ${height}, ${this.fps} frames a second, ${timecode(store.length)} long.`;
        };
        const options = (name, label, values, key) => h('fieldset', {}, h('legend', {}, label), h('div.options', {}, values.map(([value, text, small]) => h('label.option', {},
            h('input', { type: 'radio', name, value, checked: this[key] === value, onchange: () => { this[key] = value; refresh(); } }), h('span', {}, text, h('small', {}, small))))));
        this.body.replaceChildren(...[
            missing > 0 && h('p.warn', {}, `${missing} ${missing === 1 ? 'clip uses a file that is' : 'clips use files that are'} not on this device. They will show a placeholder.`),
            options('short', 'Quality', [[480, '480p', 'Drafts'], [720, '720p', 'Sharing'], [1080, '1080p', 'Best']], 'short'),
            options('fps', 'Motion', [[24, '24', 'Film'], [30, '30', 'Standard'], [60, '60', 'Smooth']], 'fps'),
            note,
            h('button.button', { type: 'button', onclick: () => this.#run() }, 'Export video'),
        ].filter(Boolean));
        refresh();
    }

    async #run() {
        const { library, store, world } = this.studio;
        const project = structuredClone(store.project);
        this.#abort = new AbortController();
        world.paused = true; // The encoder gets the whole GPU.
        const view = h('canvas.render', { 'aria-hidden': 'true' });
        const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Export progress' });
        const label = h('p', { role: 'status' }, 'Preparing sound');
        const from = performance.now();
        this.body.replaceChildren(view, bar, label, h('button.button.quiet', { type: 'button', onclick: () => this.#abort?.abort() }, 'Cancel'));
        try {
            const blob = await exportVideo({
                project, library, short: this.short, fps: this.fps, signal: this.#abort.signal,
                onProgress: (p, canvas) => {
                    bar.value = p;
                    const left = ((performance.now() - from) / 1000) * (1 / p - 1);
                    label.textContent = p < 0.03 ? 'Drawing the first frames' : `${Math.floor(p * 100)}%, about ${Math.max(1, Math.round(left))} s left`;
                    view.width !== 480 && (view.width = 480, view.height = Math.round(480 * canvas.height / canvas.width));
                    view.getContext('2d').drawImage(canvas, 0, 0, view.width, view.height);
                },
            });
            this.#abort = null;
            this.#done(project, blob);
        } catch (error) {
            const cancelled = this.#abort?.signal.aborted;
            this.#abort = null;
            if (this.dialog.open) {
                cancelled || this.studio.say(error.message);
                this.#choose(0);
            }
        } finally {
            world.paused = false;
            world.invalidate(3);
        }
    }

    #done(project, blob) {
        this.#release();
        this.#url = URL.createObjectURL(blob);
        const file = `${project.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'video'}.mp4`;
        const link = h('a.button', { href: this.#url, download: file }, 'Save to your computer');
        this.body.replaceChildren(
            h('video.render', { src: this.#url, controls: true, playsInline: true }),
            h('p', { role: 'status' }, `Your video is ready: ${(blob.size / 1e6).toFixed(1)} MB.`),
            link,
            h('button.button.quiet', { type: 'button', onclick: () => this.#choose(0) }, 'Export another size'));
        link.focus();
    }

    #release() {
        this.#url && URL.revokeObjectURL(this.#url);
        this.#url = null;
    }
}
