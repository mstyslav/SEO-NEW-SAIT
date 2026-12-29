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

// `unlisted`: not offered in the list, still opens from links of the system pages and from projects
// already shared. Folding offered: MOMENTUM, ATRIUM, and (priced by the owner 2026-12-26) TIARA MAX and TWIN.
export const SYSTEMS = [
  sys('sliding-slim', 'SLIDING SLIM', 'sliding', 900, 3000, '10'),
  sys('sliding-smart', 'SLIDING SMART', 'sliding', 1200, 3000, '10'),
  sys('sliding-track', 'SLIDING TRACK', 'sliding', 1300, 3000, '10'),
  sys('sliding-next', 'SLIDING NEXT', 'sliding', 1200, 3000, '10'),
  sys('sliding-next-flat', 'SLIDING NEXT FLAT', 'sliding', 1200, 3000, '10'),
  sys('sliding-next-all-glass', 'SLIDING NEXT ALL GLASS', 'sliding', 1200, 3000, '10'),
  sys('sliding-max-slim', 'SLIDING MAX SLIM', 'sliding', 1500, 3000, '20'),
  sys('sliding-max-track', 'SLIDING MAX TRACK', 'sliding', 1500, 3000, '20'),
  sys('tiara-max', 'TIARA MAX', 'folding', 800, 3000, '10'),
  { ...sys('tiara-max-slim', 'TIARA MAX SLIM', 'folding', 650, 2700, '10'), unlisted: true },
  { ...sys('tiara-max-flat', 'TIARA MAX FLAT', 'folding', 650, 2700, '10'), unlisted: true },
  { ...sys('tiara-max-zero', 'TIARA MAX ZERO', 'folding', 650, 2700, '10'), unlisted: true },
  { ...sys('optima', 'OPTIMA', 'folding', 650, 2000, '8'), unlisted: true },
  sys('tiara-twin', 'TIARA TWIN', 'folding', 800, 3000, '28'),
  // Top-hung folding systems without a floor guide, limits from their technical catalogues:
  // MOMENTUM is a swing door plus hinged sashes with a half sash at the jamb (no more than 5.5 linked
  // sashes, 600-900 mm); ATRIUM is a swing door plus sashes that park one by one (door + 7 per side,
  // glass from 830 mm). No tariff, so the price is on request.
  { ...sys('momentum', 'MOMENTUM', 'folding', 900, 3000, '10'), layout: { min: 2, side: 6, center: 10, minWidth: 1500, minLeaf: 600, half: true } },
  { ...sys('atrium', 'ATRIUM', 'folding', 1200, 4000, '10'), layout: { min: 2, side: 8, center: 16, centerMin: 4, minWidth: 1700, minLeaf: 830 } },
  // `lift`: where the moving sashes collect (site catalog): MONO and TWIN lower them into a glass
  // balustrade, TWIN TOP raises them and frees the passage.
  { ...sys('giliotina-mono', 'GILIOTINA MONO', 'guillotine', 3000, 3000, '8'), lift: 'down' },
  { ...sys('giliotina-twin', 'GILIOTINA TWIN', 'guillotine', 4000, 3500, '22', false), lift: 'down' },
  { ...sys('giliotina-twin-top', 'GILIOTINA TWIN TOP', 'guillotine', 3500, 3500, '22', false), lift: 'up' },
  // THERMO is made both ways; BALCON has a tilting bottom sash and lowers the ones above it.
  { ...sys('giliotina-thermo', 'GILIOTINA THERMO', 'guillotine', 3000, 3000, '24', false), lift: 'down' },
  { ...sys('giliotina-thermo-top', 'GILIOTINA THERMO', 'guillotine', 3000, 3000, '24', false), lift: 'up' },
  { ...sys('giliotina-balcon', 'GILIOTINA BALCON', 'guillotine', 3500, 3000, '22', false), lift: 'down', tilt: true },
  // Not catalog systems: a fixed glazed wall (its own m² rate, rates.fixedUsdM2) and a wall left open.
  sys('fixed', '', 'fixed', 1000, 3000, '10'),
  sys('none', '', 'none', 12000, 4000, '')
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
export const ENVIRONMENTS = ['terrace', 'balcony', 'interior'];
export const OPENINGS = ['left', 'center', 'right'];
export const LIMITS = { minWidth: 1000, maxWidth: 12000, minHeight: 1000 };
/**
 * Frame of a fixed wall (owner 2026-12-25): every side takes a 20×20 or a 20×36 profile.
 * A wall keeps it as a number, one bit per side that is 20×36; the usual one has it on top only.
 */
export const FRAME_SIDES = ['top', 'bottom', 'left', 'right'];
export const DEFAULT_FRAME = 1;
export const frameOf = (frame) => {
  const value = Number.isInteger(frame) && frame >= 0 && frame < 16 ? frame : DEFAULT_FRAME;
  return Object.fromEntries(FRAME_SIDES.map((side, i) => [side, value & (1 << i) ? 36 : 20]));
};

/** Narrowest sash the configurator offers, mm. */
const MIN_SASH = 400;
/**
 * Sliding systems (owner rule 2026-12-25): 3 or 5 sashes to one side, 3+3 or 5+5 from the
 * centre, each 600–1200 mm wide (less where the system's own limit is lower). Only the layouts
 * that fit the width are offered.
 */
const SLIDING_SASHES = { side: [3, 5], center: [6, 10] };
const SLIDING_MIN_LEAF = 600;
const SLIDING_MAX_LEAF = 1200;
const MAX_SASHES = 16;
/** The two MAX systems: framed sashes with a glass unit; MAX TRACK differs by its 42 mm threshold. */
export const isMax = (id = '') => id.startsWith('sliding-max');
/** MAX sashes go up to 1500 mm (owner 2026-12-26); the other sliding systems up to 1200. */
export const slidingLeaf = (system) => (isMax(system.id) ? system.maxSash : Math.min(system.maxSash, SLIDING_MAX_LEAF));
/** From this height ATRIUM takes 12 mm glass, at a higher m² price (owner 2026-12-26). */
export const THICK_FROM = 3200;
export const glassMmOf = (system, height) => (system.id === 'atrium' && height >= THICK_FROM ? '12' : system.glassMm);
/** Systems with an insulated unit (owner 2026-12-29: two formulas, panes of 4 or 6 mm). */
export const isUnit = (system) => Number(system.glassMm) > 12;
export const UNITS = ['4', '6'];
/** «4-12-4»: the panes and the gap that fill the system's unit thickness. */
export const unitFormula = (system, pane = '4') => `${pane}-${Number(system.glassMm) - 2 * Number(pane)}-${pane}`;
/** Guillotine modules may be narrower than the widest one the system takes, down to this, mm. */
const MIN_MODULE = 1000;
const MIN_PANE = 500;
/** TIARA doors carry their own handle and lock: nothing on the glass to choose. */
export const isTiara = (id) => id === 'tiara-max' || id === 'tiara-twin';

export const getSystem = (id) => SYSTEMS.find((s) => s.id === id) ?? SYSTEMS.find((s) => s.id === 'sliding-next');

/** The width itself, or the nearest one for which some sliding layout exists. */
function slidingWidth(width, leaf) {
  const spans = [...SLIDING_SASHES.side, ...SLIDING_SASHES.center].map((n) => [n * SLIDING_MIN_LEAF, Math.min(LIMITS.maxWidth, n * leaf)]);
  const near = spans.map(([lo, hi]) => Math.min(hi, Math.max(lo, width)));
  return near.reduce((best, w) => (Math.abs(w - width) < Math.abs(best - width) ? w : best));
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toInt = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : fallback);

/** Half sashes of a folding wall: MOMENTUM has one at every jamb its sashes fold to. */
const halvesOf = (rules, opening) => (rules.half ? (opening === 'center' ? 2 : 1) : 0);

/**
 * Leaves of a folding wall, left to right, seen from outside (mm). `dir` is +1 when the leaf turns or
 * folds towards the left jamb, -1 towards the right; `k` counts from that jamb.
 *   ATRIUM: the swing door stands at the parking side, the other sashes follow it into the parking.
 *   MOMENTUM: half sash at the jamb of the stack, then hinged sashes; with one stack the last full
 *     sash is a swing door on the opposite jamb. From the centre there are two hinged stacks.
 */
export function foldingLeaves({ system, width, sashes, opening }) {
  const rules = getSystem(system).layout ?? {};
  const halves = halvesOf(rules, opening);
  const sw = width / (sashes + halves / 2);
  const center = opening === 'center';
  const stacks = center
    ? [{ dir: 1, n: Math.ceil(sashes / 2) }, { dir: -1, n: Math.floor(sashes / 2) }]
    : [{ dir: opening === 'right' ? -1 : 1, n: sashes }];
  const leaves = [];
  for (const { dir, n } of stacks) {
    const count = n + (rules.half ? 1 : 0);
    let at = 0;
    for (let k = 0; k < count; k++) {
      const half = rules.half && k === 0;
      const size = half ? sw / 2 : sw;
      const from = dir > 0 ? at : width - at - size;
      const door = rules.half ? !center && k === count - 1 : k === 0;
      leaves.push({ from, width: size, k, count, stack: dir, dir: door && rules.half ? -dir : dir, role: door ? 'door' : half ? 'half' : 'full', leading: rules.half ? k === count - 1 : k === 0 });
      at += size;
    }
  }
  return leaves.sort((a, b) => a.from - b.from);
}

/** The wall each end of a wall meets, the wall seen from outside. */
const NEIGHBOURS = { front: { left: 'left', right: 'right' }, left: { left: 'back', right: 'front' }, right: { left: 'front', right: 'back' }, back: { left: 'right', right: 'left' } };
/**
 * Owner rule 2026-12-27: sashes never gather at a corner. A wall with a corner at one end only
 * collects them at its other end, by the house wall or the jamb. With corners at both ends (the
 * front of a П, four walls) or none, the visitor chooses.
 */
export function parkOf(id, ids, walls) {
  const corner = (end) => ids.includes(NEIGHBOURS[id][end]) && walls[NEIGHBOURS[id][end]].system !== 'none';
  if (corner('left') === corner('right')) return undefined;
  return corner('left') ? 'right' : 'left';
}

/** Turns any user / URL input into a buildable configuration. `notes` lists what had to change. */
export function normalize(input) {
  const system = getSystem(input.system);
  const notes = [];
  const rawW = toInt(input.width, 5000);
  const rawH = toInt(input.height, 2500);
  const leaf = system.type === 'sliding' ? slidingLeaf(system) : system.maxSash;
  const rules = system.layout;
  const width = rules
    ? clamp(rawW, rules.minWidth, Math.min(LIMITS.maxWidth, leaf * Math.max(rules.side + halvesOf(rules, 'left') / 2, rules.center + halvesOf(rules, 'center') / 2)))
    : system.type === 'sliding' ? slidingWidth(rawW, leaf) : clamp(rawW, LIMITS.minWidth, LIMITS.maxWidth);
  const height = clamp(rawH, LIMITS.minHeight, system.maxHeight);
  if (width !== rawW) notes.push('width');
  if (height !== rawH) notes.push('height');

  let opening = OPENINGS.includes(input.opening) ? input.opening : 'left';
  let minSashes;
  let maxSashes;
  let sashes;
  let options = null;
  let layouts = null;
  let openings = OPENINGS;
  // `input.park`: the only end this wall's sashes may gather at. A wall too wide for one stack keeps
  // the opening from the centre, the only one that can be built.
  let park;
  // The visitor's own choice of 3+3 or 5+5 wins over gathering at the free end: those counts
  // exist only from the centre.
  let split = false;
  const parkAt = (end) => {
    if (!end || !openings.includes(end)) return;
    if (split) {
      openings = openings.filter((o) => o === end || o === 'center');
      return;
    }
    park = end;
    openings = [end];
    opening = end;
  };

  if (system.type === 'none') {
    minSashes = maxSashes = sashes = 0;
  } else if (system.type === 'fixed') {
    // As many panes as the visitor wants, down to half a metre each.
    minSashes = Math.ceil(width / system.maxSash);
    maxSashes = Math.max(minSashes, Math.floor(width / MIN_PANE));
    sashes = clamp(toInt(input.sashes, minSashes), minSashes, maxSashes);
  } else if (system.type === 'guillotine') {
    // A module is a vertical stack of 3 panels; wide openings take several modules side by side.
    const modules = Math.ceil(width / system.maxSash);
    opening = 'center';
    // The visitor may split a wide opening into more modules than it needs.
    minSashes = modules;
    maxSashes = Math.max(modules, Math.floor(width / MIN_MODULE));
    sashes = clamp(toInt(input.sashes, modules), minSashes, maxSashes);
  } else if (system.type === 'sliding') {
    const fits = (list) => list.filter((n) => width / n <= leaf && width / n >= SLIDING_MIN_LEAF);
    const side = fits(SLIDING_SASHES.side);
    const center = fits(SLIDING_SASHES.center);
    openings = OPENINGS.filter((o) => (o === 'center' ? center : side).length);
    split = opening === 'center' && center.includes(toInt(input.sashes, 0));
    parkAt(input.park);
    if (!openings.includes(opening)) {
      notes.push(opening === 'center' ? 'side' : 'center');
      opening = openings[0];
    }
    layouts = { side, center };
    options = opening === 'center' ? center : side;
    const wanted = toInt(input.sashes, options[0]);
    sashes = options.find((n) => n >= wanted) ?? options.at(-1);
    [minSashes, maxSashes] = [options[0], options.at(-1)];
  } else if (rules) {
    // Sash count limits depend on the side and on the catalogue sash widths.
    const least = (o) => Math.max(o === 'center' ? rules.centerMin ?? rules.min : rules.min, Math.ceil(width / system.maxSash - halvesOf(rules, o) / 2));
    const most = (o) => Math.min(o === 'center' ? rules.center : rules.side, Math.floor(width / rules.minLeaf - halvesOf(rules, o) / 2));
    openings = OPENINGS.filter((o) => least(o) <= (o === 'center' ? rules.center : rules.side) && (o !== 'center' || least(o) <= most(o)));
    parkAt(input.park);
    if (!openings.includes(opening)) {
      notes.push(opening !== 'center' ? 'center' : 'side');
      opening = openings[0];
    }
    minSashes = least(opening);
    maxSashes = Math.max(minSashes, most(opening));
    const wanted = toInt(input.sashes, Math.round(width / ((rules.minLeaf + system.maxSash) / 2) - halvesOf(rules, opening) / 2));
    sashes = clamp(wanted, minSashes, maxSashes);
  } else {
    parkAt(input.park);
    minSashes = Math.max(2, Math.ceil(width / system.maxSash));
    maxSashes = Math.max(minSashes, Math.min(MAX_SASHES, Math.floor(width / MIN_SASH)));
    const wanted = toInt(input.sashes, Math.max(minSashes, Math.min(maxSashes, Math.round(width / Math.min(1000, system.maxSash)))));
    sashes = clamp(wanted, minSashes, maxSashes);
  }

  const tracks = system.type === 'sliding'
    ? (Math.ceil(sashes / (opening === 'center' ? 2 : 1)) <= 3 ? 3 : 5)
    : 0;

  return { lift: system.lift,
    ...(system.type === 'fixed' ? { frame: input.frame ?? DEFAULT_FRAME } : {}),
    type: system.type,
    system: system.id,
    width,
    height,
    sashes,
    minSashes,
    maxSashes,
    options,
    layouts,
    openings,
    park,
    sashWidth: sashes ? Math.round(width / (sashes + (rules ? halvesOf(rules, opening) / 2 : 0))) : 0,
    opening,
    tracks,
    notes
  };
}

/** Price in UAH, or null when the system has no published tariff. */
export function price(config, { installation, unit = '4' }, rates) {
  const system = getSystem(config.system);
  const areaM2 = system.type === 'none' ? 0 : (config.width / 1000) * (config.height / 1000);
  if (system.type === 'none') return { areaM2, priced: true, productUah: 0, installationUah: 0, totalUah: 0 };
  if (!system.priced) return { areaM2, priced: false };
  // Fixed glazing is priced by its own area rate (owner 2026-12-25).
  const usdM2 = system.type === 'fixed' ? rates.fixedUsdM2
    : (rates.systemUsdM2?.[system.id] ?? rates.productUsdM2 * rates.multipliers[system.type])
      + (glassMmOf(system, config.height) !== system.glassMm ? rates.thickGlassUsdM2 ?? 0 : 0)
      + (isUnit(system) ? rates.unitUsdM2?.[unit] ?? 0 : 0);
  const productUah = Math.round(areaM2 * usdM2 * rates.usdRateUah);
  // Guillotines are installed at their own m² rate (owner 2026-12-26).
  const installUsdM2 = rates.installationByTypeUsdM2?.[system.type] ?? rates.installationUsdM2;
  const installationUah = installation ? Math.round(areaM2 * installUsdM2 * (rates.installationRateUah ?? rates.usdRateUah)) : 0;
  return { areaM2, priced: true, productUah, installationUah, totalUah: productUah + installationUah };
}

/**
 * Locks of the sliding systems, as their technical catalogues offer them. A lock id is one of the
 * eight values a short link can hold; what it is depends on the family:
 *   slim (SLIM, SMART, TRACK): latch = surface bolt 5009/2, key = two-sided lock 1030/2,
 *     glass = glass lock 5023N (centre opening only);
 *   next: smart = smart lock B05484 / B05485, key = end sash lock B05489, espag = espagnolette
 *     B05490, latch = active latch B05493, glass = 5023N (centre only);
 *   max (MAX SLIM, MAX TRACK): latch = handle lock B8501449 / B8501451, apecs = 5100A, kale = 5100K.
 */
export const lockFamily = (system = '') => (isMax(system) ? 'max' : system.startsWith('sliding-next') ? 'next' : 'slim');
export function locksFor(system, opening) {
  const center = opening === 'center';
  const family = lockFamily(system);
  if (family === 'max') return ['none', 'latch', 'apecs', 'kale'];
  if (family === 'next') return center ? ['none', 'smart', 'glass'] : ['none', 'smart', 'key', 'espag', 'latch'];
  return center ? ['none', 'latch', 'key', 'glass'] : ['none', 'latch', 'key'];
}
/** The lock of a sliding wall: links sent before may name one the system does not have. */
export const lockOf = (wall, lock) => (locksFor(wall.system, wall.opening).includes(lock) ? lock : 'none');

/** A price of the hardware table: one number, or one per lock family (the same id is another part there). */
export const usdOf = (price, family) => (price && typeof price === 'object' ? price[family] ?? null : price);

/**
 * Hardware chosen for the sliding walls. `table` is src/pricing/configs/glazing-hardware.json:
 * options with a price are added, options without one are only listed as `pending`.
 */
export function hardware(walls, state, table, usdRateUah) {
  const items = [];
  const pending = [];
  const sliding = walls.filter((w) => w.type === 'sliding');
  for (const [option, { per, usd }] of Object.entries(table ?? {}).filter(([key]) => !key.startsWith('_'))) {
    const chosen = state[option] ?? Object.keys(usd)[0];
    if (!sliding.length || !(chosen in usd) || usd[chosen] === 0) continue;
    // Locks differ between systems and MAX takes no handle on the glass.
    const groups = new Map();
    for (const w of sliding) {
      const family = option === 'lock' ? lockFamily(w.system) : undefined;
      if (option === 'lock' && lockOf(w, chosen) === 'none') continue;
      // MAX sashes are framed: no handle on the glass, no overlap or seals to choose.
      if (['handle', 'overlap', 'seal', 'jamb'].includes(option) && isMax(w.system)) continue;
      const leading = w.opening === 'center' ? 2 : 1;
      // A smart or glass lock and a MAX lock are one set per opening.
      // A sliding wall is moved from either end: a handle on both end sashes, and on the two that meet.
      const end = w.opening === 'center' ? 4 : 2;
      const kit = option === 'lock' && (family !== 'slim' || chosen === 'glass') ? 1 : { wall: 1, side: 2, leading, end, sash: w.sashes, joint: w.sashes - 1 }[per];
      groups.set(family, (groups.get(family) ?? 0) + kit);
    }
    for (const [family, count] of groups) {
      const item = { option, value: chosen, count, ...(family ? { family } : {}) };
      const price = usdOf(usd[chosen], family);
      if (price === null) pending.push(item);
      else items.push({ ...item, uah: Math.round(count * price * usdRateUah) });
    }
  }
  return { items, pending, uah: items.reduce((sum, item) => sum + item.uah, 0) };
}

/**
 * Where the fixators of a sliding wall go (seen from outside). The sash at the parking side runs on
 * the track nearest to the room and takes the short one; the sash at the other end runs on the
 * farthest track and takes the long one.
 */
export const fixatorSides = (opening) => (opening === 'right' ? { short: 'right', long: 'left' } : { short: 'left', long: 'right' });

/** Walls whose system has its own colour rules (SLIM, SMART): there silver is the only standard colour. */
const silverOnly = (walls, table) => walls.some((w) => table?.bySystem?.[w.system]?.color);

/** The colour a new project starts with, and whether a colour is part of the basic set. */
export const standardColor = (walls, table) => (silverOnly(walls, table) ? 'anodized' : '7016');
export const isStandardColor = (color, walls, table) => color === 'anodized' || (color === '7016' && !silverOnly(walls, table));

/**
 * Glass and profile surcharges per m² (src/pricing/configs/glazing-finishes.json), for the walls
 * that have a price at all. A surcharge without an amount yet is returned as pending.
 */
export function finishes(walls, state, table, usdRateUah) {
  const built = walls.filter((w) => w.type !== 'none' && w.price.priced);
  const items = [];
  const pending = [];
  for (const option of ['glass', 'color']) {
    const value = state[option];
    let area = 0;
    let usdSum = 0;
    let open = 0;
    for (const w of built) {
      const own = table?.bySystem?.[w.system]?.[option];
      const usd = own && value in own ? own[value] : table?.[option]?.[value] ?? 0;
      if (usd === null) open += w.price.areaM2;
      else if (usd) {
        area += w.price.areaM2;
        usdSum += w.price.areaM2 * usd;
      }
    }
    if (area) items.push({ option, value, area, uah: Math.round(usdSum * usdRateUah) });
    if (open) pending.push({ option, value, area: open });
  }
  return { items, pending };
}

/**
 * Whole project: every wall of the shape, sharing one height (the lowest system limit wins).
 * `state.walls[id]` = { system, width, sashes, opening }.
 */
export function project(state, rates) {
  const ids = SHAPES[state.shape] ?? SHAPES.straight;
  // Every opening has its own size; `state.height` serves the walls that have none of their own.
  const walls = ids.map((id) => {
    const config = normalize({ ...state.walls[id], height: state.walls[id].height ?? state.height, park: parkOf(id, ids, state.walls) });
    return { id, ...config, price: price(config, state, rates) };
  });
  const height = Math.max(...walls.map((w) => w.height));
  const priced = walls.every((w) => w.price.priced);
  const sum = (key) => walls.reduce((total, w) => total + (w.price[key] ?? 0), 0);
  const chosen = hardware(walls, state, rates.hardware, rates.usdRateUah);
  const surcharges = finishes(walls, state, rates.finishes, rates.usdRateUah);
  const extras = {
    items: [...surcharges.items, ...chosen.items],
    pending: [...surcharges.pending, ...chosen.pending],
    uah: chosen.uah + surcharges.items.reduce((n, item) => n + item.uah, 0)
  };
  return {
    height,
    walls,
    areaM2: sum('areaM2'),
    priced,
    productUah: sum('productUah'),
    hardware: extras,
    /** Construction with priced hardware: what the headline shows without installation. */
    goodsUah: sum('productUah') + extras.uah,
    installationUah: sum('installationUah'),
    // With an unpriced wall this is only the calculated part, never the total.
    totalUah: sum('totalUah') + extras.uah
  };
}
