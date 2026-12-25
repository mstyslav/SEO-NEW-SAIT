/**
 * Cross-sections of the sliding profiles, millimetres, after the PanoramGlass technical catalogues
 * (SLIDING NEXT: profiles B15157/B15193 29.5 high, sash rail B15159 16 × 67; SLIDING SMART: threshold
 * 12.5, frame 47 at the top, bottom sash rail 98.5). Points are [across the tracks, up].
 * SLIDING SLIM has no drawing here: only its threshold height (7.5) is the maker's figure.
 */
const NEXT_RAIL = {
  outline: [[-8, 0], [-6, 0], [-6, 2], [-4.4, 2], [-4.4, 4.4], [-6, 4.4], [-6, 22], [6, 22], [6, 4.4], [4.4, 4.4], [4.4, 2], [6, 2], [6, 0], [8, 0],
    [8, 67], [5.3, 67], [5.3, 64], [6.3, 62.5], [5.3, 61], [5.3, 58], [6.3, 56.5], [5.3, 55], [5.3, 50], [-5.3, 50], [-5.3, 55], [-6.3, 56.5], [-5.3, 58], [-5.3, 61], [-6.3, 62.5], [-5.3, 64], [-5.3, 67], [-8, 67]],
  holes: [[[-6, 25], [6, 25], [6, 35], [2, 35], [2, 38], [-2, 38], [-2, 35], [-6, 35]], [[-6, 40], [6, 40], [6, 47], [-6, 47]]],
  height: 67,
  pocket: 17,
  width: 16
};

const SMART_RAIL = {
  outline: [[-9.5, 0], [-7, 0], [-7, 3], [-5, 3], [-5, 6], [-7.5, 6], [-7.5, 26], [7.5, 26], [7.5, 6], [5, 6], [5, 3], [7, 3], [7, 0], [9.5, 0],
    [9.5, 46], [4, 51], [4, 66], [9.5, 71], [9.5, 98.5], [5.3, 98.5], [5.3, 92], [6.6, 90], [5.3, 88], [5.3, 84], [6.6, 82], [5.3, 80], [5.3, 74.5], [-5.3, 74.5], [-5.3, 80], [-6.6, 82], [-5.3, 84], [-5.3, 88], [-6.6, 90], [-5.3, 92], [-5.3, 98.5], [-9.5, 98.5]],
  holes: [[[-7.5, 29], [7.5, 29], [7.5, 44], [-7.5, 44]], [[-7.5, 48], [2, 52], [2, 66], [-7.5, 70]]],
  height: 98.5,
  pocket: 24,
  width: 19
};

/** pitch: between tracks; gap: floor to the underside of the bottom sash rail. */
export const SECTIONS = {
  next: { pitch: 22.25, track: 29.5, base: 10, gap: 20.7, rail: NEXT_RAIL, top: 'track', topRail: NEXT_RAIL },
  smart: { pitch: 21, track: 12.5, base: 3, gap: 5.8, rail: SMART_RAIL, top: 'frame', frame: 47, topRail: { height: 24, pocket: 14, width: 16 } },
  slim: { pitch: 21, track: 7.5, base: 2, gap: 3, rail: NEXT_RAIL, top: 'frame', frame: 40, topRail: { height: 22, pocket: 13, width: 15 } }
};

/** Section family of a sliding system; undefined keeps the generic model. */
export const sectionOf = (system) => {
  if (/^sliding-(next|track)/.test(system)) return SECTIONS.next;
  if (system === 'sliding-smart') return SECTIONS.smart;
  if (system === 'sliding-slim') return SECTIONS.slim;
  return undefined;
};

/** One track of the threshold: a neck with a rounded head on the base plate. */
export const stem = (base, height) => [[-0.9, base], [0.9, base], [0.9, height - 6], [2.8, height - 4.4], [2.8, height - 1.6], [1.3, height], [-1.3, height], [-2.8, height - 1.6], [-2.8, height - 4.4], [-0.9, height - 6]];
