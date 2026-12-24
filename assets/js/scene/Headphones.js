import { CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, TorusGeometry, TubeGeometry, Vector3, CylinderGeometry } from 'three';

/** Studio headphones resting on the table, in two tones of violet. */
export class Headphones extends Group {
    constructor() {
        super();
        const band = new MeshStandardMaterial({ color: '#f3f0ff', roughness: 0.4 });
        const pad = new MeshStandardMaterial({ color: '#2a1346', roughness: 0.8 });
        const shell = new MeshStandardMaterial({ color: '#ff6b57', roughness: 0.32 });
        const steel = new MeshStandardMaterial({ color: '#d9d4f2', roughness: 0.25, metalness: 0.9 });
        const arc = Array.from({ length: 15 }, (_, i) => {
            const a = Math.PI * (i / 14);
            return new Vector3(Math.cos(a) * 0.95, 0.62 + Math.sin(a) * 1.25, 0);
        });
        const hoop = new Mesh(new TubeGeometry(new CatmullRomCurve3(arc), 60, 0.085, 14), band);
        const cushion = new Mesh(new TubeGeometry(new CatmullRomCurve3(arc.slice(4, 11).map((p) => p.clone().multiplyScalar(0.95))), 30, 0.12, 14), pad);
        this.add(hoop, cushion);
        [-1, 1].forEach((side) => {
            const cup = new Group();
            const can = new Mesh(new CylinderGeometry(0.46, 0.5, 0.26, 44).rotateZ(Math.PI / 2), shell);
            const cap = new Mesh(new CylinderGeometry(0.3, 0.3, 0.03, 40).rotateZ(Math.PI / 2), steel);
            const ear = new Mesh(new TorusGeometry(0.36, 0.15, 18, 44).rotateY(Math.PI / 2), pad);
            can.position.x = side * 0.08;
            cap.position.x = side * 0.22;
            ear.position.x = -side * 0.12;
            const arm = new Mesh(new CylinderGeometry(0.045, 0.045, 0.6, 12), steel);
            arm.position.set(side * 0.08, 0.38, 0);
            cup.add(can, cap, ear, arm);
            cup.position.set(side * 0.95, 0.5, 0);
            this.add(cup);
        });
        this.traverse((mesh) => { mesh.castShadow = mesh.receiveShadow = true; });
    }
}
