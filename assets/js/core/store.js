import { Emitter } from './emitter.js';
import { find, lengthOf } from './project.js';

const HISTORY = 120;
const MERGE_MS = 900;

/** Holds the open project, the selection and the undo history. */
export class Store extends Emitter {
    project = { id: null, name: 'Untitled video', ratio: '16:9', clips: [] };
    selected = null;
    #past = [];
    #future = [];
    #lastKey = null;
    #lastAt = 0;

    open(project) {
        this.project = structuredClone(project);
        this.selected = null;
        this.#past = [];
        this.#future = [];
        this.#lastKey = null;
        this.emit('open');
        this.emit('change', { saved: true });
        this.emit('select');
    }

    get length() {
        return lengthOf(this.project);
    }

    get clip() {
        return this.selected ? find(this.project, this.selected) : null;
    }

    /**
     * Applies a change and records it for undo. Changes that share a key and follow each
     * other quickly (a slider being dragged) become a single undo step.
     */
    edit(change, key = null) {
        const now = performance.now();
        const merge = key && key === this.#lastKey && now - this.#lastAt < MERGE_MS;
        if (!merge) {
            this.#past.push(this.#snapshot());
            this.#past.length > HISTORY && this.#past.shift();
        }
        this.#lastKey = key;
        this.#lastAt = now;
        this.#future = [];
        const result = change(this.project);
        this.#changed();
        return result;
    }

    /** Starts a gesture: `update` can run many times, and the whole gesture is one undo step. */
    gesture() {
        const origin = this.#snapshot();
        return {
            update: (change) => {
                Object.assign(this.project, structuredClone(origin));
                change(this.project);
                this.emit('change', { live: true });
            },
            commit: () => {
                this.#past.push(origin);
                this.#future = [];
                this.#lastKey = null;
                this.#changed();
            },
            cancel: () => {
                Object.assign(this.project, origin);
                this.emit('change', { live: true });
            },
        };
    }

    select(id) {
        if (id !== this.selected) {
            this.selected = id;
            this.emit('select');
        }
    }

    get canUndo() {
        return this.#past.length > 0;
    }

    get canRedo() {
        return this.#future.length > 0;
    }

    undo() {
        this.#travel(this.#past, this.#future);
    }

    redo() {
        this.#travel(this.#future, this.#past);
    }

    #travel(from, to) {
        if (!from.length) {
            return;
        }
        to.push(this.#snapshot());
        Object.assign(this.project, from.pop());
        this.#lastKey = null;
        this.#changed();
    }

    #snapshot() {
        const { name, ratio, clips } = this.project;
        return structuredClone({ name, ratio, clips });
    }

    #changed() {
        if (this.selected && !find(this.project, this.selected)) {
            this.selected = null;
            this.emit('select');
        }
        this.emit('change', {});
    }
}
