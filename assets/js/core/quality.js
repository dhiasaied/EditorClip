/** Picks render settings from what the device says about itself. The world lowers them further if frames are late. */
export function quality() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const small = Math.min(screen.width, screen.height) < 600;
    const modest = (navigator.hardwareConcurrency ?? 4) <= 4 || (navigator.deviceMemory ?? 8) <= 4;
    if (small || (coarse && modest)) {
        return { maxRatio: 1.75, shadow: 1024, screen: 50 };
    }
    return modest ? { maxRatio: 1.25, shadow: 1536, screen: 60 } : { maxRatio: 1.6, shadow: 2048, screen: 70 };
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function hasWebGL() {
    try {
        return Boolean(document.createElement('canvas').getContext('webgl2'));
    } catch {
        return false;
    }
}
