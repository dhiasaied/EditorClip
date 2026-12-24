/**
 * Colour looks: a canvas filter plus tint layers. Browsers without canvas filters
 * (Safari) still get the tints, which carry most of the mood.
 */
export const LOOKS = {
    none: { name: 'Original' },
    mono: { name: 'Mono', filter: 'grayscale(1) contrast(1.15)', tints: [['#808080', 'saturation', 1]] },
    gold: { name: 'Gold hour', filter: 'sepia(.25) saturate(1.25)', tints: [['#ff9a3c', 'soft-light', 0.5]] },
    dusk: { name: 'Dusk', filter: 'saturate(1.1) contrast(1.05)', tints: [['#6a3df0', 'soft-light', 0.65], ['#ff5d8f', 'screen', 0.08]] },
    mint: { name: 'Mint', filter: 'saturate(.85) brightness(1.05)', tints: [['#3ed6a5', 'soft-light', 0.45]] },
    film: { name: 'Film', filter: 'contrast(.92) saturate(.8)', tints: [['#f3e2c0', 'multiply', 0.55], ['#16324f', 'screen', 0.35]] },
    punch: { name: 'Punch', filter: 'contrast(1.25) saturate(1.45)', tints: [] },
    fade: { name: 'Washed', filter: 'contrast(.78) brightness(1.1) saturate(.7)', tints: [['#cfc8ff', 'screen', 0.14]] },
    night: { name: 'Night', filter: 'brightness(.72) contrast(1.15) saturate(.8)', tints: [['#1b3cff', 'soft-light', 0.55]] },
};

export function gradeOf(clip) {
    const look = LOOKS[clip.look] ?? LOOKS.none;
    const { light = 0, contrast = 0, colour = 0, warmth = 0 } = clip.adjust ?? {};
    const filter = [look.filter];
    light && filter.push(`brightness(${1 + light * 0.6})`);
    contrast && filter.push(`contrast(${1 + contrast * 0.6})`);
    colour && filter.push(`saturate(${1 + colour})`);
    const tints = [...(look.tints ?? [])];
    warmth && tints.push([warmth > 0 ? '#ff8a1f' : '#1f7bff', 'soft-light', Math.abs(warmth) * 0.7]);
    return { filter: filter.filter(Boolean).join(' '), tints };
}
