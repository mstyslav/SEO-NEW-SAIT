/**
 * Short project link: ?p=um-2500-gt5000x2-gt3000x1-gt3000x1
 * head (shape, then `i` interior, `m` installation) - height - one part per wall of the shape
 * (system, width x sashes, `c`/`r` opening) - glass/colour/handle only when not the default.
 * These codes live in links already sent to customers: add new ones, never change or reuse.
 */
import { DEFAULT_FRAME, SHAPES } from './model.js';

const SHAPE = { straight: 's', left: 'l', right: 'r', u: 'u', box: 'b' };
const SYSTEM = {
  'sliding-slim': 'sl', 'sliding-smart': 'sm', 'sliding-track': 'st', 'sliding-next': 'sn', 'sliding-next-flat': 'sf',
  'sliding-next-all-glass': 'sa', 'sliding-max-slim': 'sx', 'tiara-max': 'tm', 'tiara-max-slim': 'ts', 'tiara-max-flat': 'tf',
  'tiara-max-zero': 'tz', optima: 'op', momentum: 'mo', atrium: 'at', 'tiara-twin': 'tt', 'giliotina-mono': 'gm', 'giliotina-twin': 'gt', fixed: 'fx', none: 'no', 'giliotina-twin-top': 'gu', 'giliotina-thermo': 'gh', 'giliotina-thermo-top': 'gv', 'giliotina-balcon': 'gb', 'sliding-max-track': 'mt'
};
const OPENING = { left: '', center: 'c', right: 'r' };
/** field: [letter, values]; the first value is the default and is not written. */
const EXTRAS = {
  glass: ['g', ['clear', 'graphite', 'bronze', 'satin']],
  color: ['c', ['7016', '9005', '9016', 'anodized']],
  handle: ['k', ['knob', 'bar', 'none', 'knob45', 'knobSolid', 'disc', 'bar600']],
  lock: ['x', ['none', 'latch', 'key', 'glass', 'smart', 'espag', 'apecs', 'kale']],
  // 'long' is only read from links sent before the fixators became one set (short + long).
  stopper: ['y', ['none', 'set', 'long']],
  overlap: ['o', ['13', '25']],
  seal: ['d', ['one', 'two']],
  jamb: ['j', ['felt', 'none']]
};
const keyOf = (map, value) => Object.keys(map).find((key) => map[key] === value);

/*
 * The shortest form, used in the address itself: /bezramne-configurator/<code>.
 * The same data packed into bits and written in base 62. Lists below are part of links already
 * sent: append only.
 */
const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SHAPE_LIST = Object.keys(SHAPE);
const SYSTEM_LIST = Object.keys(SYSTEM);
const OPENING_LIST = Object.keys(OPENING);

export function encodeShort(state) {
  let n = 1n;
  const put = (value, bits) => { n = (n << BigInt(bits)) | BigInt(value); };
  const extras = Object.entries(EXTRAS).map(([field, [, values]]) => Math.max(0, values.indexOf(state[field])));
  put(SHAPE_LIST.indexOf(state.shape), 3);
  put(state.env === 'interior' ? 1 : 0, 1);
  put(state.installation ? 1 : 0, 1);
  put(state.height - 1000, 12);
  for (const id of SHAPES[state.shape]) {
    const w = state.walls[id];
    put(SYSTEM_LIST.indexOf(w.system), 5);
    put(Math.max(0, w.width - 1000), 14);
    put(w.sashes, 5);
    put(OPENING_LIST.indexOf(w.opening), 2);
  }
  put(extras.some(Boolean) ? 1 : 0, 1);
  if (extras.some(Boolean)) extras.forEach((index) => put(index, 3));
  // Frames of fixed walls, only when one differs from the usual: links sent before end here.
  const frames = SHAPES[state.shape].map((id) => state.walls[id]).filter((w) => w.system === 'fixed').map((w) => w.frame ?? DEFAULT_FRAME);
  const heights = SHAPES[state.shape].map((id) => state.walls[id].height ?? state.height);
  const own = heights.some((height) => height !== state.height);
  if (own || frames.some((frame) => frame !== DEFAULT_FRAME)) frames.forEach((frame) => put(frame, 4));
  // Own heights, 12 bits a wall; then 1 bit for 6 mm units and 2 bits for a balcony. Frames and
  // heights come in fours, so the length of the tail says which of the last two are there.
  if (own) heights.forEach((height) => put(height - 1000, 12));
  if (state.unit === '6') put(1, 1);
  if (state.env === 'balcony') put(1, 2);
  let code = '';
  for (; n > 0n; n /= 62n) code = ABC[Number(n % 62n)] + code;
  return code;
}

export function decodeShort(code) {
  if (!/^[0-9A-Za-z]{6,60}$/.test(code)) return null;
  let n = 0n;
  for (const char of code) n = n * 62n + BigInt(ABC.indexOf(char));
  const bits = n.toString(2).slice(1);
  let at = 0;
  const take = (size) => {
    if (at + size > bits.length) return NaN;
    at += size;
    return parseInt(bits.slice(at - size, at), 2);
  };
  const shape = SHAPE_LIST[take(3)];
  if (!shape) return null;
  const env = take(1) ? 'interior' : 'terrace';
  const installation = Boolean(take(1));
  const state = {
    shape, env, installation, height: take(12) + 1000, walls: {},
    ...Object.fromEntries(Object.entries(EXTRAS).map(([field, [, values]]) => [field, values[0]]))
  };
  for (const id of SHAPES[shape]) {
    const system = SYSTEM_LIST[take(5)];
    const width = take(14) + 1000;
    const sashes = take(5);
    const opening = OPENING_LIST[take(2)];
    if (!system || !opening || Number.isNaN(sashes)) return null;
    state.walls[id] = { system, width, sashes, opening };
  }
  if (take(1)) {
    for (const [field, [, values]] of Object.entries(EXTRAS)) {
      const value = values[take(3)];
      if (!value) return null;
      state[field] = value;
    }
  }
  if (state.stopper === 'long') state.stopper = 'set';
  const walls = SHAPES[shape].map((id) => state.walls[id]);
  const fixed = walls.filter((w) => w.system === 'fixed');
  const flags = (bits.length - at) % 4;
  const tail = bits.length - at - flags;
  if (tail === 4 * fixed.length + 12 * walls.length || tail === 4 * fixed.length) {
    for (const w of fixed) if (tail) w.frame = take(4);
    if (tail > 4 * fixed.length) for (const w of walls) w.height = take(12) + 1000;
  } else if (tail) return null;
  if (flags & 1) { take(1); state.unit = '6'; }
  if (flags & 2) { take(2); state.env = 'balcony'; }
  return at === bits.length ? state : null;
}

export function encode(state) {
  const head = SHAPE[state.shape] + ({ interior: 'i', balcony: 'b' }[state.env] ?? '') + (state.installation ? 'm' : '');
  const walls = SHAPES[state.shape].map((id) => {
    const w = state.walls[id];
    const frame = w.system === 'fixed' && (w.frame ?? DEFAULT_FRAME) !== DEFAULT_FRAME ? `f${w.frame}` : '';
    const height = w.height && w.height !== state.height ? `h${w.height}` : '';
    return `${SYSTEM[w.system]}${w.width}x${w.sashes}${OPENING[w.opening] ?? ''}${frame}${height}`;
  });
  const extras = Object.entries(EXTRAS)
    .filter(([field, [, values]]) => values.indexOf(state[field]) > 0)
    .map(([field, [letter, values]]) => letter + values.indexOf(state[field]));
  return [head, state.height, ...walls, ...extras, ...(state.unit === '6' ? ['u6'] : [])].join('-');
}

/** The saved part of the state, or null when the code is not one of ours. */
export function decode(code) {
  const [head, height, ...parts] = String(code).split('-');
  const shape = keyOf(SHAPE, head[0]);
  if (!shape || !/^[ib]?m?$/.test(head.slice(1)) || !/^\d+$/.test(height ?? '') || parts.length < SHAPES[shape].length) return null;
  const state = {
    shape, env: head.slice(1).includes('i') ? 'interior' : head.slice(1).includes('b') ? 'balcony' : 'terrace', installation: head.includes('m'), height: Number(height), walls: {},
    ...Object.fromEntries(Object.entries(EXTRAS).map(([field, [, values]]) => [field, values[0]]))
  };
  for (const [i, id] of SHAPES[shape].entries()) {
    const match = /^([a-z]{2})(\d+)x(\d+)([cr]?)(?:f(\d+))?(?:h(\d+))?$/.exec(parts[i]);
    const system = match && keyOf(SYSTEM, match[1]);
    if (!system) return null;
    state.walls[id] = { system, width: Number(match[2]), sashes: Number(match[3]), opening: keyOf(OPENING, match[4]), ...(match[5] ? { frame: Number(match[5]) } : {}), ...(match[6] ? { height: Number(match[6]) } : {}) };
  }
  for (const part of parts.slice(SHAPES[shape].length)) {
    if (part === 'u6') state.unit = '6';
    const found = Object.entries(EXTRAS).find(([, [letter]]) => letter === part[0]);
    const value = found?.[1][1][Number(part.slice(1))];
    if (value) state[found[0]] = value;
  }
  if (state.stopper === 'long') state.stopper = 'set';
  return state;
}
