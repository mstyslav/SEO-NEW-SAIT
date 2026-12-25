/** Wires the controls of GlazingConfigurator.astro to the model, the drawing and the 3D scene. */
import { project, getSystem, SHAPES, ENVIRONMENTS } from './model.js';
import { drawingSvg } from './drawing.js';
import { encode, decode } from './link.js';

const root = document.querySelector('[data-gz]');
if (root) init(root);

function init(root) {
  const T = JSON.parse(root.dataset.t);
  const rates = JSON.parse(root.dataset.rates);
  const locale = root.dataset.locale;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];

  const wall = (width, sashes) => ({ system: 'sliding-next', width, sashes, opening: 'left' });
  const state = {
    env: 'terrace', shape: 'straight', height: 2500,
    walls: { front: wall(5000, 5), left: wall(3000, 3), right: wall(3000, 3), back: wall(5000, 5) },
    glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', installation: false, mood: 'day', dimensions: false
  };
  const lastSystem = { sliding: 'sliding-next', folding: 'momentum', guillotine: 'giliotina-mono', fixed: 'fixed', none: 'none' };
  const URL_KEYS = { e: 'env', f: 'shape', h: 'height', g: 'glass', c: 'color', k: 'handle', i: 'installation' };
  const ALLOWED = { env: ENVIRONMENTS, shape: Object.keys(SHAPES), glass: Object.keys(T.glasses), color: Object.keys(T.colors), handle: Object.keys(T.handles) };

  // Restore a shared project: ?p=… (link.js), or the long form of links sent before it.
  const query = new URLSearchParams(location.search);
  for (const [key, field] of Object.entries(URL_KEYS)) {
    const value = query.get(key);
    if (value === null || (ALLOWED[field] && !ALLOWED[field].includes(value))) continue;
    state[field] = field === 'installation' ? value === '1' : field === 'height' ? Number(value) : value;
  }
  for (const [id, target] of Object.entries(state.walls)) {
    const value = query.get(id);
    if (!value) continue;
    const [system, width, sashes, opening] = value.split('.');
    Object.assign(target, { system, width: Number(width), sashes: Number(sashes), opening });
  }
  const saved = query.get('p') && decode(query.get('p'));
  if (saved) {
    const { walls, ...rest } = saved;
    Object.assign(state, rest);
    Object.assign(state.walls, walls);
  }
  // Short form for links from system pages: ?s=sliding-slim
  if (query.get('s')) state.walls.front.system = query.get('s');

  let edit = 'front';
  const systemOptions = [...$('[data-system]').options];
  let result;
  let scene = null;
  let open = 0;

  const money = (v) => `${v.toLocaleString(locale === 'uk' ? 'uk-UA' : 'ru-UA')} грн`;
  const current = () => result.walls.find((w) => w.id === edit);
  const systemName = (w) => (w.type === 'none' ? T.types.none : w.type === 'fixed' ? T.fixedName : getSystem(w.system).name);

  const shareUrl = () => `${location.origin}${location.pathname}?p=${encode(state)}`;

  const wallLine = (w) => {
    const parts = [systemName(w)];
    if (w.type === 'sliding' || w.type === 'folding' || w.type === 'guillotine') parts[0] += ` (${T.spec[w.type]})`;
    parts.push(`${w.width} × ${result.height} мм`);
    if (w.type === 'sliding' || w.type === 'folding') parts.push(`${T.sashes}: ${w.sashes}`, T.openings[w.opening]);
    if (w.type === 'guillotine') parts.push(`${T.modules}: ${w.sashes}`);
    if (w.type === 'fixed') parts.push(`${T.paneCount}: ${w.sashes}`);
    return parts.join(', ');
  };

  const specLines = () => [
    `${T.shapeLabel}: ${T.shapes[state.shape]} (${T.envs[state.env]})`,
    ...result.walls.map((w) => `${T.wallNames[w.id]}: ${wallLine(w)}`),
    `${T.glass}: ${T.glasses[state.glass]}`,
    `${T.color}: ${T.colors[state.color]}`,
    `${T.handle}: ${T.handles[state.handle]}`,
    ...(result.walls.some((w) => w.type === 'sliding')
      ? ['lock', 'stopper', 'overlap', 'seal', 'jamb'].map((key) => `${T.hw[key]}: ${T.hwValues[key][state[key]]}`)
      : []),
    `${T.installation}: ${state.installation ? T.included : T.notIncluded}`
  ];

  const drawings = () => result.walls
    .map((w) => `<figure>${result.walls.length > 1 ? `<figcaption>${T.wallNames[w.id]}</figcaption>` : ''}${drawingSvg({ ...w, height: result.height }, T.types.none)}</figure>`)
    .join('');

  const hardwareName = (item) => `${T.hw[item.option]}: ${T.hwValues[item.option]?.[item.value] ?? T.handles[item.value]} × ${item.count}`;
  const hardwareRows = () => [
    ...result.hardware.items.map((item) => [hardwareName(item), money(item.uah)]),
    ...result.hardware.pending.map((item) => [hardwareName(item), T.hwAsk])
  ];

  const render = (fromUser = true) => {
    if (state.env === 'interior' && state.shape === 'box') state.shape = 'u';
    if (!SHAPES[state.shape].includes(edit)) edit = 'front';
    // Installation is always calculated, so its price can be shown next to the checkbox;
    // it joins the total only when the visitor ticks it.
    result = project({ ...state, installation: true }, rates);
    state.height = result.height;
    for (const w of result.walls) {
      Object.assign(state.walls[w.id], { system: w.system, width: w.width });
      if (w.type !== 'none') state.walls[w.id].sashes = w.sashes;
      if (w.type === 'sliding' || w.type === 'folding') state.walls[w.id].opening = w.opening;
    }
    const w = current();
    lastSystem[w.type] = w.system;
    const system = getSystem(w.system);
    const moving = w.type === 'sliding' || w.type === 'folding';

    // Only the chosen category is in the list. Rebuilt, not hidden: iOS shows hidden options.
    const select = $('[data-system]');
    // An unlisted system appears only while it is the one the visitor arrived with.
    const options = systemOptions.filter((o) => o.dataset.type === w.type && (!o.dataset.unlisted || o.value === w.system));
    const shown = options.map((o) => o.value).join();
    if (select.dataset.shown !== shown) {
      select.replaceChildren(...options);
      select.dataset.shown = shown;
    }
    select.value = w.system;
    $('[data-system-block]').hidden = w.type === 'fixed' || w.type === 'none';
    $('[data-facts]').textContent = [
      `${T.height.split(',')[0]} ≤ ${system.maxHeight} ${T.sill}`,
      system.glassMm ? `${T.glassMm}: ${system.glassMm} ${T.sill}` : '',
      w.tracks ? `${T.tracks}: ${w.tracks}` : ''
    ].filter(Boolean).join(' · ');
    $$('[data-set]').forEach((b) => {
      const value = b.dataset.set === 'type' ? w.type : b.dataset.set === 'opening' ? w.opening : state[b.dataset.set];
      b.setAttribute('aria-pressed', String(b.dataset.value === value));
      if (b.dataset.set === 'opening') b.disabled = !w.openings.includes(b.dataset.value);
    });
    $('[data-set="shape"][data-value="box"]').hidden = state.env === 'interior';
    $('[data-wall-block]').hidden = result.walls.length < 2;
    $$('[data-wall]').forEach((b) => {
      b.hidden = !SHAPES[state.shape].includes(b.dataset.wall);
      b.setAttribute('aria-pressed', String(b.dataset.wall === edit));
    });
    $('[data-opening-block]').hidden = !moving;
    $('[data-wallname]').textContent = result.walls.length > 1 ? T.wallNames[edit] : '';
    for (const id of ['width', 'height']) {
      const value = id === 'width' ? w.width : result.height;
      $(`[data-num="${id}"]`).value = value;
      if (id === 'height') $('[data-range="height"]').max = Math.min(...result.walls.map((x) => getSystem(x.system).maxHeight));
      $(`[data-range="${id}"]`).value = value;
    }
    $('[data-count-block]').hidden = w.type === 'none' || w.type === 'fixed';
    $('[data-count-label]').textContent = w.type === 'guillotine' ? T.modules : T.sashes;
    $('[data-sashes]').textContent = w.sashes;
    $('[data-count="-1"]').disabled = w.sashes <= w.minSashes;
    $('[data-count="1"]').disabled = w.sashes >= w.maxSashes;
    $('[data-sash-width]').textContent = w.sashWidth;
    const notes = [...new Set(result.walls.flatMap((x) => x.notes))];
    $('[data-notes]').hidden = !notes.length;
    $('[data-notes]').textContent = notes.map((n) => T.notes[n]).join(' ');
    $('[data-current="glass"]').textContent = T.glasses[state.glass];
    $('[data-current="color"]').textContent = T.colors[state.color];

    const sum = state.installation ? result.totalUah : result.goodsUah;
    const note = [state.installation ? T.withExtra : T.excluded, result.hardware.pending.length ? T.hwPending : ''].filter(Boolean).join('; ');
    $('[data-hardware]').hidden = !result.walls.some((x) => x.type === 'sliding');
    $('[data-nodes-open]').hidden = $('[data-hardware]').hidden;
    const total = result.priced ? money(sum) : T.request;
    $('[data-wall-rows]').innerHTML = result.walls
      .map((x) => `<div><dt>${T.wallNames[x.id]} · ${systemName(x)}</dt><dd>${x.price.priced ? money(x.price.productUah) : T.request}</dd></div>`)
      .concat(hardwareRows().map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`))
      .join('');
    $('[data-area]').textContent = `${result.areaM2.toFixed(2)} m²`;
    $$('[data-install]').forEach((box) => { box.checked = state.installation; });
    $$('[data-install-price]').forEach((el) => { el.textContent = result.priced ? `+ ${money(result.installationUah)}` : ''; });
    $('[data-total-note]').textContent = `(${note})`;
    $('[data-total]').textContent = total;
    $('[data-partial]').hidden = result.priced || !result.productUah;
    $('[data-partial]').textContent = `${T.partial}: ${money(sum)}`;
    $('[data-request-note]').hidden = result.priced;
    $('[data-project]').hidden = !result.priced || !result.productUah;
    $('[data-bar-title]').textContent = `${result.walls.length > 1 ? T.whole : systemName(w)} · ${T.kit}`;
    $('[data-bar-price]').textContent = total;
    $('[data-bar-note]').textContent = note;

    const sizes = $('[data-sizes]:checked')?.value === 'own' ? T.sizesOwn : T.sizesMeasure;
    // "; " separates lines in the Telegram message (worker/index.ts). The link must stay here:
    // the anti-spam filter rejects links in the comment field.
    $('[data-field-config]').value = [...specLines(), sizes, `${T.printLink}: ${shareUrl()}`].join('; ');
    $('[data-field-price]').value = `${total} (${note})`;

    if (!$('[data-drawing]').hidden) $('[data-drawing]').innerHTML = drawings();
    scene?.update({ ...state, walls: result.walls });
    if (fromUser && location.search) history.replaceState(null, '', location.pathname);
  };

  const showOpen = (value) => {
    open = value;
    $('[data-open]').value = Math.round(value * 100);
    $('[data-open-value]').textContent = `${Math.round(value * 100)}%`;
  };

  root.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    const target = state.walls[edit];
    if (d.step !== undefined) {
      $$('[data-step]').forEach((t) => t.setAttribute('aria-selected', String(t === b)));
      $$('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== d.step; });
      return;
    }
    if (d.set === 'type') target.system = lastSystem[d.value];
    else if (d.set === 'opening') target.opening = d.value;
    else if (d.set) state[d.set] = d.value;
    else if (d.wall) edit = d.wall;
    else if (d.count) {
      const { sashes, options } = current();
      // Sliding sashes step through the allowed layouts, other types one by one.
      target.sashes = options ? options[options.indexOf(sashes) + Number(d.count)] ?? sashes : sashes + Number(d.count);
    }
    else if (d.view) return scene?.setView(d.view);
    else if (d.full !== undefined) {
      const on = $('[data-viewport]').classList.toggle('gz-full');
      b.setAttribute('aria-pressed', String(on));
      return;
    } else if (d.dims !== undefined) {
      state.dimensions = !state.dimensions;
      b.setAttribute('aria-pressed', String(state.dimensions));
    } else if (d.tab) {
      const drawing = d.tab === 'drawing';
      $$('[data-tab]').forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
      $('[data-drawing]').hidden = !drawing;
      $('[data-canvas]').style.visibility = drawing ? 'hidden' : 'visible';
      $('[data-overlay]').hidden = drawing;
    } else return;
    render();
  });

  $('[data-open]').addEventListener('input', (e) => {
    showOpen(Number(e.target.value) / 100);
    scene?.setOpen(open, false);
  });
  $('[data-system]').addEventListener('change', (e) => { state.walls[edit].system = e.target.value; render(); });
  $$('[data-install]').forEach((box) => box.addEventListener('change', (e) => { state.installation = e.target.checked; render(); }));
  $$('[data-sizes]').forEach((r) => r.addEventListener('change', () => render()));
  const resize = (id, value) => {
    if (id === 'height') state.height = value;
    else {
      const pair = { front: 'back', back: 'front', left: 'right', right: 'left' }[edit];
      state.walls[edit].width = state.walls[pair].width = value;
    }
    render();
  };
  $$('[data-num]').forEach((input) => input.addEventListener('change', () => resize(input.dataset.num, Number(input.value))));
  $$('[data-range]').forEach((input) => input.addEventListener('input', () => resize(input.dataset.range, Number(input.value))));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') $('[data-viewport]').classList.remove('gz-full'); });

  // The fixed price bar (phones) steps aside once the request form is on screen.
  new IntersectionObserver(([entry]) => $('[data-bar]').classList.toggle('is-away', entry.isIntersecting)).observe(document.getElementById('gz-request'));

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
    if (!result.priced || !result.productUah) return;
    let project = { items: [], note: '' };
    try { project = JSON.parse(localStorage.getItem('spaceGlassProject') || '{"items":[],"note":""}'); } catch { /* broken storage: start over */ }
    if (!Array.isArray(project.items)) project.items = [];
    project.items.push({
      id: `frameless_glazing-${Date.now()}`,
      name: T.product_name,
      category: 'frameless_glazing',
      configuration: specLines().join(' · '),
      price: state.installation ? result.totalUah : result.goodsUah,
      pricing: { locale, category: 'frameless_glazing', productName: T.product_name, parameters: structuredClone(state), areaM2: result.areaM2, productUah: result.productUah, extrasUah: result.hardware.uah, installationUah: state.installation ? result.installationUah : 0, totalUah: state.installation ? result.totalUah : result.goodsUah },
      quantity: 1
    });
    localStorage.setItem('spaceGlassProject', JSON.stringify(project));
    window.dispatchEvent(new Event('space-glass-project-updated'));
    status(`${T.added} <a href="${locale === 'ru' ? '/ru/cart/' : '/cart/'}">${T.openCart} →</a>`);
  });

  // "PDF": a print sheet with renders, drawing and specification; the browser saves it as PDF.
  /* ---------- joints close up ---------- */

  let nodes = null;
  let node = 'corner';
  let apart = false;
  const nodeOptions = () => {
    const sliding = result.walls.find((w) => w.id === edit && w.type === 'sliding') ?? result.walls.find((w) => w.type === 'sliding');
    const { color, handle, lock, stopper, overlap, seal, jamb } = state;
    return { color, handle, lock, stopper, overlap, seal, jamb, rails: sliding?.tracks ?? 3 };
  };
  const nodeList = () => ['corner', 'track', 'joint', 'handle', 'stopper'].filter((n) => n !== 'stopper' || state.stopper !== 'none');
  const nodeViewer = async () => {
    if (nodes) return nodes;
    const [{ createNodes }, { PROFILE_COLORS }] = await Promise.all([import('./nodes.js'), import('./scene.js')]);
    nodes = createNodes($('[data-nodes-canvas]'), PROFILE_COLORS);
    return nodes;
  };
  const showNode = () => {
    if (!nodeList().includes(node)) node = 'corner';
    $$('[data-node]').forEach((b) => {
      b.hidden = !nodeList().includes(b.dataset.node);
      b.setAttribute('aria-pressed', String(b.dataset.node === node));
    });
    const keys = nodes.show(node, nodeOptions());
    nodes.explode(apart, false);
    $('[data-node-parts]').innerHTML = keys.map((k) => `<li>${T.parts[k]}</li>`).join('');
  };
  const nodesBox = $('[data-nodes]');
  const closeNodes = () => { nodesBox.hidden = true; document.body.classList.remove('gz-offer-open'); };
  $('[data-nodes-open]').addEventListener('click', async () => {
    nodesBox.hidden = false;
    document.body.classList.add('gz-offer-open');
    await nodeViewer();
    showNode();
  });
  $('[data-nodes-close]').addEventListener('click', closeNodes);
  $$('[data-node]').forEach((b) => b.addEventListener('click', () => { node = b.dataset.node; showNode(); }));
  $('[data-explode]').addEventListener('click', (e) => {
    apart = !apart;
    e.currentTarget.textContent = apart ? T.assemble : T.disassemble;
    nodes?.explode(apart);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNodes(); });

  /* ---------- commercial offer: shown on screen first, then saved as PDF ---------- */

  const closeOffer = () => {
    document.getElementById('gz-print')?.remove();
    document.body.classList.remove('gz-offer-open');
  };
  const openOffer = async () => {
    closeOffer();
    $('[data-viewport]').classList.remove('gz-full');
    const sheet = document.createElement('div');
    sheet.id = 'gz-print';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', T.printTitle);
    const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    const today = new Date();
    const date = today.toLocaleDateString('uk-UA');
    const number = `КП-${date.split('.').reverse().join('')}-${String(today.getTime()).slice(-4)}`;
    const cost = (value) => (value === undefined ? T.request : money(value));
    const total = result.priced ? money(state.installation ? result.totalUah : result.goodsUah) : T.request;
    const items = result.walls.filter((w) => w.type !== 'none').map((w) => [
      `<b>${systemName(w)}</b><span>${result.walls.length > 1 ? `${T.wallNames[w.id]} · ` : ''}${w.width} × ${result.height} мм · ${w.price.areaM2.toFixed(2)} m²</span><span>${wallLine(w).split(', ').slice(2).join(', ')}</span><span>${T.glass}: ${T.glasses[state.glass]} · ${T.color}: ${T.colors[state.color]} · ${T.handle}: ${T.handles[state.handle]}</span>`,
      cost(w.price.productUah)
    ]);
    for (const [name, value] of hardwareRows()) items.push([`<b>${name}</b>`, value]);
    if (state.installation) items.push([`<b>${T.installation}</b><span>${result.areaM2.toFixed(2)} m²</span>`, result.priced ? money(result.installationUah) : T.request]);
    items.push([`<b>${T.delivery}</b>`, T.separately]);
    const header = `<header><img src="/images/space-glass-brand-logo-250.jpg" alt="Space Glass"><div class="gz-offer-title"><h1>${T.printTitle}</h1><span>№ ${number} · ${date}</span></div><address>+38 (073) 425 14 00<br>info@space-glass.com.ua<br>space-glass.com.ua</address></header>`;
    const renders = scene
      ? `<div class="gz-offer-images"><img alt="${T.persp}" src="${scene.snapshot('angle')}"><img alt="${T.front}" src="${scene.snapshot('outside')}"></div>`
      : '';
    // Close-ups of the joints as configured; the offer is still complete without them.
    let joints = '';
    if (result.walls.some((w) => w.type === 'sliding')) {
      try {
        const viewer = await nodeViewer();
        joints = nodeList().map((name) => {
          const { keys, image } = viewer.snapshot(name, nodeOptions());
          return `<figure class="gz-offer-node"><img alt="${T.nodes[name]}" src="${image}"><figcaption><b>${T.nodes[name]}</b><ol>${keys.map((k) => `<li>${T.parts[k]}</li>`).join('')}</ol></figcaption></figure>`;
        }).join('');
      } catch (error) {
        console.warn('Joint pictures unavailable', error);
      }
    }
    sheet.innerHTML = `
      <div class="gz-offer-tools"><button type="button" class="button button--mint" data-offer-print>${T.pdf}</button>
      <button type="button" class="button button--outline" data-offer-close>${T.close}</button></div>
      <section class="gz-offer-page">${header}
        <div class="gz-offer-client"><span>${T.client}:</span><span>${T.object}:</span></div>
        <table class="gz-offer-items"><thead><tr><th>№</th><th>${T.itemName}</th><th>${T.sum}</th></tr></thead>
          <tbody>${items.map(([name, value], i) => `<tr><td>${i + 1}</td><td>${name}</td><td>${value}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td></td><td>${T.grandTotal} <small>${state.installation ? T.withExtra : T.excluded}</small></td><td>${total}</td></tr></tfoot></table>
        ${state.installation ? '' : `<p class="gz-offer-extra">${T.extraTitle}: ${T.installationExtra} — <b>${result.priced ? money(result.installationUah) : T.request}</b></p>`}
        ${renders}
      </section>
      <section class="gz-offer-page">${header}
        <h2>${T.drawing}</h2>${drawings()}
        <h2>${T.specTitle}</h2>
        <table class="gz-offer-spec">${specLines().map((l) => row(...l.split(/: (.*)/s).slice(0, 2))).join('')}${row(T.area, `${result.areaM2.toFixed(2)} m²`)}</table>
      </section>
      ${joints ? `<section class="gz-offer-page">${header}<h2>${T.nodesTitle}</h2><div class="gz-offer-nodes">${joints}</div><p>${T.nodesNote}</p></section>` : ''}
      <section class="gz-offer-page">${header}
        <h2>${T.termsTitle}</h2>
        <ol class="gz-offer-terms">${[...T.terms, state.installation ? T.termInstallIn : T.termInstallOut].map((t) => `<li>${t}</li>`).join('')}</ol>
        <div class="gz-offer-sign"><span>${T.contractor}: Space Glass</span><span>${T.client}:</span></div>
        <p class="gz-offer-link">${T.printLink}: <a href="${shareUrl()}">${shareUrl()}</a></p>
      </section>`;
    document.body.appendChild(sheet);
    document.body.classList.add('gz-offer-open');
    sheet.querySelector('[data-offer-close]').addEventListener('click', closeOffer);
    sheet.querySelector('[data-offer-print]').addEventListener('click', async () => {
      await Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
      window.print();
    });
    sheet.scrollTop = 0;
  };
  $$('[data-pdf]').forEach((button) => button.addEventListener('click', openOffer));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOffer(); });

  render(false);

  // three.js is loaded after the controls and the price already work.
  import('./scene.js').then(async ({ createScene }) => {
    const host = $('[data-canvas]');
    scene = await createScene(host, {
      onSashTap: () => {
        showOpen(open > 0.5 ? 0 : 1);
        scene.setOpen(open);
      }
    });
    $('[data-loading]').remove();
    render(false);
    scene.setOpen(open, false);
    new IntersectionObserver(([entry]) => scene.setVisible(entry.isIntersecting)).observe(host);
  }).catch((error) => {
    console.warn('3D preview unavailable', error);
    $('[data-loading]').textContent = T.noGl;
    $('[data-overlay]').hidden = true;
  });
}
