import { AdditiveBlending, CylinderGeometry, Group, LinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, ShaderMaterial } from 'three';
import gsap from 'gsap';
import { paper, SoftBox, upright } from './shapes.js';

const SIZES = { '16:9': [6.8, 3.825], '9:16': [2.5, 4.44], '1:1': [4.1, 4.1], '4:5': [3.5, 4.375] };
const PIXELS = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [12, 12], '4:5': [10.4, 13] };
const BEZEL = 0.13;

/** The preview monitor. Its screen is the live output of the compositor, and it reshapes to the project's format. */
export class Monitor extends Group {
    size = { w: SIZES['16:9'][0], h: SIZES['16:9'][1], tilt: 0.06 };
    ratio = '16:9';

    constructor(quality) {
        super();
        this.unit = quality.screen;
        const shell = new MeshStandardMaterial({ color: '#17102b', roughness: 0.42, metalness: 0.35 });
        const metal = new MeshStandardMaterial({ color: '#cfc8f5', roughness: 0.28, metalness: 0.85 });
        this.head = new Group();
        this.body = new SoftBox(1, 1, 0.22, 0.1, shell, 4);
        const [pw, ph] = this.#pixels('16:9');
        this.screen = paper(pw, ph, 4);
        // The picture is already sRGB, so it goes to the screen untouched. Without colour conversion
        // or mipmaps, the browser can copy each frame on the GPU instead of reading it back.
        Object.assign(this.screen.texture, { colorSpace: NoColorSpace, generateMipmaps: false, minFilter: LinearFilter });
        this.panel = new Mesh(upright, new ShaderMaterial({
            uniforms: { picture: { value: this.screen.texture } },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
            fragmentShader: 'uniform sampler2D picture; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(picture, vUv).rgb, 1.); }',
        }));
        this.panel.position.z = 0.112;
        this.panel.name = 'screen';
        // Black glass that only adds reflections on top of the picture.
        this.glass = new Mesh(upright, new MeshStandardMaterial({ color: '#000000', roughness: 0.12, metalness: 0, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 0.55 }));
        this.glass.position.z = 0.116;
        this.head.add(this.body, this.panel, this.glass);

        this.neck = new Mesh(new CylinderGeometry(0.17, 0.2, 1.5, 28), metal);
        this.neck.position.set(0, 0.8, -0.25);
        const foot = new Mesh(new CylinderGeometry(1.05, 1.12, 0.09, 56), metal);
        foot.position.set(0, 0.045, -0.25);
        this.neck.castShadow = foot.castShadow = foot.receiveShadow = true;
        this.add(this.head, this.neck, foot);
        this.apply();
    }

    #pixels(ratio) {
        return PIXELS[ratio].map((n) => Math.round((n * this.unit) / 2) * 2);
    }

    apply() {
        const { w, h, tilt } = this.size;
        this.body.resize(w + BEZEL * 2, h + BEZEL * 2, 0.22);
        this.panel.scale.set(w, h, 1);
        this.glass.scale.set(w, h, 1);
        this.head.position.y = 0.62 + h / 2;
        this.head.rotation.x = -tilt;
    }

    /** Changes the frame format. The picture is swapped at once; the body follows with a spring. */
    reshape(ratio, onUpdate, duration = 0.9) {
        if (ratio === this.ratio) {
            return;
        }
        this.ratio = ratio;
        const [pw, ph] = this.#pixels(ratio);
        this.screen.canvas.width = pw;
        this.screen.canvas.height = ph;
        this.screen.texture.dispose();
        this.screen.texture.needsUpdate = true;
        const [w, h] = SIZES[ratio];
        gsap.to(this.size, { w, h, duration, ease: 'back.out(1.5)', overwrite: 'auto', onUpdate: () => { this.apply(); onUpdate(); } });
    }

    lean(tilt, onUpdate) {
        gsap.to(this.size, { tilt, duration: 1.2, ease: 'power2.inOut', onUpdate: () => { this.apply(); onUpdate(); } });
    }
}
