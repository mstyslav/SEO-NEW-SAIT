/** Wires the controls of GlazingConfigurator.astro to the model, the drawing and the 3D scene. */
import { glassMmOf, isMax, isTiara, isUnit, unitFormula, parkOf, slidingLeaf, DEFAULT_FRAME, FRAME_SIDES, frameOf, lockFamily, lockOf, locksFor, usdOf, project, getSystem, SHAPES, ENVIRONMENTS, standardColor, isStandardColor } from './model.js';
import { glassSheet } from './glass.js';
import { drawingSvg } from './drawing.js';
import { encodeShort, decode, decodeShort } from './link.js';

const root = document.querySelector('[data-gz]');
if (root) init(root);

/**
 * Keeps the phone price bar on the bottom edge of the screen. iOS can leave a fixed bar hanging
 * in the middle of the page after the keyboard has closed, so the bar is measured and moved down.
 */
function keepBarAtBottom(bar) {
  const view = window.visualViewport;
  if (!view) return;
  let shift = 0;
  let queued = false;
  const place = () => {
    queued = false;
    let gap = 0;
    if (getComputedStyle(bar).position === 'fixed' && bar.offsetHeight && view.scale < 1.01) {
      gap = Math.max(0, Math.round(view.offsetTop + view.height - (bar.getBoundingClientRect().bottom - shift)));
    }
    if (gap === shift) return;
    shift = gap;
    bar.style.transform = gap ? `translateY(${gap}px)` : '';
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(place);
  };
  for (const type of ['resize', 'scroll']) view.addEventListener(type, queue);
  for (const type of ['resize', 'scroll', 'touchend']) addEventListener(type, queue, { passive: true });
  // While something is being typed the bar would sit on the keyboard and cover the field.
  const typing = (field) => field?.matches?.('input:not([type="range"],[type="checkbox"],[type="radio"]),textarea');
  addEventListener('focusin', (e) => { bar.classList.toggle('is-typing', !!typing(e.target)); queue(); });
  addEventListener('focusout', () => { bar.classList.remove('is-typing'); setTimeout(queue, 350); });
}

function init(root) {
  const T = JSON.parse(root.dataset.t);
  const rates = JSON.parse(root.dataset.rates);
  const locale = root.dataset.locale;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];

  const wall = (width, sashes) => ({ system: 'sliding-smart', width, sashes, opening: 'left' });
  const state = {
    env: 'terrace', shape: 'straight', height: 2500,
    walls: { front: wall(5000, 5), left: wall(3000, 3), right: wall(3000, 3), back: wall(5000, 5) },
    glass: 'clear', color: '7016', handle: 'knob', lock: 'none', stopper: 'none', overlap: '13', seal: 'one', jamb: 'felt', installation: false, mood: 'day', unit: '4', dimensions: false
  };
  const lastSystem = { sliding: 'sliding-smart', folding: 'momentum', guillotine: 'giliotina-mono', fixed: 'fixed', none: 'none' };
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
  // /bezramne-configurator/<code> is the short link; ?p= and older forms keep working.
  const base = location.pathname.match(/^.*?bezramne-configurator\//)?.[0] ?? location.pathname;
  const tail = location.pathname.slice(base.length).replace(/\/$/, '');
  const saved = (tail && decodeShort(tail)) || (query.get('p') && decode(query.get('p')));
  if (saved) {
    const { walls, ...rest } = saved;
    Object.assign(state, rest);
    Object.assign(state.walls, walls);
  }
  // Short form for links from system pages: ?s=sliding-slim
  if (query.get('s')) {
    state.walls.front.system = query.get('s');
    if (['fixed', 'guillotine'].includes(getSystem(state.walls.front.system).type)) delete state.walls.front.sashes;
  }

  // Until the visitor picks a colour (or arrives with a saved project) it follows the system's standard.
  let colorPicked = Boolean(saved) || query.has('c');
  const colorName = (value) => `${T.colors[value]}${isStandardColor(value, result.walls, rates.finishes) ? ` (${T.standard})` : ''}`;
  let edit = 'front';
  const systemOptions = [...$('[data-system]').options];
  let result;
  let scene = null;
  /** How far the glazing is opened to each side (0…1). */
  const open = { left: 0, right: 0 };

  const money = (v) => `${v.toLocaleString(locale === 'uk' ? 'uk-UA' : 'ru-UA')} грн`;
  const current = () => result.walls.find((w) => w.id === edit);
  const systemName = (w) => (w.type === 'none' ? T.types.none : w.type === 'fixed' ? T.fixedName : getSystem(w.system).name);

  const shareUrl = () => `${location.origin}${base}${encodeShort(state)}`;

  const wallLine = (w) => {
    const parts = [systemName(w)];
    const system = getSystem(w.system);
    if (w.type === 'sliding' || w.type === 'folding') parts[0] += ` (${T.spec[w.type]})`;
    if (w.type === 'guillotine') parts[0] += ` (${T.spec[w.type]}, ${T.lifts[getSystem(w.system).lift]})`;
    parts.push(`${w.width} × ${w.height} мм`);
    if (isUnit(system)) parts.push(`${T.unitGlass} ${unitFormula(system, state.unit)}`);
    if (w.type === 'sliding' || w.type === 'folding') parts.push(`${T.sashes}: ${w.sashes}`, T.openings[w.opening]);
    if (w.type === 'guillotine') parts.push(`${T.modules}: ${w.sashes}`);
    if (w.type === 'fixed') {
      const frame = frameOf(w.frame);
      parts.push(`${T.paneCount}: ${w.sashes}`, `${T.frameWord}: ${FRAME_SIDES.map((side) => `${T.frameSides[side].toLowerCase()} 20×${frame[side]}`).join(', ')}`);
    }
    return parts.join(', ');
  };

  const specLines = () => [
    `${T.shapeLabel}: ${T.shapes[state.shape]} (${T.envs[state.env]})`,
    ...result.walls.map((w) => `${T.wallNames[w.id]}: ${wallLine(w)}`),
    `${T.glass}: ${T.glasses[state.glass]}`,
    `${T.color}: ${colorName(state.color)}`,
    `${T.handle}: ${handleText()}`,
    ...(result.walls.some((w) => w.type === 'sliding')
      ? ['lock', 'stopper', 'overlap', 'seal', 'jamb'].filter(offered).map((key) => `${T.hw[key]}: ${optionText(key)}`)
      : []),
    `${T.installation}: ${state.installation ? T.included : T.notIncluded}`
  ];

  const drawings = () => result.walls
    .map((w) => `<figure>${result.walls.length > 1 ? `<figcaption>${T.wallNames[w.id]}</figcaption>` : ''}${drawingSvg(w, T.types.none, state.stopper === 'none' ? null : T.fixTags)}</figure>`)
    .join('');

  /** The sliding wall whose lock is chosen: the one being edited, or the first one. */
  const lockWall = () => result.walls.find((w) => w.id === edit && w.type === 'sliding') ?? result.walls.find((w) => w.type === 'sliding');
  const lockName = (family, value) => T.locks[family][value][0];
  /** Between the sashes: the catalogue profiles of the family (SLIM, SMART, TRACK or NEXT). */
  const sealNames = () => T.seals[lockFamily(lockWall().system) === 'next' ? 'next' : 'slim'];
  const framedOnly = () => result.walls.every((w) => w.type !== 'sliding' || isMax(w.system));
  const offered = (key) => !(framedOnly() && ['overlap', 'seal', 'jamb'].includes(key));
  const optionText = (key) => {
    if (key === 'lock') return lockName(lockFamily(lockWall().system), lockOf(lockWall(), state.lock));
    return key === 'seal' ? sealNames()[state.seal] : T.hwValues[key][state[key]];
  };
  /** MAX sliding and both TIARA take no handle on the glass: theirs comes with the sash. */
  const movers = () => result.walls.filter((w) => w.type === 'sliding' || w.type === 'folding');
  const ownHandle = (w) => (w.type === 'sliding' && isMax(w.system) ? T.flushHandle : isTiara(w.system) ? T.doorHandle[w.system] : null);
  const flushOnly = () => movers().length > 0 && movers().every(ownHandle);
  const handleText = () => [...new Set([...(flushOnly() ? [] : [T.handles[state.handle]]), ...movers().map(ownHandle).filter(Boolean)])].join('; ');

  const hardwareName = (item) => (item.area
    ? `${item.value === '7016' ? T.finish.anodized : T.finish[item.option]}: ${(item.option === 'glass' ? T.glasses : T.colors)[item.value]} · ${item.area.toFixed(2)} m²`
    : `${T.hw[item.option]}: ${item.option === 'lock' ? lockName(item.family, item.value) : item.option === 'seal' ? sealNames()[item.value] : T.hwValues[item.option]?.[item.value] ?? T.handles[item.value]} × ${item.count}`);
  const hardwareRows = () => [
    ...result.hardware.items.map((item) => [hardwareName(item), money(item.uah)]),
    ...result.hardware.pending.map((item) => [hardwareName(item), T.hwAsk])
  ];

  const render = (fromUser = true) => {
    // A room has no fourth glazed wall; nor does a balcony, which stands against the house.
    if ((state.env === 'interior' || state.env === 'balcony') && state.shape === 'box') state.shape = 'u';
    // Balconies take folding, guillotine and fixed glazing only (owner 2026-12-29). A sliding
    // wall waits aside and comes back with the terrace or the interior.
    for (const target of Object.values(state.walls)) {
      const type = getSystem(target.system).type;
      if (state.env === 'balcony') {
        if (type !== 'sliding') continue;
        target.away = { system: target.system, sashes: target.sashes, opening: target.opening };
        target.system = 'tiara-max';
        delete target.sashes;
      } else if (target.away) {
        Object.assign(target, target.away);
        delete target.away;
      }
    }
    if (!SHAPES[state.shape].includes(edit)) edit = 'front';
    // Installation is always calculated, so its price can be shown next to the checkbox;
    // it joins the total only when the visitor ticks it.
    if (!colorPicked) state.color = standardColor(SHAPES[state.shape].map((id) => state.walls[id]), rates.finishes);
    result = project({ ...state, installation: true }, rates);
    state.height = result.height;
    for (const w of result.walls) state.walls[w.id].height = w.height;
    for (const w of result.walls) {
      Object.assign(state.walls[w.id], { system: w.system, width: w.width });
      if (w.type !== 'none') state.walls[w.id].sashes = w.sashes;
      if (w.type === 'sliding' || w.type === 'folding') state.walls[w.id].opening = w.opening;
      if (w.type === 'fixed') state.walls[w.id].frame = w.frame;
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
    $('[data-frame-block]').hidden = w.type !== 'fixed';
    if (w.type === 'fixed') {
      const frame = frameOf(w.frame);
      $$('[data-frame]').forEach((b) => b.setAttribute('aria-pressed', String(frame[b.dataset.frame] === Number(b.dataset.size))));
    }
    // A left / right slider while some sliding wall can go either way; walls with a corner cannot.
    const sliding = result.walls.some((x) => x.type === 'sliding' && !x.park);
    $('[data-overlay]').classList.toggle('is-still', !result.walls.some((x) => ['sliding', 'folding', 'guillotine'].includes(x.type)));
    $('[data-open]').min = sliding ? -100 : 0;
    // Opening from the centre: each half has its own slider, with a gap between them.
    const split = result.walls.some((x) => (x.type === 'sliding' || x.type === 'folding') && x.opening === 'center');
    $('[data-overlay]').classList.toggle('is-split', split);
    // Without it only one side can stand open: keep the one that was open further.
    if (split) showOpen({});
    else if (!sliding) showOpen({ left: Math.max(open.left, open.right), right: 0 });
    else showOpen(open.left && open.right ? { [open.left >= open.right ? 'right' : 'left']: 0 } : {});
    // Walls already drawn must follow the sliders.
    scene?.setOpen(open, false);
    $('[data-facts]').textContent = [
      `${T.height.split(',')[0]} ≤ ${system.maxHeight} ${T.sill}`,
      // Over 12 mm it is an insulated glass unit, not one pane.
      system.glassMm ? `${isUnit(system) ? T.unitGlass : T.glassMm}: ${glassMmOf(system, w.height)} ${T.sill}${isUnit(system) ? ` (${unitFormula(system, state.unit)})` : ''}` : '',
      T.doorHandle[w.system] ?? '',
      system.id === 'atrium' ? T.atriumGlass : '',
      w.tracks ? `${T.tracks}: ${w.tracks}` : '',
      system.lift ? T.lifts[system.lift] : '',
      w.type === 'folding' ? T.folds?.[`${w.system}${w.opening === 'center' ? 'Center' : ''}`] : '',
      system.tilt ? T.tilt : ''
    ].filter(Boolean).join(' · ');
    $$('[data-set]').forEach((b) => {
      const value = b.dataset.set === 'type' ? w.type : b.dataset.set === 'opening' ? w.opening : state[b.dataset.set];
      b.setAttribute('aria-pressed', String(b.dataset.value === value));
      if (b.dataset.set === 'opening') b.disabled = !w.openings.includes(b.dataset.value);
    });
    // Why a sliding side is greyed out, next to the buttons themselves.
    const why = $('[data-side-why]');
    const noCentre = !w.openings.includes('center');
    const noSide = !w.openings.includes('left') && !w.openings.includes('right');
    why.hidden = !w.park && (w.type !== 'sliding' || (!noCentre && !noSide));
    if (w.park) why.textContent = T.atWall;
    else if (!why.hidden) {
      const leaf = slidingLeaf(system);
      why.textContent = (noCentre ? T.noCenter : T.noSide)
        .replace('{system}', system.name).replace('{leaf}', leaf).replace('{max}', 5 * leaf);
    }
    $('[data-set="shape"][data-value="box"]').hidden = state.env !== 'terrace';
    $('[data-set="type"][data-value="sliding"]').hidden = state.env === 'balcony';
    $('[data-wall-block]').hidden = result.walls.length < 2;
    $$('[data-wall]').forEach((b) => {
      b.hidden = !SHAPES[state.shape].includes(b.dataset.wall);
      b.setAttribute('aria-pressed', String(b.dataset.wall === edit));
    });
    $('[data-opening-block]').hidden = !moving;
    $('[data-wallname]').textContent = result.walls.length > 1 ? T.wallNames[edit] : '';
    for (const id of ['width', 'height']) {
      const value = w[id];
      $(`[data-num="${id}"]`).value = value;
      if (id === 'height') $('[data-range="height"]').max = system.maxHeight;
      $(`[data-range="${id}"]`).value = value;
    }
    $('[data-count-block]').hidden = w.type === 'none';
    $('[data-count-label]').textContent = w.type === 'guillotine' ? T.modules : w.type === 'fixed' ? T.paneCount : T.sashes;
    $('[data-module-note]').hidden = w.type !== 'guillotine';
    $('[data-unit-block]').hidden = !isUnit(system);
    $$('[data-set="unit"]').forEach((b) => { b.textContent = unitFormula(system, b.dataset.value); });
    $('[data-sashes]').textContent = w.sashes;
    $('[data-count="-1"]').disabled = w.sashes <= w.minSashes;
    $('[data-count="1"]').disabled = w.sashes >= w.maxSashes;
    $('[data-sash-width]').textContent = w.sashWidth;
    // Sliding: every possible count is a button, grouped by the way the wall opens.
    $('[data-stepper]').hidden = Boolean(w.layouts);
    $('[data-layouts]').hidden = !w.layouts;
    $('[data-layouts]').innerHTML = w.layouts
      ? ['side', 'center'].filter((key) => w.layouts[key].length).map((key) => `<span class="gz-small">${T.layoutGroups[key]}</span><div class="gz-seg">${w.layouts[key].map((n) => {
        const pressed = n === w.sashes && (key === 'center') === (w.opening === 'center');
        return `<button type="button" data-layout="${key}" data-sash="${n}" aria-pressed="${pressed}"><b>${T.layoutNames[n]}</b> ${T.leafBy} ${Math.round(w.width / n)} ${T.sill}</button>`;
      }).join('')}</div>`).join('') + `<span class="gz-small">${T.layoutHint.replace('{min}', 600).replace('{max}', Math.min(1200, getSystem(w.system).maxSash))}</span>`
      : '';
    const notes = [...new Set(result.walls.flatMap((x) => x.notes))];
    $('[data-notes]').hidden = !notes.length;
    $('[data-notes]').textContent = notes.map((n) => T.notes[n]).join(' ');
    for (const [option, names] of [['glass', T.glasses], ['color', T.colors]]) {
      const name = option === 'color' ? colorName(state.color) : names[state.glass];
      const own = result.walls.map((x) => rates.finishes.bySystem?.[x.system]?.[option]).find((table) => table && state[option] in table);
      const usd = own ? own[state[option]] : rates.finishes[option][state[option]] ?? 0;
      $(`[data-current="${option}"]`).textContent = `${name}${usd === null ? ` · ${T.hwAsk}` : usd ? ` · + ${Math.round(usd * rates.usdRateUah).toLocaleString('uk-UA')} ${T.perM2}` : ''}`;
    }

    const sum = state.installation ? result.totalUah : result.goodsUah;
    const note = [state.installation ? T.withExtra : T.excluded, result.hardware.pending.length ? T.hwPending : ''].filter(Boolean).join('; ');
    $('[data-hardware]').hidden = !result.walls.some((x) => x.type === 'sliding');
    $('[data-nodes-open]').hidden = $('[data-hardware]').hidden;
    if (lockWall()) {
      // Only the locks this system and this way of opening have, under their catalogue names.
      const allowed = locksFor(lockWall().system, lockWall().opening);
      const family = lockFamily(lockWall().system);
      $$('[data-set="lock"]').forEach((b) => {
        const value = b.dataset.value;
        b.hidden = !allowed.includes(value);
        if (!b.hidden) b.textContent = lockName(family, value);
        b.setAttribute('aria-pressed', String(value === lockOf(lockWall(), state.lock)));
      });
    }
    $('[data-set="handle"]').parentElement.hidden = flushOnly();
    if (lockWall()) {
      for (const key of ['overlap', 'seal', 'jamb']) $(`[data-hw="${key}"]`).hidden = !offered(key);
      $$('[data-set="seal"]').forEach((b) => { b.textContent = sealNames()[b.dataset.value]; });
    }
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

    scene?.update({ ...state, walls: result.walls, fixatorLabels: state.stopper === 'none' ? [] : Object.values(T.fixTags) });
    showMode();
    if (fromUser && (location.search || location.pathname !== base)) history.replaceState(null, '', base);
  };

  /*
   * What the big picture shows: the visualisation (a render of a house with the walls in it), the 3D
   * model that turns under the finger, or the drawing. The studio mood has no visualisation.
   */
  let mode = 'photo';
  let view3d = 'outside';
  // No visualisation in the studio mood, nor (until there are photographs) on the balcony.
  const noPhoto = () => state.mood === 'studio' || state.env === 'balcony';
  const shownMode = () => (mode === 'photo' && noPhoto() ? '3d' : mode);
  const showMode = () => {
    const shown = shownMode();
    const studio = noPhoto();
    $('[data-moods]').hidden = shown === 'drawing';
    $$('[data-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.mode === shown));
      if (b.dataset.mode === 'photo') b.hidden = studio;
    });
    scene?.setView(shown === '3d' ? (studio || view3d !== 'angle' ? view3d : 'outside') : 'angle', true, true);
    // The angles to choose from belong to the 3D model; the perspective one is the visualisation itself.
    $$('[data-view]').forEach((b) => {
      b.hidden = shown !== '3d' || (b.dataset.view === 'angle' && !studio);
      b.setAttribute('aria-pressed', String(b.dataset.view === view3d));
    });
    $('[data-dims]').hidden = shown !== '3d';
    $('[data-drawing]').hidden = shown !== 'drawing';
    $('[data-canvas]').style.visibility = shown === 'drawing' ? 'hidden' : 'visible';
    $('[data-overlay]').hidden = shown === 'drawing';
    $('.gz-hint').textContent = shown === '3d' ? T.hint3d : shown === 'drawing' ? T.hintDrawing : T.hint;
    if (shown === 'drawing') $('[data-drawing]').innerHTML = drawings();
  };

  const showOpen = (next) => {
    Object.assign(open, next);
    const input = $('[data-open]');
    const min = Number(input.min);
    // With a middle the thumb stands left or right of it; without one it just runs from the left.
    const value = Math.round((min < 0 ? open.right - open.left : open.left) * 100);
    input.value = value;
    const at = (v) => `${((v - min) / (100 - min)) * 100}%`;
    input.style.setProperty('--from', at(Math.min(0, value)));
    input.style.setProperty('--to', at(Math.max(0, value)));
    input.setAttribute('aria-valuetext', `${min < 0 && value ? (value < 0 ? T.openLeft : T.openRight) : T.opening} ${Math.abs(value)}%`);
    $('[data-open-name="left"]').textContent = min < 0 ? T.openLeft : T.opening;
    $('[data-open-name="right"]').textContent = min < 0 ? T.openRight : `${value}%`;
    if (!$('[data-overlay]').classList.contains('is-split')) return;
    $('[data-open-name="left"]').textContent = T.openLeft;
    $('[data-open-name="right"]').textContent = T.openRight;
    for (const half of $$('[data-open-half]')) {
      const percent = Math.round(open[half.dataset.openHalf] * 100);
      half.value = percent;
      half.style.setProperty('--to', `${percent}%`);
      half.setAttribute('aria-valuetext', `${percent}%`);
    }
  };
  /** Opens to one side, closing the other. */
  const openTo = (side, value, animate) => {
    showOpen({ left: 0, right: 0, [side]: value });
    scene?.setOpen(open, animate);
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
    if (d.info) return openInfo(d.info);
    if (d.layout) {
      target.sashes = Number(d.sash);
      if (d.layout === 'center') target.opening = 'center';
      else if (target.opening === 'center') target.opening = 'left';
    }
    else if (d.set === 'type') {
      delete target.away;
      // Sections of a guillotine or of fixed glazing are counted afresh, not taken from the sashes.
      if (['fixed', 'guillotine'].includes(d.value) && current().type !== d.value) delete target.sashes;
      target.system = lastSystem[d.value];
    }
    else if (d.set === 'opening') target.opening = d.value;
    else if (d.set) {
      state[d.set] = d.value;
      if (d.set === 'color') colorPicked = true;
      // The balcony has no photograph yet: it opens on the model, seen at an angle.
      if (d.set === 'env' && d.value === 'balcony') view3d = 'angle';
      // A new shape makes new corners: walls with one corner start by gathering away from it.
      if (d.set === 'shape') {
        for (const id of SHAPES[d.value]) {
          const end = parkOf(id, SHAPES[d.value], state.walls);
          if (end) state.walls[id].opening = end;
        }
      }
    }
    else if (d.wall) edit = d.wall;
    else if (d.frame) {
      const bit = 1 << FRAME_SIDES.indexOf(d.frame);
      const frame = target.frame ?? DEFAULT_FRAME;
      target.frame = d.size === '36' ? frame | bit : frame & ~bit;
    }
    else if (d.count) {
      const { sashes, options } = current();
      // Sliding sashes step through the allowed layouts, other types one by one.
      target.sashes = options ? options[options.indexOf(sashes) + Number(d.count)] ?? sashes : sashes + Number(d.count);
    }
    else if (d.view) { view3d = d.view; return showMode(); }
    else if (d.full !== undefined) {
      const on = $('[data-viewport]').classList.toggle('gz-full');
      b.setAttribute('aria-pressed', String(on));
      return;
    } else if (d.dims !== undefined) {
      state.dimensions = !state.dimensions;
      b.setAttribute('aria-pressed', String(state.dimensions));
    } else if (d.mode) {
      mode = d.mode;
      return showMode();
    } else return;
    render();
  });

  $('[data-open]').addEventListener('input', (e) => {
    const value = Number(e.target.value) / 100;
    openTo(Number(e.target.min) < 0 && value > 0 ? 'right' : 'left', Math.abs(value), false);
  });
  $$('[data-open-half]').forEach((half) => half.addEventListener('input', () => {
    showOpen({ [half.dataset.openHalf]: Number(half.value) / 100 });
    scene?.setOpen(open, false);
  }));
  $('[data-system]').addEventListener('change', (e) => { state.walls[edit].system = e.target.value; delete state.walls[edit].away; render(); });
  $$('[data-install]').forEach((box) => box.addEventListener('change', (e) => { state.installation = e.target.checked; render(); }));
  $$('[data-sizes]').forEach((r) => r.addEventListener('change', () => render()));
  // Every opening keeps its own width and height.
  const resize = (id, value) => {
    state.walls[edit][id] = value;
    render();
  };
  $$('[data-num]').forEach((input) => input.addEventListener('change', () => resize(input.dataset.num, Number(input.value))));
  $$('[data-range]').forEach((input) => input.addEventListener('input', () => resize(input.dataset.range, Number(input.value))));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') $('[data-viewport]').classList.remove('gz-full'); });

  // The fixed price bar (phones) steps aside once the request form is on screen.
  new IntersectionObserver(([entry]) => $('[data-bar]').classList.toggle('is-away', entry.isIntersecting)).observe(document.getElementById('gz-request'));
  keepBarAtBottom($('[data-bar]'));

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
    const sliding = lockWall();
    const { color, handle, stopper, overlap, seal, jamb } = state;
    return { system: sliding?.system, color, handle, lock: sliding ? lockOf(sliding, state.lock) : 'none', stopper, overlap, seal, jamb, rails: sliding?.tracks ?? 3 };
  };
  // Only the joints of what is chosen: no fixator node without one, no handle node without a handle or lock.
  const nodeList = () => ['corner', 'track', 'joint', 'handle', 'lock', 'stopper', 'stopperLong']
    .filter((n) => (!n.startsWith('stopper') || state.stopper !== 'none')
      && (n !== 'handle' || (state.handle !== 'none' && !flushOnly()))
      && (n !== 'lock' || nodeOptions().lock !== 'none')
      && (n !== 'joint' || offered('seal')));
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
    $('[data-node-how]').textContent = T.how[node] ?? '';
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

  /* ---------- hardware information: pictures, prices, choice ---------- */

  const hwPrice = (key, value) => {
    const usd = usdOf(rates.hardware[key]?.usd[value], key === 'lock' ? lockFamily(lockWall().system) : undefined);
    return usd === 0 ? T.hwIncluded : usd == null ? T.hwAsk : `+ ${money(Math.round(usd * rates.usdRateUah))} / шт`;
  };
  const infoBox = $('[data-infobox]');
  const closeInfo = () => { infoBox.hidden = true; document.body.classList.remove('gz-offer-open'); };
  const openInfo = async (key) => {
    const family = key === 'lock' ? lockFamily(lockWall().system) : null;
    const names = key === 'handle' ? T.handles : key === 'lock'
      ? Object.fromEntries(locksFor(lockWall().system, lockWall().opening).map((v) => [v, lockName(family, v)]))
      : T.hwValues[key];
    infoBox.hidden = false;
    document.body.classList.add('gz-offer-open');
    $('[data-info-title]').textContent = T.hw[key];
    const list = $('[data-info-list]');
    list.innerHTML = Object.keys(names).map((value) => `<article aria-current="${state[key] === value}"><div class="gz-info__pic" data-pic="${value}"></div><div><h3>${names[value]}</h3><p>${family ? T.locks[family][value][1] : T.hwInfo[key][value]}</p>${key === 'stopper' ? '' : `<p class="gz-info__price">${hwPrice(key, value)}</p>`}<button type="button" class="button button--mint" data-pick="${value}">${state[key] === value ? T.chosen : T.choose}</button></div></article>`).join('');
    list.dataset.key = key;
    try {
      const viewer = await nodeViewer();
      for (const value of Object.keys(names)) {
        const slot = list.querySelector(`[data-pic="${value}"]`);
        if (!slot || list.dataset.key !== key) return;
        if (value === 'none') { slot.remove(); continue; }
        const picked = key === 'lock' ? {} : { lock: 'none' };
        const options = { ...nodeOptions(), ...picked, [key]: value };
        const picture = (node, spread, closer) => `<img alt="${names[value]}" src="${viewer.snapshot(node, options, spread, { labels: false, closer }).image}">`;
        // The fixator: the part itself, then half apart on the profile, so the mounting is visible.
        slot.innerHTML = key === 'stopper'
          ? `<figure>${picture('fixator', 0, 0.8)}<figcaption>${T.fixSet}</figcaption></figure>${['stopper', 'stopperLong'].map((n) => `<figure>${picture(n, 0.55, 0.95)}<figcaption>${T.nodes[n]}: ${T.mounted}</figcaption></figure>`).join('')}`
          : key === 'lock' ? picture('lock', 0, 0.85) : picture('handle', 0, value.startsWith('bar') ? 0.85 : 0.6);
      }
    } catch (error) {
      console.warn('Hardware pictures unavailable', error);
    }
  };
  $('[data-info-list]').addEventListener('click', (e) => {
    const value = e.target.closest('[data-pick]')?.dataset.pick;
    if (!value) return;
    state[$('[data-info-list]').dataset.key] = value;
    closeInfo();
    render();
  });
  $('[data-info-close]').addEventListener('click', closeInfo);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeInfo(); });

  /* ---------- commercial offer: shown on screen first, then saved as PDF ---------- */

  const closeOffer = () => {
    document.getElementById('gz-print')?.remove();
    document.body.classList.remove('gz-offer-open');
  };
  // The supplier as printed on the company's offer blank (owner 2026-12-25: the offer goes to
  // customers as is). Kept in the script, not in the page HTML, so search engines do not index it.
  const SUPPLIER = ['ФОП Гожда Марія Олегівна', 'IBAN UA833220010000026004340123239', 'ІПН/ЄДРПОУ 3611605627'];
  const openOffer = async () => {
    closeOffer();
    $('[data-viewport]').classList.remove('gz-full');
    const O = T.kp;
    const sheet = document.createElement('div');
    sheet.id = 'gz-print';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', T.printTitle);
    const today = new Date();
    const date = today.toLocaleDateString('uk-UA');
    // d-MM-yy-NN as in the CRM offers. The CRM counter is not reachable from the public site, so
    // the tail is the time of day (four digits, never equal to a CRM number).
    const two = (n) => String(n).padStart(2, '0');
    const number = `${today.getDate()}-${two(today.getMonth() + 1)}-${two(today.getFullYear() % 100)}-${two(today.getHours())}${two(today.getMinutes())}`;
    // Dollars are shown for reference next to hryvnias, installation at its own rate.
    const both = (uah, rate = rates.usdRateUah) => `${Math.round(uah / rate).toLocaleString('uk-UA')} $ · ${money(uah)}`;
    const row = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`;
    const walls = result.walls.filter((w) => w.type !== 'none');
    const sliding = result.walls.some((w) => w.type === 'sliding');
    const panes = [...new Set(walls.map((w) => {
      const system = getSystem(w.system);
      const mm = glassMmOf(system, w.height);
      return isUnit(system) ? `${O.unit} ${mm} ${T.sill} (${unitFormula(system, state.unit)})` : `${O.toughened} ${mm} ${T.sill}`;
    }))];
    const filling = `${panes.join(', ')}, ${T.glasses[state.glass].toLowerCase()}`;
    const extras = [
      `${T.handle}: ${handleText()}`,
      ...(sliding ? ['lock', 'stopper', 'overlap', 'seal', 'jamb'].filter(offered).map((key) => `${T.hw[key]}: ${optionText(key)}`) : [])
    ].join('; ');
    const installUah = result.installationUah;
    // Rows and their order follow the company's blank; sizes go into the first row, because the
    // scheme has a page of its own.
    const rows = [
      row(O.general, [`${T.product_name}, ${T.shapes[state.shape].toLowerCase()} (${T.envs[state.env]})`,
        ...walls.map((w) => `${result.walls.length > 1 ? `${T.wallNames[w.id]}: ` : ''}${wallLine(w)} · ${w.price.areaM2.toFixed(2)} m²`)].join('<br>')),
      row(O.material, O.materialValue),
      row(O.colour, colorName(state.color)),
      row(O.filling, filling),
      row(O.matting, state.glass === 'satin' ? O.matted : O.noMatting),
      row(O.coating, O.noCoating),
      row(O.framing, `${O.profile}, ${colorName(state.color)}`),
      row(O.extras, extras),
      row(O.cost, result.priced ? both(result.productUah) : T.request),
      ...result.hardware.items.map((item) => row(hardwareName(item), both(item.uah))),
      ...result.hardware.pending.map((item) => row(hardwareName(item), T.hwAsk)),
      row(T.installation, !result.priced ? T.request : state.installation ? both(installUah, rates.installationRateUah) : `${O.notIncluded} (${O.approx} ${both(installUah, rates.installationRateUah)})`),
      row(O.measuring, O.included),
      row(T.delivery, T.separately)
    ];
    const goodsUah = result.goodsUah;
    const totalUsd = Math.round(goodsUah / rates.usdRateUah + (state.installation ? installUah / rates.installationRateUah : 0));
    const total = result.priced ? `${totalUsd.toLocaleString('uk-UA')} $ · ${money(state.installation ? result.totalUah : goodsUah)}` : T.request;

    // Pictures of the joints as configured; the offer is still complete without them.
    let pictures = {};
    let joints = '';
    if (sliding) {
      try {
        const viewer = await nodeViewer();
        for (const name of nodeList()) pictures[name] = viewer.snapshot(name, nodeOptions());
        joints = Object.entries(pictures).map(([name, { keys, image }]) =>
          `<figure class="gz-offer-node"><img alt="${T.nodes[name]}" src="${image}"><figcaption><b>${T.nodes[name]}</b><ol>${keys.map((k) => `<li>${T.parts[k]}</li>`).join('')}</ol></figcaption>${T.how[name] ? `<p>${T.how[name]}</p>` : ''}</figure>`).join('');
      } catch (error) {
        console.warn('Joint pictures unavailable', error);
        pictures = {};
      }
    }
    // Cards of the chosen hardware: how each part itself looks.
    let products = '';
    if (sliding && pictures.joint) {
      const viewer = await nodeViewer();
      const card = (title, value, name, closer) => `<figure><img alt="${title}" src="${viewer.snapshot(name, nodeOptions(), 0, { labels: false, closer }).image}"><figcaption><b>${title}:</b> ${value}</figcaption></figure>`;
      products = [
        state.handle === 'none' || flushOnly() ? '' : card(T.handle, T.handles[state.handle], 'handle', state.handle.startsWith('bar') ? 0.85 : 0.6),
        nodeOptions().lock === 'none' ? '' : card(T.hw.lock, optionText('lock'), 'lock', 0.85),
        state.stopper === 'none' ? '' : card(T.hw.stopper, T.fixSet, 'fixator', 0.8),
        offered('seal') ? card(T.hw.seal, sealNames()[state.seal], 'joint', 1.05) : ''
      ].join('');
    }
    const render = scene ? `<img class="gz-offer-render" alt="${T.persp}" src="${scene.snapshot('angle')}">` : '';
    const list = (items) => `<ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
    const paid = (who) => `<p class="gz-offer-line"><span>${who}</span><i>${O.signDate}</i><i>${O.signName}</i><i>${O.signSign}</i></p>`;
    const signature = (who) => `<p class="gz-offer-line"><span>${who}</span><i>${O.date}</i><i>${O.name}</i><i>${O.signature}</i></p>`;
    const page = (body, kind = '') => `<section class="gz-offer-page ${kind}"><img class="gz-offer-bg" src="/images/offer-letterhead.jpg" alt=""><div class="gz-offer-body"><div class="gz-offer-fit">${body}</div></div></section>`;

    sheet.innerHTML = `
      <div class="gz-offer-tools"><button type="button" class="button button--mint" data-offer-print>${T.pdf}</button>
      <button type="button" class="button button--outline" data-offer-close>${T.close}</button></div>
      ${page(`
        <h1>${O.title}</h1>
        <p class="gz-offer-name">${T.product_name} — ${[...new Set(walls.map(systemName))].join(', ')}</p>
        <p class="gz-offer-number">${O.calculation} № ${number}</p>
        <table class="gz-offer-kp">${rows.join('')}<tr class="gz-offer-total"><th>${O.total}<small>${[state.installation ? T.withExtra : T.excluded, result.hardware.pending.length ? T.hwPending : ''].filter(Boolean).join('; ')}</small></th><td>${total}</td></tr>
        <tr><td colspan="2" class="gz-offer-valid">${O.valid}</td></tr></table>
      `, 'is-blank is-first')}
      ${page(`
        <h2>${O.scheme}</h2><div class="gz-offer-scheme${result.walls.length > 1 ? ' is-many' : ''}">${drawings()}</div>
        ${render}
        <p class="gz-offer-remarks">${O.remarks}:</p>
        <p class="gz-offer-agreed">${O.agreed}</p>
        ${signature(O.approve)}
      `, 'is-scheme')}
      ${joints ? page(`
        ${products ? `<h2>${O.fittings}</h2><div class="gz-offer-products">${products}</div>` : ''}
        <h2>${T.nodesTitle}</h2><div class="gz-offer-nodes">${joints}</div><p class="gz-offer-small">${T.nodesNote}</p>
      `) : ''}
      ${page(`
        <h3>${O.noteTitle}:</h3>${list(O.notes)}
        <h3>${O.paymentTitle}:</h3>${list(O.payment)}
        <h3>${O.includesTitle}:</h3>${list([...O.includes.slice(0, 4), ...(state.installation ? O.includesInstall : []), ...O.includes.slice(4)])}
        <h3>${O.excludesTitle}:</h3>${list([...O.excludes, ...(state.installation ? [] : [O.excludesInstall]), O.excludesDelivery])}
        <h3>${O.termTitle}:</h3>${list([O.term])}
        <h3>${O.supplier}:</h3>${SUPPLIER.map((line) => `<p>${line}</p>`).join('')}
        <p class="gz-offer-agreed">${O.advance} № ${number} ${O.amount}: ______________________</p>
        ${paid(O.paid)}${paid(O.received)}
        <p class="gz-offer-agreed">${O.balance} № ${number} ${O.amount}: ______________________</p>
        <p class="gz-offer-agreed">${O.accepted}</p>
        ${paid(O.paid)}${paid(O.received)}
        <div class="gz-offer-small gz-offer-foot">${O.footnotes.map((t) => `<p>${t}</p>`).join('')}<p>${T.printLink}: <a href="${shareUrl()}">${shareUrl()}</a></p></div>
      `, 'is-blank is-last')}`;
    await showSheet(sheet, `KP-SpaceGlass-${number}.pdf`);
  };
  /** Shows a printable A4 sheet (the offer or the glass list) over the page. */
  const showSheet = async (sheet, name) => {
    sheet.style.setProperty('--z', String(Math.min(1, (window.innerWidth - 12) / 794)));
    // Chrome and Safari on iPhone enlarge text to the phone's settings after the page is shown, which
    // breaks the A4 layout. Set from script: the CSS build drops the -webkit- form iOS reads.
    // Every element gets it, and a height limit stops WebKit from boosting long blocks of text.
    const guard = document.createElement('style');
    guard.textContent = '#gz-print,#gz-print *{-webkit-text-size-adjust:100%!important}#gz-print :is(p,li,th,td,h1,h2,h3,figcaption){max-height:999999px}';
    sheet.appendChild(guard);
    // Safari (every browser on iPhone) prints with margins of its own whatever @page says, and a full
    // A4 sheet then spills its foot onto a blank page.
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/AppleWebKit/.test(navigator.userAgent) && !/Chrome\/|Android/.test(navigator.userAgent))) sheet.classList.add('gz-own-margins');
    document.body.appendChild(sheet);
    document.body.classList.add('gz-offer-open');
    const ready = () => Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
    sheet.querySelector('[data-offer-close]').addEventListener('click', closeOffer);
    // The file is made as soon as the sheet is shown: the phone opens its share menu only on a
    // tap with nothing to wait for.
    const save = sheet.querySelector('[data-offer-print]');
    let file = null;
    let pdf = null;
    save.disabled = true;
    save.textContent = T.pdfBusy;
    save.addEventListener('click', () => (file ? pdf.deliver(file) : window.print()));
    await ready();
    // Every page is one A4 sheet: a longer one (several walls) is scaled to fit. Checked again when
    // the text changes size later, as a phone browser may do, so nothing is ever cut off.
    for (const fit of sheet.querySelectorAll('.gz-offer-fit')) {
      let scale = 1;
      const shrink = () => {
        const room = fit.parentElement.clientHeight;
        const height = fit.scrollHeight;
        if (height * scale <= room + 2 || scale <= 0.55) return;
        scale = Math.max(0.55, room / height - 0.01);
        fit.style.width = `${100 / scale}%`;
        fit.style.transform = `scale(${scale})`;
      };
      shrink();
      const watch = new ResizeObserver(() => requestAnimationFrame(shrink));
      for (const child of fit.children) watch.observe(child);
    }
    sheet.scrollTop = 0;
    try {
      await document.fonts.ready;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      pdf = await import('./pdf.js');
      file = await pdf.sheetPdf(sheet, name);
    } catch (error) {
      console.warn('PDF file not built, the print dialog is left', error);
    }
    save.disabled = false;
    save.textContent = T.pdf;
  };
  $$('[data-pdf]').forEach((button) => button.addEventListener('click', openOffer));

  /* ---------- glass cutting sheet: for the workshop, not part of the client's offer ---------- */

  const holeText = (pane) => {
    if (!pane.holes.length) return T.gs.none;
    return pane.holes.map((h) => `⌀${h.d}: ${h.x} ${(h.from ?? pane.edge) === 'right' ? T.gs.edgeRight : T.gs.edgeLeft}, ${h.y} ${T.gs.fromBottom}`).join('<br>');
  };
  // Not to scale across a whole wall: each pane is drawn in its own proportions.
  const paneSvg = (pane) => {
    const w = pane.w ?? 700;
    const h = pane.h ?? 2400;
    const holes = pane.holes.map((o) => {
      const x = (o.from ?? pane.edge) === 'right' ? w - o.x : o.x;
      return `<circle cx="${x}" cy="${h - o.y}" r="${Math.max(34, o.d / 2)}" fill="#c0392b"/>`;
    }).join('');
    const label = `font-size="150" font-family="Arial" text-anchor="middle" fill="#10201a"`;
    return `<svg viewBox="-230 -20 ${w + 250} ${h + 220}" role="img"><rect x="0" y="0" width="${w}" height="${h}" fill="#eaf4f0" stroke="#10201a" stroke-width="8"/>${holes}<text x="${w / 2}" y="${h + 160}" ${label}>${pane.w ?? T.gs.program}</text><text transform="translate(-70 ${h / 2}) rotate(-90)" ${label}>${pane.h ?? T.gs.program}</text></svg>`;
  };
  const openGlass = async () => {
    closeOffer();
    const sheet = document.createElement('div');
    sheet.id = 'gz-print';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', T.gs.title);
    const walls = result.walls.map((w) => ({ w, glass: glassSheet(w, w.height, state) })).filter((x) => x.glass);
    const body = walls.map(({ w, glass }) => `
      <h2>${result.walls.length > 1 ? `${T.wallNames[w.id]} · ` : ''}${systemName(w)}</h2>
      <p>${T.gs.opening}: ${w.width} × ${w.height} ${T.sill} · ${wallLine(w)} · ${T.glasses[state.glass]}</p>
      ${glass.panes.length ? `<table class="gz-glass"><tr><th>${T.gs.pane}</th><th>${T.gs.qty}</th><th>${T.gs.width}</th><th>${T.gs.height}</th><th>${T.gs.holes}</th></tr>${glass.panes.map((p) => `<tr><td>${T.gs.roles[p.role]}</td><td>${p.qty}</td><td><b>${p.w ?? T.gs.program}</b></td><td><b>${p.h ?? T.gs.program}</b></td><td>${holeText(p)}</td></tr>`).join('')}</table>
      <div class="gz-glass-draw">${glass.panes.map((p) => `<figure>${paneSvg(p)}<figcaption>${T.gs.roles[p.role]} × ${p.qty}</figcaption></figure>`).join('')}</div>` : ''}
      <p>${glass.notes.map((n) => T.gs.notes[n]).join(' ')}</p>`).join('');
    sheet.innerHTML = `
      <div class="gz-offer-tools"><button type="button" class="button button--mint" data-offer-print>${T.pdf}</button>
      <button type="button" class="button button--outline" data-offer-close>${T.close}</button></div>
      <section class="gz-offer-page"><div class="gz-offer-body" style="top:40px"><div class="gz-offer-fit"><h1>${T.gs.title}</h1><p>${new Date().toLocaleDateString('uk-UA')} · <a href="${shareUrl()}">${shareUrl()}</a></p>${body}<p class="gz-offer-small">${T.gs.check}</p></div></div></section>`;
    showSheet(sheet, 'SpaceGlass-glass.pdf');
  };
  // The sheet is for Space Glass itself: the button appears on a device once opened with ?work.
  let workshop = new URLSearchParams(location.search).has('work');
  try {
    if (workshop) localStorage.setItem('gzWork', '1');
    workshop ||= localStorage.getItem('gzWork') === '1';
  } catch { /* storage blocked: the link with ?work still shows it */ }
  $$('[data-glass]').forEach((button) => { button.hidden = !workshop; button.addEventListener('click', openGlass); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOffer(); });

  render(false);

  // three.js is loaded after the controls and the price already work.
  import('./scene.js').then(async ({ createScene }) => {
    const host = $('[data-canvas]');
    scene = await createScene(host, {
      onSashTap: (side) => {
        if ($('[data-overlay]').classList.contains('is-split')) {
          showOpen({ [side]: open[side] > 0.5 ? 0 : 1 });
          return scene.setOpen(open, true);
        }
        const to = result.walls.some((w) => w.type === 'sliding' && !w.park) ? side : 'left';
        openTo(to, open[to] > 0.5 ? 0 : 1);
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
