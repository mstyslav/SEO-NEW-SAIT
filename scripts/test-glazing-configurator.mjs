// Frameless glazing configurator: limits match the catalog, price matches the site's formula.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SYSTEMS, normalize, price, getSystem } from '../src/scripts/glazing/model.js';

const catalog = fs.readFileSync('src/data/frameless-catalog.ts', 'utf8');
for (const s of SYSTEMS) {
  const start = catalog.indexOf(`"id": "${s.id}"`);
  assert.ok(start >= 0, `${s.id}: not in the catalog`);
  const specs = catalog.slice(start, catalog.indexOf('\n      }', catalog.indexOf('"specs"', start)));
  const spec = (label) => specs.match(new RegExp(`"${label}",\\s*"до ([\\d ]+) мм`))?.[1].replace(/\s/g, '');
  assert.equal(String(s.maxHeight), spec('Висота конструкції'), `${s.id}: max height`);
  assert.equal(String(s.maxSash), spec(s.type === 'guillotine' ? 'Ширина конструкції' : 'Ширина стулки'), `${s.id}: max width`);
}

const tariff = JSON.parse(fs.readFileSync('src/pricing/tariffs.json', 'utf8')).categories.frameless_glazing;
const rates = { productUsdM2: tariff.productUsdM2, installationUsdM2: tariff.installationUsdM2, usdRateUah: 44.3, multipliers: { folding: 1, sliding: 1.12 } };

// 5 × 2.5 m = 12.5 m²: 12.5 × 200 × 1.12 × 44.3 = 124 040; installation 12.5 × 60 × 44.3 = 33 225.
const sliding = price(normalize({ system: 'sliding-next', width: 5000, height: 2500 }), { installation: true }, rates);
assert.deepEqual([sliding.productUah, sliding.installationUah, sliding.totalUah], [124040, 33225, 157265]);
const folding = price(normalize({ system: 'tiara-max', width: 5000, height: 2500 }), { installation: false }, rates);
assert.deepEqual([folding.productUah, folding.installationUah, folding.totalUah], [110750, 0, 110750]);
for (const id of ['sliding-max-slim', 'tiara-twin', 'giliotina-mono', 'giliotina-twin']) {
  assert.equal(price(normalize({ system: id }), { installation: true }, rates).totalUah, undefined, `${id}: must be price on request`);
}

// Every input gives a buildable layout.
for (const s of SYSTEMS) {
  for (const width of [0, 500, 1000, 3333, 5000, 7800, 10000, 99999]) {
    for (const opening of ['left', 'center', 'right']) {
      const c = normalize({ system: s.id, width, height: 9999, sashes: 99, opening });
      assert.ok(c.width >= 1000 && c.width <= 10000 && c.height <= getSystem(s.id).maxHeight, s.id);
      assert.ok(c.sashes >= 1 && c.sashes >= c.minSashes && c.sashes <= c.maxSashes, `${s.id} ${width} sashes ${c.sashes}`);
      assert.ok(c.width / c.sashes <= s.maxSash + 0.5, `${s.id} ${width}: sash too wide`);
    }
  }
}
assert.equal(normalize({ system: 'sliding-slim', width: 6000, opening: 'left' }).opening, 'center');
console.log('OK: glazing configurator (catalog limits, prices, layouts).');
