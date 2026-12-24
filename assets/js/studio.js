import { Group, Vector3 } from 'three';
import gsap from 'gsap';
import { Emitter } from './core/emitter.js';
import { calm, quality } from './core/quality.js';
import { Store } from './core/store.js';
import { clipAt, onRow, timecode } from './core/project.js';
import { Compositor } from './engine/compositor.js';
import { Library } from './engine/library.js';
import { Player } from './engine/player.js';
import { Clapper } from './scene/Clapper.js';
import { Console } from './scene/Console.js';
import { Deck, DECK_DEPTH } from './scene/Deck.js';
import { Hands } from './scene/Hands.js';
import { Headphones } from './scene/Headphones.js';
import { Monitor } from './scene/Monitor.js';
import { EDIT, HOME, PROPS } from './scene/views.js';
import { World } from './scene/World.js';

const PICTURE_MS = 1000 / 31;

/** The 3D edit suite: one scene, one project, used by both the home page and the editor. */
export class Studio extends Emitter {
    editing = false;
    interactive = true;
    viewName = 'desk';
    #pictureDirty = true;
    #pictureAt = 0;

    constructor(canvas) {
        super();
        const settings = quality();
        this.store = new Store();
        this.library = new Library();
        this.player = new Player(this.store, this.library);
        this.compositor = new Compositor(this.library, (clip) => this.player.frameOf(clip));
        this.world = new World(canvas, settings);
        this.monitor = new Monitor(settings);
        this.monitor.position.set(0, 0, -1.75);
        this.deck = new Deck(this.world, this.store, this.library, new Compositor(this.library));
        this.consolePanel = new Console();
        this.clapper = new Clapper();
        this.clapper.rotation.y = 0.42;
        this.headphones = new Headphones();
        this.headphones.rotation.set(0, -0.6, 0);
        this.props = new Group();
        this.props.add(this.clapper, this.headphones);
        this.world.scene.add(this.monitor, this.deck, this.consolePanel, this.props);
        this.hands = new Hands(this);

        const repaint = () => { this.#pictureDirty = true; this.world.invalidate(2); };
        this.player.on('time', repaint);
        this.player.on('picture', repaint);
        this.player.on('state', () => { this.consolePanel.setPlaying(this.player.playing); repaint(); });
        this.store.on('select', repaint);
        this.library.on('change', repaint);
        this.store.on('change', () => {
            const { project } = this.store;
            this.monitor.reshape(project.ratio, () => this.world.invalidate(2, true));
            this.player.time > this.store.length && !this.player.playing && this.player.seek(this.store.length);
            repaint();
        });
        this.world.onResize = () => this.#layout();
        this.world.onFrame((delta) => this.#frame(delta));
        this.#layout();
        this.#sway();
    }

    async ready() {
        await Promise.all([this.#fonts(), this.library.load()]);
        // Labels printed before the fonts arrived are printed again.
        this.deck.setDark(this.editing);
        this.consolePanel.setDark(this.editing);
        this.deck.mediaVersion++;
        this.deck.sync();
        this.clapper.key = null;
        this.#pictureDirty = true;
    }

    async #fonts() {
        const { FONTS } = await import('./engine/text.js');
        await Promise.all(FONTS.map((font) => document.fonts.load(font))).catch(() => {});
    }

    /** Sizes the furniture for the shape of the window. */
    #layout() {
        const tall = this.world.portrait;
        if (tall !== this.tall) {
            this.tall = tall;
            this.deck.setLength(tall ? 5.3 : 10.6);
            this.consolePanel.scale.setScalar(tall ? 0.64 : 1);
            this.consolePanel.position.set(0, 0, DECK_DEPTH - 0.55 + (tall ? 0.8 : 1.15));
            this.clapper.position.set(tall ? -2.3 : -5.1, 0, tall ? -3.4 : -1.5);
            this.headphones.position.set(tall ? 2.6 : 5, 0, tall ? -3.6 : -1.6);
            this.editing && this.deck.fit();
        }
        this.emit('layout');
    }

    #sway() {
        if (calm() || matchMedia('(pointer: coarse)').matches) {
            return;
        }
        const x = gsap.quickTo(this.world.sway, 'x', { duration: 1.1, ease: 'power3', onUpdate: () => this.world.invalidate(1) });
        const y = gsap.quickTo(this.world.sway, 'y', { duration: 1.1, ease: 'power3' });
        addEventListener('pointermove', (e) => {
            if (!this.editing && !this.world.paused) {
                x(e.clientX / innerWidth - 0.5);
                y(e.clientY / innerHeight - 0.5);
            }
        }, { passive: true });
    }

    #frame(delta) {
        const { deck, player, world } = this;
        const moving = player.tick();
        if (moving && !world.paused) {
            const scroll = deck.scroll;
            deck.held === null && deck.follow(player.time);
            scroll !== deck.scroll && deck.sync();
        }
        if (world.paused) {
            return;
        }
        deck.update(delta, player);
        const now = performance.now();
        if (this.#pictureDirty && now - this.#pictureAt > PICTURE_MS) {
            this.#pictureDirty = false;
            this.#pictureAt = now;
            this.#paint();
        }
        const { project } = this.store;
        if (this.clapper.write({ name: project.name, ratio: project.ratio, clips: project.clips.length, length: timecode(this.store.length) })) {
            world.invalidate(1);
        }
    }

    #paint() {
        const { compositor, monitor, player, store } = this;
        const { c, canvas, texture } = monitor.screen;
        // The last frame of the film is shown at the very end, instead of black.
        const time = Math.min(player.time, Math.max(0, store.length - 0.001));
        compositor.render(c, canvas.width, canvas.height, store.project, time);
        this.editing && !player.playing && compositor.outline(c, store.selected);
        texture.needsUpdate = true;
        this.world.invalidate(1);
    }

    /** Moves the camera to one of the editor's views. */
    look(name, duration = 1) {
        this.viewName = name;
        const view = EDIT[this.tall ? 'tall' : 'wide'][name];
        gsap.to(this.world.view, { ...view, duration, ease: 'power3.inOut', overwrite: true, onUpdate: () => { this.world.invalidate(2); this.emit('camera'); } });
        this.monitor.lean(name === 'desk' ? 0.32 : name === 'console' ? 0.2 : 0.06, () => this.world.invalidate(2, true));
        this.emit('view');
    }

    setInset(inset, duration = 0) {
        gsap.to(this.world.inset, { l: 0, r: 0, t: 0, b: 0, ...inset, duration, ease: 'power3.inOut', overwrite: true, onUpdate: () => { this.world.invalidate(2); this.emit('camera'); } });
    }

    /** Blends between the home page's stops. `at` runs from 0 to the number of stops minus one. */
    travel(at) {
        const stops = HOME[this.tall ? 'tall' : 'wide'];
        const i = Math.min(stops.length - 2, Math.floor(at));
        const p = Math.min(1, at - i);
        const k = p * p * (3 - 2 * p);
        const [a, b] = [stops[i], stops[i + 1]];
        const mix = (key) => a[key] + (b[key] - a[key]) * k;
        const { view, inset, width, height } = this.world;
        for (const key of Object.keys(view)) {
            view[key] = mix(key);
        }
        for (const side of ['l', 'r', 't', 'b']) {
            inset[side] = (a.inset[side] + (b.inset[side] - a.inset[side]) * k) * (side === 'l' || side === 'r' ? width : height);
        }
        const sound = Math.max(0, 1 - Math.abs(at - 3) * 1.6);
        this.deck.wave.uGain.value = 1 + sound * 1.8;
        let props = false;
        // In a landscape window that is not very wide, the clapperboard would stand behind the headline.
        const cramped = !this.tall && width / height < 1.5;
        for (const [name, scales] of Object.entries(PROPS)) {
            const size = Math.max(0.001, cramped && name === 'clapper' ? 0 : scales[i] + (scales[i + 1] - scales[i]) * k);
            if (Math.abs(this[name].scale.x - size) > 0.0005) {
                this[name].scale.setScalar(size);
                props = true;
            }
        }
        this.world.invalidate(2, props || sound > 0);
    }

    /** From the violet set to the dimmed edit suite, and back. */
    enter(editing, duration = 1.5) {
        this.editing = editing;
        this.world.enterRoom(editing ? 'night' : 'day', duration);
        gsap.to(this.world.sway, { amount: editing ? 0 : 1, duration });
        gsap.delayedCall(duration * 0.45, () => { this.deck.setDark(editing); this.consolePanel.setDark(editing); });
        const shell = this.consolePanel.shell.color;
        gsap.to(shell, { ...(editing ? { r: 0.035, g: 0.022, b: 0.075 } : { r: 0.9, g: 0.87, b: 1 }), duration });
        // On the home page, travel() sizes the props; the editor only needs the desk.
        editing && gsap.to([this.clapper.scale, this.headphones.scale], { x: 0.001, y: 0.001, z: 0.001, duration: 0.5, ease: 'power2.in', onUpdate: () => this.world.invalidate(2, true) });
        // A smaller monitor leaves room for the panels on both sides of it.
        const size = !editing ? 1 : this.tall ? 0.86 : 0.8;
        gsap.to(this.monitor.scale, { x: size, y: size, z: size, duration, ease: 'power2.inOut' });
        gsap.to(this.deck.wave.uGain, { value: 1, duration: 0.6 });
        if (editing) {
            this.look(this.viewName, duration);
        } else {
            this.monitor.lean(0.06, () => this.world.invalidate(2, true));
        }
    }

    /** The clip that colour controls act on: the selected picture, or the one under the playhead. */
    gradeTarget() {
        const { clip, project } = this.store;
        return clip?.adjust ? clip : clipAt(project, 'video', Math.min(this.player.time, this.store.length - 0.01)) ?? onRow(project, 'video')[0] ?? null;
    }

    sound(name) {
        this.player.blip(`sfx:${name}`);
    }

    say(message) {
        this.emit('say', message);
    }

    /** Where the back edge of the deck sits on screen, for the toolbar above it. */
    get deckTop() {
        return this.world.project(new Vector3(0, 0.2, this.deck.position.z)).y;
    }
}
