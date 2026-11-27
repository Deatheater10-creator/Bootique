// Cost labels shown while mock mode is off or unknown. Wording is placeholder.
export const TRIPO_LABEL = 'about 20–55 credits';

export const COSTS = {
  concept: { images: 1 },
  alteration: { images: 1 },
  sides: { images: 3 },
  forge: { tripoLabel: TRIPO_LABEL },
};

/** Forge needs one image per missing side (0 to 3), plus Tripo credits. */
export function forgeCost(missingSidesCount = 0) {
  const n = Math.min(3, Math.max(0, Math.floor(Number(missingSidesCount) || 0)));
  return { images: n, tripoLabel: TRIPO_LABEL };
}

const images = (n) => `${n} image${n === 1 ? '' : 's'}`;

/** action: 'concept' | 'alteration' | 'sides' | 'forge'; opts.missing is used for forge. */
export function costLabel(action, { missing = 0 } = {}) {
  if (action === 'forge') {
    const c = forgeCost(missing);
    return c.images > 0 ? `${images(c.images)} + ${c.tripoLabel}` : c.tripoLabel;
  }
  const c = COSTS[action];
  if (!c || c.images === undefined) throw new Error(`Unknown action: ${action}`);
  return images(c.images);
}
