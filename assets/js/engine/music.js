/** Music and sound effects, synthesised in the browser. Each one is computed once, then kept. */
import { Tape } from './tape.js';

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const kick = (tape, at, gain = 0.7) => tape.voice({ freq: 130, slide: 42, at, length: 0.26, gain, attack: 0.002, release: 0.08 });
const hat = (tape, at, gain = 0.08) => tape.noise({ at, length: 0.05, gain, from: 8000, pan: 0.2 });
const snare = (tape, at, gain = 0.25) => {
    tape.noise({ at, length: 0.18, gain, type: 'bandpass', from: 1900 });
    tape.voice({ freq: 190, slide: 120, at, length: 0.1, gain: gain * 0.7, release: 0.04 });
};

/** `score(tape, beat)` writes `bars` bars of four beats. */
export const MUSIC = {
    paper: {
        name: 'Paper Route', mood: 'Bright, 112 bpm', bpm: 112, bars: 8,
        score(tape, beat) {
            const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]];
            const tune = [76, 79, 83, 79, 76, 74, 72, 74, 76, 76, 79, 84, 83, 79, 76, 74];
            for (let bar = 0; bar < 8; bar++) {
                const chord = chords[bar % 4];
                const at = bar * 4 * beat;
                for (let s = 0; s < 8; s++) {
                    tape.voice({ type: 'triangle', freq: hz(chord[(s * 3) % 4] + 12), at: at + (s * beat) / 2, length: 0.22, gain: 0.13, release: 0.12, pan: s % 2 ? 0.35 : -0.35 });
                    hat(tape, at + (s * beat) / 2 + beat / 4, 0.05);
                }
                [0, 1.5, 2, 3.5].forEach((b) => tape.voice({ type: 'triangle', freq: hz(chord[0] - 24), at: at + b * beat, length: beat * 0.45, gain: 0.3, release: 0.08 }));
                [0, 2].forEach((b) => kick(tape, at + b * beat, 0.5));
                [1, 3].forEach((b) => snare(tape, at + b * beat, 0.2));
                if (bar >= 2) {
                    [0, 1, 1.5, 3].forEach((b, i) => tape.voice({ type: 'square', freq: hz(tune[(bar * 4 + i) % 16]), at: at + b * beat, length: 0.24, gain: 0.07, release: 0.12, cutoff: 2600 }));
                }
            }
        },
    },
    tide: {
        name: 'Slow Tide', mood: 'Calm, 72 bpm', bpm: 72, bars: 4,
        score(tape, beat) {
            [[50, 57, 61, 66], [47, 54, 59, 62], [43, 50, 59, 66], [45, 52, 57, 61]].forEach((chord, bar) => {
                const at = bar * 4 * beat;
                chord.forEach((n, i) => [-7, 7].forEach((detune) => tape.voice({ type: 'sawtooth', freq: hz(n + (i ? 0 : -12)), at, length: 4 * beat, gain: 0.08, attack: 0.9, release: 0.9, detune, cutoff: 780, pan: detune / 14 })));
                [0, 1.5, 2.5, 3].forEach((b, i) => tape.voice({ freq: hz(chord[(i + bar) % 4] + 24), at: at + b * beat, length: 0.9, gain: 0.11, release: 0.7 }));
            });
        },
    },
    night: {
        name: 'Night Shift', mood: 'Laid back, 84 bpm', bpm: 84, bars: 4,
        score(tape, beat) {
            [[53, 56, 60, 63], [58, 62, 65, 68], [51, 55, 58, 62], [48, 52, 55, 58]].forEach((chord, bar) => {
                const at = bar * 4 * beat;
                [0, 2.5].forEach((b) => chord.forEach((n, i) => tape.voice({ type: 'triangle', freq: hz(n + 12), at: at + b * beat + i * 0.012, length: beat * 1.3, gain: 0.1, release: 0.5, cutoff: 1500, pan: (i - 1.5) / 5 })));
                [0, 1.75, 2.5].forEach((b) => tape.voice({ freq: hz(chord[0] - 12), at: at + b * beat, length: beat * 0.6, gain: 0.32, release: 0.12 }));
                [0, 1.75, 2.5].forEach((b) => kick(tape, at + b * beat, 0.5));
                [1, 3].forEach((b) => snare(tape, at + b * beat, 0.26));
                for (let s = 0; s < 8; s++) {
                    hat(tape, at + (Math.floor(s / 2) + (s % 2 ? 0.6 : 0)) * beat, s % 2 ? 0.035 : 0.06);
                }
            });
        },
    },
    kickoff: {
        name: 'Kick-off', mood: 'Driving, 126 bpm', bpm: 126, bars: 8,
        score(tape, beat) {
            const roots = [45, 45, 41, 41, 48, 48, 43, 43];
            for (let bar = 0; bar < 8; bar++) {
                const at = bar * 4 * beat;
                for (let b = 0; b < 4; b++) {
                    kick(tape, at + b * beat, 0.65);
                    hat(tape, at + (b + 0.5) * beat, 0.11);
                    if (b % 2) {
                        snare(tape, at + b * beat, 0.22);
                    }
                }
                for (let s = 0; s < 16; s++) {
                    if (s % 4) {
                        tape.voice({ type: 'sawtooth', freq: hz(roots[bar] - 12), at: at + (s * beat) / 4, length: beat / 5, gain: 0.24, release: 0.04, cutoff: 420 + (s % 8) * 90 });
                    }
                    tape.voice({ type: 'square', freq: hz(roots[bar] + [24, 31, 36, 39][(s * 3) % 4]), at: at + (s * beat) / 4, length: 0.09, gain: 0.04 + (s % 3 ? 0 : 0.03), release: 0.06, cutoff: 3000, pan: s % 2 ? 0.4 : -0.4 });
                }
            }
        },
    },
};

export const EFFECTS = {
    whoosh: { name: 'Whoosh', length: 0.9, make: (tape) => tape.noise({ at: 0, length: 0.8, gain: 0.8, type: 'bandpass', from: 300, to: 4200, q: 1.4, attack: 0.35 }) },
    clap: {
        name: 'Clapperboard', length: 0.5,
        make(tape) {
            tape.noise({ at: 0, length: 0.12, gain: 1.4, type: 'bandpass', from: 1500, q: 0.7 });
            tape.voice({ type: 'square', freq: 420, slide: 160, at: 0, length: 0.07, gain: 0.4, release: 0.04 });
        },
    },
    pop: { name: 'Pop', length: 0.25, make: (tape) => tape.voice({ freq: 320, slide: 1150, at: 0, length: 0.09, gain: 0.6, release: 0.05 }) },
    ding: { name: 'Ding', length: 1.8, make: (tape) => [1, 2.76, 5.4].forEach((k, i) => tape.voice({ freq: 880 * k, at: 0, length: 0.25, gain: 0.35 / (i + 1), release: 1.4 - i * 0.4 })) },
    shutter: { name: 'Shutter', length: 0.3, make: (tape) => [0, 0.09].forEach((at) => tape.noise({ at, length: 0.05, gain: 1.2, type: 'bandpass', from: 3400, q: 0.9 })) },
    rise: {
        name: 'Riser', length: 2.2,
        make(tape) {
            tape.noise({ at: 0, length: 2, gain: 0.4, type: 'bandpass', from: 260, to: 7000, q: 2, attack: 1.9 });
            tape.voice({ type: 'sawtooth', freq: 90, slide: 720, at: 0, length: 2, gain: 0.16, attack: 1.7, cutoff: 1800 });
        },
    },
};

const cache = new Map();

function render(kind, name) {
    if (kind === 'sfx') {
        const tape = new Tape(EFFECTS[name].length, false);
        EFFECTS[name].make(tape);
        return tape.render();
    }
    const { bpm, bars, score } = MUSIC[name];
    const tape = new Tape((bars * 4 * 60) / bpm, true);
    score(tape, 60 / bpm);
    return tape.render();
}

/** @returns {Promise<AudioBuffer>} */
export function synth(kind, name) {
    const key = `${kind}:${name}`;
    if (!cache.has(key)) {
        cache.set(key, render(kind, name));
    }
    return cache.get(key);
}
