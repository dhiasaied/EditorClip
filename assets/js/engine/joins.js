/** Transitions. Each one draws the outgoing picture `a` and the incoming picture `b` at progress p (0 to 1). */
const smooth = (p) => p * p * (3 - 2 * p);

export const JOINS = {
    dissolve: { name: 'Dissolve', draw: (c, w, h, p, a, b) => { a(); c.globalAlpha *= p; b(); } },
    dip: {
        name: 'Dip to black',
        draw: (c, w, h, p, a, b) => {
            c.globalAlpha *= Math.abs(1 - 2 * p);
            (p < 0.5 ? a : b)();
        },
    },
    wipe: {
        name: 'Wipe',
        draw: (c, w, h, p, a, b) => {
            a();
            const lean = h * 0.3;
            const x = smooth(p) * (w + lean);
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(x, 0);
            c.lineTo(x - lean, h);
            c.lineTo(0, h);
            c.closePath();
            c.clip();
            b();
        },
    },
    slide: {
        name: 'Slide',
        draw: (c, w, h, p, a, b) => {
            const x = smooth(p) * w;
            c.save();
            c.translate(-x, 0);
            a();
            c.restore();
            c.translate(w - x, 0);
            b();
        },
    },
    iris: {
        name: 'Iris',
        draw: (c, w, h, p, a, b) => {
            a();
            c.beginPath();
            c.arc(w / 2, h / 2, smooth(p) * Math.hypot(w, h) * 0.51, 0, Math.PI * 2);
            c.clip();
            b();
        },
    },
    zoom: {
        name: 'Zoom',
        draw: (c, w, h, p, a, b) => {
            const e = smooth(p);
            const grow = (s, paint) => {
                c.save();
                c.translate(w / 2, h / 2);
                c.scale(s, s);
                c.translate(-w / 2, -h / 2);
                paint();
                c.restore();
            };
            grow(1 + e * 0.9, a);
            c.globalAlpha *= e;
            grow(1.5 - e * 0.5, b);
        },
    },
};
