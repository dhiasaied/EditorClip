/**
 * Stock footage drawn in code. Every scene is a pure function of time, so it plays,
 * scrubs and exports at any size without a single video file.
 * `u` is one hundredth of the short side of the frame.
 */
const TAU = Math.PI * 2;
const { sin, cos, abs, floor, max, min, PI } = Math;
const rnd = (n) => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - floor(x); };
const mod = (n, m) => ((n % m) + m) % m;

const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, max(0, r), 0, TAU); c.fill(); };
const box = (c, x, y, w, h, fill, r = 0) => { c.fillStyle = fill; c.beginPath(); r ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); };
const poly = (c, points, fill) => { c.fillStyle = fill; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const line = (c, points, stroke, width) => { c.strokeStyle = stroke; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
function ridge(c, w, h, height, fill, step = 14) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) {
        c.lineTo(x, height(x));
    }
    c.lineTo(w, h);
    c.fill();
}
function sky(c, w, h, stops) {
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach(([at, color]) => g.addColorStop(at, color));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
}

function dunes(c, w, h, t, u) {
    sky(c, w, h, [[0, '#f7b267'], [0.45, '#f79d65'], [0.75, '#f4845f']]);
    const sx = w * 0.64 - t * u * 0.25;
    disc(c, sx, h * 0.33, u * 19, 'rgba(255,236,200,.28)');
    disc(c, sx, h * 0.33, u * 13, '#fff1d0');
    const layers = [['#e2705a', 0.52, 5, 0.6, 46], ['#c4505a', 0.6, 6, 1.4, 60], ['#8e3a59', 0.7, 7, 3, 74], ['#5a2a52', 0.83, 8, 6, 96]];
    layers.forEach(([fill, base, amp, speed, wave], i) => {
        const at = (x) => { const k = (x + t * speed * u + i * 400) / (wave * u); return h * base + sin(k * TAU) * amp * u * 0.6 + abs(sin(k * PI * 1.7 + i)) * -amp * u * 0.8; };
        ridge(c, w, h, at, fill, u * 1.6);
        if (i === 2) {
            for (let n = 0; n < 4; n++) {
                const x = w * 0.78 - n * u * 12 - mod(t * u * 1.6, w * 0.3);
                camel(c, x, at(x) + u * 0.6, u * 0.95, t * 3 + n * 1.3);
            }
        }
    });
}
function camel(c, x, y, s, step) {
    c.save();
    c.translate(x, y);
    c.scale(-s, s);
    const ink = '#3b1a3f';
    [-2.4, -1.7, 1.7, 2.4].forEach((lx, i) => line(c, [[lx, -3.4], [lx + sin(step + i * 1.7) * 0.9, 0]], ink, 0.55));
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(0, -4.2, 3.3, 1.4, 0, 0, TAU);
    c.ellipse(-0.1, -5.4, 1.3, 1.5, 0, 0, TAU);
    c.fill();
    line(c, [[2.8, -4.3], [4.2, -4.6], [4.8, -7]], ink, 0.75);
    line(c, [[4.8, -7], [6, -6.8]], ink, 0.8);
    c.restore();
}

function harbour(c, w, h, t, u) {
    sky(c, w, h, [[0, '#1a1446'], [0.4, '#5b2a86'], [0.62, '#e85d75'], [0.66, '#ffb26b']]);
    const sea = h * 0.64;
    disc(c, w * 0.3, sea - u * 4 + t * u * 0.12, u * 9, '#ffe3b0');
    const building = u * 8;
    for (let row = 0; row < 2; row++) {
        for (let i = -1; i < w / building + 2; i++) {
            const seed = i + row * 57;
            const bw = building * (0.7 + rnd(seed) * 0.5);
            const bh = u * (row ? 10 + rnd(seed + 9) * 20 : 18 + rnd(seed + 9) * 26);
            const x = i * building - row * u * 4;
            box(c, x, sea - bh, bw, bh, row ? '#1b1140' : '#3a1f63');
            if (row) {
                for (let k = 0; k < 14; k++) {
                    if (rnd(seed * 31 + k) > 0.45 && sin(t * 0.6 + rnd(seed + k) * 40) > -0.75) {
                        const wy = sea - bh + u * (1.6 + floor(k / 2) * 2.6);
                        wy < sea - u * 2 && box(c, x + bw * (k % 2 ? 0.58 : 0.2), wy, bw * 0.2, u * 1.2, rnd(seed + k * 7) > 0.4 ? '#ffc86b' : '#8fd3ff');
                    }
                }
            }
        }
    }
    const g = c.createLinearGradient(0, sea, 0, h);
    g.addColorStop(0, '#b0466f');
    g.addColorStop(0.35, '#3f2168');
    g.addColorStop(1, '#130c33');
    c.fillStyle = g;
    c.fillRect(0, sea, w, h - sea);
    for (let i = 0; i < 90; i++) {
        const d = rnd(i) ** 1.6;
        const y = sea + d * (h - sea);
        const x = mod(rnd(i + 50) * w + sin(t * 0.9 + i) * u * 3, w);
        const near = abs(x - w * 0.3) < u * (8 + d * 14);
        c.globalAlpha = 0.25 + 0.4 * abs(sin(t * 1.4 + i * 2.1));
        box(c, x, y, u * (2 + d * 9), u * (0.25 + d * 0.5), near ? '#ffd9a0' : i % 3 ? '#8a4a9a' : '#ff9f7a', u * 0.3);
    }
    c.globalAlpha = 1;
    const fx = mod(t * u * 5 + w * 0.35, w + u * 60) - u * 30;
    const fy = h * 0.79 + sin(t * 1.3) * u * 0.4;
    poly(c, [[fx - u * 17, fy - u * 4], [fx + u * 19, fy - u * 4], [fx + u * 14, fy + u * 1.5], [fx - u * 14, fy + u * 1.5]], '#f6f1ff');
    poly(c, [[fx - u * 15.6, fy - u * 1.4], [fx + u * 16.6, fy - u * 1.4], [fx + u * 14, fy + u * 1.5], [fx - u * 14, fy + u * 1.5]], '#e5484d');
    box(c, fx - u * 12, fy - u * 8.4, u * 22, u * 4.4, '#ffffff', u * 0.6);
    box(c, fx - u * 6, fy - u * 11.6, u * 11, u * 3.2, '#e7defc', u * 0.6);
    box(c, fx - u * 3.4, fy - u * 16, u * 3.4, u * 4.6, '#e5484d', u * 0.4);
    for (let i = 0; i < 7; i++) { box(c, fx - u * 10.8 + i * u * 3, fy - u * 7.2, u * 1.7, u * 1.7, '#ffc86b', u * 0.3); }
    for (let i = 0; i < 6; i++) {
        const a = mod(t * 0.5 + i / 6, 1);
        disc(c, fx - u * 2 - a * u * 16, fy - u * (17 + a * 9), u * (1 + a * 3), `rgba(230,215,255,${0.4 * (1 - a)})`);
    }
}

function train(c, w, h, t, u) {
    sky(c, w, h, [[0, '#7cc6f2'], [0.6, '#dff3f5']]);
    for (let i = 0; i < 5; i++) {
        const x = mod(rnd(i) * w * 1.6 - t * u * 2, w * 1.5) - w * 0.2;
        const y = h * (0.1 + rnd(i + 3) * 0.22);
        c.fillStyle = 'rgba(255,255,255,.9)';
        c.beginPath();
        c.ellipse(x, y, u * 9, u * 2.4, 0, 0, TAU);
        c.ellipse(x - u * 2, y - u * 2, u * 4.5, u * 3, 0, 0, TAU);
        c.fill();
    }
    ridge(c, w, h, (x) => h * 0.5 - abs(sin((x + t * u * 3) / (u * 34))) * u * 17, '#8fb7d9', u * 2);
    ridge(c, w, h, (x) => h * 0.6 - sin((x + t * u * 9) / (u * 26)) * u * 5, '#6fae7c', u * 2);
    const trees = u * 15;
    const shift = t * u * 26;
    for (let i = -1; i < w / trees + 2; i++) {
        const n = i + floor(shift / trees);
        const x = i * trees - mod(shift, trees) + rnd(n) * u * 8;
        const s = 0.8 + rnd(n + 7) * 0.7;
        box(c, x - u * 0.5, h * 0.62 - u * 3, u, u * 7, '#5b4230');
        disc(c, x, h * 0.6 - u * 5 * s, u * 5 * s, rnd(n) > 0.5 ? '#3f8a5a' : '#56a064');
    }
    box(c, 0, h * 0.655, w, h, '#e9c46a');
    for (let i = 0; i < 26; i++) {
        const y = h * 0.67 + i * i * u * 0.06;
        c.globalAlpha = 0.5;
        box(c, mod(rnd(i) * w * 2 - t * u * (40 + i * 5), w * 1.5) - w * 0.25, y, u * (16 + i), u * 0.5, '#c79a3e');
    }
    c.globalAlpha = 1;
    const poles = u * 90;
    const px = poles - mod(t * u * 95, poles) - u * 10;
    for (let x = px; x < w + u * 5; x += poles) { box(c, x, 0, u * 2.2, h, '#4b3a2f'); box(c, x - u * 7, h * 0.12, u * 16, u * 1.4, '#4b3a2f'); }
    line(c, Array.from({ length: 30 }, (_, i) => [w * i / 29, h * 0.1 + abs(sin((w * i / 29 - px) / poles * PI)) * u * 5]), '#4b3a2f', u * 0.35);
    // The carriage window frames the view.
    c.fillStyle = '#2c1c4d';
    c.beginPath();
    c.rect(0, 0, w, h);
    c.roundRect(u * 5, u * 5, w - u * 10, h - u * 19, u * 7);
    c.fill('evenodd');
    box(c, 0, h - u * 14, w, u * 14, '#3a2766');
    box(c, 0, h - u * 14, w, u * 1.1, '#5b43a0');
    const jolt = sin(t * 9) * u * 0.12;
    box(c, w * 0.72, h - u * 24 + jolt, u * 9, u * 11, '#ffffff', u * 1.4);
    box(c, w * 0.72, h - u * 19 + jolt, u * 9, u * 4.4, '#ff6b57');
    box(c, w * 0.72 - u * 0.5, h - u * 25.4 + jolt, u * 10, u * 2.4, '#2c1c4d', u * 0.8);
    poly(c, [[w * 0.3, h - u * 13], [w * 0.3 + u * 22, h - u * 13], [w * 0.3 + u * 25, h - u * 9], [w * 0.3 - u * 3, h - u * 9]], '#f3ecdb');
    for (let i = 0; i < 3; i++) { box(c, w * 0.3 + u * 2, h - u * (12.2 - i), u * (15 - i * 3), u * 0.35, '#b7a98c'); }
}

function rain(c, w, h, t, u) {
    sky(c, w, h, [[0, '#0d1030'], [1, '#25124a']]);
    const tones = ['#ff5d8f', '#ffb627', '#3ed6a5', '#55b8ff', '#8f7bff', '#ff6b57'];
    for (let i = 0; i < 34; i++) {
        const drift = rnd(i + 90) > 0.6 ? t * u * (2 + rnd(i) * 3) : 0;
        const x = mod(rnd(i) * w * 1.2 + drift, w * 1.2) - w * 0.1;
        const y = h * (0.3 + rnd(i + 20) * 0.55);
        const r = u * (3 + rnd(i + 40) * 8);
        c.globalAlpha = 0.2 + 0.3 * rnd(i + 60) + 0.06 * sin(t * 2 + i);
        disc(c, x, y, r, tones[i % 6]);
        c.globalAlpha *= 0.6;
        c.strokeStyle = '#fff';
        c.lineWidth = u * 0.25;
        c.stroke();
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 90; i++) {
        const x = rnd(i * 3) * w;
        const r = u * (0.5 + rnd(i * 5) * 1.3);
        const falls = i % 5 === 0;
        const cycle = mod(t * (0.16 + rnd(i) * 0.14) + rnd(i + 8), 1);
        const y = falls ? cycle ** 2 * h * 1.15 - u * 3 : rnd(i * 7) * h;
        if (falls) {
            const g = c.createLinearGradient(0, y - u * 26, 0, y);
            g.addColorStop(0, 'rgba(200,215,255,0)');
            g.addColorStop(1, 'rgba(200,215,255,.22)');
            box(c, x - r * 0.6, y - u * 26, r * 1.2, u * 26, g);
        }
        disc(c, x, y, r, 'rgba(190,205,255,.4)');
        disc(c, x, y + r * 0.25, r * 0.72, 'rgba(18,14,52,.5)');
        disc(c, x - r * 0.3, y - r * 0.38, r * 0.26, 'rgba(255,255,255,.9)');
    }
}

function coffee(c, w, h, t, u) {
    box(c, 0, 0, w, h, '#ffd166');
    box(c, 0, h * 0.72, w, h, '#ef9f3c');
    const x = w / 2;
    const base = h * 0.8;
    const fill = min(1, mod(t, 9) / 4.5);
    const pouring = mod(t, 9) < 4.7;
    c.fillStyle = 'rgba(120,50,10,.25)';
    c.beginPath();
    c.ellipse(x + u * 4, base + u * 2.4, u * 31, u * 4, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#f7f3ff';
    c.beginPath();
    c.ellipse(x, base, u * 27, u * 4, 0, 0, TAU);
    c.fill();
    c.lineWidth = u * 3.6;
    c.strokeStyle = '#d9ccff';
    c.beginPath();
    c.arc(x + u * 17, base - u * 17, u * 7, -1.3, 1.6);
    c.stroke();
    c.save();
    c.beginPath();
    c.moveTo(x - u * 18, base - u * 29);
    c.lineTo(x + u * 18, base - u * 29);
    c.bezierCurveTo(x + u * 18, base - u * 8, x + u * 12, base - u * 1, x + u * 8, base - u);
    c.lineTo(x - u * 8, base - u);
    c.bezierCurveTo(x - u * 12, base - u, x - u * 18, base - u * 8, x - u * 18, base - u * 29);
    c.fillStyle = 'rgba(255,255,255,.92)';
    c.fill();
    c.clip();
    const top = base - u * (3 + 21 * fill);
    ridge(c, w, h, (px) => top + sin(px / u * 0.35 + t * 7) * u * (pouring ? 0.6 : 0.15), '#5a2a1c', u);
    box(c, x - u * 20, top, u * 40, u * 2.2, '#c98a4b');
    box(c, x - u * 14, base - u * 29, u * 3, u * 30, 'rgba(255,255,255,.35)');
    c.restore();
    if (pouring) {
        box(c, x - u * 1.1 + sin(t * 12) * u * 0.15, -u, u * 2.2, top + u * 2, '#5a2a1c');
        for (let i = 0; i < 6; i++) { const a = mod(t * 2.2 + i / 6, 1); disc(c, x + (rnd(i) - 0.5) * u * 12 * a, top - sin(a * PI) * u * 5, u * 0.6, '#5a2a1c'); }
    }
    for (let i = 0; i < 3; i++) {
        c.globalAlpha = 0.55 * fill;
        line(c, Array.from({ length: 14 }, (_, k) => [x + (i - 1) * u * 9 + sin(k * 0.6 - t * 2.4 + i) * u * (0.6 + k * 0.16), base - u * (32 + k * 1.7)]), '#fff', u * 1.2);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 9; i++) { c.save(); c.translate(w * rnd(i + 2), h * (0.84 + rnd(i) * 0.12)); c.rotate(rnd(i) * 6); c.scale(1.6, 1); disc(c, 0, 0, u * 1.6, '#5a2a1c'); box(c, -u * 1.5, -u * 0.15, u * 3, u * 0.3, '#8b4a2f'); c.restore(); }
}

function shore(c, w, h, t, u) {
    box(c, 0, 0, w, h, '#f6d9a8');
    for (let i = 0; i < 70; i++) { disc(c, rnd(i) * w, rnd(i + 5) * h, u * 0.35, '#e5bd83'); }
    const reach = (k) => h * 0.55 + sin(t * 0.8 + k) * u * 7;
    [['#ecc691', 3.5, 0], ['#ffffff', 1.4, 0], ['#7fe0d6', 0, 0], ['#ffffff', -13, 0.7], ['#36bfc4', -14.6, 0.7], ['#e9fffc', -30, 1.5], ['#1792ad', -31.2, 1.5], ['#0f6f98', -44, 2.2]].forEach(([fill, off, k]) => {
        c.fillStyle = fill;
        c.beginPath();
        c.moveTo(0, 0);
        for (let x = 0; x <= w + u * 2; x += u * 2) { c.lineTo(x, reach(k) + off * u + sin(x / u * 0.09 + k * 3 + t * 0.3) * u * 3 + sin(x / u * 0.23 + t * 0.6) * u * 1.2); }
        c.lineTo(w, 0);
        c.fill();
    });
    const sx = w * 0.5 + sin(t * 0.35) * w * 0.22;
    const sy = h * 0.2 + sin(t * 0.7) * u * 4;
    for (let i = 0; i < 12; i++) { disc(c, sx - cos(t * 0.35) * i * u * 2.2, sy - i * u * 0.5, u * (1.7 - i * 0.12), `rgba(255,255,255,${0.6 - i * 0.05})`); }
    c.save();
    c.translate(sx, sy);
    c.rotate(cos(t * 0.35) > 0 ? 1.35 : -1.35);
    c.fillStyle = '#ffb627';
    c.beginPath();
    c.ellipse(0, 0, u * 1.8, u * 7, 0, 0, TAU);
    c.fill();
    box(c, -u * 0.25, -u * 6, u * 0.5, u * 12, '#ff6b57');
    disc(c, 0, 0, u * 1.5, '#4a2a5e');
    line(c, [[-u * 4, u], [0, 0], [u * 4, -u]], '#c98a62', u * 1.1);
    c.restore();
    [[0.16, 0.86, '#ff6b57'], [0.44, 0.9, '#6554e5'], [0.78, 0.84, '#ffb627']].forEach(([px, py, tone], n) => {
        const x = px * w;
        const y = py * h;
        disc(c, x + u * 2, y + u * 2.4, u * 8, 'rgba(140,80,30,.25)');
        for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : tone; c.beginPath(); c.moveTo(x, y); c.arc(x, y, u * 8, i * TAU / 8 + n, (i + 1) * TAU / 8 + n); c.fill(); }
        disc(c, x, y, u * 0.9, '#4a2a5e');
        box(c, x + u * 10, y - u * 3, u * 4.5, u * 9, n % 2 ? '#3ed6a5' : '#fff', u * 0.6);
    });
}

function ride(c, w, h, t, u) {
    sky(c, w, h, [[0, '#ffd9ec'], [0.7, '#ffeccb']]);
    disc(c, w * 0.78, h * 0.28, u * 12, '#ff9f7a');
    ridge(c, w, h, (x) => h * 0.55 - sin((x + t * u * 4) / (u * 30)) * u * 6, '#b9a3f5', u * 2);
    ridge(c, w, h, (x) => h * 0.64 - sin((x + t * u * 12) / (u * 21)) * u * 4, '#8a72e8', u * 2);
    const gap = u * 26;
    for (let i = -1; i < w / gap + 2; i++) {
        const n = i + floor(t * u * 24 / gap);
        const x = i * gap - mod(t * u * 24, gap);
        box(c, x - u * 0.6, h * 0.5, u * 1.2, h * 0.24, '#4a2a7a');
        c.fillStyle = rnd(n) > 0.5 ? '#3ed6a5' : '#2bb58c';
        c.beginPath();
        c.ellipse(x, h * 0.48, u * 5, u * (10 + rnd(n) * 5), 0, 0, TAU);
        c.fill();
    }
    box(c, 0, h * 0.73, w, h, '#4b3a99');
    box(c, 0, h * 0.73, w, u * 0.8, '#6f5bd0');
    for (let i = -1; i < w / (u * 20) + 2; i++) { box(c, i * u * 20 - mod(t * u * 46, u * 20), h * 0.88, u * 10, u * 1.4, '#ffd166', u * 0.7); }
    const bx = w * 0.46 + sin(t * 0.7) * u * 3;
    const by = h * 0.8 + abs(sin(t * 6)) * -u * 0.3;
    const r = u * 8.5;
    c.fillStyle = 'rgba(20,8,60,.35)';
    c.beginPath();
    c.ellipse(bx, by + r + u * 0.4, u * 24, u * 1.6, 0, 0, TAU);
    c.fill();
    const wheel = (x) => {
        c.strokeStyle = '#1c0f3d';
        c.lineWidth = u * 1.2;
        c.beginPath();
        c.arc(x, by, r, 0, TAU);
        c.stroke();
        for (let i = 0; i < 8; i++) { const a = i * PI / 4 + t * 6; line(c, [[x, by], [x + cos(a) * r, by + sin(a) * r]], 'rgba(255,255,255,.55)', u * 0.22); }
        disc(c, x, by, u, '#fff');
    };
    const rear = bx - u * 14;
    const front = bx + u * 14;
    wheel(rear);
    wheel(front);
    const crank = [bx - u * 1.5, by + u];
    const seat = [bx - u * 5.5, by - u * 15];
    const bar = [bx + u * 9.5, by - u * 15];
    line(c, [[rear, by], crank, bar, [bx - u * 4.6, by - u * 12], [rear, by]], '#ff6b57', u * 1.3);
    line(c, [crank, seat], '#ff6b57', u * 1.3);
    line(c, [[front, by], [bar[0] - u * 0.4, bar[1] - u * 2.4], [bar[0] + u * 2.6, bar[1] - u * 3.2]], '#1c0f3d', u * 1.1);
    line(c, [[seat[0] - u * 2.4, seat[1]], [seat[0] + u * 2, seat[1]]], '#1c0f3d', u * 1.5);
    const hip = [seat[0], seat[1] - u * 1.6];
    const neck = [bx + u * 2.4, by - u * 30];
    const leg = (phase, tone) => {
        const a = t * 6 + phase;
        const foot = [crank[0] + cos(a) * u * 3.6, crank[1] + sin(a) * u * 3.6];
        const dx = foot[0] - hip[0];
        const dy = foot[1] - hip[1];
        const d = min(Math.hypot(dx, dy), u * 20.9);
        const k = Math.sqrt(max(0, (u * 10.5) ** 2 - (d / 2) ** 2));
        const knee = [hip[0] + dx / 2 + (dy / d) * k, hip[1] + dy / 2 - (dx / d) * k];
        line(c, [hip, knee, foot], tone, u * 2.7);
        line(c, [foot, [foot[0] + u * 2.6, foot[1] + u * 0.3]], '#fff', u * 1.6);
        line(c, [crank, foot], '#1c0f3d', u * 0.7);
    };
    leg(PI, '#1f3f8f');
    line(c, [hip, neck], '#ffb627', u * 6.2);
    leg(0, '#2f5fd0');
    line(c, [[neck[0] - u * 0.4, neck[1] + u * 2], [bx + u * 5, by - u * 22], [bar[0] + u * 2, bar[1] - u * 3]], '#f0a010', u * 2.2);
    disc(c, neck[0] + u * 2.2, neck[1] - u * 5.6, u * 3.6, '#c98a62');
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(neck[0] + u * 2, neck[1] - u * 6.4, u * 4.2, PI * 0.95, PI * 2.02);
    c.fill();
    for (let i = 0; i < 3; i++) { line(c, [[neck[0] - u * 2.5, neck[1] - u * 1], [neck[0] - u * (8 + i), neck[1] + sin(t * 9 + i) * u * 1.6 + u * (i - 1)]], '#ff6b57', u * 1); }
}

function crossing(c, w, h, t, u) {
    box(c, 0, 0, w, h, '#57c08a');
    const road = u * 34;
    const cx = w / 2;
    const cy = h / 2;
    for (let i = 0; i < 26; i++) {
        const x = rnd(i) * w;
        const y = rnd(i + 30) * h;
        if (abs(x - cx) > road * 0.72 && abs(y - cy) > road * 0.72) {
            disc(c, x + u, y + u * 1.3, u * 4, 'rgba(20,70,50,.35)');
            disc(c, x, y, u * 4, '#2f8f63');
            disc(c, x - u, y - u, u * 2.4, '#48b07c');
        }
    }
    box(c, 0, cy - road / 2, w, road, '#39334f');
    box(c, cx - road / 2, 0, road, h, '#39334f');
    for (let i = 0; i < 9; i++) {
        const o = -road / 2 + u * 2 + i * u * 3.6;
        [-1, 1].forEach((s) => {
            box(c, cx + o, cy + s * (road / 2 + u * 4.4) - u * 3, u * 2, u * 6, '#f4f0ff');
            box(c, cx + s * (road / 2 + u * 4.4) - u * 3, cy + o, u * 6, u * 2, '#f4f0ff');
        });
    }
    for (let x = 0; x < w; x += u * 9) { abs(x - cx) > road * 0.8 && box(c, x, cy - u * 0.4, u * 5, u * 0.8, '#ffd166'); }
    for (let y = 0; y < h; y += u * 9) { abs(y - cy) > road * 0.8 && box(c, cx - u * 0.4, y, u * 0.8, u * 5, '#ffd166'); }
    const tones = ['#ff6b57', '#ffffff', '#55b8ff', '#ffb627', '#8f7bff'];
    const car = (x, y, angle, n) => {
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        const long = n % 4 === 3 ? 19 : 13;
        box(c, -u * long / 2 + u * 0.8, -u * 3 + u, u * long, u * 6.6, 'rgba(10,5,30,.4)', u * 1.6);
        box(c, -u * long / 2, -u * 3.3, u * long, u * 6.6, tones[n % 5], u * 1.7);
        box(c, u * (long / 2 - 5.4), -u * 2.6, u * 2.4, u * 5.2, '#2a2342', u * 0.7);
        box(c, -u * (long / 2 - 1.6), -u * 2.5, u * 1.6, u * 5, '#2a2342', u * 0.6);
        [-1, 1].forEach((s) => box(c, u * (long / 2 - 0.9), s * u * 2.2 - u * 0.7, u * 0.9, u * 1.4, '#fff6c9', u * 0.3));
        c.restore();
    };
    // Twelve-second lights: east-west goes first, then north-south.
    const travel = (start) => { const k = mod(t, 12) - start; const p = min(1, max(0, k / 5)); return p * p * (3 - 2 * p); };
    const flow = (span, start, i) => { const stop = span / 2 - road / 2 - u * 15 - i * u * 23; return stop + travel(start) * (span + u * 60); };
    for (let i = 0; i < 4; i++) {
        car(flow(w, 0, i), cy + road * 0.25, 0, i);
        car(w - flow(w, 0.5, i), cy - road * 0.25, PI, i + 2);
        car(cx - road * 0.25, flow(h, 6, i), PI / 2, i + 1);
        car(cx + road * 0.25, h - flow(h, 6.4, i), -PI / 2, i + 3);
    }
}

function meadow(c, w, h, t, u) {
    sky(c, w, h, [[0, '#c7b8ff'], [0.7, '#fbe3ff']]);
    disc(c, w * 0.22, h * 0.24, u * 8, '#fff7d6');
    ridge(c, w, h, (x) => h * 0.68 - sin(x / (u * 40) + 1) * u * 7, '#9adfc0', u * 2);
    ridge(c, w, h, (x) => h * 0.78 - sin(x / (u * 30) + 3) * u * 4, '#5fc79c', u * 2);
    const tones = ['#ff6b57', '#ffb627', '#ffffff', '#ff8fc0', '#6554e5'];
    const count = max(7, Math.ceil(w / (u * 15)));
    for (let i = 0; i < count; i++) {
        const grow = min(1, max(0, (t + 1.2 - rnd(i) * 1.6) / 1.4));
        const g = 1 - (1 - grow) ** 3;
        const x = (i + 0.5 + (rnd(i + 4) - 0.5) * 0.6) * w / count;
        const tall = u * (28 + rnd(i + 8) * 26) * g;
        const lean = sin(t * 1.2 + i * 0.8) * u * 3;
        const hx = x + lean;
        const hy = h - tall;
        c.strokeStyle = '#1f7a55';
        c.lineWidth = u * 1.1;
        c.beginPath();
        c.moveTo(x, h);
        c.quadraticCurveTo(x, h - tall * 0.6, hx, hy);
        c.stroke();
        c.fillStyle = '#2b9a6c';
        [-1, 1].forEach((s) => { c.beginPath(); c.ellipse(x + s * u * 4 * g, h - tall * 0.4, u * 4.6 * g, u * 1.5 * g, -s * 0.5, 0, TAU); c.fill(); });
        const petals = 6 + (i % 3);
        c.fillStyle = tones[i % 5];
        for (let k = 0; k < petals; k++) {
            const a = k * TAU / petals + sin(t * 0.6 + i) * 0.2;
            c.beginPath();
            c.ellipse(hx + cos(a) * u * 4.2 * g, hy + sin(a) * u * 4.2 * g, u * 3.8 * g, u * 2.1 * g, a, 0, TAU);
            c.fill();
        }
        disc(c, hx, hy, u * 2.7 * g, i % 5 === 1 ? '#8b3f1c' : '#ffd166');
    }
    for (let i = 0; i < 4; i++) {
        const x = w * (0.5 + 0.42 * sin(t * 0.32 + i * 1.9));
        const y = h * (0.36 + 0.16 * sin(t * 0.53 + i * 2.7));
        const flap = 0.25 + 0.75 * abs(sin(t * 7 + i));
        c.save();
        c.translate(x, y);
        c.rotate(sin(t + i) * 0.4);
        c.fillStyle = ['#ff6b57', '#ffb627', '#6554e5', '#ffffff'][i];
        [-1, 1].forEach((s) => { c.beginPath(); c.ellipse(s * u * 2.4 * flap, -u * 1.1, u * 2.6 * flap, u * 2.8, s * 0.5, 0, TAU); c.ellipse(s * u * 1.7 * flap, u * 1.6, u * 1.8 * flap, u * 1.9, 0, 0, TAU); c.fill(); });
        box(c, -u * 0.35, -u * 2.6, u * 0.7, u * 5.2, '#3b1a3f', u * 0.35);
        c.restore();
    }
}

function cabin(c, w, h, t, u) {
    sky(c, w, h, [[0, '#0b1240'], [0.6, '#33418f'], [1, '#7a86d8']]);
    for (let i = 0; i < 60; i++) { c.globalAlpha = 0.4 + 0.6 * abs(sin(t * 0.8 + i)); disc(c, rnd(i) * w, rnd(i + 11) * h * 0.5, u * (0.2 + rnd(i + 5) * 0.35), '#fff'); }
    c.globalAlpha = 1;
    c.save();
    c.globalCompositeOperation = 'screen';
    for (let k = 0; k < 3; k++) {
        const g = c.createLinearGradient(0, h * 0.08, 0, h * 0.42);
        g.addColorStop(0, 'rgba(62,214,165,0)');
        g.addColorStop(0.7, k === 1 ? 'rgba(143,123,255,.3)' : 'rgba(62,214,165,.32)');
        g.addColorStop(1, 'rgba(62,214,165,0)');
        c.fillStyle = g;
        c.beginPath();
        for (let x = 0; x <= w; x += u * 3) { c.lineTo(x, h * (0.3 + k * 0.04) + sin(x / (u * 22) + t * 0.5 + k) * u * 5); }
        for (let x = w; x >= 0; x -= u * 3) { c.lineTo(x, h * 0.06 + sin(x / (u * 18) + t * 0.4 + k) * u * 4); }
        c.fill();
    }
    c.restore();
    const peak = (x, y, s, fill, snow) => {
        poly(c, [[x - s, y], [x, y - s * 0.95], [x + s, y]], fill);
        poly(c, [[x - s * 0.3, y - s * 0.665], [x, y - s * 0.95], [x + s * 0.3, y - s * 0.665], [x + s * 0.12, y - s * 0.58], [x, y - s * 0.68], [x - s * 0.14, y - s * 0.57]], snow);
    };
    peak(w * 0.2, h * 0.74, u * 46, '#26306f', '#aab4f0');
    peak(w * 0.8, h * 0.74, u * 54, '#2d3880', '#c0c9ff');
    peak(w * 0.52, h * 0.74, u * 38, '#364397', '#d6dcff');
    ridge(c, w, h, (x) => h * 0.72 - sin(x / (u * 36) + 1) * u * 3, '#c9d2ff', u * 2);
    ridge(c, w, h, (x) => h * 0.82 - sin(x / (u * 28) + 4) * u * 3, '#f3f5ff', u * 2);
    const pine = (x, y, s) => { box(c, x - u * s * 0.08, y - u * s * 0.3, u * s * 0.16, u * s * 0.4, '#2c1c4d'); for (let k = 0; k < 3; k++) { const q = u * s * (0.5 - k * 0.12); poly(c, [[x - q, y - u * s * (0.2 + k * 0.32)], [x, y - u * s * (0.85 + k * 0.32)], [x + q, y - u * s * (0.2 + k * 0.32)]], k === 2 ? '#e8ecff' : '#1c4a5a'); } };
    [[0.1, 0.85, 17], [0.2, 0.8, 12], [0.86, 0.84, 18], [0.74, 0.79, 12], [0.95, 0.8, 13]].forEach(([x, y, s]) => pine(x * w, y * h, s));
    const x = w * 0.5;
    const y = h * 0.84;
    const flick = 0.85 + 0.15 * sin(t * 6) * sin(t * 2.3);
    c.globalAlpha = 0.35 * flick;
    const glow = c.createRadialGradient(x, y - u * 5, 0, x, y - u * 5, u * 30);
    glow.addColorStop(0, '#ffb627');
    glow.addColorStop(1, 'rgba(255,182,39,0)');
    c.fillStyle = glow;
    c.fillRect(x - u * 30, y - u * 35, u * 60, u * 60);
    c.globalAlpha = 1;
    box(c, x - u * 11, y - u * 11, u * 22, u * 12, '#6b3a2e');
    for (let i = 1; i < 5; i++) { box(c, x - u * 11, y - u * (11 - i * 2.4), u * 22, u * 0.4, '#54291f'); }
    box(c, x + u * 5, y - u * 25, u * 3.4, u * 9, '#54291f');
    poly(c, [[x - u * 14.5, y - u * 10], [x, y - u * 23], [x + u * 14.5, y - u * 10]], '#eef1ff');
    poly(c, [[x - u * 9.6, y - u * 10.4], [x, y - u * 18.8], [x + u * 9.6, y - u * 10.4]], '#6b3a2e');
    const lit = `rgba(255, ${floor(190 + 20 * flick)}, 90, 1)`;
    box(c, x - u * 8.4, y - u * 8, u * 5, u * 4.6, lit, u * 0.4);
    box(c, x + u * 3.4, y - u * 8, u * 5, u * 4.6, lit, u * 0.4);
    box(c, x - u * 1.9, y - u * 8, u * 3.8, u * 9, '#3b1a16', u * 0.5);
    for (let i = 0; i < 6; i++) { const a = mod(t * 0.28 + i / 6, 1); disc(c, x + u * (6.6 + sin(a * 5) * 3 + a * 5), y - u * (26 + a * 22), u * (1 + a * 3.4), `rgba(235,238,255,${0.55 * (1 - a)})`); }
    for (let i = 0; i < 110; i++) { const s = 0.5 + rnd(i) * 1.1; disc(c, mod(rnd(i + 3) * w + sin(t * 0.7 + i) * u * 4 - t * u * 2 * s, w), mod(rnd(i + 6) * h + t * u * 9 * s, h), u * 0.45 * s, 'rgba(255,255,255,.9)'); }
}

export const FOOTAGE = {
    dunes: { name: 'Dune caravan', tag: 'Travel', draw: dunes },
    harbour: { name: 'Harbour at dusk', tag: 'City', draw: harbour },
    train: { name: 'Window seat', tag: 'Travel', draw: train },
    shore: { name: 'Shoreline from above', tag: 'Travel', draw: shore },
    ride: { name: 'Morning ride', tag: 'Sport', draw: ride },
    coffee: { name: 'Fresh pour', tag: 'Food', draw: coffee },
    crossing: { name: 'Four-way crossing', tag: 'City', draw: crossing },
    rain: { name: 'Rain on glass', tag: 'City', draw: rain },
    meadow: { name: 'Meadow in bloom', tag: 'Nature', draw: meadow },
    cabin: { name: 'Cabin lights', tag: 'Nature', draw: cabin },
};

/** Transparent overlays. They are drawn around the centre of the frame. */
export const STICKERS = {
    arrow: {
        name: 'Drawn arrow',
        draw(c, w, h, t, u) {
            const p = min(1, t / 0.6);
            const at = (k) => [w / 2 + u * (-24 + 44 * k), h / 2 + u * (14 - sin(k * PI) * 26)];
            line(c, Array.from({ length: 24 }, (_, i) => at(i / 23 * p)), '#ffb627', u * 3);
            if (p === 1) { const s = min(1, (t - 0.6) / 0.15); line(c, [[w / 2 + u * (20 - 11 * s), h / 2 + u * (14 - 5 * s)], [w / 2 + u * 20, h / 2 + u * 14], [w / 2 + u * (20 + 3 * s), h / 2 + u * (14 - 12 * s)]], '#ffb627', u * 3); }
        },
    },
    circle: {
        name: 'Hand circle',
        draw(c, w, h, t, u) {
            const p = min(1, t / 0.7);
            line(c, Array.from({ length: 50 }, (_, i) => { const a = -2 + i / 49 * p * 6.9; return [w / 2 + cos(a) * u * (27 + i * 0.05), h / 2 + sin(a) * u * (17 + i * 0.07)]; }), '#ff6b57', u * 2);
        },
    },
    confetti: {
        name: 'Confetti',
        draw(c, w, h, t, u) {
            const tones = ['#ff6b57', '#ffb627', '#3ed6a5', '#55b8ff', '#ffffff', '#8f7bff'];
            for (let i = 0; i < 90; i++) {
                const k = mod(t * (0.28 + rnd(i) * 0.2) + rnd(i + 9), 1);
                c.save();
                c.translate(rnd(i + 2) * w + sin(t * 2 + i) * u * 3, k * h * 1.2 - h * 0.1);
                c.rotate(t * 3 + i);
                c.scale(1, abs(sin(t * 5 + i)) + 0.1);
                box(c, -u * 1.2, -u * 0.8, u * 2.4, u * 1.6, tones[i % 6]);
                c.restore();
            }
        },
    },
    finder: {
        name: 'Viewfinder',
        draw(c, w, h, t, u) {
            const m = u * 7;
            const l = u * 11;
            [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]].forEach(([x, y, sx, sy]) => line(c, [[x + l * sx, y], [x, y], [x, y + l * sy]], '#fff', u * 0.8));
            mod(t, 1.2) < 0.75 && disc(c, m + u * 6, m + u * 6.4, u * 1.7, '#ff3b30');
            c.fillStyle = '#fff';
            c.font = `600 ${u * 4.4}px Figtree`;
            c.textAlign = 'left';
            c.textBaseline = 'middle';
            c.fillText('REC', m + u * 9.6, m + u * 6.6);
            line(c, [[w / 2 - u * 3, h / 2], [w / 2 + u * 3, h / 2]], 'rgba(255,255,255,.8)', u * 0.4);
            line(c, [[w / 2, h / 2 - u * 3], [w / 2, h / 2 + u * 3]], 'rgba(255,255,255,.8)', u * 0.4);
        },
    },
    burst: {
        name: 'Star burst',
        draw(c, w, h, t, u) {
            const s = min(1, t / 0.35);
            const r = u * 20 * (1 - (1 - s) ** 3) * (1 + 0.03 * sin(t * 5));
            poly(c, Array.from({ length: 28 }, (_, i) => { const a = i * PI / 14 + t * 0.5; const q = i % 2 ? r * 0.76 : r; return [w / 2 + cos(a) * q, h / 2 + sin(a) * q]; }), '#6554e5');
            c.fillStyle = '#fff';
            c.font = `800 ${r * 0.5}px "Bricolage Grotesque"`;
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText('WOW', w / 2, h / 2 + r * 0.03);
        },
    },
};
