/**
 * Where the camera stands. Each view keeps an area of w × h units in frame, looking at (x, y, z)
 * from an azimuth and an elevation in degrees. `inset` leaves room for text, as a share of the window.
 */
export const HOME = {
    wide: [
        { x: -0.1, y: 1.5, z: 0.9, az: -27, el: 20, w: 12.4, h: 7.4, inset: { l: 0.375, r: 0, t: 0.06, b: 0 } },
        { x: 0.1, y: 0.75, z: 1.2, az: 9, el: 45, w: 10.9, h: 6.4, inset: { l: 0.335, r: 0, t: 0.13, b: 0 } },
        { x: -0.3, y: 1.7, z: 1.9, az: 24, el: 27, w: 9.6, h: 7.4, inset: { l: 0, r: 0.36, t: 0.06, b: 0 } },
        { x: -0.6, y: 0.55, z: 2.3, az: -56, el: 17, w: 8.6, h: 4.6, inset: { l: 0.4, r: 0, t: 0.1, b: 0 } },
        { x: 0, y: 2.0, z: -0.8, az: 12, el: 7, w: 9, h: 5.9, inset: { l: 0, r: 0.36, t: 0.06, b: 0 } },
    ],
    tall: [
        { x: 0, y: 1.9, z: 0.8, az: -22, el: 24, w: 7.6, h: 7.2, inset: { l: 0, r: 0, t: 0.46, b: 0.02 } },
        { x: 0, y: 0.6, z: 1.4, az: 10, el: 46, w: 6.6, h: 4.8, inset: { l: 0, r: 0, t: 0.42, b: 0.03 } },
        { x: 0, y: 1.8, z: 1.9, az: 18, el: 30, w: 6.9, h: 7.6, inset: { l: 0, r: 0, t: 0.44, b: 0.02 } },
        { x: 0, y: 1.1, z: 2.1, az: -42, el: 24, w: 5.6, h: 4.4, inset: { l: 0, r: 0, t: 0.44, b: 0.02 } },
        { x: 0, y: 2.3, z: -0.8, az: 8, el: 8, w: 7.3, h: 5.6, inset: { l: 0, r: 0, t: 0.42, b: 0.02 } },
    ],
};

/** Which props stand on the table at each stop. They step aside where the copy needs the room. */
export const PROPS = { clapper: [1, 0, 1, 0, 0], headphones: [1, 0, 0, 1, 0] };

export const EDIT = {
    wide: {
        desk: { x: 0, y: 1.62, z: 1.05, az: 0, el: 37, w: 10.9, h: 6.7 },
        timeline: { x: 0, y: 0.1, z: 1.9, az: 0, el: 80, w: 10.9, h: 5 },
        console: { x: 0, y: 1.5, z: 2.5, az: 0, el: 34, w: 8.8, h: 7.4 },
    },
    tall: {
        desk: { x: 0, y: 1.75, z: 1.05, az: 0, el: 42, w: 5.5, h: 7.4 },
        timeline: { x: 0, y: 0.1, z: 1.7, az: 0, el: 80, w: 5.5, h: 4.8 },
        console: { x: 0, y: 1.6, z: 2.6, az: 0, el: 38, w: 6.6, h: 8.4 },
    },
};
