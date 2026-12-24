import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Plane, Vector3 } from 'three';
import gsap from 'gsap';
import { clamp, end, ROW_NAMES, ROWS } from '../core/project.js';
import { CLIP_HEIGHT, ClipMesh } from './ClipMesh.js';
import { COLORS } from './palette.js';
import { flat, paper, SoftBox } from './shapes.js';

const DEPTHS = { text: 0.46, overlay: 0.52, video: 0.82, music: 0.54, voice: 0.54 };
const GAP = 0.09;
const RULER = 0.4;
const TOP = 0.2;
export const DECK_DEPTH = RULER + 0.12 + ROWS.reduce((sum, row) => sum + DEPTHS[row] + GAP, 0) + 0.06;

/** Layout of the rows, from the back of the deck to the front. */
const LANES = {};
let cursor = RULER + 0.08;
for (const row of ROWS) {
    LANES[row] = { z: cursor + DEPTHS[row] / 2, depth: DEPTHS[row] };
    cursor += DEPTHS[row] + GAP;
}

/** The timeline as a physical desk: five lanes, a ruler, a playhead and the clips lying on it. */
export class Deck extends Group {
    /** View of the timeline: seconds at the left edge, and world units per second. */
    scroll = 0;
    pps = 0.55;
    tool = 'select';
    hover = null;
    held = null;
    mediaVersion = 0;
    planes = [new Plane(new Vector3(1, 0, 0), 0), new Plane(new Vector3(-1, 0, 0), 0)];
    wave = { uHead: { value: 0 }, uLevel: { value: 0 }, uGain: { value: 1 } };
    #meshes = new Map();
    #queue = new Set();
    #rulerKey = '';
    #poses = '';

    constructor(world, store, library, compositor) {
        super();
        Object.assign(this, { world, store, library, compositor });
        this.position.set(0, 0, -0.55);
        const plastic = (color, roughness) => new MeshStandardMaterial({ color, roughness, metalness: 0.05 });
        this.base = new SoftBox(10, TOP, DECK_DEPTH, 0.09, plastic('#fff', 0.38), 4);
        this.base.position.set(0, TOP / 2, DECK_DEPTH / 2);
        this.base.name = 'deck';
        this.laneMaterial = plastic('#fff', 0.7);
        this.lanes = ROWS.map((row) => {
            const lane = new SoftBox(8, 0.03, DEPTHS[row] + 0.03, 0.014, this.laneMaterial, 2);
            lane.castShadow = false;
            lane.position.set(0, TOP - 0.006, LANES[row].z);
            this.add(lane);
            return lane;
        });
        this.heads = paper(160, 1024, 8);
        this.headPlate = new Mesh(flat, new MeshBasicMaterial({ map: this.heads.texture, transparent: true, toneMapped: false }));
        this.ruler = paper(2048, 74, 8);
        this.rulerPlate = new Mesh(flat, new MeshBasicMaterial({ map: this.ruler.texture, transparent: true, toneMapped: false }));
        this.rulerPlate.position.set(0, TOP + 0.004, RULER / 2 + 0.03);
        this.add(this.base, this.headPlate, this.rulerPlate);

        const red = new MeshStandardMaterial({ color: '#ff4d4d', emissive: '#ff3b3b', emissiveIntensity: 0.7, roughness: 0.4 });
        this.head = new Group();
        const blade = new SoftBox(0.024, 0.27, DECK_DEPTH - 0.42, 0.011, red, 1);
        blade.position.set(0, 0.135, DECK_DEPTH / 2 + 0.06);
        const grip = new SoftBox(0.24, 0.2, 0.3, 0.07, red, 3);
        grip.position.set(0, 0.12, 0.2);
        blade.castShadow = grip.castShadow = false;
        this.head.add(blade, grip);
        this.head.position.y = TOP;
        this.add(this.head);

        // The selection frame, with a grip at each end for trimming.
        this.frame = new Group();
        const amber = new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.4, clippingPlanes: this.planes });
        this.halo = new SoftBox(1, 0.05, 1, 0.024, amber, 2);
        this.grips = ['start', 'end'].map((side) => {
            const grip = new SoftBox(0.1, 0.26, 0.4, 0.045, amber, 2);
            grip.userData.trim = side;
            this.frame.add(grip);
            return grip;
        });
        this.frame.add(this.halo);
        this.frame.visible = false;
        this.add(this.frame);

        // The blade of the cut tool.
        this.razor = new Group();
        const steel = new MeshStandardMaterial({ color: '#dfe3f5', metalness: 0.95, roughness: 0.18 });
        const edge = new SoftBox(0.03, 0.72, 0.95, 0.012, steel, 1);
        const spine = new SoftBox(0.1, 0.18, 1.02, 0.045, new MeshStandardMaterial({ color: '#ff6b57', roughness: 0.4 }), 3);
        edge.position.y = 0.36;
        spine.position.y = 0.76;
        this.razor.add(edge, spine);
        this.razor.visible = false;
        this.razorPose = { x: 0, z: 0, y: 0.55 };
        this.add(this.razor);

        this.setLength(10.6);
        store.on('open', () => { this.scroll = 0; this.#clear(); });
        store.on('change', () => this.sync());
        store.on('select', () => world.invalidate(3, true));
        library.on('change', () => { this.mediaVersion++; this.sync(); });
    }

    setLength(length) {
        this.length = length;
        const heads = length < 7 ? 0.5 : 0.95;
        this.x0 = -length / 2 + heads;
        this.x1 = length / 2 - 0.12;
        this.span = this.x1 - this.x0;
        this.base.resize(length, TOP, DECK_DEPTH);
        ROWS.forEach((row, i) => {
            this.lanes[i].resize(this.span + 0.06, 0.03, DEPTHS[row] + 0.03);
            this.lanes[i].position.x = (this.x0 + this.x1) / 2;
        });
        this.planes[0].constant = -this.x0 + 0.02;
        this.planes[1].constant = this.x1 + 0.02;
        this.headPlate.scale.set(heads - 0.1, 1, DECK_DEPTH);
        this.headPlate.position.set(-length / 2 + heads / 2, TOP + 0.004, DECK_DEPTH / 2);
        this.rulerPlate.scale.set(this.span, 1, RULER - 0.06);
        this.rulerPlate.position.x = (this.x0 + this.x1) / 2;
        this.#rulerKey = '';
        this.#printHeads(heads);
        this.sync();
    }

    #printHeads(width) {
        const { canvas, c, texture } = this.heads;
        const px = 1024 / DECK_DEPTH;
        canvas.width = Math.round((width - 0.1) * px);
        canvas.height = 1024;
        c.textBaseline = 'middle';
        ROWS.forEach((row) => {
            const y = LANES[row].z * px;
            c.fillStyle = COLORS[row];
            c.beginPath();
            c.roundRect(width < 0.6 ? 40 : 14, y - LANES[row].depth * px * 0.38, 10, LANES[row].depth * px * 0.76, 5);
            c.fill();
            if (width > 0.6) {
                c.fillStyle = this.dark ? '#e6e0ff' : '#2a1346';
                c.font = '600 46px Figtree';
                c.fillText(ROW_NAMES[row], 38, y + 2);
            }
        });
        texture.dispose();
        texture.needsUpdate = true;
    }

    /** Dark or light print, to stay readable when the room changes. */
    setDark(dark) {
        this.dark = dark;
        this.#rulerKey = '';
        this.#printHeads(this.x0 + this.length / 2);
        this.world.invalidate(2);
    }

    timeToX(time) {
        return this.x0 + 0.1 + (time - this.scroll) * this.pps;
    }

    xToTime(x) {
        return (x - this.x0 - 0.1) / this.pps + this.scroll;
    }

    /** The lane under a depth (in deck space), nearest one when in between. */
    rowAt(z) {
        return ROWS.reduce((best, row) => (Math.abs(LANES[row].z - z) < Math.abs(LANES[best].z - z) ? row : best), 'text');
    }

    onRuler(z) {
        return z < RULER + 0.04;
    }

    get visibleSeconds() {
        return (this.span - 0.2) / this.pps;
    }

    setScroll(seconds) {
        const most = Math.max(0, this.store.length - this.visibleSeconds * 0.6);
        this.scroll = clamp(seconds, 0, most);
        this.world.invalidate(2, true);
    }

    /** Zooms around a moment, which stays under the pointer. */
    zoom(factor, around = this.scroll + this.visibleSeconds / 2) {
        const x = this.timeToX(around);
        this.pps = clamp(this.pps * factor, 0.06, 5);
        this.setScroll(around - (x - this.x0 - 0.1) / this.pps);
        this.sync();
    }

    fit() {
        const length = Math.max(6, this.store.length);
        const target = { pps: clamp((this.span - 0.35) / length, 0.06, 1.6), scroll: 0 };
        gsap.to(this, { ...target, duration: 0.6, ease: 'power3.out', onUpdate: () => this.sync() });
    }

    /** Keeps the playhead on the deck during playback. */
    follow(time) {
        const x = this.timeToX(time);
        if (x > this.x1 - this.span * 0.12 || x < this.x0) {
            this.setScroll(time - this.visibleSeconds * 0.12);
        }
    }

    #clear() {
        this.#meshes.forEach((mesh) => { this.remove(mesh); mesh.dispose(); });
        this.#meshes.clear();
        this.#queue.clear();
        this.fresh = true;
    }

    /** Brings the meshes in line with the project. */
    sync() {
        const { clips } = this.store.project;
        const known = new Set(clips.map((clip) => clip.id));
        for (const [id, mesh] of this.#meshes) {
            if (!known.has(id) && !mesh.leaving) {
                mesh.leave(() => { this.remove(mesh); mesh.dispose(); });
                this.#meshes.delete(id);
            }
        }
        const shelves = this.#shelves(clips);
        clips.forEach((clip, i) => {
            let mesh = this.#meshes.get(clip.id);
            const lane = shelves.get(clip.id);
            const width = Math.max(0.1, clip.length * this.pps - 0.03);
            const x = this.timeToX(clip.start) + (clip.length * this.pps) / 2;
            if (!mesh) {
                mesh = new ClipMesh(clip, this);
                mesh.pose.x = x;
                mesh.pose.z = lane.z;
                this.#meshes.set(clip.id, mesh);
                this.add(mesh);
                !this.splitting && mesh.arrive(this.fresh ? 0.15 + i * 0.05 : 0);
            }
            mesh.goal = { x, z: lane.z };
            if (mesh.fit(clip, width, lane.depth)) {
                this.#queue.add(clip.id);
            }
        });
        this.fresh = false;
        this.world.invalidate(4, true);
    }

    /** Clips that overlap in time (a caption under a title) share the depth of their lane. */
    #shelves(clips) {
        const places = new Map();
        for (const row of ROWS) {
            const { z, depth } = LANES[row];
            const ends = [];
            const levels = clips.filter((clip) => clip.row === row).sort((a, b) => a.start - b.start).map((clip) => {
                if (clip.id === this.held) { return [clip, -1]; }
                let level = ends.findIndex((at) => at <= clip.start + 0.01);
                level < 0 && (level = ends.length);
                ends[level] = end(clip);
                return [clip, level];
            });
            const part = depth / Math.max(1, ends.length);
            for (const [clip, level] of levels) {
                places.set(clip.id, level < 0 ? LANES[row] : { z: z - depth / 2 + part * (level + 0.5), depth: ends.length > 1 ? part - 0.02 : depth });
            }
        }
        return places;
    }

    meshOf(id) {
        return this.#meshes.get(id);
    }

    get targets() {
        const list = [];
        this.#meshes.forEach((mesh) => list.push(mesh.body));
        return list;
    }

    /** The cut tool comes down, then the clip is in two pieces. */
    chop(x, row, cut) {
        const z = LANES[row].z;
        this.razor.visible = true;
        gsap.timeline({ onUpdate: () => this.world.invalidate(2, true) })
            .set(this.razorPose, { x, z })
            .to(this.razorPose, { y: 0.02, duration: 0.09, ease: 'power3.in' })
            .add(() => {
                this.splitting = true;
                const tail = cut();
                this.splitting = false;
                if (tail) {
                    this.nudge(tail.id, 0.12);
                }
            })
            .to(this.razorPose, { y: 0.55, duration: 0.35, ease: 'power2.out' });
    }

    /** A freshly cut piece jumps aside, then settles. */
    nudge(id, distance) {
        const mesh = this.#meshes.get(id);
        if (mesh) {
            gsap.fromTo(mesh.pose, { kick: distance, lift: 0.14 }, { kick: 0, lift: 0, duration: 0.7, ease: 'elastic.out(1, .5)' });
        }
    }

    update(delta, player) {
        const { world, store } = this;
        const k = 1 - Math.exp(-delta * 18);
        const poses = [];
        for (const mesh of this.children) {
            if (!(mesh instanceof ClipMesh) || !mesh.goal) {
                continue;
            }
            const { pose } = mesh;
            const held = this.held === mesh.clipId;
            const picked = store.selected === mesh.clipId;
            if (held) {
                pose.x += (mesh.goal.x - pose.x) * k * 1.6;
                pose.z += ((this.heldZ ?? mesh.goal.z) - pose.z) * k;
                pose.tilt += (clamp((mesh.goal.x - pose.x) * 0.5, -0.22, 0.22) - pose.tilt) * k;
            } else if (!mesh.leaving) {
                // Scrolling moves the whole deck at once; only real moves are smoothed.
                pose.x = mesh.settled ? mesh.goal.x : pose.x + (mesh.goal.x - pose.x) * k;
                mesh.settled = Math.abs(pose.x - mesh.goal.x) < 0.004;
                pose.z += (mesh.goal.z - pose.z) * k;
                pose.tilt += (0 - pose.tilt) * k;
            }
            const raise = held ? 0.42 : picked ? 0.07 : this.hover === mesh.clipId ? 0.035 : 0;
            mesh.leaving || (pose.up = (pose.up ?? 0) + (raise - (pose.up ?? 0)) * k);
            mesh.position.set(pose.x + (pose.kick ?? 0), TOP + CLIP_HEIGHT / 2 + 0.015 + (pose.up ?? 0) + pose.lift + (1 - pose.drop) * 1.8, pose.z);
            mesh.rotation.z = -pose.tilt;
            poses.push(mesh.position.x.toFixed(3), mesh.position.y.toFixed(3), mesh.position.z.toFixed(3));
        }
        const signature = poses.join();
        if (signature !== this.#poses) {
            this.#poses = signature;
            world.invalidate(2, true);
        }

        const selected = store.selected && this.#meshes.get(store.selected);
        this.frame.visible = Boolean(selected) && this.tool === 'select';
        if (selected) {
            const w = selected.width;
            this.frame.position.copy(selected.position);
            this.frame.rotation.z = selected.rotation.z;
            if (this.haloSize !== `${w}/${selected.depth}`) {
                this.haloSize = `${w}/${selected.depth}`;
                this.halo.resize(w + 0.1, 0.05, selected.depth + 0.1);
                this.grips.forEach((grip) => grip.resize(0.1, 0.26, selected.depth * 0.62));
            }
            this.halo.position.y = -CLIP_HEIGHT / 2 - 0.005;
            this.grips[0].position.set(-w / 2, 0.03, 0);
            this.grips[1].position.set(w / 2, 0.03, 0);
        }

        const x = this.timeToX(player.time);
        this.head.position.x = clamp(x, this.x0, this.x1);
        this.head.visible = x > this.x0 - 0.05 && x < this.x1 + 0.05;
        this.wave.uHead.value = x;
        this.wave.uLevel.value = player.level;

        const razor = this.tool === 'cut' && (this.razor.pointer || this.razorPose.y < 0.5);
        if (this.razor.visible !== razor) {
            this.razor.visible = razor;
            world.invalidate(2, true);
        }
        this.razor.position.set(this.razorPose.x, TOP + this.razorPose.y, this.razorPose.z);

        this.base.material.color.copy(world.room.deck);
        this.laneMaterial.color.copy(world.room.lane);
        this.#printRuler();
        for (const id of this.#queue) {
            this.#queue.delete(id);
            const clip = store.project.clips.find((c) => c.id === id);
            const mesh = this.#meshes.get(id);
            clip && mesh && mesh.print(clip);
            world.invalidate(2);
            break; // One label per frame keeps zooming smooth.
        }
    }

    #printRuler() {
        const key = `${this.scroll.toFixed(3)}/${this.pps.toFixed(4)}/${this.dark}/${this.span}`;
        if (key === this.#rulerKey) {
            return;
        }
        this.#rulerKey = key;
        const { canvas, c, texture } = this.ruler;
        const { width: w, height: h } = canvas;
        const px = w / this.span;
        const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * this.pps > 0.72) ?? 600;
        c.clearRect(0, 0, w, h);
        c.fillStyle = this.dark ? '#b9adf0' : '#4a3a86';
        c.font = '600 30px Figtree';
        c.textBaseline = 'middle';
        const minor = step / 5;
        for (let i = Math.max(0, Math.floor(this.scroll / minor)); i * minor < this.scroll + this.span / this.pps; i++) {
            const t = i * minor;
            const x = (this.timeToX(t) - this.x0) * px;
            const major = i % 5 === 0;
            c.fillRect(x - 1.5, h - (major ? 26 : 14), 3, major ? 26 : 14);
            if (major) {
                const label = step < 1 ? `${t.toFixed(1)}s` : t < 60 ? `${t}s` : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
                c.fillText(label, x + 9, h - 46);
            }
        }
        texture.needsUpdate = true;
        this.world.invalidate(1);
    }
}

export { LANES, TOP };
