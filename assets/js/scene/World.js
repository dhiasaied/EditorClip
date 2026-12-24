import {
    ACESFilmicToneMapping, BackSide, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping,
    PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, ShadowMaterial, SphereGeometry, Vector2, WebGLRenderer,
} from 'three';
import gsap from 'gsap';
import { ROOMS } from './palette.js';

const FOV = 30;
const RAD = Math.PI / 180;

/** Renderer, light, camera and the render loop. Frames are only drawn when something asked for one. */
export class World {
    scene = new Scene();
    camera = new PerspectiveCamera(FOV, 1, 0.5, 120);
    /** Orbit view: a target, two angles, and the width and height that must stay in frame. */
    view = { x: 0, y: 1.5, z: 0.5, az: -20, el: 22, w: 13, h: 8 };
    /** Pixels kept free of the subject on each side, for text and panels. */
    inset = { l: 0, r: 0, t: 0, b: 0 };
    sway = { x: 0, y: 0, amount: 1 };
    room = { ...ROOMS.day, background: new Color(ROOMS.day.background), deck: new Color(ROOMS.day.deck), lane: new Color(ROOMS.day.lane), trim: new Color(ROOMS.day.trim), shade: new Color(ROOMS.day.shade) };
    paused = false;
    frames = 0;
    #dirty = 2;
    #updates = [];
    #slow = 0;
    #last = 0;

    constructor(canvas, quality) {
        this.quality = quality;
        this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.toneMapping = NeutralToneMapping ?? ACESFilmicToneMapping;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = PCFShadowMap;
        this.renderer.shadowMap.autoUpdate = false;
        this.renderer.localClippingEnabled = true;
        this.ratio = Math.min(devicePixelRatio || 1, quality.maxRatio);
        this.scene.background = this.room.background;
        this.#light();
        this.#environment();
        this.resize();
        new ResizeObserver(() => this.resize()).observe(canvas);
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
        canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.#environment(); this.invalidate(4, true); });
        gsap.ticker.add(() => this.#frame());
        document.addEventListener('visibilitychange', () => this.invalidate(2));
    }

    #light() {
        this.key = new DirectionalLight('#fff4e6', 2.6);
        this.key.position.set(-6, 11, 7);
        this.key.target.position.set(0, 0, 1);
        this.key.castShadow = true;
        this.key.shadow.mapSize.setScalar(this.quality.shadow);
        Object.assign(this.key.shadow.camera, { left: -9.5, right: 9.5, top: 8, bottom: -8, near: 2, far: 28 });
        this.key.shadow.radius = 4;
        this.key.shadow.bias = -0.0004;
        this.key.shadow.normalBias = 0.03;
        this.fill = new HemisphereLight('#d9d2ff', '#5a3fd0', 0.9);
        this.glow = new PointLight('#ffffff', 2, 12, 1.6);
        // Just behind the screen's surface: it lights the desk without a hot spot on the glass.
        this.glow.position.set(0, 1.9, -1.72);
        this.scene.add(this.key, this.key.target, this.fill, this.glow);

        this.shade = new ShadowMaterial({ color: this.room.shade, opacity: this.room.shadow });
        const floor = new Mesh(new PlaneGeometry(80, 60).rotateX(-Math.PI / 2), this.shade);
        floor.receiveShadow = true;
        this.scene.add(floor);
    }

    /** A small photo studio, baked once, that gives the plastics and metals something to reflect. */
    #environment() {
        const studio = new Scene();
        const wall = new Mesh(new SphereGeometry(20, 24, 12), new MeshBasicMaterial({ color: '#6a5bd6', side: BackSide }));
        studio.add(wall);
        const lamp = (w, h, x, y, z, strength, tone = '#ffffff') => {
            const panel = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tone).multiplyScalar(strength), side: 2 }));
            panel.position.set(x, y, z);
            panel.lookAt(0, 0, 0);
            studio.add(panel);
        };
        lamp(10, 5, -7, 10, 4, 9);
        lamp(3, 9, 12, 4, 2, 6, '#ffe2c4');
        lamp(14, 2, 0, 7, -12, 5, '#d8d0ff');
        const pmrem = new PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(studio, 0.03).texture;
        pmrem.dispose();
    }

    onFrame(update) {
        this.#updates.push(update);
    }

    /** Asks for the next frames to be drawn; `shadows` when something that casts one has moved. */
    invalidate(frames = 1, shadows = false) {
        this.#dirty = Math.max(this.#dirty, frames);
        if (shadows) {
            this.renderer.shadowMap.needsUpdate = true;
        }
    }

    enterRoom(name, duration = 1.4) {
        const room = ROOMS[name];
        const run = { duration, ease: 'power2.inOut', overwrite: 'auto' };
        for (const key of ['background', 'deck', 'lane', 'trim', 'shade']) {
            const { r, g, b } = new Color(room[key]);
            gsap.to(this.room[key], { r, g, b, ...run });
        }
        const { key, fill, env, glow, shadow } = room;
        return gsap.to(this.room, { key, fill, env, glow, shadow, ...run, onUpdate: () => this.invalidate(2) });
    }

    resize() {
        const { clientWidth: w, clientHeight: h } = this.renderer.domElement;
        if (!w || !h) {
            return;
        }
        this.width = w;
        this.height = h;
        this.renderer.setPixelRatio(this.ratio);
        this.renderer.setSize(w, h, false);
        this.onResize?.();
        this.invalidate(2, true);
    }

    get portrait() {
        return this.width < this.height * 0.85;
    }

    /** Places the camera so that the wanted area fills the free part of the window. */
    aim() {
        const { l, r, t, b } = this.inset;
        const freeW = Math.max(80, this.width - l - r);
        const freeH = Math.max(80, this.height - t - b);
        const aspect = freeW / freeH;
        const half = Math.tan((FOV / 2) * RAD);
        const { x, y, z, az, el, w, h } = this.view;
        const distance = Math.max(h / 2 / half, w / 2 / (half * aspect));
        const a = (az + this.sway.x * 3.5 * this.sway.amount) * RAD;
        const e = Math.min(89, el - this.sway.y * 2 * this.sway.amount) * RAD;
        this.camera.position.set(x + Math.sin(a) * Math.cos(e) * distance, y + Math.sin(e) * distance, z + Math.cos(a) * Math.cos(e) * distance);
        this.camera.lookAt(x, y, z);
        this.camera.aspect = aspect;
        this.camera.setViewOffset(freeW, freeH, -l, -t, this.width, this.height);
        this.camera.updateMatrixWorld();
    }

    /** World position → CSS pixels. */
    project(point) {
        const v = point.clone().project(this.camera);
        return new Vector2((v.x * 0.5 + 0.5) * this.width, (-v.y * 0.5 + 0.5) * this.height);
    }

    #frame() {
        if (document.hidden || this.lost || !this.width) {
            return;
        }
        const now = performance.now();
        const delta = Math.min(0.1, (now - this.#last) / 1000);
        this.#last = now;
        for (const update of this.#updates) {
            update(delta, now / 1000);
        }
        if (this.paused || this.#dirty <= 0) {
            this.#slow = 0;
            return;
        }
        this.#dirty--;
        const { room } = this;
        this.key.intensity = room.key;
        this.fill.intensity = room.fill;
        this.glow.intensity = room.glow;
        this.scene.environmentIntensity = room.env;
        this.shade.opacity = room.shadow;
        this.shade.color.copy(room.shade);
        this.aim();
        this.renderer.render(this.scene, this.camera);
        this.frames++;
        this.#adapt(delta);
    }

    /** Lowers the resolution when the device cannot keep up. */
    #adapt(delta) {
        this.#slow = delta > 0.034 ? this.#slow + 1 : Math.max(0, this.#slow - 0.5);
        if (this.#slow > 45 && this.ratio > 0.8) {
            this.ratio = Math.max(0.8, this.ratio * 0.82);
            this.#slow = 0;
            this.resize();
        }
    }
}
