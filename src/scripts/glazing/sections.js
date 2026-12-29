/**
 * Cross-sections and sizes of the profiles, millimetres, after the technical catalogues of the
 * systems (frame and sash profiles, their drawn outer sizes; small grooves are simplified).
 * Section points are [across the wall, up]. No catalogue was found for GILIOTINA THERMO, it takes
 * the TWIN frame; the hidden TIARA variants and OPTIMA take TIARA MAX.
 */
const rect = (from, to, low, high) => [[from, low], [to, low], [to, high], [from, high]];

/** SLIDING NEXT: sash rail 16 wide. */
const NEXT_RAIL = {
  outline: [[-8, 0], [-6, 0], [-6, 2], [-4.4, 2], [-4.4, 4.4], [-6, 4.4], [-6, 22], [6, 22], [6, 4.4], [4.4, 4.4], [4.4, 2], [6, 2], [6, 0], [8, 0],
    [8, 67], [5.3, 67], [5.3, 64], [6.3, 62.5], [5.3, 61], [5.3, 58], [6.3, 56.5], [5.3, 55], [5.3, 50], [-5.3, 50], [-5.3, 55], [-6.3, 56.5], [-5.3, 58], [-5.3, 61], [-6.3, 62.5], [-5.3, 64], [-5.3, 67], [-8, 67]],
  holes: [[[-6, 25], [6, 25], [6, 35], [2, 35], [2, 38], [-2, 38], [-2, 35], [-6, 35]], rect(-6, 6, 40, 47)],
  height: 67, pocket: 17, width: 16
};
/** SLIM, SMART, TRACK: bottom sash profile 4464, 18.5 × 98.5 with its recess. */
const SMART_RAIL = {
  outline: [[-9.25, 0], [-7, 0], [-7, 3], [-5, 3], [-5, 6], [-7.5, 6], [-7.5, 26], [7.5, 26], [7.5, 6], [5, 6], [5, 3], [7, 3], [7, 0], [9.25, 0],
    [9.25, 46], [4, 51], [4, 66], [9.25, 71], [9.25, 98.5], [5.3, 98.5], [5.3, 92], [6.6, 90], [5.3, 88], [5.3, 84], [6.6, 82], [5.3, 80], [5.3, 74.5], [-5.3, 74.5], [-5.3, 80], [-6.6, 82], [-5.3, 84], [-5.3, 88], [-6.6, 90], [-5.3, 92], [-5.3, 98.5], [-9.25, 98.5]],
  holes: [rect(-7.5, 7.5, 29, 44), [[-7.5, 48], [2, 52], [2, 66], [-7.5, 70]]],
  height: 98.5, pocket: 24, width: 18.5
};
/** Its top sash profile 4463, 15.2 × 12.4; drawn hanging, glass side down. */
const SMART_TOP = {
  outline: [[-7.6, 0], [7.6, 0], [7.6, 12.4], [5.2, 12.4], [5.2, 3], [-5.2, 3], [-5.2, 12.4], [-7.6, 12.4]],
  holes: [], height: 12.4, pocket: 9.4, width: 15.2
};
/** SLIDING MAX SLIM: framed sash 26 thick, rail 96 (B1508505), 20 mm glazing unit. */
const MAX_RAIL = {
  outline: [[-13, 0], [-9, 0], [-9, 8], [9, 8], [9, 0], [13, 0], [13, 96], [10.5, 96], [10.5, 74], [-10.5, 74], [-10.5, 96], [-13, 96]],
  holes: [rect(-11.4, 11.4, 11, 38), rect(-11.4, 11.4, 41, 71)],
  height: 96, pocket: 22, width: 26
};

/**
 * Sliding families. pitch: between tracks; track: height of the threshold rails; base: its plate;
 * gap: floor to the underside of the bottom sash rail; frame: height of the head; side: depth of
 * the side profile. top 'track' = the head repeats the threshold.
 */
export const SLIDING = {
  next: { pitch: 22.25, track: 29.5, base: 10, gap: 22.8, rail: NEXT_RAIL, top: 'track', topRail: NEXT_RAIL, side: 36, glass: 10, joint: 'alu', head: 'screws' },
  nextFlat: { pitch: 22.25, track: 16, base: 9, gap: 9.5, rail: NEXT_RAIL, top: 'track', topRail: NEXT_RAIL, side: 36, glass: 10, joint: 'alu', head: 'screws' },
  nextAllGlass: { pitch: 22.25, track: 29.5, base: 10, gap: 22.8, rail: NEXT_RAIL, top: 'frame', frame: 60, topRail: NEXT_RAIL, side: 36, glass: 10, joint: 'alu', head: 'screws' },
  smart: { pitch: 21, track: 12.5, base: 3, gap: 5.8, rail: SMART_RAIL, top: 'frame', frame: 47, topRail: SMART_TOP, side: 36, glass: 10, joint: 'seal', head: 'connectors' },
  slim: { pitch: 21, track: 7.5, base: 2.5, gap: 1.5, rail: SMART_RAIL, top: 'frame', frame: 47, topRail: SMART_TOP, side: 36, glass: 10, joint: 'seal', head: 'connectors' },
  track: { pitch: 21, track: 30, base: 10, gap: 23, rail: SMART_RAIL, top: 'frame', frame: 47, topRail: SMART_TOP, side: 36, glass: 10, joint: 'seal', head: 'connectors' },
  maxSlim: { pitch: 30, track: 15, base: 7, gap: 9, rail: MAX_RAIL, top: 'frame', frame: 42, topRail: MAX_RAIL, side: 33, glass: 20, joint: 'alu', head: 'screws', stile: { end: 70, meet: 34 } }
};
// MAX TRACK: no low threshold, the frame profile B1508205 (123 × 42) lies on the floor as well;
// the glass is 20 mm lower than in MAX SLIM.
SLIDING.maxTrack = { ...SLIDING.maxSlim, track: 42, base: 10, gap: 29 };

const SLIDING_OF = {
  'sliding-slim': SLIDING.slim, 'sliding-smart': SLIDING.smart, 'sliding-track': SLIDING.track,
  'sliding-next': SLIDING.next, 'sliding-next-flat': SLIDING.nextFlat, 'sliding-next-all-glass': SLIDING.nextAllGlass,
  'sliding-max-slim': SLIDING.maxSlim, 'sliding-max-track': SLIDING.maxTrack
};
export const slidingOf = (system) => SLIDING_OF[system] ?? SLIDING.next;

/** One track of the threshold: a neck with a rounded head on the base plate. */
export const stem = (base, height) => {
  const head = Math.min(6, height - base);
  return [[-0.9, base], [0.9, base], [0.9, height - head], [2.8, height - head * 0.72], [2.8, height - head * 0.27], [1.3, height], [-1.3, height], [-2.8, height - head * 0.27], [-2.8, height - head * 0.72], [-0.9, height - head]];
};

/**
 * Folding families. ATRIUM and MOMENTUM hang from a 72 × 76 rail with no track in the floor
 * (B15108), side profile 72 × 29 (B15109), sash profile 54 × 103 (B15107). TIARA MAX: frame
 * 52 × 61 top and bottom, side 43 × 36, sash 32 × 54.
 */
export const FOLDING = {
  atrium: {
    depth: 72, floor: false, gap: 10, top: 98, side: 29, glass: 10,
    head: { height: 76, outline: [[-36, 0], [-8, 0], [-8, 6], [-28, 6], [-28, 56], [28, 56], [28, 6], [8, 6], [8, 0], [36, 0], [36, 76], [-36, 76]], holes: [rect(-31, 31, 60, 72)] },
    jamb: [[-36, 0], [36, 0], [36, 29], [30, 29], [20, 18], [8, 18], [4, 29], [-4, 29], [-8, 18], [-20, 18], [-30, 29], [-36, 29]],
    sash: {
      outline: [[-27, 4], [-24, 0], [-9, 0], [-9, 9], [-5, 9], [-5, 0], [5, 0], [5, 9], [9, 9], [9, 0], [24, 0], [27, 4], [27, 99], [24, 103], [6, 103], [6, 64], [-6, 64], [-6, 103], [-24, 103], [-27, 99]],
      holes: [[[-22, 14], [22, 14], [22, 34], [7, 34], [7, 44], [-7, 44], [-7, 34], [-22, 34]], rect(-22, -10, 50, 96), rect(10, 22, 50, 96)],
      height: 103, pocket: 39, width: 54
    }
  },
  tiara: {
    depth: 52, floor: true, gap: 64, top: 65, side: 36, glass: 10,
    head: { height: 61, outline: [[-26, 0], [-12, 0], [-12, 6], [-18, 12], [-18, 50], [18, 50], [18, 12], [12, 6], [12, 0], [26, 0], [26, 61], [-26, 61]], holes: [rect(-21, 21, 53, 58)] },
    jamb: [[-21.5, 0], [21.5, 0], [21.5, 36], [15, 36], [15, 12], [-15, 12], [-15, 36], [-21.5, 36]],
    sash: {
      outline: [[-16, 6], [-12, 0], [12, 0], [16, 6], [16, 48], [13, 54], [5.5, 54], [5.5, 30], [-5.5, 30], [-5.5, 54], [-13, 54], [-16, 48]],
      holes: [rect(-10, 10, 8, 24)],
      height: 54, pocket: 24, width: 32
    }
  }
};
// TIARA TWIN: framed sashes for a 28 mm unit. Top and bottom sash profile B1507102 35 x 47, side
// profile B1507202 28 x 36, the profile under the handle B15074 65 x 36, side jamb 47 x 36.
FOLDING.tiaraTwin = {
  ...FOLDING.tiara,
  glass: 28,
  jamb: [[-23.5, 0], [23.5, 0], [23.5, 36], [17, 36], [17, 12], [-17, 12], [-17, 36], [-23.5, 36]],
  sash: { outline: rect(-17.5, 17.5, 0, 47), holes: [rect(-13, 13, 4, 20)], height: 47, pocket: 20, width: 35 },
  stile: { width: 28, handle: 65, depth: 36 }
};
export const foldingOf = (system) => (system === 'atrium' || system === 'momentum' ? FOLDING.atrium : system === 'tiara-twin' ? FOLDING.tiaraTwin : FOLDING.tiara);

/**
 * Guillotines: drive box over the opening (B15115 127 × 137; MONO 160 × 155), side frame 116 deep
 * (B15122; MONO 110), sash profile 50 high around a glazing unit, meeting hook 35 × 34 (B15114),
 * TWIN hand rail 117 × 28 (B15119), bottom angle 25 × 25.
 */
const box4 = (depth, height) => ({ height, outline: [[-depth / 2, 0], [depth / 2, 0], [depth / 2, height], [-depth * 0.22, height], [-depth / 2, height - depth * 0.26]] });
export const GUILLOTINE = {
  twin: { depth: 116, lane: 30, rail: 50, sash: 24, box: box4(127, 137), handrail: true, unit: true },
  twinTop: { depth: 116, lane: 30, rail: 50, sash: 24, box: box4(127, 137), handrail: false, unit: true },
  mono: { depth: 110, lane: 28, rail: 50, sash: 20, box: box4(160, 155), handrail: false, unit: false },
  balcon: { depth: 116, lane: 30, rail: 50, sash: 24, box: box4(127, 137), handrail: false, unit: true, handle: true },
  thermo: { depth: 116, lane: 30, rail: 50, sash: 26, box: box4(127, 137), handrail: false, unit: true }
};
export const guillotineOf = (system) => ({
  'giliotina-mono': GUILLOTINE.mono, 'giliotina-twin': GUILLOTINE.twin, 'giliotina-twin-top': GUILLOTINE.twinTop,
  'giliotina-balcon': GUILLOTINE.balcon
}[system] ?? GUILLOTINE.thermo);
