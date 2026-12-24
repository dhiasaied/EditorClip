// Writes data/templates.json. Run with: node tools/templates.mjs
import { writeFileSync } from 'node:fs';
import { makeClip } from '../assets/js/core/project.js';

const build = (slug, name, ratio, about, rows) => {
    let n = 0;
    const clips = [];
    const add = (row, fields) => clips.push(makeClip({ id: `${slug.replace(/[^a-z]/g, '').slice(0, 8)}${String(++n).padStart(2, '0')}`, row, ...fields }));
    let at = 0;
    for (const [key, length, extra = {}] of rows.video) {
        add('video', { source: key.includes(':') ? key : `stock:${key}`, start: at, length, ...extra });
        at = Math.round((at + length) * 1000) / 1000;
    }
    for (const [content, style, start, length, extra = {}] of rows.text ?? []) {
        const { color = '#ffffff', ...rest } = extra;
        add('text', { source: 'text', start, length, text: { content, style, color }, ...rest });
    }
    for (const [key, start, length, extra = {}] of rows.overlay ?? []) {
        add('overlay', { source: key, start, length, ...extra });
    }
    add('music', { source: `music:${rows.music}`, start: 0, length: at, volume: 0.8, fadeOut: 1.2 });
    for (const [key, start, length] of rows.voice ?? []) {
        add('voice', { source: `sfx:${key}`, start, length });
    }
    return { slug, name, ratio, about, clips };
};
const join = (type, length = 0.7) => ({ join: { type, length } });

const templates = [
    build('weekend', 'Weekend film', '16:9', 'Five places, one title, a bright tune.', {
        video: [['shore', 4], ['ride', 3.4, join('slide')], ['coffee', 3, join('iris')], ['train', 3.6, join('wipe')], ['harbour', 4, { ...join('dissolve', 1), fadeOut: 0.8 }]],
        text: [['Weekend film', 'title', 0.5, 2.8], ['Saturday\nAlong the canal', 'lower', 4.6, 2.4, { frame: { x: -0.27, y: 0.32 } }], ['One more cup', 'hand', 8, 2, { frame: { y: -0.36 }, color: '#2a1346' }], ['Home by dark', 'serif', 14.6, 2.8]],
        overlay: [['sticker:circle', 5, 1.9, { frame: { x: -0.02, y: 0.12, scale: 1.25 } }]],
        music: 'paper',
        voice: [['whoosh', 3.7, 0.9], ['pop', 7.4, 0.25], ['whoosh', 10.1, 0.9]],
    }),
    build('citystory', 'City story', '9:16', 'A vertical cut with stamped words on the beat.', {
        video: [['crossing', 3], ['rain', 3, join('dip', 0.6)], ['harbour', 4, join('zoom')]],
        text: [['CITY', 'stamp', 0.3, 2.4, { frame: { y: -0.3 } }], ['never quite asleep', 'marker', 3.5, 2.2, { color: '#ffb627', frame: { y: 0.28 } }], ['See you\ntomorrow', 'title', 7, 2.8, { frame: { y: -0.22 } }]],
        overlay: [['sticker:finder', 0, 3]],
        music: 'kickoff',
        voice: [['shutter', 0.3, 0.3], ['whoosh', 5.6, 0.9]],
    }),
    build('cafe', 'Café opening', '1:1', 'A square post with a date and an address.', {
        video: [['coffee', 4.5], ['meadow', 3, join('iris')], ['color:#ffb627', 3.5, join('slide')]],
        text: [['Fresh every morning', 'marker', 0.6, 3.4, { frame: { y: -0.36 }, color: '#6554e5' }], ['Open from\nSaturday', 'title', 7.9, 2.9, { color: '#2a1346' }]],
        overlay: [['sticker:burst', 8.6, 2.3, { frame: { x: 0.31, y: 0.3, scale: 0.7, turn: 10 } }]],
        music: 'paper',
        voice: [['ding', 7.6, 1.8]],
    }),
    build('quote', 'Quiet words', '4:5', 'A line of text over rain. Change the words and post it.', {
        video: [['rain', 8, { look: 'dusk', fadeIn: 0.8, fadeOut: 0.8 }]],
        text: [['Slow is smooth.\nSmooth is fast.', 'serif', 0.8, 6.6]],
        music: 'tide',
    }),
    build('diary', 'Travel diary', '16:9', 'Typed notes, warm film colour, slow dissolves.', {
        video: [['train', 4.5, { look: 'film' }], ['dunes', 4.5, { look: 'film', ...join('dissolve', 1) }], ['shore', 4, { look: 'gold', ...join('dissolve', 1) }], ['cabin', 4.5, { ...join('dissolve', 1), fadeOut: 1 }]],
        text: [['Day 1. Window seat.', 'type', 0.6, 3.6, { frame: { y: -0.12 } }], ['Day 4. Nobody for miles.', 'type', 5.2, 3.6, { frame: { y: -0.3 } }], ['Day 9. Too warm to write.', 'type', 9.6, 3.2, { frame: { y: 0.1 } }], ['Day 15. Snow.', 'type', 13.8, 3.2, { frame: { y: -0.3 } }]],
        music: 'night',
        voice: [['shutter', 4.5, 0.3], ['shutter', 9, 0.3]],
    }),
    build('winter', 'Winter greeting', '9:16', 'A card that moves, with room for a name.', {
        video: [['cabin', 7, { fadeIn: 0.6 }], ['color:#6554e5', 3, join('iris', 1)]],
        text: [['Warm wishes', 'hand', 0.8, 5.4, { frame: { y: -0.3 } }], ['from all of us', 'serif', 7.6, 2.4]],
        overlay: [['sticker:confetti', 7.2, 2.8]],
        music: 'tide',
        voice: [['ding', 7, 1.8]],
    }),
];
writeFileSync(new URL('../data/templates.json', import.meta.url), `${JSON.stringify(templates, null, 1)}\n`);
