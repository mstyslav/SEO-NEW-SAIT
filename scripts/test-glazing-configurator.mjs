// Frameless glazing configurator: limits match the catalog, price matches the site's formula.
import { glassSheet } from '../src/scripts/glazing/glass.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unitFormula, SYSTEMS, normalize, price, getSystem, project, standardColor, foldingLeaves } from '../src/scripts/glazing/model.js';

const catalog = fs.readFileSync('src/data/frameless-catalog.ts', 'utf8');
// momentum / atrium are not in the site catalog yet (limits wait for the owner's confirmation).
for (const s of SYSTEMS.filter((s) => !['fixed', 'none', 'momentum', 'atrium'].includes(s.id))) {
  // The two THERMO variants share one catalog entry.
  const start = catalog.indexOf(`"id": "${s.id.replace('thermo-top', 'thermo')}"`);
  assert.ok(start >= 0, `${s.id}: not in the catalog`);
  const specs = catalog.slice(start, catalog.indexOf('\n      }', catalog.indexOf('"specs"', start)));
  const spec = (label) => specs.match(new RegExp(`"${label}",\\s*"до ([\\d ]+) мм`))?.[1].replace(/\s/g, '');
  // Owner 2026-12-26: MAX SLIM sashes to 1500; TIARA MAX and TIARA TWIN to 3000 high, 800 sashes.
  const owner = { 'sliding-max-slim': [3000, 1500], 'sliding-max-track': [3000, 1500], 'tiara-max': [3000, 800], 'tiara-twin': [3000, 800] }[s.id];
  if (owner) { assert.deepEqual([s.maxHeight, s.maxSash], owner, s.id); continue; }
  assert.equal(String(s.maxHeight), spec('Висота конструкції'), `${s.id}: max height`);
  // Owner 2026-12-25: sliding sashes up to 1200 mm; the NEXT pages of the catalog still say 1100.
  if (s.id.startsWith('sliding-next')) { assert.equal(s.maxSash, 1200, s.id); continue; }
  assert.equal(String(s.maxSash), spec(s.type === 'guillotine' ? 'Ширина конструкції' : 'Ширина стулки'), `${s.id}: max width`);
}

const tariff = JSON.parse(fs.readFileSync('src/pricing/tariffs.json', 'utf8')).categories.frameless_glazing;
const rates = { productUsdM2: tariff.productUsdM2, installationUsdM2: tariff.installationUsdM2, usdRateUah: 44.3, multipliers: { folding: 1, sliding: 1.12 } };

// 5 × 2.5 m = 12.5 m²: 12.5 × 200 × 1.12 × 44.3 = 124 040; installation 12.5 × 70 × 44.3 = 38 763.
const sliding = price(normalize({ system: 'sliding-next', width: 5000, height: 2500 }), { installation: true }, rates);
assert.deepEqual([sliding.productUah, sliding.installationUah, sliding.totalUah], [124040, 38763, 162803]);
const folding = price(normalize({ system: 'tiara-max', width: 5000, height: 2500 }), { installation: false }, rates);
assert.deepEqual([folding.productUah, folding.installationUah, folding.totalUah], [110750, 0, 110750]);
for (const id of ['giliotina-twin', 'giliotina-twin-top', 'giliotina-thermo', 'giliotina-thermo-top', 'giliotina-balcon']) {
  assert.equal(price(normalize({ system: id }), { installation: true }, rates).totalUah, undefined, `${id}: must be price on request`);
}

// Every input gives a buildable layout.
for (const s of SYSTEMS.filter((s) => s.id !== 'none')) {
  for (const width of [0, 500, 1000, 3333, 5000, 7800, 10000, 99999]) {
    for (const opening of ['left', 'center', 'right']) {
      const c = normalize({ system: s.id, width, height: 9999, sashes: 99, opening });
      assert.ok(c.width >= 1000 && c.width <= 12000 && c.height <= getSystem(s.id).maxHeight, s.id);
      assert.ok(c.sashes >= 1 && c.sashes >= c.minSashes && c.sashes <= c.maxSashes, `${s.id} ${width} sashes ${c.sashes}`);
      // MOMENTUM counts its half sashes in the width.
      assert.ok(c.sashWidth <= s.maxSash + 0.5, `${s.id} ${width}: sash too wide`);
    }
  }
}
assert.equal(normalize({ system: 'sliding-slim', width: 6000, opening: 'left' }).opening, 'center');
// L shape: 5 × 2.5 sliding front + 3 × 2.5 folding side = 157 265 + (66 450 + 19 935).
const wall = (system, width) => ({ system, width, opening: 'left' });
const walls = { front: wall('sliding-next', 5000), left: wall('tiara-max', 3000), right: wall('none', 3000), back: wall('fixed', 3000) };
const l = project({ shape: 'left', height: 2500, installation: true, walls }, rates);
assert.deepEqual([l.priced, l.totalUah, l.areaM2], [true, 252511, 20]);
assert.equal(project({ shape: 'right', height: 2500, installation: true, walls }, rates).totalUah, 162803, 'open wall costs nothing');
// Owner 2026-12-27: sashes gather away from a corner. L and П walls; an open neighbour is no corner.
const moving = (system, width = 5000) => ({ system, width, opening: 'center' });
const around = { front: moving('sliding-next'), left: moving('sliding-next', 3000), right: moving('sliding-next', 3000), back: moving('sliding-next') };
const ends = (shape, walls = around) => project({ shape, height: 2500, walls }, rates).walls.map((w) => w.park ?? w.opening);
assert.deepEqual(ends('straight'), ['center']);
assert.deepEqual(ends('left'), ['right', 'left']);
assert.deepEqual(ends('right'), ['left', 'right']);
assert.deepEqual(ends('u'), ['center', 'left', 'right'], 'the front of a П has two corners: the visitor chooses');
assert.deepEqual(ends('left', { ...around, left: moving('none', 3000) }), ['center', 'center']);
assert.deepEqual(ends('left', { ...around, front: moving('atrium'), left: moving('tiara-max', 3000) }), ['right', 'left']);
// Too wide for one stack: the opening from the centre stays, it is the only one that can be built.
assert.deepEqual(ends('left', { ...around, front: moving('sliding-next', 8000) }), ['center', 'left']);
// Fixed glazing: its own m² rate, no system multiplier; installation as everywhere.
const pane = price(normalize({ system: 'fixed', width: 5000, height: 2500 }), { installation: true }, { ...rates, fixedUsdM2: 130, usdRateUah: 45.5, installationUsdM2: 70, installationRateUah: 45.5 });
assert.deepEqual([pane.productUah, pane.installationUah, pane.totalUah], [73938, 39813, 113751]);
assert.equal(project({ shape: 'left', height: 3000, installation: true, walls }, rates).height, 3000);
assert.equal(project({ shape: 'straight', height: 9000, installation: true, walls }, rates).height, 3000);
const u = project({ shape: 'box', height: 2500, installation: true, walls }, rates).walls;
assert.deepEqual(u.map((w) => w.width), [5000, 3000, 3000, 3000], 'every opening keeps its own width');
// Configurator installation: $70 × 46 UAH × 12.5 m² = 40 250; construction stays 124 040.
const own = price(normalize({ system: 'sliding-next', width: 5000, height: 2500 }), { installation: true }, { ...rates, installationUsdM2: 70, installationRateUah: 46 });
assert.deepEqual([own.productUah, own.installationUah, own.totalUah], [124040, 40250, 164290]);
// SLIDING SMART has its own m² price; its neighbours keep tariff × multiplier.
const smart = (id) => price(normalize({ system: id, width: 5000, height: 2500 }), {}, { ...rates, usdRateUah: 45.5, systemUsdM2: { 'sliding-slim': 150, 'sliding-smart': 170 } }).productUah;
assert.deepEqual([smart('sliding-slim'), smart('sliding-smart'), smart('sliding-next')], [85313, 96688, 127400]);
// Owner 2026-12-26: guillotine installation $100 per m², the rest $70. 12.5 m² at 45.5.
const mounted = { ...rates, usdRateUah: 45.5, installationRateUah: 45.5, installationUsdM2: 70, installationByTypeUsdM2: { guillotine: 100 }, systemUsdM2: { 'giliotina-mono': 600 } };
const fitted = (system) => price(normalize({ system, width: 5000, height: 2500 }), { installation: true }, mounted).installationUah;
assert.deepEqual([fitted('giliotina-mono'), fitted('sliding-next'), fitted('fixed')], [56875, 39813, 39813]);
// Owner 2026-12-26: 12 m openings; ATRIUM up to 4 m, from 3200 on 12 mm glass at +$70 per m².
assert.equal(normalize({ system: 'sliding-next', width: 12000 }).width, 12000);
assert.equal(normalize({ system: 'sliding-max-slim', width: 4500, sashes: 3, opening: 'left' }).sashWidth, 1500);
const tall = (height) => price(normalize({ system: 'atrium', width: 4000, height }), {}, { ...rates, usdRateUah: 45.5, systemUsdM2: { atrium: 550 }, thickGlassUsdM2: 70 }).productUah;
assert.deepEqual([tall(3150), tall(3200)], [315315, 361088]);
assert.equal(normalize({ system: 'atrium', height: 4000 }).height, 4000);
assert.equal(normalize({ system: 'momentum', height: 4000 }).height, 3000);
// Short links: every system survives the round trip and the owner's example stays short.
const { encode, decode } = await import('../src/scripts/glazing/link.js');
for (const s of SYSTEMS) {
  const saved = { shape: 'straight', env: 'interior', installation: true, height: 2400, glass: 'bronze', color: '9005', handle: 'bar600', lock: 'key', stopper: 'set', overlap: '25', seal: 'two', jamb: 'none', walls: { front: { system: s.id, width: 4321, sashes: 4, opening: 'center' } } };
  assert.deepEqual(decode(encode(saved)), saved, `${s.id}: link`);
}
// A frame chosen side by side survives both link forms; a usual one adds nothing to the link.
const { encodeShort, decodeShort } = await import('../src/scripts/glazing/link.js');
const framed = (frame) => ({ shape: 'straight', env: 'terrace', installation: false, height: 2500, glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', walls: { front: { system: 'fixed', width: 3000, sashes: 3, opening: 'left', ...frame } } });
for (const frame of [0, 5, 15]) {
  assert.equal(decodeShort(encodeShort(framed({ frame }))).walls.front.frame, frame, `short link frame ${frame}`);
  assert.equal(decode(encode(framed({ frame }))).walls.front.frame, frame, `long link frame ${frame}`);
}
assert.equal(encodeShort(framed({ frame: 1 })), encodeShort(framed({})));
assert.equal(normalize({ system: 'fixed', width: 3000 }).frame, 1, 'usual frame: 20×36 on top only');
const gt = (width, sashes) => ({ system: 'giliotina-twin', width, sashes, opening: 'left' });
assert.equal(encode({ shape: 'u', env: 'terrace', installation: true, height: 2500, glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', walls: { front: gt(5000, 2), left: gt(3000, 1), right: gt(3000, 1) } }), 'um-2500-gt5000x2-gt3000x1-gt3000x1');
for (const bad of ['', 'x', 'u-2500', 's-2500-zz1x1', 's-abc-sn5000x5']) assert.equal(decode(bad), null, `bad link ${bad}`);
// Sliding layouts: 3 or 5 to one side, 3+3 or 5+5 from the centre, sash 600–1200 mm (less for SLIM).
for (const s of SYSTEMS.filter((s) => s.type === 'sliding')) {
  for (let width = 1000; width <= 10000; width += 100) {
    for (const opening of ['left', 'center', 'right']) {
      for (const sashes of [undefined, 2, 4, 6, 8, 16]) {
        const c = normalize({ system: s.id, width, sashes, opening });
        assert.ok((c.opening === 'center' ? [6, 10] : [3, 5]).includes(c.sashes), `${s.id} ${width} ${opening}: ${c.sashes}`);
        const leaf = c.width / c.sashes;
        assert.ok(leaf >= 600 && leaf <= (s.id.startsWith('sliding-max') ? 1500 : Math.min(1200, s.maxSash)), `${s.id} ${width}: leaf ${leaf}`);
      }
    }
  }
}
const next = (width, opening, sashes) => { const c = normalize({ system: 'sliding-next', width, opening, sashes }); return [c.opening, c.sashes]; };
assert.deepEqual([next(5000, 'left'), next(5000, 'center'), next(3000, 'right'), next(3000, 'left', 5), next(2000, 'center'), next(8000, 'left')],
  [['left', 5], ['center', 6], ['right', 3], ['left', 5], ['left', 3], ['center', 10]]);
// A width with no layout moves to the nearest one that has: 1500 → three of 600; SLIM 2800 → three of 900.
assert.deepEqual([normalize({ system: 'sliding-next', width: 1500 }).width, normalize({ system: 'sliding-slim', width: 2800 }).width], [1800, 2700]);
// ATRIUM and MOMENTUM: their own parking limits.
const fold = (system, width, opening, sashes) => { const c = normalize({ system, width, opening, sashes }); return [c.width, c.opening, c.sashes, c.openings.join()]; };
assert.deepEqual(fold('atrium', 5000, 'center'), [5000, 'center', 5, 'left,center,right']);
assert.deepEqual(fold('atrium', 10000, 'right'), [10000, 'center', 10, 'center']);
assert.deepEqual(fold('atrium', 1000, 'left'), [1700, 'left', 2, 'left,right']);
// MOMENTUM: no more than 5.5 linked sashes, 600-900 mm, plus the door on one side.
assert.deepEqual(fold('momentum', 8000, 'left'), [8000, 'center', 10, 'center']);
assert.deepEqual(fold('momentum', 3000, 'left', 9), [3000, 'left', 4, 'left,center,right']);
{
  const roles = (system, opening, sashes) => foldingLeaves({ system, width: 4500, sashes, opening }).map((l) => `${l.role[0]}${l.dir > 0 ? '<' : '>'}`).join(' ');
  assert.equal(roles('momentum', 'left', 4), 'h< f< f< f< d>');
  assert.equal(roles('momentum', 'right', 4), 'd< f> f> f> h>');
  assert.equal(roles('momentum', 'center', 4), 'h< f< f< f> f> h>');
  assert.equal(roles('atrium', 'left', 4), 'd< f< f< f<');
  assert.equal(roles('atrium', 'center', 4), 'd< f< f> d>');
  const total = foldingLeaves({ system: 'momentum', width: 4500, sashes: 4, opening: 'left' }).reduce((sum, l) => sum + l.width, 0);
  assert.equal(Math.round(total), 4500);
}
// Owner m² rates 2026-12-26, 5 × 2.5 m at 45.5.
const own45 = { ...rates, usdRateUah: 45.5, systemUsdM2: { atrium: 550, momentum: 550 } };
for (const id of ['atrium', 'momentum']) assert.equal(price(normalize({ system: id, width: 5000, height: 2500 }), {}, own45).productUah, 312813, id);
assert.deepEqual(SYSTEMS.filter((s) => s.type === 'folding' && !s.unlisted).map((s) => s.id), ['tiara-max', 'tiara-twin', 'momentum', 'atrium'], 'folding list');
// Hardware: only priced options are added, the rest are listed as pending, quantities per rule.
const { hardware } = await import('../src/scripts/glazing/model.js');
const table = JSON.parse(fs.readFileSync('src/pricing/configs/glazing-hardware.json', 'utf8'));
const slide = [{ type: 'sliding', opening: 'center', sashes: 6 }, { type: 'folding', opening: 'left', sashes: 8 }];
assert.deepEqual(hardware(slide, { handle: 'knob', jamb: 'felt' }, table, 44.3), { items: [], pending: [], uah: 0 }, 'basic set adds nothing');
assert.deepEqual(hardware(slide, { overlap: '25', lock: 'key' }, table, 44.3).pending.map((p) => [p.option, p.count]), [['overlap', 5]]);
// Owner's lock prices 2026-12-25; the same choice is another part, with another price, in each family.
const lockUsd = (system, lock, opening = 'left') => hardware([{ type: 'sliding', system, opening, sashes: 4 }], { lock }, table, 1).uah;
assert.deepEqual(['latch', 'key'].map((l) => lockUsd('sliding-slim', l)), [20, 60]);
assert.equal(lockUsd('sliding-slim', 'key', 'center'), 120, 'two pieces when opening from the centre');
assert.deepEqual([['glass', 'center'], ['smart'], ['key'], ['espag'], ['latch']].map(([l, o]) => lockUsd('sliding-next', l, o)), [60, 50, 100, 100, 50]);
assert.deepEqual(['latch', 'apecs', 'kale'].map((l) => lockUsd('sliding-max-slim', l)), [50, 100, 100]);
// MAX TRACK: MAX SLIM's locks, glass 20 mm lower behind the 42 mm threshold.
assert.deepEqual(['latch', 'apecs', 'kale'].map((l) => lockUsd('sliding-max-track', l)), [50, 100, 100]);
assert.equal(decodeShort(encodeShort({ ...decode('s-2500-sn5000x5'), walls: { front: { system: 'sliding-max-track', width: 5000, sashes: 5, opening: 'left' } } })).walls.front.system, 'sliding-max-track');
// Owner prices 2026-12-25: fixators are a set per opening (one short, one long, $25 each); second profile $30 per joint.
const fixed = hardware(slide, { stopper: 'set', seal: 'two' }, table, 44.3);
assert.deepEqual(fixed.items.map((i) => [i.option, i.count, i.uah]), [['stopper', 1, 2215], ['seal', 5, 6645]]);
assert.equal(fixed.uah, 8860);
const priced = { stopper: { per: 'sash', usd: { none: 0, long: 10 } }, lock: { per: 'leading', usd: { none: 0, key: 25 } } };
assert.equal(hardware(slide, { stopper: 'long', lock: 'key' }, priced, 44.3).uah, Math.round(6 * 10 * 44.3) + Math.round(2 * 25 * 44.3));
const full = { shape: 'straight', height: 2500, installation: false, lock: 'key', stopper: 'none', walls: { front: wall('sliding-next', 5000) } };
assert.equal(project(full, { ...rates, hardware: priced }).goodsUah, 124040 + Math.round(25 * 44.3));
// Glass and painted profile: surcharges per m² of the priced walls, over the standard set.
const finishTable = JSON.parse(fs.readFileSync('src/pricing/configs/glazing-finishes.json', 'utf8'));
const dressed = (glass, color) => project({ ...full, lock: 'none', glass, color }, { ...rates, finishes: finishTable });
assert.equal(dressed('clear', '7016').goodsUah, 124040, 'standard set adds nothing');
assert.equal(dressed('bronze', '9005').goodsUah, 124040 + Math.round(12.5 * 60 * 44.3) + Math.round(12.5 * 25 * 44.3));
assert.equal(dressed('satin', 'anodized').goodsUah, 124040 + Math.round(12.5 * 25 * 44.3));

// Links sent when the fixator was chosen as short or long open with the set.
for (const code of ['si-2500-sn5000x6c-y1', 'si-2500-sn5000x6c-y2']) assert.equal(decode(code).stopper, 'set');

// SLIM and SMART: silver is the standard, anthracite costs extra at the painting rate; elsewhere both are standard.
const inSystem = (system, color) => project({ ...full, lock: 'none', glass: 'clear', color, walls: { front: wall(system, 5000) } }, { ...rates, finishes: finishTable });
for (const system of ['sliding-slim', 'sliding-smart']) {
  assert.equal(standardColor([{ system }], finishTable), 'anodized');
  assert.equal(inSystem(system, '7016').goodsUah - inSystem(system, 'anodized').goodsUah, Math.round(12.5 * 25 * 44.3), system);
  assert.equal(inSystem(system, '7016').hardware.pending.length, 0, system);
}
assert.equal(standardColor([{ system: 'sliding-next' }], finishTable), '7016');
assert.equal(inSystem('sliding-next', '7016').hardware.pending.length, 0);

// Short address: every project survives the round trip, and a plain one is at most 10 characters.
const plain = { shape: 'straight', env: 'terrace', installation: false, height: 2500, glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', walls: { front: { system: 'sliding-next', width: 5000, sashes: 6, opening: 'center' } } };
assert.deepEqual(decodeShort(encodeShort(plain)), plain);
assert.ok(encodeShort(plain).length <= 10, encodeShort(plain));
for (const system of SYSTEMS) {
  const other = { ...plain, shape: 'box', installation: true, height: 3500, glass: 'satin', handle: 'disc', stopper: 'set', jamb: 'none', walls: Object.fromEntries(['front', 'left', 'right', 'back'].map((id) => [id, { system: system.id, width: 10000, sashes: 16, opening: 'right' }])) };
  assert.deepEqual(decodeShort(encodeShort(other)), other, system.id);
}
for (const bad of ['', 'abc', 'zzzzzzzzzz', '0000000', 'index.html']) assert.equal(decodeShort(bad), null, bad);

// On 5000 mm: five to one side, or 3+3 from the centre.
const five = normalize({ system: 'sliding-next', width: 5000, height: 2500, sashes: 6, opening: 'center' });
assert.deepEqual(five.layouts, { side: [5], center: [6] });
assert.equal(five.sashes, 6);
for (let width = 1000; width <= 10000; width += 50) {
  const c = normalize({ system: 'sliding-next', width, height: 2500 });
  assert.ok(c.width / c.sashes >= 600 && c.width / c.sashes <= 1200, `${width}: ${c.sashes}`);
}

// Guillotines open both ways (catalog): MONO and TWIN down, TWIN TOP up; the new system survives the link.
assert.deepEqual(SYSTEMS.filter((s) => s.type === 'guillotine').map((s) => [s.id, s.lift]), [['giliotina-mono', 'down'], ['giliotina-twin', 'down'], ['giliotina-twin-top', 'up'], ['giliotina-thermo', 'down'], ['giliotina-thermo-top', 'up'], ['giliotina-balcon', 'down']]);
const top = { shape: 'straight', env: 'terrace', installation: false, height: 3000, glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', walls: { front: { system: 'giliotina-twin-top', width: 3000, sashes: 1, opening: 'center' } } };
for (const s of SYSTEMS.filter((s) => s.type === 'guillotine')) assert.equal(decodeShort(encodeShort({ ...top, walls: { front: { ...top.walls.front, system: s.id } } })).walls.front.system, s.id);
assert.equal(decodeShort(encodeShort(top)).walls.front.system, 'giliotina-twin-top');

// Owner 2026-12-29: every opening has its own height and its own count of sashes.
{
  const own = project({ shape: 'left', height: 2500, walls: { front: { system: 'sliding-smart', width: 5000 }, left: { system: 'sliding-smart', width: 3000, height: 2200 } } }, rates);
  assert.deepEqual(own.walls.map((w) => w.height), [2500, 2200]);
  assert.equal(own.height, 2500);
  assert.equal(own.areaM2, 12.5 + 6.6);
  // 3+3 chosen on a wall with a corner stays 3+3; 3 or 5 still gather away from the corner.
  const six = (sashes) => project({ shape: 'left', height: 2500, walls: { front: { system: 'sliding-smart', width: 5000, sashes, opening: 'center' }, left: { system: 'sliding-smart', width: 3000 } } }, rates).walls[0];
  assert.deepEqual([six(6).sashes, six(6).opening, six(6).park], [6, 'center', undefined]);
  assert.deepEqual([six(5).opening, six(5).park], ['right', 'right']);
  // Fixed glazing and guillotines take the visitor's count of sections.
  assert.equal(normalize({ system: 'fixed', width: 3000, sashes: 5 }).sashes, 5);
  assert.equal(normalize({ system: 'giliotina-mono', width: 5000 }).sashes, 2);
  assert.equal(normalize({ system: 'giliotina-mono', width: 5000, sashes: 4 }).sashes, 4);
  // Insulated units: +$50 per m² with 4 mm panes, +$80 with 6 mm; single glass adds nothing.
  const unitRates = { ...rates, usdRateUah: 45.5, systemUsdM2: { 'sliding-max-slim': 350, 'sliding-smart': 200 }, unitUsdM2: { 4: 50, 6: 80 } };
  const unit = (system, pane) => price(normalize({ system, width: 4000, height: 2500 }), { unit: pane }, unitRates).productUah;
  assert.deepEqual([unit('sliding-max-slim', '4'), unit('sliding-max-slim', '6')], [182000, 195650]);
  assert.equal(unit('sliding-smart', '6'), unit('sliding-smart', '4'));
  assert.deepEqual(['4', '6'].map((pane) => unitFormula(getSystem('sliding-max-slim'), pane)), ['4-12-4', '6-8-6']);
  assert.deepEqual(['4', '6'].map((pane) => unitFormula(getSystem('tiara-twin'), pane)), ['4-20-4', '6-16-6']);
}
console.log('OK: glazing configurator (catalog limits, prices, layouts).');

// Glass cutting sheet: the catalogue formulas, checked by hand.
{
  const pane = (system, options = {}, extra = {}) => glassSheet({ type: 'sliding', system, width: 4000, sashes: 4, opening: 'left', ...extra }, 2500, { handle: 'knob', lock: 'none', overlap: '13', jamb: 'felt', ...options });
  // SLIM: H - 125; (4000 - 31*2 + 3*13) / 4 = 994.25
  assert.deepEqual([pane('sliding-slim').panes[0].w, pane('sliding-slim').panes[0].h], [994, 2375]);
  // without the side seal 24 is taken instead of 31
  assert.equal(pane('sliding-slim', { jamb: 'none' }).panes[0].w, 997);
  // centre opening: (4000 - 62 + 2*13 - 5) / 4 = 989.75
  assert.equal(pane('sliding-slim', {}, { opening: 'center' }).panes[0].w, 989);
  assert.deepEqual(pane('sliding-smart').panes[0].holes, [{ d: 32, x: 100, y: 1020 }]);
  // parked to the left, the last sash carries the handle at its right edge (seen from outside), and back
  assert.equal(pane('sliding-slim').panes[0].edge, 'right');
  assert.equal(pane('sliding-slim', {}, { opening: 'right' }).panes[0].edge, 'left');
  assert.deepEqual(pane('sliding-track', { handle: 'bar' }).panes[0].holes.map((h) => h.y), [859, 1159]);
  assert.deepEqual(pane('sliding-next', { lock: 'smart' }).panes[0].holes.map((h) => [h.d, h.x, h.y]), [[12, 31, 1008], [12, 31, 1048]]);
  assert.equal(pane('sliding-next').panes[0].w, null);
  assert.equal(pane('sliding-next-flat').panes[0].holes[0].y, 1041);
  // MAX SLIM: (4000 - 176) / 4 = 956, H - 200
  assert.deepEqual([pane('sliding-max-slim').panes[0].w, pane('sliding-max-slim').panes[0].h], [956, 2300]);
  assert.equal(pane('sliding-slim').panes.reduce((n, p) => n + p.qty, 0), 4);
  // ATRIUM: (3000 - 60 - (2*4 + 5)) / 4 = 731.75; MOMENTUM: (3000 - 62 - 17 - 60) / 4.5 = 635.8, half 377
  const fold = (system) => glassSheet({ type: 'folding', system, width: 3000, sashes: 4, opening: 'left' }, 2500, { handle: 'bar' }).panes[0];
  assert.deepEqual([fold('atrium').w, fold('atrium').h, fold('momentum').w], [731, 2294, 635]);
}
