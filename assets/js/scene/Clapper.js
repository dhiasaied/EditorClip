import { CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import gsap from 'gsap';
import { paper, SoftBox, upright } from './shapes.js';

const W = 2.1;
const H = 1.5;

/** A clapperboard that carries the name of the project. Click it and it claps. */
export class Clapper extends Group {
    constructor() {
        super();
        const black = new MeshStandardMaterial({ color: '#1b1230', roughness: 0.5 });
        this.board = new Group();
        const slate = new SoftBox(W, H, 0.09, 0.04, black, 3);
        slate.position.y = H / 2;
        this.print = paper(1024, 720);
        const face = new Mesh(upright, new MeshStandardMaterial({ map: this.print.texture, roughness: 0.6 }));
        face.scale.set(W - 0.08, H - 0.08, 1);
        face.position.set(0, H / 2, 0.047);
        const stripes = new MeshStandardMaterial({ map: stripe(), roughness: 0.45 });
        const stick = () => {
            const group = new Group();
            const bar = new SoftBox(W, 0.24, 0.1, 0.03, black, 2);
            const front = new Mesh(upright, stripes);
            front.scale.set(W - 0.03, 0.21, 1);
            front.position.z = 0.052;
            group.add(bar, front);
            return group;
        };
        const lower = stick();
        lower.position.y = H + 0.12;
        this.hinge = new Group();
        this.hinge.position.set(-W / 2 + 0.1, H + 0.25, 0);
        const upper = stick();
        upper.position.set(W / 2 - 0.1, 0.12, 0);
        this.hinge.add(upper);
        this.hinge.rotation.z = 0.42;
        const pin = new Mesh(new CylinderGeometry(0.07, 0.07, 0.14, 20).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#d9d4f2', metalness: 0.9, roughness: 0.25 }));
        pin.position.set(-W / 2 + 0.12, H + 0.22, 0);
        this.board.add(slate, face, lower, this.hinge, pin);
        this.board.rotation.x = -0.16;
        this.add(this.board);
        this.traverse((mesh) => { mesh.userData.part = 'clapper'; });
    }

    write({ name, ratio, clips, length }) {
        const key = [name, ratio, clips, length].join();
        if (key === this.key) {
            return false;
        }
        this.key = key;
        const { c, canvas, texture } = this.print;
        c.fillStyle = '#1b1230';
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.strokeStyle = c.fillStyle = '#fff';
        c.lineWidth = 5;
        [[250, 0, 1024], [480, 0, 1024]].forEach(([y, a, b]) => { c.beginPath(); c.moveTo(a, y); c.lineTo(b, y); c.stroke(); });
        [340, 684].forEach((x) => { c.beginPath(); c.moveTo(x, 480); c.lineTo(x, 720); c.stroke(); });
        c.textBaseline = 'middle';
        c.font = '500 40px Figtree';
        c.fillStyle = '#b6a9ec';
        c.fillText('Video', 40, 46);
        c.fillText('Made with', 40, 296);
        [['Clips', 40], ['Length', 380], ['Frame', 724]].forEach(([label, x]) => c.fillText(label, x, 528));
        c.fillStyle = '#fff';
        c.font = '600 118px Caveat';
        c.fillText(name, 40, 152, 940);
        c.fillText('EditorClip', 40, 394, 940);
        c.fillText(String(clips), 40, 630);
        c.fillText(length, 380, 630);
        c.fillText(ratio, 724, 630);
        texture.needsUpdate = true;
        return true;
    }

    clap(onHit, onUpdate) {
        gsap.timeline({ onUpdate })
            .to(this.hinge.rotation, { z: 0.62, duration: 0.18, ease: 'power2.out', overwrite: true })
            .to(this.hinge.rotation, { z: 0.005, duration: 0.09, ease: 'power3.in', onComplete: onHit })
            .to(this.board.position, { y: 0.06, duration: 0.05, yoyo: true, repeat: 1 })
            .to(this.hinge.rotation, { z: 0.42, duration: 0.7, ease: 'elastic.out(1, .6)', delay: 0.25 });
    }
}

function stripe() {
    const { c, texture } = paper(1024, 100);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 1024, 100);
    c.fillStyle = '#1b1230';
    for (let x = -100; x < 1100; x += 180) {
        c.beginPath();
        c.moveTo(x, 100);
        c.lineTo(x + 90, 100);
        c.lineTo(x + 160, 0);
        c.lineTo(x + 70, 0);
        c.fill();
    }
    texture.needsUpdate = true;
    return texture;
}
