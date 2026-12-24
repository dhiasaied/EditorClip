import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { clamp, end, find, isAudioRow, place, split, trim } from '../core/project.js';
import { LANES, TOP } from './Deck.js';

const SNAP = 9;
const up = new Vector3(0, 1, 0);

/** Rows a clip may be moved to. */
function rowsFor(clip) {
    if (isAudioRow(clip.row)) {
        return ['music', 'voice'];
    }
    return clip.row === 'text' || clip.source.startsWith('sticker:') ? [clip.row] : ['overlay', 'video'];
}

/** Turns pointer events on the canvas into edits: picking up, trimming, cutting, scrubbing, rolling and placing. */
export class Hands {
    #ray = new Raycaster();
    #ndc = new Vector2();
    #plane = new Plane(up, 0);
    #touches = new Map();
    #gesture = null;

    constructor(studio) {
        this.studio = studio;
        this.canvas = studio.world.renderer.domElement;
        const on = (name, handler, options) => this.canvas.addEventListener(name, handler, options);
        on('pointerdown', (e) => this.#down(e));
        on('pointermove', (e) => this.#move(e));
        on('pointerup', (e) => this.#up(e));
        on('pointercancel', (e) => this.#up(e, true));
        on('pointerleave', () => this.#hover(null));
        on('wheel', (e) => this.#wheel(e), { passive: false });
        on('contextmenu', (e) => this.studio.editing && e.preventDefault());
    }

    #aim(e) {
        const { width, height } = this.studio.world;
        const box = this.canvas.getBoundingClientRect();
        this.#ndc.set(((e.clientX - box.left) / width) * 2 - 1, -((e.clientY - box.top) / height) * 2 + 1);
        this.#ray.setFromCamera(this.#ndc, this.studio.world.camera);
    }

    /** The point under the pointer at a given height, in deck space. */
    #onDeck(height = TOP + 0.1) {
        const { deck } = this.studio;
        this.#plane.set(up, -height);
        const hit = this.#ray.ray.intersectPlane(this.#plane, new Vector3());
        return hit?.sub(deck.position) ?? null;
    }

    #find(e) {
        this.#aim(e);
        const { deck, monitor, consolePanel, clapper } = this.studio;
        const inside = (hit) => hit.point.x > deck.x0 - 0.02 && hit.point.x < deck.x1 + 0.02;
        const objects = [...(deck.frame.visible ? deck.grips : []), ...deck.targets, deck.base, monitor.panel, consolePanel, clapper];
        for (const hit of this.#ray.intersectObjects(objects, true)) {
            const data = hit.object.userData;
            if (data.trim) {
                if (inside(hit)) { return { kind: 'trim', side: data.trim, id: this.studio.store.selected }; }
            } else if (data.clip) {
                if (inside(hit)) { return this.#clipHit(data.clip, hit, e); }
            } else if (hit.object === deck.base) {
                const local = hit.point.sub(deck.position);
                if (local.x < deck.x0 - 0.02 || local.y < TOP - 0.05) {
                    return { kind: 'deck' };
                }
                return { kind: deck.onRuler(local.z) ? 'ruler' : 'lane', local, time: deck.xToTime(local.x) };
            } else if (hit.object === monitor.panel) {
                return { kind: 'screen', u: hit.uv.x, v: 1 - hit.uv.y };
            } else if (data.part) {
                return { kind: 'part', part: data.part };
            }
        }
        return null;
    }

    /** Near the ends of the selected clip, a press trims even if it misses the thin grip. */
    #clipHit(id, hit, e) {
        const { deck, store } = this.studio;
        if (id === store.selected && deck.tool === 'select') {
            const mesh = deck.meshOf(id);
            const reach = Math.min(mesh.width * 0.25, this.#units(e.pointerType === 'touch' ? 20 : 8));
            const from = hit.point.x - (mesh.position.x - mesh.width / 2);
            if (from < reach) { return { kind: 'trim', side: 'start', id }; }
            if (mesh.width - from < reach) { return { kind: 'trim', side: 'end', id }; }
        }
        return { kind: 'clip', id, time: deck.xToTime(hit.point.x) };
    }

    /** Length of a number of pixels on the deck. */
    #units(pixels) {
        const { world } = this.studio;
        const a = world.project(new Vector3(0, TOP, 1.5));
        const b = world.project(new Vector3(1, TOP, 1.5));
        return pixels / Math.max(1, a.distanceTo(b));
    }

    #down(e) {
        if (e.button > 0 || !this.studio.interactive) {
            return;
        }
        this.#touches.set(e.pointerId, e);
        if (this.#touches.size === 2) {
            this.#gesture?.cancel?.();
            this.#gesture = this.#pinch();
            return;
        }
        const hit = this.#find(e);
        if (!hit) {
            this.studio.editing && this.studio.store.select(null);
            return;
        }
        this.#gesture = this.#start(hit, e);
        if (this.#gesture) {
            try { this.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
            this.canvas.style.cursor = this.#gesture.cursor ?? '';
        }
    }

    #start(hit, e) {
        const { studio } = this;
        const { deck, player, store } = studio;
        switch (hit.kind) {
            case 'trim': return this.#trim(hit);
            case 'clip':
                if (deck.tool === 'cut') {
                    this.#cut(hit.id, hit.time);
                    return null;
                }
                return this.#carry(hit, e);
            case 'ruler': return this.#scrub(hit.time);
            case 'lane':
                if (deck.tool === 'cut') { return null; }
                return e.pointerType === 'touch' && studio.editing ? this.#pan(e, hit.time) : this.#scrub(hit.time, true);
            case 'screen': return this.#onScreen(hit);
            case 'part': return this.#operate(hit.part, e);
            default:
                studio.editing && store.select(null);
                return null;
        }
    }

    #cut(id, time) {
        const { deck, store } = this.studio;
        const clip = find(store.project, id);
        if (time - clip.start < 0.2 || end(clip) - time < 0.2) {
            this.studio.say('Too close to the edge to cut here.');
            return;
        }
        deck.chop(deck.timeToX(time), clip.row, () => store.edit((project) => split(project, find(project, id), time)));
        this.studio.sound('shutter');
    }

    #carry(hit, e) {
        const { deck, player, store } = this.studio;
        const { clientX, clientY } = e;
        const clip = structuredClone(find(store.project, hit.id));
        const rows = rowsFor(clip);
        const grab = hit.time - clip.start;
        store.select(clip.id);
        let gesture = null;
        let last = null;
        return {
            cursor: 'grabbing',
            move: (event) => {
                if (!gesture && Math.hypot(event.clientX - clientX, event.clientY - clientY) < 5) {
                    return;
                }
                gesture ??= store.gesture();
                const at = this.#onDeck(TOP + 0.4);
                if (!at) { return; }
                const wanted = deck.rowAt(at.z);
                const row = rows.includes(wanted) ? wanted : clip.row;
                last = { row, start: this.#snap(Math.max(0, deck.xToTime(at.x) - grab), clip) };
                deck.held = clip.id;
                deck.heldZ = clamp(at.z, LANES.text.z, LANES.voice.z);
                gesture.update((project) => Object.assign(find(project, clip.id), last));
            },
            end: () => {
                deck.held = null;
                if (gesture) {
                    gesture.update((project) => {
                        const moved = find(project, clip.id);
                        moved.row = last.row;
                        place(project, moved, last.start);
                    });
                    gesture.commit();
                    this.studio.sound('pop');
                } else if (this.studio.editing && (player.time < clip.start || player.time >= clip.start + clip.length)) {
                    player.seek(clip.start + Math.min(0.6, clip.length / 2));
                }
            },
            cancel: () => { deck.held = null; gesture?.cancel(); },
        };
    }

    /** Pulls a time towards nearby edges and the playhead. */
    #snap(start, clip) {
        const { deck, player, store } = this.studio;
        const reach = this.#units(SNAP) / deck.pps;
        const points = [0, player.time, ...store.project.clips.filter((c) => c.id !== clip.id).flatMap((c) => [c.start, end(c)])];
        let best = start;
        let gap = reach;
        for (const point of points) {
            for (const candidate of [point, point - clip.length]) {
                if (candidate >= 0 && Math.abs(candidate - start) < gap) {
                    gap = Math.abs(candidate - start);
                    best = candidate;
                }
            }
        }
        return best;
    }

    #trim({ id, side }) {
        const { deck, library, player, store } = this.studio;
        const gesture = store.gesture();
        const available = library.source(find(store.project, id).source).duration;
        let moved = false;
        return {
            cursor: 'ew-resize',
            move: () => {
                const at = this.#onDeck();
                if (!at) { return; }
                moved = true;
                const time = this.#snap(deck.xToTime(at.x), { id, length: 0 });
                gesture.update((project) => trim(project, find(project, id), side, time, available));
                const clip = find(store.project, id);
                player.playing || player.seek(side === 'start' ? clip.start : end(clip) - 0.04);
            },
            end: () => (moved ? gesture.commit() : gesture.cancel()),
            cancel: () => gesture.cancel(),
        };
    }

    #scrub(time, deselect = false) {
        const { deck, player, store } = this.studio;
        deselect && this.studio.editing && store.select(null);
        const resume = player.playing;
        resume && player.pause();
        player.seek(time);
        return {
            cursor: 'ew-resize',
            move: () => { const at = this.#onDeck(); at && player.seek(deck.xToTime(at.x)); },
            end: () => resume && player.play(),
        };
    }

    #pan(e, time) {
        const { deck, player, store } = this.studio;
        const from = deck.scroll;
        const x = this.#onDeck()?.x ?? 0;
        let moved = false;
        return {
            move: (event) => {
                if (moved || Math.abs(event.clientX - e.clientX) > 6) {
                    moved = true;
                    const at = this.#onDeck();
                    at && (deck.setScroll(from - (at.x - x) / deck.pps), deck.sync());
                }
            },
            end: () => { if (!moved) { store.select(null); player.seek(time); } },
        };
    }

    #pinch() {
        const { deck } = this.studio;
        const spread = () => { const [a, b] = [...this.#touches.values()]; return Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)); };
        let last = spread();
        return { move: () => { const now = spread(); deck.zoom(now / last); last = now; }, end: () => {} };
    }

    /** Drags a title or an overlay on the monitor itself. */
    #onScreen({ u, v }) {
        const { compositor, monitor, player, store } = this.studio;
        const id = compositor.hit(u, v);
        const clip = id && find(store.project, id);
        if (!clip) {
            this.studio.editing && store.select(null);
            return { end: () => player.toggle() };
        }
        store.select(id);
        const gesture = store.gesture();
        const { x, y } = clip.frame;
        let moved = false;
        return {
            cursor: 'move',
            move: () => {
                const hit = this.#ray.intersectObject(monitor.panel)[0];
                if (!hit) { return; }
                moved = true;
                const near = (n) => (Math.abs(n) < 0.018 ? 0 : clamp(n, -0.7, 0.7));
                gesture.update((project) => Object.assign(find(project, id).frame, { x: near(x + hit.uv.x - u), y: near(y + 1 - hit.uv.y - v) }));
            },
            end: () => (moved ? gesture.commit() : gesture.cancel()),
            cancel: () => gesture.cancel(),
        };
    }

    #operate(part, e) {
        const { studio } = this;
        const { clapper, consolePanel, player, world } = studio;
        if (part === 'play') {
            consolePanel.press(() => world.invalidate(2, true));
            player.toggle();
            return null;
        }
        if (part === 'clapper') {
            player.unlock();
            clapper.clap(() => { studio.sound('clap'); player.seek(0); player.play(); }, () => world.invalidate(2, true));
            return null;
        }
        let last = this.#onDeck(0.45);
        if (part === 'jog') {
            const centre = consolePanel.jog.getWorldPosition(new Vector3()).sub(studio.deck.position);
            const angle = (p) => Math.atan2(p.z - centre.z, p.x - centre.x);
            const resume = player.playing;
            resume && player.pause();
            return {
                cursor: 'grabbing',
                move: () => {
                    const at = this.#onDeck(0.45);
                    if (!at || !last) { return; }
                    const delta = Math.atan2(Math.sin(angle(at) - angle(last)), Math.cos(angle(at) - angle(last)));
                    last = at;
                    consolePanel.jog.rotation.y -= delta;
                    player.seek(player.time + delta * 0.6);
                    world.invalidate(2, true);
                },
                end: () => resume && player.play(),
            };
        }
        const target = studio.gradeTarget();
        if (!target) {
            studio.say('Put the playhead over a video clip to grade it.');
            return null;
        }
        return {
            cursor: 'grabbing',
            move: () => {
                const at = this.#onDeck(0.45);
                if (!at || !last) { return; }
                const [dx, dz] = [at.x - last.x, at.z - last.z];
                last = at;
                consolePanel.roll(part, dx, dz);
                studio.store.edit((project) => {
                    const { adjust } = find(project, target.id);
                    adjust[part] = clamp(adjust[part] + (dx - dz) * 0.55, -1, 1);
                }, `roll-${part}`);
                world.invalidate(2);
            },
            end: () => {},
        };
    }

    #move(e) {
        if (this.#touches.has(e.pointerId)) {
            this.#touches.set(e.pointerId, e);
        }
        if (this.#gesture) {
            this.#aim(e);
            this.#gesture.move?.(e);
            this.studio.world.invalidate(3);
        } else if (e.pointerType !== 'touch' && this.studio.interactive) {
            this.#hover(this.#find(e));
        }
    }

    #up(e, cancelled = false) {
        this.#touches.delete(e.pointerId);
        const gesture = this.#gesture;
        this.#gesture = null;
        this.canvas.style.cursor = '';
        if (gesture) {
            cancelled ? (gesture.cancel ?? gesture.end)?.() : gesture.end?.();
        }
    }

    #hover(hit) {
        const { deck, world } = this.studio;
        const id = hit?.kind === 'clip' ? hit.id : null;
        if (id !== deck.hover) {
            deck.hover = id;
            world.invalidate(2);
        }
        const cutting = deck.tool === 'cut' && hit?.kind === 'clip';
        if (cutting) {
            const clip = find(this.studio.store.project, id);
            deck.razorPose.x = deck.timeToX(hit.time);
            deck.razorPose.z = LANES[clip.row].z;
        }
        if (cutting || deck.razor.pointer !== cutting) {
            deck.razor.pointer = cutting;
            world.invalidate(2, true);
        }
        const cursors = { trim: 'ew-resize', clip: deck.tool === 'cut' ? 'crosshair' : 'grab', ruler: 'pointer', lane: 'default', screen: 'pointer', part: 'pointer' };
        this.canvas.style.cursor = cursors[hit?.kind] ?? '';
    }

    #wheel(e) {
        if (!this.studio.editing) {
            return;
        }
        e.preventDefault();
        const { deck } = this.studio;
        if (e.ctrlKey || e.metaKey) {
            this.#aim(e);
            const at = this.#onDeck();
            deck.zoom(Math.exp(-e.deltaY * 0.004), at ? deck.xToTime(clamp(at.x, deck.x0, deck.x1)) : undefined);
        } else {
            deck.setScroll(deck.scroll + ((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.006) / deck.pps);
            deck.sync();
        }
    }
}
