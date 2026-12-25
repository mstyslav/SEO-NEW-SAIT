/**
 * Pure rules of the frameless glazing configurator: systems, size limits, sash layout and price.
 * No DOM and no three.js here — covered by scripts/test-glazing-configurator.mjs.
 *
 * Limits repeat the specs of src/data/frameless-catalog.ts (the test keeps them in sync).
 * Price: the same formula and tariffs as the previous calculator (tariffs.json ×
 * frameless-glazing.json multipliers). Only single-glass folding / sliding systems are priced,
 * the same list as CARD_SYSTEM_PRICE in src/pricing/calculated-prices.ts; everything else is
 * "price on request" — never a made-up number.
 */

const sys = (id, name, type, maxSash, maxHeight, glassMm, priced = true) =>
  ({ id, name, type, maxSash, maxHeight, glassMm, priced });

export const SYSTEMS = [
  sys('sliding-slim', 'SLIDING SLIM', 'sliding', 900, 3000, '8 / 10'),
  sys('sliding-smart', 'SLIDING SMART', 'sliding', 1200, 3000, '8 / 10'),
  sys('sliding-track', 'SLIDING TRACK', 'sliding', 1300, 3000, '8 / 10'),
  sys('sliding-next', 'SLIDING NEXT', 'sliding', 1100, 3000, '10'),
  sys('sliding-next-flat', 'SLIDING NEXT FLAT', 'sliding', 1100, 3000, '10'),
  sys('sliding-next-all-glass', 'SLIDING NEXT ALL GLASS', 'sliding', 1100, 3000, '10'),
  sys('sliding-max-slim', 'SLIDING MAX SLIM', 'sliding', 1300, 3000, '20', false),
  sys('tiara-max', 'TIARA MAX', 'folding', 650, 3000, '10'),
  sys('tiara-max-slim', 'TIARA MAX SLIM', 'folding', 650, 2700, '10'),
  sys('tiara-max-flat', 'TIARA MAX FLAT', 'folding', 650, 2700, '10'),
  sys('tiara-max-zero', 'TIARA MAX ZERO', 'folding', 650, 2700, '10'),
  sys('optima', 'OPTIMA', 'folding', 650, 2000, '8'),
  sys('tiara-twin', 'TIARA TWIN', 'folding', 650, 2500, '28', false),
  sys('giliotina-mono', 'GILIOTINA MONO', 'guillotine', 3000, 3000, '8', false),
  sys('giliotina-twin', 'GILIOTINA TWIN', 'guillotine', 4000, 3500, '22', false),
  // Not catalog systems: a fixed glazed wall (no tariff yet) and a wall left open.
  sys('fixed', '', 'fixed', 1000, 3000, '10', false),
  sys('none', '', 'none', 10000, 3500, '')
];

export const TYPES = ['sliding', 'fixed', 'none', 'folding', 'guillotine'];
/** Footprint of the glazing: which walls exist. Four walls only make sense on a terrace. */
export const SHAPES = {
  straight: ['front'],
  left: ['front', 'left'],
  right: ['front', 'right'],
  u: ['front', 'left', 'right'],
  box: ['front', 'left', 'right', 'back']
};
export const ENVIRONMENTS = ['terrace', 'interior'];
export const OPENINGS = ['left', 'center', 'right'];
export const LIMITS = { minWidth: 1000, maxWidth: 10000, minHeight: 1000 };
/** Narrowest sash the configurator offers, mm. */
const MIN_SASH = 400;
/** Sliding systems run on 3 or 5 tracks, so one parking side holds at most 5 sashes. */
const TRACKS_PER_SIDE = 5;
const MAX_SASHES = 16;

export const getSystem = (id) => SYSTEMS.find((s) => s.id === id) ?? SYSTEMS.find((s) => s.id === 'sliding-next');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toInt = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : fallback);

/** Turns any user / URL input into a buildable configuration. `notes` lists what had to change. */
export function normalize(input) {
  const system = getSystem(input.system);
  const notes = [];
  const rawW = toInt(input.width, 5000);
  const rawH = toInt(input.height, 2500);
  const width = clamp(rawW, LIMITS.minWidth, LIMITS.maxWidth);
  const height = clamp(rawH, LIMITS.minHeight, system.maxHeight);
  if (width !== rawW) notes.push('width');
  if (height !== rawH) notes.push('height');

  let opening = OPENINGS.includes(input.opening) ? input.opening : 'left';
  let minSashes;
  let maxSashes;
  let sashes;

  if (system.type === 'none') {
    minSashes = maxSashes = sashes = 0;
  } else if (system.type === 'fixed') {
    minSashes = maxSashes = sashes = Math.ceil(width / system.maxSash);
  } else if (system.type === 'guillotine') {
    // A module is a vertical stack of 3 panels; wide openings take several modules side by side.
    const modules = Math.ceil(width / system.maxSash);
    opening = 'center';
    minSashes = maxSashes = sashes = modules;
  } else {
    minSashes = Math.max(2, Math.ceil(width / system.maxSash));
    maxSashes = Math.max(minSashes, Math.min(MAX_SASHES, Math.floor(width / MIN_SASH)));
    if (system.type === 'sliding') {
      if (minSashes > TRACKS_PER_SIDE && minSashes <= TRACKS_PER_SIDE * 2 && opening !== 'center') {
        opening = 'center';
        notes.push('center');
      }
      const cap = opening === 'center' ? TRACKS_PER_SIDE * 2 : TRACKS_PER_SIDE;
      if (minSashes > cap) notes.push('split');
      maxSashes = Math.max(minSashes, Math.min(maxSashes, cap));
    }
    const wanted = toInt(input.sashes, Math.max(minSashes, Math.min(maxSashes, Math.round(width / Math.min(1000, system.maxSash)))));
    sashes = clamp(wanted, minSashes, maxSashes);
  }

  const tracks = system.type === 'sliding'
    ? (Math.ceil(sashes / (opening === 'center' ? 2 : 1)) <= 3 ? 3 : 5)
    : 0;

  return {
    type: system.type,
    system: system.id,
    width,
    height,
    sashes,
    minSashes,
    maxSashes,
    sashWidth: sashes ? Math.round(width / sashes) : 0,
    opening,
    tracks,
    notes
  };
}

/** Price in UAH, or null when the system has no published tariff. */
export function price(config, { installation }, rates) {
  const system = getSystem(config.system);
  const areaM2 = system.type === 'none' ? 0 : (config.width / 1000) * (config.height / 1000);
  if (system.type === 'none') return { areaM2, priced: true, productUah: 0, installationUah: 0, totalUah: 0 };
  if (!system.priced) return { areaM2, priced: false };
  const multiplier = rates.multipliers[system.type];
  const productUah = Math.round(areaM2 * rates.productUsdM2 * multiplier * rates.usdRateUah);
  const installationUah = installation ? Math.round(areaM2 * rates.installationUsdM2 * (rates.installationRateUah ?? rates.usdRateUah)) : 0;
  return { areaM2, priced: true, productUah, installationUah, totalUah: productUah + installationUah };
}

/**
 * Whole project: every wall of the shape, sharing one height (the lowest system limit wins).
 * `state.walls[id]` = { system, width, sashes, opening }.
 */
export function project(state, rates) {
  const ids = SHAPES[state.shape] ?? SHAPES.straight;
  const limit = Math.min(...ids.map((id) => getSystem(state.walls[id].system).maxHeight));
  const height = clamp(toInt(state.height, 2500), LIMITS.minHeight, limit);
  // Opposite walls of one footprint have one length.
  const same = { back: 'front', right: ids.includes('left') ? 'left' : 'right' };
  const walls = ids.map((id) => {
    const config = normalize({ ...state.walls[id], width: state.walls[same[id] ?? id].width, height });
    return { id, ...config, price: price(config, state, rates) };
  });
  const priced = walls.every((w) => w.price.priced);
  const sum = (key) => walls.reduce((total, w) => total + (w.price[key] ?? 0), 0);
  return {
    height,
    walls,
    areaM2: sum('areaM2'),
    priced,
    productUah: sum('productUah'),
    installationUah: sum('installationUah'),
    // With an unpriced wall this is only the calculated part, never the total.
    totalUah: sum('totalUah')
  };
}
