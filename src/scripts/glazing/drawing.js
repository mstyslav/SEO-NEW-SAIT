import { fixatorSides, foldingLeaves } from './model.js';

/** Dimensioned front drawing (SVG, seen from outside) of the configured glazing. Units: mm. */
export function drawingSvg(cfg, emptyText = '', fixators = null) {
  const { width: W, height: H, sashes: n, type, opening } = cfg;
  const u = Math.max(W, H * 1.6) / 100; // text / stroke unit, so labels stay readable at any size
  const sw = W / n;
  const out = [];
  const line = (x1, y1, x2, y2, extra = '') =>
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#17201c" stroke-width="${u * 0.16}" ${extra}/>`);
  const text = (x, y, value, size = 2.3, extra = '') =>
    out.push(`<text x="${x}" y="${y}" font-size="${u * size}" font-family="system-ui,sans-serif" text-anchor="middle" fill="#17201c" ${extra}>${value}</text>`);
  const arrow = (x1, y1, x2, y2) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const head = u * 1.6;
    line(x1, y1, x2, y2);
    for (const d of [-0.45, 0.45]) line(x2, y2, x2 - head * Math.cos(a + d), y2 - head * Math.sin(a + d));
  };

  /** A red cross on a part that does not move. */
  const cross = (x, y, half) => {
    for (const d of [-1, 1]) out.push(`<line class="fixed" x1="${x - half}" y1="${y - d * half}" x2="${x + half}" y2="${y + d * half}" stroke="#c0392b" stroke-width="${u * 0.6}" stroke-linecap="round"/>`);
  };

  if (type === 'none') {
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#8a948f" stroke-width="${u * 0.3}" stroke-dasharray="${u * 1.5} ${u}"/>`);
    text(W / 2, H / 2, emptyText, 3);
  }
  if (type === 'folding') {
    foldingLeaves(cfg).forEach((leaf, i) => {
      const { from: x, width: lw } = leaf;
      const mid = x + lw / 2;
      out.push(`<rect x="${x}" y="0" width="${lw}" height="${H}" fill="${leaf.role === 'door' ? '#d3ece4' : '#e3f2f0'}" stroke="#17201c" stroke-width="${u * 0.22}"/>`);
      const hinge = leaf.dir > 0 ? x : x + lw;
      const free = leaf.dir > 0 ? x + lw : x;
      const dashed = `stroke-dasharray="${u} ${u}"`;
      if (leaf.role === 'door') {
        // Swing door: the usual opening triangle, its point at the hinge side.
        line(free, 0, hinge, H / 2, dashed);
        line(free, H, hinge, H / 2, dashed);
      } else if (cfg.system === 'momentum') {
        // Hinged sashes: the zigzag they fold into.
        const up = leaf.k % 2 === 0;
        const jambSide = leaf.stack > 0 ? x : x + lw;
        const innerSide = leaf.stack > 0 ? x + lw : x;
        line(jambSide, H * (up ? 0.66 : 0.34), innerSide, H * (up ? 0.34 : 0.66), 'style="stroke:#c0392b"');
      } else {
        // Parking sash: it travels to the parking side.
        arrow(mid + leaf.dir * lw * 0.28, H * 0.55, mid - leaf.dir * lw * 0.28, H * 0.55);
      }
      text(mid, H / 2 - u * 2, leaf.role === 'half' ? '½' : i + 1 - (foldingLeaves(cfg).slice(0, i).filter((l) => l.role === 'half').length), 2.6, 'font-weight="700"');
      text(mid, H + u * 3.5, Math.round(lw), n > 8 ? 1.6 : 2);
    });
  }
  for (let i = 0; type !== 'folding' && i < n; i++) {
    const x = i * sw;
    out.push(`<rect x="${x}" y="0" width="${sw}" height="${H}" fill="#e3f2f0" stroke="#17201c" stroke-width="${u * 0.22}"/>`);
    // vertical profile between two sliding sashes
    if (type === 'sliding' && i) out.push(`<rect x="${x - u * 0.55}" y="0" width="${u * 1.1}" height="${H}" fill="#3a4440"/>`);
    if (type === 'fixed') {
      text(x + sw / 2, H * 0.3, i + 1, 2.6, 'font-weight="700"');
      cross(x + sw / 2, H * 0.55, Math.min(sw, H) * 0.12);
    } else if (type === 'guillotine') {
      line(x, H / 3, x + sw, H / 3);
      line(x, (H * 2) / 3, x + sw, (H * 2) / 3);
      // SVG y grows downwards. Two panels move, with arrows where they go; the third is fixed:
      // the top one when the others rise to it, the bottom one when they come down to it.
      const up = cfg.lift === 'up';
      for (const level of up ? [1, 2] : [0, 1]) {
        const [from, to] = [(level + 0.2) / 3, (level + 0.8) / 3];
        arrow(x + sw / 2, H * (up ? to : from), x + sw / 2, H * (up ? from : to));
      }
      cross(x + sw / 2, H * (up ? 1 / 6 : 5 / 6), Math.min(sw, H / 3) * 0.3);
    } else {
      const toLeft = opening === 'left' || (opening === 'center' && i < Math.ceil(n / 2));
      const dir = toLeft ? -1 : 1;
      const mid = x + sw / 2;
      arrow(mid - dir * sw * 0.28, H / 2, mid + dir * sw * 0.28, H / 2);
      // A wall that can be pushed either way says so; from the centre or towards a corner there is one way.
      if (opening !== 'center' && !cfg.park) arrow(mid + dir * sw * 0.28, H / 2, mid - dir * sw * 0.28, H / 2);
      text(mid, H / 2 - u * 2, i + 1, 2.6, 'font-weight="700"');
    }
    text(x + sw / 2, H + u * 3.5, Math.round(sw), n > 8 ? 1.6 : 2);
  }
  if (type !== 'none') out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#07583a" stroke-width="${u * 0.6}"/>`);

  // Fixator set: a bright tag in each bottom corner, short on one side and long on the other.
  if (fixators && type === 'sliding') {
    const sides = fixatorSides(opening);
    const size = u * 1.7;
    for (const [kind, label] of Object.entries(fixators)) {
      const width = label.length * size * 0.72 + size;
      const left = sides[kind] === 'left';
      const x = left ? u * 0.6 : W - width - u * 0.6;
      const y = H - size * 2.4;
      const pin = kind === 'long' ? u * 3.4 : u * 1.6;
      const edge = left ? x : x + width;
      out.push(`<rect x="${x}" y="${y}" width="${width}" height="${size * 1.7}" rx="${size * 0.35}" fill="#d23b2f"/>`);
      out.push(`<text x="${x + width / 2}" y="${y + size * 1.2}" font-size="${size}" font-weight="800" font-family="system-ui,sans-serif" text-anchor="middle" fill="#fff">${label}</text>`);
      out.push(`<line x1="${edge}" y1="${y - size * 0.6}" x2="${left ? edge + pin : edge - pin}" y2="${y - size * 0.6}" stroke="#d23b2f" stroke-width="${u * 0.9}" stroke-linecap="round"/>`);
    }
  }

  const top = -u * 4;
  line(0, top, W, top);
  for (const x of [0, W]) line(x, top - u * 1.2, x, -u * 0.6);
  text(W / 2, top - u * 1.2, `${W} мм`, 2.8, 'font-weight="700"');
  const right = W + u * 4;
  line(right, 0, right, H);
  for (const y of [0, H]) line(W + u * 0.6, y, right + u * 1.2, y);
  text(right + u * 3, H / 2, `${H} мм`, 2.8, `font-weight="700" transform="rotate(-90 ${right + u * 3} ${H / 2})"`);

  const box = `${-u * 2} ${-u * 10} ${W + u * 12} ${H + u * 16}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMidYMid meet">${out.join('')}</svg>`;
}
