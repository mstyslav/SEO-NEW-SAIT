/**
 * Glass cutting sheet: pane sizes and drilling of one wall, by the formulas and hole layouts of the
 * The maker's technical catalogues ("Расчет ... размеров стекла", "Расположение отверстий в стекле").
 * Sizes in mm. Where a catalogue gives no formula (NEXT family, guillotines) nothing is calculated:
 * the maker's cutting programme does it, and the sheet says so.
 */
import { isMax, lockOf } from './model.js';

/** Heights are all measured to the centre from the base; 1100 is the catalogues' standard. */
const LEVEL = 1100;
/** Standard distance of a knob or bar axis from the glass edge. */
const INSET = 100;

/** height = frame height - `height`; `base` = from the base up to the bottom edge of the glass. */
const SLIDING = {
  'sliding-slim': { height: 125, base: 85 },
  'sliding-smart': { height: 120, base: 80 },
  'sliding-track': { height: 132, base: 91 },
  'sliding-next': { base: 72 },
  'sliding-next-flat': { base: 59 },
  'sliding-next-all-glass': { base: 72 },
  'sliding-max-slim': { height: 200, unit: true },
  'sliding-max-track': { height: 220, unit: true }
};

const hole = (d, fromEdge, fromBottom) => ({ d, x: fromEdge, y: fromBottom });
/** Door handle holes of the catalogues, `axis` = height of the handle centre in the glass. */
const handleHoles = (handle, axis) => {
  if (handle === 'knob' || handle === 'knobSolid') return [hole(32, INSET, axis)];
  if (handle === 'knob45' || handle === 'disc') return [hole(45, INSET, axis)];
  if (handle === 'bar') return [hole(12, INSET, axis - 150), hole(12, INSET, axis + 150)];
  if (handle === 'bar600') return [hole(12, INSET, axis - 200), hole(12, INSET, axis + 200)];
  return [];
};

const slidingSheet = (wall, height, options) => {
  const data = SLIDING[wall.system];
  const n = wall.sashes;
  const center = wall.opening === 'center';
  const overlap = Number(options.overlap) || 13;
  let width = null;
  if (isMax(wall.system)) {
    width = (wall.width - 88 * 2 - (center ? 90 : 0)) / n;
  } else if (data.height) {
    const side = options.jamb === 'none' ? 24 : 31;
    width = (wall.width - side * 2 + (n - (center ? 2 : 1)) * overlap - (center ? 5 : 0)) / n;
  }
  const size = { w: width === null ? null : Math.floor(width), h: data.height ? height - data.height : null };
  const lock = lockOf(wall, options.lock);
  const axis = data.base === undefined ? null : LEVEL - data.base;
  const bars = options.handle === 'bar' || options.handle === 'bar600';

  // Drilling of the sashes that carry hardware, seen from outside like the sides of the configurator.
  // `edge`: the vertical edge it is measured from; on a side opening, the edge at the far jamb.
  const drilled = [];
  if (axis !== null) {
    const holes = lock === 'smart' ? [hole(12, 31, axis - 20), hole(12, 31, axis + 20)] : handleHoles(options.handle, axis);
    // 5023N: level with a bar handle, 100 mm below a knob.
    if (lock === 'glass') holes.push(hole(10, 58, axis - (bars ? 0 : 100)));
    const smartKeeper = lock === 'smart' && center;
    if (holes.length) {
      if (!center) drilled.push({ role: 'leading', holes, edge: wall.opening === 'right' ? 'left' : 'right' });
      else {
        const second = smartKeeper ? holes : handleHoles(options.handle, axis);
        drilled.push({ role: 'centerLeft', holes, edge: 'right' });
        if (second.length) drilled.push({ role: 'centerRight', holes: second, edge: 'left' });
      }
    }
  }
  const panes = drilled.map((pane) => ({ ...size, ...pane, qty: 1 }));
  const plain = n - panes.length;
  if (plain > 0) panes.push({ ...size, role: panes.length ? 'plain' : 'all', qty: plain, holes: [] });
  const notes = [];
  if (width === null) notes.push('programme');
  if (data.unit) notes.push('unit');
  else notes.push('tempered');
  if (isMax(wall.system)) notes.push('noHoles');
  return { panes, notes };
};

const foldingSheet = (wall, height, options) => {
  const n = wall.sashes;
  if (wall.system === 'momentum' || wall.system === 'atrium') {
    // Widths and pins as the two catalogues calculate them (frame width and height of the opening).
    const momentum = wall.system === 'momentum';
    const center = wall.opening === 'center';
    const h = height - 206;
    // Four glass pins, 72 from the sides and 39 from the top and the bottom.
    const pins = [[72, 39, 'left'], [72, h - 39, 'left'], [72, 39, 'right'], [72, h - 39, 'right']].map(([x, y, from]) => ({ d: 20, x, y, from }));
    const panes = [];
    if (momentum) {
      const m = center ? 2 : 1;
      // Without a door the gap of all linked joints is added (4 mm each), so the stacks can close.
      const slack = center ? (n + m - 2) * 4 : 0;
      const w = Math.floor((wall.width - 31 * 2 - ((n + m - 2) * 4 + 5) - slack - m * 60) / (n + m / 2));
      panes.push({ w, h, qty: n, role: 'all', holes: pins }, { w: Math.floor(w / 2) + 60, h, qty: m, role: 'half', holes: pins });
    } else {
      const joints = center ? (n - 3) * 4 + 10 : (n - 2) * 4 + 5;
      panes.push({ w: Math.floor((wall.width - 30 * 2 - joints) / n), h, qty: n, role: 'all', holes: pins });
    }
    const door = handleHoles(options.handle, null).length && options.handle.startsWith('bar');
    return { panes, notes: ['tempered', door ? 'doorBar' : 'doorHandle'] };
  }
  // TIARA MAX family (hidden variants and OPTIMA are calculated the same way).
  const w = Math.floor((wall.width - 17 * 2 - (n - 1) * 5) / n) - (n > 5 ? 1 : 0);
  const h = height - 165;
  const pins = [[70, 28, 'left'], [70, h - 28, 'left'], [70, 28, 'right'], [70, h - 28, 'right']].map(([x, y, from]) => ({ d: 12, x, y, from }));
  return { panes: [{ w, h, qty: n, role: 'all', holes: pins }], notes: ['tempered', 'tiaraKnob'] };
};

/** null for a wall without a system of its own (no glazing or a fixed pane). */
export function glassSheet(wall, height, options) {
  if (wall.type === 'sliding' && SLIDING[wall.system]) return slidingSheet(wall, height, options);
  if (wall.type === 'folding') return foldingSheet(wall, height, options);
  if (wall.type === 'guillotine') return { panes: [], notes: ['programme', 'unit'] };
  return null;
}
