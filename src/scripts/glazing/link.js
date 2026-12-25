/**
 * Short project link: ?p=um-2500-gt5000x2-gt3000x1-gt3000x1
 * head (shape, then `i` interior, `m` installation) - height - one part per wall of the shape
 * (system, width x sashes, `c`/`r` opening) - glass/colour/handle only when not the default.
 * These codes live in links already sent to customers: add new ones, never change or reuse.
 */
import { SHAPES } from './model.js';

const SHAPE = { straight: 's', left: 'l', right: 'r', u: 'u', box: 'b' };
const SYSTEM = {
  'sliding-slim': 'sl', 'sliding-smart': 'sm', 'sliding-track': 'st', 'sliding-next': 'sn', 'sliding-next-flat': 'sf',
  'sliding-next-all-glass': 'sa', 'sliding-max-slim': 'sx', 'tiara-max': 'tm', 'tiara-max-slim': 'ts', 'tiara-max-flat': 'tf',
  'tiara-max-zero': 'tz', optima: 'op', momentum: 'mo', atrium: 'at', 'tiara-twin': 'tt', 'giliotina-mono': 'gm', 'giliotina-twin': 'gt', fixed: 'fx', none: 'no'
};
const OPENING = { left: '', center: 'c', right: 'r' };
/** field: [letter, values]; the first value is the default and is not written. */
const EXTRAS = {
  glass: ['g', ['clear', 'graphite', 'bronze', 'satin']],
  color: ['c', ['7016', '9005', '9016', 'anodized']],
  handle: ['k', ['knob', 'bar', 'none', 'knob45']],
  lock: ['x', ['none', 'latch', 'key']],
  stopper: ['y', ['none', 'short', 'long']],
  overlap: ['o', ['13', '25']],
  seal: ['d', ['one', 'two']],
  jamb: ['j', ['felt', 'none']]
};
const keyOf = (map, value) => Object.keys(map).find((key) => map[key] === value);

export function encode(state) {
  const head = SHAPE[state.shape] + (state.env === 'interior' ? 'i' : '') + (state.installation ? 'm' : '');
  const walls = SHAPES[state.shape].map((id) => {
    const w = state.walls[id];
    return `${SYSTEM[w.system]}${w.width}x${w.sashes}${OPENING[w.opening] ?? ''}`;
  });
  const extras = Object.entries(EXTRAS)
    .filter(([field, [, values]]) => values.indexOf(state[field]) > 0)
    .map(([field, [letter, values]]) => letter + values.indexOf(state[field]));
  return [head, state.height, ...walls, ...extras].join('-');
}

/** The saved part of the state, or null when the code is not one of ours. */
export function decode(code) {
  const [head, height, ...parts] = String(code).split('-');
  const shape = keyOf(SHAPE, head[0]);
  if (!shape || !/^i?m?$/.test(head.slice(1)) || !/^\d+$/.test(height ?? '') || parts.length < SHAPES[shape].length) return null;
  const state = {
    shape, env: head.includes('i') ? 'interior' : 'terrace', installation: head.includes('m'), height: Number(height), walls: {},
    ...Object.fromEntries(Object.entries(EXTRAS).map(([field, [, values]]) => [field, values[0]]))
  };
  for (const [i, id] of SHAPES[shape].entries()) {
    const match = /^([a-z]{2})(\d+)x(\d+)([cr]?)$/.exec(parts[i]);
    const system = match && keyOf(SYSTEM, match[1]);
    if (!system) return null;
    state.walls[id] = { system, width: Number(match[2]), sashes: Number(match[3]), opening: keyOf(OPENING, match[4]) };
  }
  for (const part of parts.slice(SHAPES[shape].length)) {
    const found = Object.entries(EXTRAS).find(([, [letter]]) => letter === part[0]);
    const value = found?.[1][1][Number(part.slice(1))];
    if (value) state[found[0]] = value;
  }
  return state;
}
