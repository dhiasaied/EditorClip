import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import gsap from 'gsap';
import { flat, paper, SoftBox } from './shapes.js';

const WIDTH = 8.4;
const DEPTH = 1.9;
const axis = new Vector3();
const turn = new Quaternion();

/** The control surface: three grading trackballs, a play key and a jog wheel. */
export class Console extends Group {
    /** What the pointer can grab, by name. */
    parts = {};

    constructor() {
        super();
        const shell = new MeshStandardMaterial({ color: '#f3f0ff', roughness: 0.4, metalness: 0.05 });
        const dark = new MeshStandardMaterial({ color: '#1c1233', roughness: 0.35, metalness: 0.25 });
        const steel = new MeshStandardMaterial({ color: '#d9d4f2', roughness: 0.24, metalness: 0.9 });
        this.shell = shell;
        const base = new SoftBox(WIDTH, 0.3, DEPTH, 0.13, shell, 4);
        base.position.y = 0.15;
        this.add(base);

        [['light', '#ffb627', -3.1], ['colour', '#ff6b57', -1.75], ['warmth', '#55b8ff', -0.4]].forEach(([name, tone, x]) => {
            const ring = new Mesh(new TorusGeometry(0.47, 0.07, 14, 56).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: tone, roughness: 0.35 }));
            const cup = new Mesh(new CylinderGeometry(0.46, 0.46, 0.05, 48), dark);
            const ball = new Mesh(new SphereGeometry(0.36, 40, 28), new MeshStandardMaterial({ map: speckle(tone), roughness: 0.16, metalness: 0.05 }));
            ring.position.set(x, 0.31, -0.12);
            cup.position.set(x, 0.3, -0.12);
            ball.position.set(x, 0.42, -0.12);
            ball.castShadow = ring.castShadow = true;
            ball.userData.part = ring.userData.part = name;
            this.parts[name] = ball;
            this.add(ring, cup, ball);
        });

        this.key = new Group();
        const cap = new Mesh(new CylinderGeometry(0.4, 0.44, 0.2, 48), new MeshStandardMaterial({ color: '#6554e5', roughness: 0.32 }));
        cap.castShadow = true;
        cap.userData.part = 'play';
        this.icon = paper(128, 128);
        const print = new Mesh(flat, new MeshBasicMaterial({ map: this.icon.texture, transparent: true, toneMapped: false }));
        print.scale.setScalar(0.42);
        print.position.y = 0.102;
        this.key.add(cap, print);
        this.key.position.set(1.05, 0.38, -0.12);
        this.add(this.key);
        this.setPlaying(false);

        this.jog = new Group();
        const wheel = new Mesh(new CylinderGeometry(0.68, 0.72, 0.24, 72), dark);
        const face = new Mesh(new CylinderGeometry(0.6, 0.6, 0.02, 64), steel);
        face.position.y = 0.125;
        const dimple = new Mesh(new SphereGeometry(0.14, 24, 12).scale(1, 0.18, 1), dark);
        dimple.position.set(0, 0.137, 0.38);
        for (let i = 0; i < 40; i++) {
            const notch = new Mesh(notchShape, steel);
            const a = (i / 40) * Math.PI * 2;
            notch.position.set(Math.cos(a) * 0.705, 0, Math.sin(a) * 0.705);
            notch.rotation.y = -a;
            this.jog.add(notch);
        }
        wheel.castShadow = true;
        [wheel, face, dimple].forEach((mesh) => { mesh.userData.part = 'jog'; });
        this.jog.add(wheel, face, dimple);
        this.jog.position.set(2.85, 0.42, -0.02);
        this.add(this.jog);

        this.labels = paper(1680, 120);
        const plate = new Mesh(flat, new MeshBasicMaterial({ map: this.labels.texture, transparent: true, toneMapped: false }));
        plate.scale.set(WIDTH, 1, 0.6);
        plate.position.set(0, 0.304, 0.64);
        this.add(plate);
        this.setDark(false);
    }

    setDark(dark) {
        const { c, texture, canvas } = this.labels;
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.fillStyle = dark ? '#cfc4ff' : '#2a1346';
        c.font = '600 38px Figtree';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        [['Light', -3.1], ['Colour', -1.75], ['Warmth', -0.4], ['Play', 1.05], ['Jog', 2.85]].forEach(([label, x]) => c.fillText(label, (x / WIDTH + 0.5) * 1680, x > 2 ? 92 : 50));
        texture.needsUpdate = true;
    }

    setPlaying(playing) {
        const { c, texture } = this.icon;
        c.clearRect(0, 0, 128, 128);
        c.fillStyle = '#fff';
        c.beginPath();
        if (playing) {
            c.roundRect(34, 26, 22, 76, 7);
            c.roundRect(72, 26, 22, 76, 7);
        } else {
            c.moveTo(40, 24);
            c.lineTo(104, 64);
            c.lineTo(40, 104);
            c.closePath();
        }
        c.fill();
        texture.needsUpdate = true;
    }

    press(onUpdate) {
        gsap.timeline({ onUpdate }).to(this.key.position, { y: 0.31, duration: 0.07 }).to(this.key.position, { y: 0.38, duration: 0.3, ease: 'back.out(3)' });
    }

    /** Rolls a trackball under the pointer. */
    roll(name, dx, dz) {
        axis.set(dz, 0, -dx).normalize();
        turn.setFromAxisAngle(axis, Math.hypot(dx, dz) / 0.36);
        this.parts[name].quaternion.premultiply(turn);
    }
}

const notchShape = new CylinderGeometry(0.018, 0.018, 0.23, 6);

function speckle(tone) {
    const { c, canvas, texture } = paper(256, 128);
    c.fillStyle = '#fbf9ff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = tone;
    for (let i = 0; i < 26; i++) {
        c.beginPath();
        c.arc((i * 97) % 256, 14 + ((i * 53) % 100), 4 + (i % 3) * 2.2, 0, 7);
        c.fill();
    }
    texture.needsUpdate = true;
    return texture;
}
