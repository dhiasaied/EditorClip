import gsap from 'gsap';
import Lenis from 'lenis';
import { Emitter } from '../core/emitter.js';
import { api } from '../core/api.js';
import { $, $$, delegate, h, icon } from '../core/dom.js';
import { lengthOf, onRow, RATIOS, timecode } from '../core/project.js';
import { calm } from '../core/quality.js';
import { Compositor } from '../engine/compositor.js';
import { LOOKS } from '../engine/looks.js';
import { MUSIC } from '../engine/music.js';

const CUT = 1;
const FRAMES = { '16:9': 'Wide', '9:16': 'Story', '1:1': 'Square', '4:5': 'Portrait' };

/** The home page: scrolling walks the camera around a live demo project. */
export class Home extends Emitter {
    active = false;
    at = 0;

    constructor(root, studio, { templates, projects }) {
        super();
        Object.assign(this, { root, studio, templates });
        this.demo = { ...templates[0], id: null };
        this.stops = $$('.stop', root);
        this.compositor = new Compositor(studio.library);
        this.#controls();
        this.setVideos(projects);
        studio.on('layout', () => this.active && this.#scroll());
        studio.store.on('change', () => this.active && this.#reflect());
        studio.player.on('state', () => this.#soundButton());
        addEventListener('scroll', () => this.active && this.#scroll(), { passive: true });
        gsap.ticker.add((time) => this.lenis?.raf(time * 1000));
    }

    show(first = false) {
        const { studio, root } = this;
        root.hidden = false;
        this.active = true;
        document.body.classList.remove('editing');
        studio.store.open(this.demo);
        studio.player.loop = true;
        studio.world.paused = false;
        studio.enter(false, first || calm() ? 0.01 : 1.2);
        studio.deck.pps = (studio.deck.span - 0.35) / studio.store.length;
        if (this.studio.tall) {
            studio.deck.pps *= 1.9;
        }
        studio.deck.sync();
        this.lenis ??= calm() ? null : new Lenis({ lerp: 0.11, anchors: { offset: -72 } });
        this.lenis?.start();
        this.#reflect();
        this.#scroll();
        this.#stills();
        calm() ? studio.player.seek(1.4) : studio.player.play();
        if (first && !calm()) {
            gsap.from('.hero .copy > *', { y: 28, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', delay: 0.35 });
        }
    }

    hide() {
        this.active = false;
        this.lenis?.stop();
        this.root.hidden = true;
        const { deck, player } = this.studio;
        player.loop = false;
        player.pause();
        deck.tool = 'select';
        deck.razor.pointer = false;
    }

    #scroll() {
        const { studio } = this;
        const middle = innerHeight / 2;
        const centres = this.stops.map((stop) => { const box = stop.getBoundingClientRect(); return box.top + box.height / 2; });
        let at = 0;
        for (let i = 0; i < centres.length - 1; i++) {
            if (centres[i] <= middle) {
                at = i + Math.min(1, (middle - centres[i]) / (centres[i + 1] - centres[i]));
            }
        }
        const last = this.stops.at(-1).getBoundingClientRect();
        // Once the sheet covers the scene there is nothing to draw.
        const covered = last.bottom <= 0;
        if (covered !== studio.world.paused) {
            studio.world.paused = covered;
            covered ? (this.resume = studio.player.playing, studio.player.pause()) : this.resume && studio.player.play();
            studio.world.invalidate(3, true);
        }
        this.at = at;
        studio.travel(at);
        // Light scrim behind the copy fades with distance from its stop.
        this.stops.forEach((stop, i) => {
            const near = Math.abs(at - i);
            stop.firstElementChild.style.opacity = String(Math.max(0, Math.min(1, 1.9 - near * 3)));
        });
        const tool = Math.round(at) === CUT ? 'cut' : 'select';
        if (tool !== studio.deck.tool) {
            studio.deck.tool = tool;
            studio.store.select(null);
            studio.deck.razor.pointer = false;
            studio.world.invalidate(2, true);
        }
        this.root.classList.toggle('past', last.bottom < 72);
    }

    #controls() {
        const { root, studio } = this;
        const { player, store } = studio;
        delegate(root, 'click', '[data-new]', () => this.emit('create'));
        delegate(root, 'click', '[data-keep]', () => this.emit('create', { ...store.project, name: 'My weekend film' }));
        delegate(root, 'click', '[data-template]', (button) => this.emit('create', { template: button.dataset.template }));
        delegate(root, 'click', '[data-reset]', () => { store.open(this.demo); player.play(); });
        delegate(root, 'click', '[data-sound]', async () => {
            const on = !player.audible;
            await player.unlock();
            player.setMuted(!on);
            on && (player.playing ? player.seek(player.time) : player.play());
            this.#soundButton();
        });
        delegate(root, 'click', '[data-sound-start]', async () => {
            await player.unlock();
            player.setMuted(false);
            player.pause();
            player.seek(0);
            player.play();
        });

        $('[data-looks]', root).append(...Object.entries(LOOKS).map(([key, look]) => h('button.chip', { type: 'button', data: { look: key } }, look.name)));
        $('[data-tunes]', root).append(...Object.entries(MUSIC).map(([key, tune]) => h('button.chip', { type: 'button', data: { tune: key } }, tune.name)));
        $('[data-ratios]', root).append(...Object.keys(RATIOS).map((key) => h('button.chip', { type: 'button', data: { frame: key } }, `${FRAMES[key]} ${key}`)));
        delegate(root, 'click', '[data-look]', ({ dataset }) => {
            store.edit((project) => onRow(project, 'video').forEach((clip) => { clip.look = dataset.look; }));
        });
        delegate(root, 'click', '[data-tune]', async ({ dataset }) => {
            await player.unlock();
            player.setMuted(false);
            store.edit((project) => onRow(project, 'music').forEach((clip) => { clip.source = `music:${dataset.tune}`; }));
            player.playing || player.play();
        });
        delegate(root, 'click', '[data-frame]', ({ dataset }) => store.edit((project) => { project.ratio = dataset.frame; }));
    }

    #soundButton() {
        const { audible } = this.studio.player;
        const button = $('[data-sound]', this.root);
        button.setAttribute('aria-pressed', String(audible));
        button.replaceChildren(icon(audible ? 'sound' : 'mute'));
    }

    #reflect() {
        const { project } = this.studio.store;
        const press = (selector, key, value) => $$(selector, this.root).forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset[key] === value)));
        const films = onRow(project, 'video');
        press('[data-look]', 'look', films.every((clip) => clip.look === films[0]?.look) ? films[0]?.look : '');
        press('[data-tune]', 'tune', onRow(project, 'music')[0]?.source.slice(6));
        press('[data-frame]', 'frame', project.ratio);
        $('[data-count]', this.root).textContent = `${films.length} video clips, ${timecode(lengthOf(project))}`;
    }

    setVideos(projects) {
        const list = $('[data-videos]', this.root);
        list.replaceChildren(...projects.map((project) => this.#videoCard(project)));
        $('[data-novideos]', this.root).hidden = projects.length > 0;
        this.active && this.#stills();
    }

    #videoCard(project) {
        const item = h('li', {},
            h('button.card', { type: 'button', onclick: () => this.emit('open', project) },
                h('span.still', { data: { ratio: project.ratio } }, h('canvas', { 'aria-hidden': 'true' })),
                h('strong', {}, project.name),
                h('span', {}, `${timecode(lengthOf(project))}, edited ${ago(project.updatedAt)}`)),
            h('div.row', {},
                h('button.text', { type: 'button', onclick: async () => { const copy = await this.#try(api.create({ ...project, name: `${project.name} copy`.slice(0, 80) })); copy && item.before(this.#videoCard(copy)); this.#stills(); } }, 'Duplicate'),
                h('button.text', { type: 'button', onclick: async (e) => {
                    const button = e.currentTarget;
                    if (button.dataset.sure === undefined) {
                        button.dataset.sure = '';
                        button.textContent = 'Delete for good?';
                        setTimeout(() => { delete button.dataset.sure; button.textContent = 'Delete'; }, 3500);
                        return;
                    }
                    if (await this.#try(api.remove(project.id).then(() => true))) {
                        item.remove();
                        $('[data-novideos]', this.root).hidden = $('[data-videos]', this.root).childElementCount > 0;
                    }
                } }, 'Delete')));
        item.project = project;
        return item;
    }

    async #try(work) {
        try {
            return await work;
        } catch (error) {
            this.studio.say(error.message);
            return null;
        }
    }

    /** Draws card thumbnails, and plays them while the pointer or the focus is on the card. */
    #stills() {
        const cards = [
            ...$$('[data-template]', this.root).map((button) => [button, this.templates.find((t) => t.slug === button.dataset.template)]),
            ...$$('[data-videos] > li', this.root).map((item) => [$('.card', item), item.project]),
        ];
        for (const [card, project] of cards) {
            if (card.drawn) {
                continue;
            }
            card.drawn = true;
            const canvas = $('canvas', card);
            const ratio = RATIOS[project.ratio];
            canvas.width = ratio >= 1 ? 448 : Math.round(448 * ratio);
            canvas.height = Math.round(canvas.width / ratio);
            const c = canvas.getContext('2d');
            const length = lengthOf(project);
            const draw = (time) => this.compositor.render(c, canvas.width, canvas.height, project, time);
            const still = Math.min(1.9, length * 0.4);
            draw(still);
            let from = 0;
            const run = () => draw((still + (performance.now() - from) / 1000) % length);
            const play = () => { if (!from && !calm() && length) { from = performance.now(); gsap.ticker.add(run); } };
            const stop = () => { from = 0; gsap.ticker.remove(run); draw(still); };
            card.addEventListener('pointerenter', play);
            card.addEventListener('focus', play);
            card.addEventListener('pointerleave', stop);
            card.addEventListener('blur', stop);
            card.addEventListener('click', stop);
        }
    }
}

function ago(time) {
    const minutes = Math.round((Date.now() - time) / 60000);
    const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    return minutes < 1 ? 'just now' : minutes < 60 ? format.format(-minutes, 'minute') : minutes < 1440 ? format.format(-Math.round(minutes / 60), 'hour') : format.format(-Math.round(minutes / 1440), 'day');
}
