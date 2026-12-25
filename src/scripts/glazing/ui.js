/** Wires the controls of GlazingConfigurator.astro to the model, the drawing and the 3D scene. */
import { normalize, price, getSystem } from './model.js';
import { drawingSvg } from './drawing.js';

const root = document.querySelector('[data-gz]');
if (root) init(root);

function init(root) {
  const T = JSON.parse(root.dataset.t);
  const rates = JSON.parse(root.dataset.rates);
  const locale = root.dataset.locale;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];

  const state = {
    system: 'sliding-next', width: 5000, height: 2500, sashes: 5, opening: 'left',
    glass: 'clear', color: '7016', handle: 'knob', installation: true, mood: 'day', dimensions: true
  };
  const lastSystem = { sliding: 'sliding-next', folding: 'tiara-max', guillotine: 'giliotina-mono' };
  const URL_KEYS = { s: 'system', w: 'width', h: 'height', n: 'sashes', o: 'opening', g: 'glass', c: 'color', k: 'handle', i: 'installation' };
  const ALLOWED = { glass: Object.keys(T.glasses), color: Object.keys(T.colors), handle: Object.keys(T.handles) };

  // Restore a shared project from the link.
  const query = new URLSearchParams(location.search);
  for (const [key, field] of Object.entries(URL_KEYS)) {
    const value = query.get(key);
    if (value === null || (ALLOWED[field] && !ALLOWED[field].includes(value))) continue;
    state[field] = field === 'installation' ? value === '1' : ['width', 'height', 'sashes'].includes(field) ? Number(value) : value;
  }

  let config;
  let result;
  let scene = null;
  let isOpen = false;

  const money = (v) => `${v.toLocaleString(locale === 'uk' ? 'uk-UA' : 'ru-UA')} грн`;

  const shareUrl = () => {
    const url = new URL(location.pathname, location.origin);
    for (const [key, field] of Object.entries(URL_KEYS)) {
      const value = field === 'installation' ? (state.installation ? '1' : '0') : state[field];
      url.searchParams.set(key, value);
    }
    return url.href;
  };

  const specLines = () => {
    const lines = [
      `${T.system}: ${getSystem(config.system).name} (${T.spec[config.type]})`,
      `${T.width}: ${config.width}`,
      `${T.height}: ${config.height}`,
      `${config.type === 'guillotine' ? T.modules : T.sashes}: ${config.sashes}`
    ];
    if (config.type !== 'guillotine') lines.push(`${T.side}: ${T.openings[config.opening]}`);
    lines.push(
      `${T.glass}: ${T.glasses[state.glass]}`,
      `${T.color}: ${T.colors[state.color]}`,
      `${T.handle}: ${T.handles[state.handle]}`,
      `${T.installation}: ${state.installation ? T.included : T.none}`
    );
    return lines;
  };

  const render = (fromUser = true) => {
    config = normalize(state);
    Object.assign(state, { system: config.system, width: config.width, height: config.height, sashes: config.sashes });
    if (config.type !== 'guillotine') state.opening = config.opening;
    lastSystem[config.type] = config.system;
    result = price(config, state, rates);
    const system = getSystem(config.system);

    $('[data-system]').value = config.system;
    $$('[data-system] option').forEach((o) => { o.hidden = o.disabled = o.dataset.type !== config.type; });
    $('[data-facts]').textContent = [
      `${T.height.split(',')[0]} ≤ ${system.maxHeight} ${T.sill}`,
      `${T.glassMm}: ${system.glassMm} ${T.sill}`,
      config.tracks ? `${T.tracks}: ${config.tracks}` : ''
    ].filter(Boolean).join(' · ');
    $$('[data-set]').forEach((b) => {
      const current = b.dataset.set === 'type' ? config.type : state[b.dataset.set];
      b.setAttribute('aria-pressed', String(b.dataset.value === current));
    });
    $('[data-opening-block]').hidden = config.type === 'guillotine';
    for (const id of ['width', 'height']) {
      $(`[data-num="${id}"]`).value = config[id];
      $(`[data-range="${id}"]`).value = config[id];
    }
    $('[data-range="height"]').max = system.maxHeight;
    $('[data-range="height"]').value = config.height;
    $('[data-count-label]').textContent = config.type === 'guillotine' ? T.modules : T.sashes;
    $('[data-sashes]').textContent = config.sashes;
    $('[data-count="-1"]').disabled = config.sashes <= config.minSashes;
    $('[data-count="1"]').disabled = config.sashes >= config.maxSashes;
    $('[data-sash-width]').textContent = config.sashWidth;
    $('[data-notes]').hidden = !config.notes.length;
    $('[data-notes]').textContent = config.notes.map((n) => T.notes[n]).join(' ');
    $('[data-current="glass"]').textContent = T.glasses[state.glass];
    $('[data-current="color"]').textContent = T.colors[state.color];
    $('[data-install]').checked = state.installation;

    $('[data-area]').textContent = `${result.areaM2.toFixed(2)} m²`;
    $('[data-product-price]').textContent = result.priced ? money(result.productUah) : T.request;
    $('[data-installation]').textContent = !state.installation ? T.none : result.priced ? money(result.installationUah) : T.request;
    $('[data-total]').textContent = result.priced ? money(result.totalUah) : T.request;
    $('[data-request-note]').hidden = result.priced;
    $('[data-project]').hidden = !result.priced;

    const sizes = $('[data-sizes]:checked')?.value === 'own' ? T.sizesOwn : T.sizesMeasure;
    // "; " separates lines in the Telegram message (worker/index.ts). The link must stay here:
    // the anti-spam filter rejects links in the comment field.
    $('[data-field-config]').value = [...specLines(), sizes, `${T.printLink}: ${shareUrl()}`].join('; ');
    $('[data-field-price]').value = result.priced ? money(result.totalUah) : T.request;

    if (!$('[data-drawing]').hidden) $('[data-drawing]').innerHTML = drawingSvg(config);
    scene?.update({ ...config, ...state, opening: config.opening });
    if (fromUser) history.replaceState(null, '', shareUrl());
  };

  const setOpen = (open) => {
    isOpen = open;
    $('[data-open]').textContent = open ? T.close : T.open;
    $('[data-open]').setAttribute('aria-pressed', String(open));
    scene?.setOpen(open);
  };

  root.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.set === 'type') state.system = lastSystem[d.value];
    else if (d.set) state[d.set] = d.value;
    else if (d.count) state.sashes = config.sashes + Number(d.count);
    else if (d.view) return scene?.setView(d.view);
    else if (d.mood) {
      state.mood = d.mood;
      $$('[data-mood]').forEach((m) => m.setAttribute('aria-pressed', String(m === b)));
    } else if (d.dims !== undefined) {
      state.dimensions = !state.dimensions;
      b.setAttribute('aria-pressed', String(state.dimensions));
    } else if (d.open !== undefined) return setOpen(!isOpen);
    else if (d.tab) {
      const drawing = d.tab === 'drawing';
      $$('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t === b)));
      $('[data-drawing]').hidden = !drawing;
      $('[data-canvas]').style.visibility = drawing ? 'hidden' : 'visible';
      $('[data-overlay]').hidden = drawing;
      $('[data-views]').hidden = drawing;
    } else return undefined;
    render();
  });

  $('[data-system]').addEventListener('change', (e) => { state.system = e.target.value; render(); });
  $('[data-install]').addEventListener('change', (e) => { state.installation = e.target.checked; render(); });
  $$('[data-sizes]').forEach((r) => r.addEventListener('change', () => render()));
  $$('[data-num]').forEach((input) => input.addEventListener('change', () => { state[input.dataset.num] = Number(input.value); render(); }));
  $$('[data-range]').forEach((input) => input.addEventListener('input', () => { state[input.dataset.range] = Number(input.value); render(); }));

  const status = (html) => {
    $('[data-status]').hidden = false;
    $('[data-status]').innerHTML = html;
  };

  $('[data-share]').addEventListener('click', async () => {
    const url = shareUrl();
    try {
      await navigator.clipboard.writeText(url);
      status(T.shared);
    } catch {
      window.prompt(T.share, url);
    }
  });

  // Same item shape as the other calculators, so /cart/ shows it unchanged.
  $('[data-project]').addEventListener('click', () => {
    if (!result.priced) return;
    let project = { items: [], note: '' };
    try { project = JSON.parse(localStorage.getItem('spaceGlassProject') || '{"items":[],"note":""}'); } catch { /* broken storage: start over */ }
    if (!Array.isArray(project.items)) project.items = [];
    project.items.push({
      id: `frameless_glazing-${Date.now()}`,
      name: T.product_name,
      category: 'frameless_glazing',
      configuration: specLines().join(' · '),
      price: result.totalUah,
      pricing: { locale, category: 'frameless_glazing', productName: T.product_name, parameters: { ...state }, areaM2: result.areaM2, productUah: result.productUah, extrasUah: 0, installationUah: result.installationUah, totalUah: result.totalUah },
      quantity: 1
    });
    localStorage.setItem('spaceGlassProject', JSON.stringify(project));
    window.dispatchEvent(new Event('space-glass-project-updated'));
    status(`${T.added} <a href="${locale === 'ru' ? '/ru/cart/' : '/cart/'}">${T.openCart} →</a>`);
  });

  // "PDF": a print sheet with renders, drawing and specification; the browser saves it as PDF.
  $('[data-pdf]').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = T.pdfBusy;
    document.getElementById('gz-print')?.remove();
    const sheet = document.createElement('div');
    sheet.id = 'gz-print';
    const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    const images = scene
      ? `<img alt="${T.persp}" src="${scene.snapshot('angle')}"><div class="gz-print-row"><img alt="${T.front}" src="${scene.snapshot('inside')}"><div>${drawingSvg(config)}</div></div>`
      : drawingSvg(config);
    sheet.innerHTML = `
      <header><div><h1>Space Glass</h1><div>${T.printTitle} · ${T.product_name}</div></div>
      <div>+38 (073) 425 14 00<br>info@space-glass.com.ua<br>space-glass.com.ua<br>${T.printDate}: ${new Date().toLocaleDateString('uk-UA')}</div></header>
      ${images}
      <table>${specLines().map((l) => row(...l.split(/: (.*)/s).slice(0, 2))).join('')}
      ${row(T.area, `${result.areaM2.toFixed(2)} m²`)}
      ${result.priced ? row(T.product, money(result.productUah)) : ''}
      ${result.priced && state.installation ? row(T.installation, money(result.installationUah)) : ''}
      ${row(T.total, result.priced ? money(result.totalUah) : T.request)}</table>
      <p>${T.disclaimer}</p><p>${T.printLink}: <a href="${shareUrl()}">${shareUrl()}</a></p>`;
    document.body.appendChild(sheet);
    await Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
    button.disabled = false;
    button.textContent = T.pdf;
    document.body.classList.add('gz-printing');
    window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('gz-printing'));

  render(false);

  // three.js is loaded after the controls and the price already work.
  import('./scene.js').then(({ createScene }) => {
    const host = $('[data-canvas]');
    scene = createScene(host, { onSashTap: () => setOpen(!isOpen) });
    $('[data-loading]').remove();
    render(false);
    scene.setOpen(isOpen);
    new IntersectionObserver(([entry]) => scene.setVisible(entry.isIntersecting)).observe(host);
  }).catch((error) => {
    console.warn('3D preview unavailable', error);
    $('[data-loading]').textContent = T.noGl;
    $('[data-overlay]').hidden = true;
    $('[data-views]').hidden = true;
  });

}
