/** Title styles, each with its own entrance. Drawn on canvas so preview and export match. */
const out = (p) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
const back = (p) => { const x = Math.min(1, Math.max(0, p)) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x * x; };

export const TEXT_STYLES = {
    title: { name: 'Title', sample: 'Big title', size: 13, font: (s) => `700 ${s}px "Familjen Grotesk"`, lead: 1.02 },
    lower: { name: 'Lower third', sample: 'Name\nRole or place', size: 6, font: (s) => `700 ${s}px Figtree`, lead: 1.3, align: 'left' },
    marker: { name: 'Marker', sample: 'Highlighted', size: 9, font: (s) => `700 ${s}px Figtree`, lead: 1.35 },
    serif: { name: 'Editorial', sample: 'A quiet line', size: 12, font: (s) => `italic 400 ${s}px "Instrument Serif"`, lead: 1.05 },
    type: { name: 'Typewriter', sample: 'Typed out', size: 6.5, font: (s) => `400 ${s}px "Special Elite"`, lead: 1.35 },
    stamp: { name: 'Stamp', sample: 'NEW', size: 14, font: (s) => `800 ${s}px "Bricolage Grotesque"`, lead: 1 },
    hand: { name: 'Handwritten', sample: 'Hello there', size: 13, font: (s) => `600 ${s}px Caveat`, lead: 1 },
    caption: { name: 'Caption', sample: 'Subtitle text', size: 5.4, font: (s) => `600 ${s}px Figtree`, lead: 1.3 },
};

export const FONTS = ['700 20px "Familjen Grotesk"', '700 20px Figtree', 'italic 400 20px "Instrument Serif"', '400 20px "Special Elite"', '800 20px "Bricolage Grotesque"', '600 20px Caveat'];

function wrap(c, content, max) {
    const lines = [];
    for (const paragraph of content.split('\n')) {
        let line = '';
        for (const word of paragraph.split(' ')) {
            const next = line ? `${line} ${word}` : word;
            if (line && c.measureText(next).width > max) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        lines.push(line);
    }
    return lines;
}

const isDark = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 130;
};

/** Draws around the origin. `age` and `left` are seconds since the clip started and until it ends. */
export function drawText(c, w, h, text, age, left) {
    const style = TEXT_STYLES[text.style] ?? TEXT_STYLES.title;
    const size = (Math.min(w, h) / 100) * style.size;
    c.font = style.font(size);
    c.textBaseline = 'middle';
    const lines = wrap(c, text.content || ' ', w * 0.86);
    const widths = lines.map((line) => c.measureText(line).width);
    const width = Math.max(...widths, 1);
    const lead = size * style.lead;
    const height = lead * lines.length;
    const y = (i) => (i - (lines.length - 1) / 2) * lead;
    const ink = isDark(text.color) ? '#ffffff' : '#190b2b';
    const outro = Math.min(1, left / 0.25);
    c.globalAlpha *= outro;
    c.fillStyle = text.color;
    c.textAlign = 'center';

    switch (text.style) {
        case 'lower': {
            const p = out(age / 0.5);
            const pad = size * 0.7;
            c.textAlign = 'left';
            c.beginPath();
            c.rect(-width / 2 - pad, -height / 2 - pad, (width + pad * 2) * p, height + pad * 2);
            c.clip();
            c.fillStyle = 'rgba(16, 7, 31, .82)';
            c.beginPath();
            c.roundRect(-width / 2 - pad, -height / 2 - pad * 0.7, width + pad * 2, height + pad * 1.4, size * 0.28);
            c.fill();
            lines.forEach((line, i) => {
                c.font = i ? `500 ${size * 0.74}px Figtree` : style.font(size);
                c.globalAlpha = i ? 0.8 * outro : outro;
                c.fillStyle = text.color;
                c.fillText(line, -width / 2 + (1 - out((age - 0.15 - i * 0.1) / 0.5)) * -size, y(i));
            });
            break;
        }
        case 'marker':
            lines.forEach((line, i) => {
                const p = out((age - i * 0.18) / 0.45);
                c.fillRect(-widths[i] / 2 - size * 0.25, y(i) - lead * 0.47, (widths[i] + size * 0.5) * p, lead * 0.94);
                c.save();
                c.beginPath();
                c.rect(-widths[i] / 2 - size * 0.25, y(i) - lead, (widths[i] + size * 0.5) * p, lead * 2);
                c.clip();
                c.fillStyle = ink;
                c.fillText(line, 0, y(i) + size * 0.04);
                c.restore();
                c.fillStyle = text.color;
            });
            break;
        case 'type': {
            let budget = Math.floor(age * 16);
            c.textAlign = 'left';
            shadow(c, size);
            lines.forEach((line, i) => {
                const shown = line.slice(0, Math.max(0, budget));
                c.fillText(shown, -widths[i] / 2, y(i));
                if (budget >= 0 && budget <= line.length && Math.floor(age * 2.5) % 2 === 0) {
                    c.fillRect(-widths[i] / 2 + c.measureText(shown).width + size * 0.08, y(i) - size * 0.42, size * 0.08, size * 0.8);
                }
                budget -= line.length;
            });
            break;
        }
        case 'stamp': {
            const p = Math.min(1, age / 0.22);
            const s = 1 + (1 - p) ** 2 * 1.6;
            c.globalAlpha *= p;
            c.rotate(-0.07);
            c.scale(s, s);
            c.lineWidth = size * 0.09;
            c.strokeStyle = text.color;
            c.beginPath();
            c.roundRect(-width / 2 - size * 0.4, -height / 2 - size * 0.22, width + size * 0.8, height + size * 0.4, size * 0.16);
            c.stroke();
            lines.forEach((line, i) => c.fillText(line, 0, y(i) + size * 0.04));
            break;
        }
        case 'caption':
            c.fillStyle = 'rgba(10, 5, 20, .78)';
            lines.forEach((line, i) => {
                c.beginPath();
                c.roundRect(-widths[i] / 2 - size * 0.45, y(i) - lead * 0.52, widths[i] + size * 0.9, lead * 1.04, size * 0.22);
                c.fill();
            });
            c.fillStyle = text.color;
            lines.forEach((line, i) => c.fillText(line, 0, y(i) + size * 0.04));
            break;
        case 'hand': {
            shadow(c, size);
            const p = out(age / 0.9);
            c.beginPath();
            c.rect(-width / 2 - size, -height / 2 - size, (width + size * 2) * p, height + size * 2);
            c.clip();
            c.rotate(-0.03);
            lines.forEach((line, i) => c.fillText(line, 0, y(i)));
            break;
        }
        default:
            shadow(c, size);
            lines.forEach((line, i) => {
                const p = text.style === 'title' ? back((age - i * 0.09) / 0.5) : out((age - i * 0.12) / 0.9);
                c.save();
                c.globalAlpha *= Math.min(1, Math.max(0, age - i * 0.09) / 0.2);
                c.fillText(line, 0, y(i) + (1 - p) * size * (text.style === 'title' ? 0.7 : 0.3));
                c.restore();
            });
    }
    return { width, height };
}

function shadow(c, size) {
    c.shadowColor = 'rgba(10, 4, 24, .45)';
    c.shadowBlur = size * 0.22;
    c.shadowOffsetY = size * 0.04;
}
