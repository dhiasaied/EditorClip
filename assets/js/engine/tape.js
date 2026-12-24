export const RATE = 44100;
const TAU = Math.PI * 2;

const WAVES = {
    sine: (p) => Math.sin(p * TAU),
    triangle: (p) => 1 - 4 * Math.abs(p - 0.5),
    square: (p) => (p < 0.5 ? 0.8 : -0.8),
    sawtooth: (p) => 2 * p - 1,
};

/**
 * The tape a score is written on. Notes are only noted down at first; `render` computes them
 * one by one, for exactly as long as they sound. On a loop, tails wrap around to the beginning.
 */
export class Tape {
    #notes = [];

    constructor(seconds, loops) {
        this.length = Math.round(seconds * RATE);
        this.loops = loops;
        this.left = new Float32Array(this.length);
        this.right = new Float32Array(this.length);
    }

    /** @returns {Promise<AudioBuffer>} */
    async render() {
        let breath = performance.now();
        for (const note of this.#notes) {
            note();
            if (performance.now() - breath > 10) {
                await new Promise((resolve) => setTimeout(resolve));
                breath = performance.now();
            }
        }
        const buffer = new AudioBuffer({ length: this.length, numberOfChannels: 2, sampleRate: RATE });
        [this.left, this.right].forEach((side, channel) => buffer.copyToChannel(side.map((x) => Math.tanh(x * 1.1)), channel));
        return buffer;
    }

    /** Mixes `count` samples starting at `at` seconds. `pan` runs from -1 to 1. */
    #write(at, count, pan, sample) {
        const from = Math.round(at * RATE);
        const l = Math.min(1, 1 - pan);
        const r = Math.min(1, 1 + pan);
        for (let i = 0; i < count; i++) {
            let k = from + i;
            if (k >= this.length) {
                if (!this.loops) {
                    break;
                }
                k %= this.length;
            }
            const x = sample(i);
            this.left[k] += x * l;
            this.right[k] += x * r;
        }
    }

    /** One pitched note. `slide` bends it to another frequency, `cutoff` softens it. */
    voice({ type = 'sine', freq, at, length, gain = 0.2, attack = 0.01, release = 0.1, detune = 0, slide = null, cutoff = null, pan = 0 }) {
        this.#notes.push(() => {
            const wave = WAVES[type];
            const hold = Math.max(attack, length - release) * RATE;
            const rise = attack * RATE;
            const fall = (release / 3) * RATE;
            const count = Math.round((length + release * 1.6) * RATE);
            const bend = slide ? (slide / freq) ** (1 / (length * RATE)) : 1;
            const smooth = cutoff ? 1 - Math.exp((-TAU * cutoff) / RATE) : 1;
            let step = (freq * 2 ** (detune / 1200)) / RATE;
            let phase = 0;
            let a = 0;
            let b = 0;
            this.#write(at, count, pan, (i) => {
                phase += step;
                phase -= Math.floor(phase);
                if (i < length * RATE) {
                    step *= bend;
                }
                a += (wave(phase) - a) * smooth;
                b += (a - b) * smooth;
                const level = i < rise ? i / rise : i < hold ? 1 : Math.exp((hold - i) / fall);
                return b * level * gain;
            });
        });
    }

    /** Filtered noise whose pitch can sweep `from` one frequency `to` another. */
    noise({ at, length, gain = 0.2, type = 'highpass', from = 6000, to = from, q = 0.8, attack = 0.001, pan = 0 }) {
        this.#notes.push(() => {
            const count = Math.round(length * RATE);
            const rise = attack * RATE;
            let seed = 7 + Math.round(at * 1000);
            let low = 0;
            let band = 0;
            let f = 0;
            this.#write(at, count, pan, (i) => {
                if (i % 32 === 0) {
                    f = 2 * Math.sin(Math.PI * Math.min(0.16, (from * (to / from) ** (i / count)) / RATE));
                }
                seed = (seed * 16807) % 2147483647;
                low += f * band;
                const high = (seed / 2147483647) * 2 - 1 - low - band / q;
                band += f * high;
                const level = i < rise ? i / rise : Math.exp((-6.5 * (i - rise)) / Math.max(1, count - rise));
                return (type === 'bandpass' ? band : high) * level * gain;
            });
        });
    }
}
