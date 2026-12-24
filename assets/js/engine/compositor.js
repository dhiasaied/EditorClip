import { before, clipAt, end, onRow } from '../core/project.js';
import { JOINS } from './joins.js';
import { gradeOf } from './looks.js';
import { drawText } from './text.js';

const layer = () => {
    const canvas = document.createElement('canvas');
    return { canvas, c: canvas.getContext('2d') };
};

/**
 * Paints one instant of a project on a 2D canvas. The live preview, the thumbnails and
 * the exported file all go through this class, so what you see is what you save.
 */
export class Compositor {
    #layer = layer();
    /** Where titles and overlays landed in the last render, for picking them on the monitor. */
    #bounds = [];

    /** @param {(clip: object, item: object) => CanvasImageSource|null} frameOf gives the current picture of a video clip */
    constructor(library, frameOf = () => null) {
        this.library = library;
        this.frameOf = frameOf;
    }

    render(c, w, h, project, time) {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 1;
        c.fillStyle = '#000';
        c.fillRect(0, 0, w, h);
        this.#bounds = [];

        const main = clipAt(project, 'video', time);
        if (main) {
            const previous = main.join && before(project, main);
            const progress = previous ? (time - main.start) / Math.min(main.join.length, main.length) : 1;
            c.save();
            if (progress < 1) {
                JOINS[main.join.type].draw(c, w, h, progress, () => this.#clip(c, w, h, previous, time, true), () => this.#clip(c, w, h, main, time));
            } else {
                this.#clip(c, w, h, main, time);
            }
            c.restore();
        }
        for (const row of ['overlay', 'text']) {
            for (const clip of onRow(project, row)) {
                if (time >= clip.start && time < end(clip)) {
                    this.#clip(c, w, h, clip, time);
                }
            }
        }
    }

    #clip(c, w, h, clip, time, held = false) {
        const age = time - clip.start;
        const { x, y, scale, turn, opacity, flip } = clip.frame;
        let alpha = opacity;
        if (clip.fadeIn) {
            alpha *= Math.min(1, age / clip.fadeIn);
        }
        if (clip.fadeOut && !held) {
            alpha *= Math.min(1, Math.max(0, (end(clip) - time) / clip.fadeOut));
        }
        c.save();
        c.globalAlpha *= alpha;
        c.translate(w / 2 + x * w, h / 2 + y * h);
        c.rotate((turn * Math.PI) / 180);
        c.scale(flip ? -scale : scale, scale);
        if (clip.row === 'text') {
            const { width, height } = drawText(c, w, h, clip.text, age, end(clip) - time);
            this.#note(clip, w, h, width * 1.08, height * 1.1);
        } else {
            const area = this.#picture(c, w, h, clip, clip.offset + age * clip.speed);
            clip.row === 'overlay' && this.#note(clip, w, h, area.w, area.h);
        }
        c.restore();
    }

    #note(clip, w, h, width, height) {
        const { x, y, scale, turn } = clip.frame;
        this.#bounds.push({ id: clip.id, x: w / 2 + x * w, y: h / 2 + y * h, w: width * scale, h: height * scale, turn: (turn * Math.PI) / 180, W: w, H: h });
    }

    /** The title or overlay under a point given as shares of the frame, topmost first. */
    hit(u, v) {
        return this.#bounds.findLast((b) => {
            const [dx, dy] = [u * b.W - b.x, v * b.H - b.y];
            const [px, py] = [dx * Math.cos(b.turn) + dy * Math.sin(b.turn), dy * Math.cos(b.turn) - dx * Math.sin(b.turn)];
            return Math.abs(px) < b.w / 2 && Math.abs(py) < b.h / 2;
        })?.id ?? null;
    }

    /** Outlines the selected title or overlay. Only the preview calls this. */
    outline(c, id) {
        const b = this.#bounds.find((bound) => bound.id === id);
        if (!b) {
            return;
        }
        const unit = Math.min(b.W, b.H) / 100;
        c.save();
        c.translate(b.x, b.y);
        c.rotate(b.turn);
        c.strokeStyle = '#ffffff';
        c.lineWidth = unit * 0.5;
        c.setLineDash([unit * 2, unit * 1.4]);
        c.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        c.restore();
    }

    #picture(c, w, h, clip, local) {
        const source = this.library.source(clip.source);
        const { filter, tints } = gradeOf(clip);
        if (!filter && !tints.length) {
            // Nothing to grade: draw straight into the frame and save a full-size copy.
            c.beginPath();
            c.rect(-w / 2, -h / 2, w, h);
            c.clip();
            c.translate(-w / 2, -h / 2);
            return this.paint(c, w, h, source, local, clip);
        }
        const { canvas, c: l } = this.#layer;
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        l.setTransform(1, 0, 0, 1, 0, 0);
        l.clearRect(0, 0, w, h);
        const area = this.paint(l, w, h, source, local, clip);
        for (const [color, mode, amount] of tints) {
            l.save();
            l.globalCompositeOperation = mode;
            l.globalAlpha = amount;
            l.fillStyle = color;
            l.fillRect(area.x, area.y, area.w, area.h);
            l.restore();
        }
        if (filter && 'filter' in c) {
            c.filter = filter;
        }
        c.drawImage(canvas, -w / 2, -h / 2);
        if (filter && 'filter' in c) {
            c.filter = 'none';
        }
        return area;
    }

    /** Draws the raw source into a w × h box and returns the area it covers. */
    paint(c, w, h, source, local, clip = null) {
        const full = { x: 0, y: 0, w, h };
        const fit = clip?.frame.fit === 'fit' || (clip?.row === 'overlay' && source.item);
        if (source.draw) {
            if (fit && source.kind === 'stock') {
                const area = contain(w, h, 16 / 9);
                c.save();
                c.translate(area.x, area.y);
                c.beginPath();
                c.rect(0, 0, area.w, area.h);
                c.clip();
                source.draw(c, area.w, area.h, local, Math.min(area.w, area.h) / 100);
                c.restore();
                return area;
            }
            c.save();
            source.draw(c, w, h, local, Math.min(w, h) / 100);
            c.restore();
            return full;
        }
        const picture = source.kind === 'image' ? source.item.element
            : source.kind === 'video' ? (clip && this.frameOf(clip, source.item)) ?? source.item.poster?.[0] : null;
        if (!picture) {
            c.fillStyle = '#2b1b45';
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#cfc6ff';
            c.textAlign = 'center';
            c.font = `600 ${Math.min(w, h) * 0.05}px Figtree`;
            c.fillText('This file is not on this device', w / 2, h / 2);
            return full;
        }
        const ratio = source.item.width / source.item.height;
        const area = fit ? contain(w, h, ratio) : cover(w, h, ratio);
        c.drawImage(picture, area.x, area.y, area.w, area.h);
        return area;
    }
}

function contain(w, h, ratio) {
    const width = Math.min(w, h * ratio);
    const height = width / ratio;
    return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}

function cover(w, h, ratio) {
    const width = Math.max(w, h * ratio);
    const height = width / ratio;
    return { x: (w - width) / 2, y: (h - height) / 2, w: width, h: height };
}
