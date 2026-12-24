import { CanvasTexture, Mesh, PlaneGeometry, SRGBColorSpace } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * A rounded box whose corners keep their radius when it is resized: vertices are pushed
 * outwards instead of being scaled, so trimming a clip costs a few hundred additions.
 */
export class SoftBox extends Mesh {
    #base;
    #size;

    constructor(width, height, depth, radius, material, segments = 3) {
        const size = radius * 2;
        const geometry = new RoundedBoxGeometry(size, size, size, segments, radius);
        super(geometry, material);
        this.#base = geometry.attributes.position.array.slice();
        this.#size = size / 2;
        this.castShadow = this.receiveShadow = true;
        this.resize(width, height, depth);
    }

    resize(width, height, depth) {
        const { position } = this.geometry.attributes;
        const push = [width / 2 - this.#size, height / 2 - this.#size, depth / 2 - this.#size].map((n) => Math.max(0, n));
        for (let i = 0; i < this.#base.length; i++) {
            position.array[i] = this.#base[i] + Math.sign(this.#base[i]) * push[i % 3];
        }
        position.needsUpdate = true;
        this.geometry.computeBoundingSphere();
        this.geometry.computeBoundingBox();
        return this;
    }
}

export const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export const upright = new PlaneGeometry(1, 1);

/** A canvas and the texture that shows it. */
export function paper(width, height, anisotropy = 8) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return { canvas, c: canvas.getContext('2d'), texture };
}
