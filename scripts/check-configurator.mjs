import fs from 'node:fs';

// The inline product configurator (/catalog/piddon/) was removed on 2026-09-30 (301 to
// /dushovi-kabiny/dushovi-piddony/); only the shared DynamicConfigurator remains to guard.
const dynamic = fs.readFileSync(
  'src/components/configurator/DynamicConfigurator.astro',
  'utf8'
);

if (!dynamic.includes("root.addEventListener('click'")) {
  console.error('Dynamic configurator delegated click handler is missing.');
  process.exit(1);
}

// A text object put where a label is expected renders as "[object Object]" (2026-12-25: the main
// button of the glazing configurator, because two texts shared one key).
for (const page of ['dist/bezramne-configurator/index.html', 'dist/ru/bezramne-configurator/index.html']) {
  if (fs.existsSync(page) && fs.readFileSync(page, 'utf8').includes('[object Object]')) {
    console.error(`${page}: "[object Object]" in the page text.`);
    process.exit(1);
  }
}

console.log('OK: configurator interaction regression checks passed.');
