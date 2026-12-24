import { BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import gsap from 'gsap';
import { flat, paper, SoftBox } from './shapes.js';
import { COLORS } from './palette.js';
import { isAudioRow } from '../core/project.js';
import { PEAKS_PER_SECOND } from '../engine/library.js';

export const CLIP_HEIGHT = 0.17;
const BAR = 0.075;
const MAX_BARS = 320;
const bar = new BoxGeometry(BAR * 0.62, 1, 1).translate(0, 0.5, 0);
const matrix = new Matrix4();

/** One clip as an object: a coloured block with its film strip printed on top, or with its sound standing on it. */
export class ClipMesh extends Group {
    pose = { x: 0, z: 0, lift: 0, kick: 0, drop: 1, tilt: 0 };
    width = 0;
    #print = '';
    #bars = null;

    constructor(clip, deck) {
        super();
        this.clipId = clip.id;
        this.deck = deck;
        this.audio = isAudioRow(clip.row);
        const planes = deck.planes;
        const color = new Color(COLORS[clip.row]);
        this.material = new MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.02, clippingPlanes: planes, clipShadows: true });
        this.body = new SoftBox(1, CLIP_HEIGHT, 0.5, 0.055, this.material, 3);
        this.body.userData.clip = clip.id;
        this.sheet = paper(64, 96);
        this.top = new Mesh(flat, new MeshStandardMaterial({ map: this.sheet.texture, transparent: true, roughness: 0.42, clippingPlanes: planes }));
        this.top.position.y = CLIP_HEIGHT / 2 + 0.003;
        this.top.receiveShadow = true;
        this.add(this.body, this.top);
    }

    /** Matches the mesh to the clip. Returns true when the printed top needs to be redrawn. */
    fit(clip, width, depth) {
        if (width !== this.width || depth !== this.depth) {
            this.width = width;
            this.depth = depth;
            this.body.resize(Math.max(0.12, width), CLIP_HEIGHT, depth);
            this.top.scale.set(Math.max(0.05, width - 0.07), 1, depth - 0.07);
        }
        const print = JSON.stringify([clip.source, clip.name, Math.round(width * 25), clip.offset, clip.speed, clip.look, clip.text, clip.adjust, clip.volume, clip.join, clip.fadeIn, clip.fadeOut, this.deck.mediaVersion]);
        if (print !== this.#print) {
            this.#print = print;
            return true;
        }
        return false;
    }

    print(clip) {
        const { library } = this.deck;
        const source = library.source(clip.source);
        const h = 128;
        const w = Math.round(Math.min(2048, Math.max(24, (this.width - 0.07) * (h / (this.depth - 0.07)))));
        const { canvas, c, texture } = this.sheet;
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            texture.dispose();
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, w, h);
        c.beginPath();
        c.roundRect(0, 0, w, h, 9);
        c.save();
        c.clip();
        const label = clip.row === 'text' ? clip.text.content.split('\n')[0] : clip.name || source.name;
        if (this.audio) {
            c.fillStyle = 'rgba(12, 6, 30, .82)';
            c.font = '600 40px Figtree';
            c.textBaseline = 'middle';
            c.fillText(label, 16, h - 26, Math.max(10, w - 24));
        } else if (clip.row === 'text') {
            c.fillStyle = '#2a1346';
            c.font = `700 ${this.depth < 0.3 ? 92 : 62}px "Familjen Grotesk"`;
            c.textBaseline = 'middle';
            c.fillText(label, 20, h / 2 + 4, Math.max(10, w - 32));
        } else {
            this.#strip(c, w, h, clip, source);
            c.font = '600 24px Figtree';
            c.textBaseline = 'middle';
            const tag = Math.min(w - 12, c.measureText(label).width + 22);
            if (tag > 40) {
                c.fillStyle = 'rgba(16, 7, 31, .78)';
                c.beginPath();
                c.roundRect(7, h - 41, tag, 34, 7);
                c.fill();
                c.fillStyle = '#fff';
                c.save();
                c.clip();
                c.fillText(label, 18, h - 23);
                c.restore();
            }
            if (clip.join) {
                c.fillStyle = '#ffb627';
                c.beginPath();
                c.moveTo(0, h * 0.2);
                c.lineTo(30, h / 2);
                c.lineTo(0, h * 0.8);
                c.fill();
            }
        }
        c.restore();
        texture.needsUpdate = true;
        this.audio && this.#wave(clip);
    }

    #strip(c, w, h, clip, source) {
        const step = Math.round(h * (source.item ? Math.min(1.8, source.item.width / source.item.height) : 16 / 9));
        const secondsPerPixel = (clip.length * clip.speed) / w;
        for (let x = 0; x < w; x += step) {
            c.save();
            c.translate(x, 0);
            c.beginPath();
            c.rect(0, 0, step - 2, h);
            c.clip();
            const poster = source.item?.poster;
            if (poster?.length) {
                const at = (clip.offset + x * secondsPerPixel) / source.duration;
                c.drawImage(poster[Math.min(poster.length - 1, Math.floor(at * poster.length))], 0, 0, step, h);
            } else {
                source.kind === 'sticker' && (c.fillStyle = '#1d3a63', c.fillRect(0, 0, step, h));
                this.deck.compositor.paint(c, step, h, source, clip.offset + (x + step / 2) * secondsPerPixel + (source.kind === 'sticker' ? 1 : 0));
            }
            c.restore();
        }
    }

    async #wave(clip) {
        const peaks = await this.deck.library.peaks(clip.source);
        if (!peaks || !this.parent) {
            return;
        }
        const count = Math.min(MAX_BARS, Math.max(1, Math.floor((this.width - 0.16) / BAR)));
        if (!this.#bars) {
            const tone = new Color(COLORS[clip.row]).lerp(new Color('#ffffff'), 0.35);
            const material = new MeshStandardMaterial({ color: tone, roughness: 0.4, clippingPlanes: this.deck.planes, clipShadows: true });
            const { wave } = this.deck;
            material.onBeforeCompile = (shader) => {
                Object.assign(shader.uniforms, wave);
                shader.vertexShader = `uniform float uHead; uniform float uLevel; uniform float uGain;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
                    #include <begin_vertex>
                    float barX = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).x;
                    float near = exp(-pow((barX - uHead) * 1.7, 2.));
                    transformed.y *= uGain * (1. + near * uLevel * 1.6);`);
            };
            this.#bars = new InstancedMesh(bar, material, MAX_BARS);
            this.#bars.instanceMatrix.setUsage(DynamicDrawUsage);
            this.#bars.frustumCulled = false;
            this.#bars.castShadow = true;
            this.#bars.userData.clip = clip.id;
            this.add(this.#bars);
        }
        const loops = clip.source.startsWith('music:');
        const span = (clip.length * clip.speed) / count;
        const left = -this.width / 2 + 0.08 + BAR / 2;
        for (let i = 0; i < count; i++) {
            let at = Math.floor((clip.offset + i * span) * PEAKS_PER_SECOND);
            loops && (at %= peaks.length);
            const local = ((i + 0.5) / count) * clip.length;
            const fade = Math.min(1, clip.fadeIn ? local / clip.fadeIn : 1, clip.fadeOut ? (clip.length - local) / clip.fadeOut : 1);
            const height = 0.02 + (peaks[at] ?? 0) * 0.24 * clip.volume * fade;
            matrix.makeScale(1, height, this.depth * 0.42).setPosition(left + i * BAR, CLIP_HEIGHT / 2, -this.depth * 0.16);
            this.#bars.setMatrixAt(i, matrix);
        }
        this.#bars.count = count;
        this.#bars.instanceMatrix.needsUpdate = true;
        this.deck.world.invalidate(2, true);
    }

    /** Falls onto the deck. */
    arrive(delay = 0) {
        this.pose.drop = 0;
        gsap.to(this.pose, { drop: 1, duration: 0.55, delay, ease: 'bounce.out' });
    }

    leave(done) {
        this.leaving = true;
        gsap.to(this.pose, { lift: 1.2, tilt: 0.5, duration: 0.28, ease: 'power2.in', onComplete: done });
        gsap.to(this.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.28, ease: 'power2.in' });
    }

    dispose() {
        this.body.geometry.dispose();
        this.material.dispose();
        this.top.material.dispose();
        this.sheet.texture.dispose();
        this.#bars?.material.dispose();
        this.#bars?.dispose();
    }
}
