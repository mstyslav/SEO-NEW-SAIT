/**
 * Kept for later (owner 2026-12-25): not used on the site. scene.js of commit 806bbab shows the wiring.
 * The 3D surroundings, modelled after the two photographs of the main view (photo.js): an evening
 * terrace with a timber-lined flat roof by a house, and a warm interior with a dining room behind
 * the glazing. The glazing stands at z = 0 (x from -W/2 to W/2); z > 0 is the viewer's side.
 */
import {
  AdditiveBlending, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry,
  RepeatWrapping, ShadowMaterial, SphereGeometry, TorusGeometry
} from 'three';

/**
 * kit: helpers of scene.js ({ box, soft, std, surface, floor, cylinder, light, shade, carpet, plain,
 * random, canvasTexture, surfaces, prop }). into: { environment, shell, lamps }.
 */
export function createScenes(kit) {
  const { box, soft, std, surface, floor, cylinder, light, shade, carpet, plain, random, canvasTexture, surfaces, prop } = kit;

  const materials = () => ({
    metal: std(0x17181a, 0.38, { metalness: 0.75 }),
    brass: std(0xb08b56, 0.3, { metalness: 1 }),
    lit: std(0xffe2bb, 0.5, { emissive: new Color(0xffa955), emissiveIntensity: 2.6, toneMapped: false }),
    oak: std(0x3a2618, 0.45),
    linen: std(0xc9bba6, 1),
    cocoa: std(0x4a3022, 1),
    chair: std(0x9d8a74, 0.95),
    white: std(0xf3efe2, 0.8),
    leaf: std(0x56603a, 0.9, { side: DoubleSide }),
    bark: std(0x4a3a2a, 1),
    pot: std(0x2a2826, 0.6)
  });

  const at = (mesh, x, y, z) => {
    mesh.position.set(x, y, z);
    return mesh;
  };

  /** Large smooth tiles, `size` metres, with fine joints. */
  const tiles = (w, d, size, colour, roughness, extra = {}) => {
    const map = canvasTexture(256, 256, (g, cw, ch) => {
      const rnd = random(9);
      g.fillStyle = '#e9e5e0';
      g.fillRect(0, 0, cw, ch);
      for (let i = 0; i < 2600; i++) {
        const tone = 200 + Math.floor(rnd() * 55);
        g.fillStyle = `rgba(${tone},${tone - 3},${tone - 7},.25)`;
        g.fillRect(rnd() * cw, rnd() * ch, 2 + rnd() * 14, 1 + rnd() * 4);
      }
      g.fillStyle = '#8f8880';
      g.fillRect(0, 0, cw, 2);
      g.fillRect(0, 0, 2, ch);
    });
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(w / size, d / size);
    map.anisotropy = 8;
    return std(colour, roughness, { map, ...extra });
  };

  /** Vertical slats over a dark base, facing +z, centred on x. */
  const slats = (width, height, x, z, tone = 0x9a6c48, y = 0) => {
    const g = new Group();
    g.add(plain(box(width, height, 0.03, std(0x1a100a, 0.85), x, y + height / 2, z)));
    const wood = surface('cladding', 0.06, height, 1.4, { color: tone, roughness: 0.45 });
    const n = Math.max(1, Math.round(width / 0.1));
    for (let i = 0; i < n; i++) g.add(plain(box(0.056, height, 0.04, wood, x - width / 2 + (i + 0.5) * (width / n), y + height / 2, z + 0.03)));
    return g;
  };

  /** Lit niche with shelves, books and vases, facing +z. */
  const shelves = (width, height, x, z, m, seed) => {
    const g = new Group();
    const rnd = random(seed);
    g.add(plain(box(width, height, 0.02, std(0x3b291d, 0.7), x, height / 2, z)));
    for (const dx of [-width / 2, width / 2]) g.add(box(0.035, height, 0.3, m.metal, x + dx, height / 2, z + 0.15));
    for (let y = 0.45; y < height - 0.3; y += 0.46) {
      g.add(box(width, 0.028, 0.28, m.metal, x, y, z + 0.14), box(width - 0.08, 0.008, 0.015, m.lit, x, y - 0.02, z + 0.27));
      g.add(light(width, 0.36, x, y - 0.2, z + 0.02, 0.55));
      let bx = x - width / 2 + 0.07;
      const books = 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < books; i++) {
        const h = 0.16 + rnd() * 0.08;
        g.add(box(0.032, h, 0.17, std([0xd8cbb4, 0x8a7157, 0x34302c, 0xbfae95][Math.floor(rnd() * 4)], 0.7), bx, y + 0.015 + h / 2, z + 0.14));
        bx += 0.04;
      }
      if (rnd() > 0.35) g.add(cylinder(0.03 + rnd() * 0.03, 0.045, 0.1 + rnd() * 0.12, std([0xd9cfbd, 0x6d4a32, 0x1f1d1c][Math.floor(rnd() * 3)], 0.35), x + width * 0.24, y + 0.09, z + 0.14));
    }
    return g;
  };

  /** An olive-like tree: a short forked trunk and a crown of small leaves. */
  const tree = (x, z, height, seed, m, potted = true) => {
    const g = new Group();
    const rnd = random(seed);
    const base = potted ? height * 0.24 : 0;
    if (potted) g.add(cylinder(height * 0.13, height * 0.095, base, m.pot, 0, base / 2, 0));
    const trunk = height * 0.36;
    g.add(cylinder(height * 0.014, height * 0.028, trunk, m.bark, 0, base + trunk / 2, 0));
    const crown = base + trunk + height * 0.14;
    for (const side of [-1, 1]) {
      const branch = cylinder(height * 0.007, height * 0.013, height * 0.24, m.bark, side * height * 0.055, base + trunk + height * 0.08, 0);
      branch.rotation.z = -side * 0.55;
      g.add(branch);
    }
    const count = Math.round(520 + height * 260);
    const leaves = new InstancedMesh(new PlaneGeometry(height * 0.05, height * 0.018), m.leaf, count);
    const d = new Object3D();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.pow(rnd(), 0.55) * height * 0.23;
      const t = rnd() * 2 - 1;
      d.position.set(Math.cos(a) * r * Math.sqrt(1 - t * t * 0.5), crown + t * height * 0.19, Math.sin(a) * r * Math.sqrt(1 - t * t * 0.5));
      d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      d.updateMatrix();
      leaves.setMatrixAt(i, d.matrix);
      leaves.setColorAt(i, tint.setHSL(0.19 + rnd() * 0.07, 0.3, 0.55 + rnd() * 0.35));
    }
    leaves.castShadow = true;
    g.add(leaves);
    g.position.set(x, 0, z);
    return g;
  };

  /** Rounded clumps of leaves: hedges and shrubs. */
  const bush = (x, z, radius, seed, tone = 0x2c3a20) => {
    const g = new Group();
    const rnd = random(seed);
    const shape = new IcosahedronGeometry(1, 0);
    const count = 260;
    const clump = new InstancedMesh(shape, std(tone, 1), count);
    const d = new Object3D();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const t = rnd();
      const r = radius * Math.sqrt(1 - t * t * 0.8) * (0.75 + rnd() * 0.3);
      d.position.set(Math.cos(a) * r, t * radius * 1.15, Math.sin(a) * r);
      d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      d.scale.setScalar(radius * (0.07 + rnd() * 0.09));
      d.updateMatrix();
      clump.setMatrixAt(i, d.matrix);
      clump.setColorAt(i, tint.setScalar(0.65 + rnd() * 0.7));
    }
    g.add(clump);
    g.position.set(x, 0, z);
    return g;
  };

  /** White hydrangeas or lavender spikes over a low bush. */
  const flowers = (x, z, seed, colour, spikes) => {
    const g = new Group();
    const rnd = random(seed);
    g.add(bush(0, 0, 0.3, seed + 1, 0x33421f));
    const bloom = std(colour, 0.9, { emissive: new Color(colour), emissiveIntensity: 0.06 });
    for (let i = 0; i < (spikes ? 46 : 11); i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.3;
      const y = (spikes ? 0.42 : 0.3) + rnd() * 0.16;
      const head = spikes
        ? new Mesh(new ConeGeometry(0.016, 0.16, 6), bloom)
        : new Mesh(new IcosahedronGeometry(0.06 + rnd() * 0.025, 1), bloom);
      g.add(at(head, Math.cos(a) * r, y, Math.sin(a) * r));
    }
    g.position.set(x, 0, z);
    return g;
  };

  const bollard = (x, z, m) => {
    const g = new Group();
    g.add(cylinder(0.045, 0.045, 0.62, m.metal, x, 0.31, z), cylinder(0.047, 0.047, 0.11, m.lit, x, 0.55, z), cylinder(0.055, 0.055, 0.035, m.metal, x, 0.625, z));
    g.add(shade(0.7, 0.7, x, z, 0.35), light(0.5, 0.5, x, 0.55, z + 0.06, 0.45, 'halo'));
    return g;
  };

  /** Upholstered dining chair with a curved back; it faces +z. */
  const chair = (x, z, turn, m) => {
    const g = new Group();
    g.add(soft(0.5, 0.1, 0.48, m.chair, 0, 0.46, 0, 0.045));
    const shell = new Mesh(new CylinderGeometry(0.27, 0.25, 0.38, 24, 1, true, Math.PI * 0.55, Math.PI * 0.9), m.chair);
    shell.material.side = DoubleSide;
    shell.castShadow = true;
    g.add(at(shell, 0, 0.66, 0.02));
    const rim = new Mesh(new TorusGeometry(0.27, 0.022, 8, 24, Math.PI * 0.9), m.chair);
    rim.rotation.set(Math.PI / 2, 0, Math.PI * 1.05);
    g.add(at(rim, 0, 0.85, 0.02));
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.19, 0.19]) {
        const leg = cylinder(0.022, 0.013, 0.42, m.oak, lx, 0.21, lz);
        leg.rotation.set(lz * 0.5, 0, -lx * 0.5);
        g.add(leg);
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    return g;
  };

  const vase = (x, y, z, m, seed, size = 1) => {
    const g = new Group();
    const rnd = random(seed);
    const glass = std(0x6a4a2c, 0.08, { metalness: 0.3, transparent: true, opacity: 0.75 });
    const body = new Mesh(new SphereGeometry(0.1 * size, 24, 18), glass);
    g.add(at(body, x, y + 0.095 * size, z), cylinder(0.04 * size, 0.055 * size, 0.07 * size, glass, x, y + 0.2 * size, z));
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.16 * size;
      g.add(at(new Mesh(new IcosahedronGeometry((0.035 + rnd() * 0.02) * size, 1), m.white), x + Math.cos(a) * r, y + (0.3 + rnd() * 0.1) * size, z + Math.sin(a) * r * 0.7));
    }
    return g;
  };

  /** Dining table with chairs on both long sides and at the ends. */
  const dining = (x, z, length, m) => {
    const g = new Group();
    const top = surface('cladding', length, 1, 2, { color: 0x6d4a30, roughness: 0.3 });
    g.add(box(length, 0.06, 1, top, x, 0.75, z));
    for (const dx of [-length * 0.32, length * 0.32]) g.add(box(0.28, 0.72, 0.5, m.oak, x + dx, 0.36, z));
    const seats = Math.max(2, Math.floor((length - 0.3) / 0.62));
    for (let i = 0; i < seats; i++) {
      const cx = x - (seats - 1) * 0.31 + i * 0.62;
      g.add(chair(cx, z + 0.68, 0, m), chair(cx, z - 0.68, Math.PI, m));
    }
    g.add(chair(x - length / 2 - 0.3, z, -Math.PI / 2, m), chair(x + length / 2 + 0.3, z, Math.PI / 2, m));
    g.add(vase(x, 0.78, z, m, 3, 1.1));
    for (let i = 0; i < 8; i++) {
      const gx = x - length * 0.4 + ((length * 0.8) * i) / 7;
      if (Math.abs(gx - x) < 0.25) continue;
      g.add(cylinder(0.035, 0.022, 0.11, std(0xffffff, 0.05, { transparent: true, opacity: 0.35 }), gx, 0.835, z + (i % 2 ? 0.26 : -0.26)));
    }
    g.add(shade(length + 1, 2.1, x, z, 0.6));
    return g;
  };

  /** Deep low sofa in pale linen with cocoa cushions; it faces +z. */
  const sofa = (width, x, z, turn, m) => {
    const g = new Group();
    g.add(soft(width, 0.24, 0.98, m.linen, 0, 0.2, 0, 0.07));
    const seats = Math.max(2, Math.round(width / 0.85));
    const sw = (width - 0.24) / seats;
    for (let i = 0; i < seats; i++) {
      const cx = -width / 2 + 0.12 + sw * (i + 0.5);
      g.add(soft(sw - 0.012, 0.18, 0.74, m.linen, cx, 0.4, 0.1, 0.08));
      const rest = soft(sw - 0.012, 0.44, 0.24, m.linen, cx, 0.66, -0.33, 0.11);
      rest.rotation.x = -0.14;
      g.add(rest);
    }
    for (const ax of [-width / 2 + 0.08, width / 2 - 0.08]) g.add(soft(0.18, 0.36, 0.98, m.linen, ax, 0.42, 0, 0.08));
    [[-width / 2 + 0.45, 0.2], [-width / 2 + 0.85, -0.12], [width / 2 - 0.45, -0.22]].forEach(([px, roll], i) => {
      const p = soft(0.46, 0.42, 0.16, i === 1 ? m.chair : m.cocoa, px, 0.68, -0.14, 0.075);
      p.rotation.set(-0.26, roll * 0.5, roll);
      g.add(p);
    });
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    return g;
  };

  /** Low block table with books, a candle and a vase. */
  const lowTable = (x, z, w, d, m, seed) => {
    const g = new Group();
    g.add(box(w, 0.3, d, std(0x3a2b22, 0.16, { metalness: 0.25 }), x, 0.18, z));
    g.add(box(0.34, 0.04, 0.24, m.pot, x + w * 0.18, 0.35, z), box(0.3, 0.035, 0.22, m.linen, x + w * 0.18, 0.388, z));
    g.add(cylinder(0.05, 0.05, 0.09, std(0xffc27a, 0.2, { emissive: new Color(0xff9a3c), emissiveIntensity: 1.4 }), x + w * 0.02, 0.375, z + d * 0.12));
    g.add(vase(x - w * 0.24, 0.33, z - d * 0.05, m, seed), shade(w + 0.5, d + 0.5, x, z, 0.6));
    return g;
  };

  /* ---------- terrace ---------- */

  const terrace = ({ W, H, D, box4, has }, into) => {
    const m = materials();
    const g = into.environment;
    const rnd = random(19);
    const left = -W / 2 - 1.1;
    const right = W / 2 + 0.16;
    const back = box4 ? -D - 1.1 : -D - 0.12;
    const front = 0.55;

    // Lawn, raised tiled deck and two lit steps down towards the viewer.
    g.add(floor(60, 60, std(0x3c5524, 1), 0, -D / 2, -0.3));
    const deckW = right - left + 0.5;
    const deckX = (left + right) / 2;
    const deckD = front - back;
    g.add(box(deckW, 0.3, deckD, tiles(deckW, deckD, 0.9, 0x8f8a84, 0.36, { metalness: 0.08 }), deckX, -0.151, (front + back) / 2));
    for (let i = 1; i <= 2; i++) {
      const sw = deckW - 0.5;
      g.add(box(sw, 0.14, 0.42, tiles(sw, 0.42, 0.9, 0x8a857f, 0.36), deckX - 0.25, -0.01 - i * 0.14 - 0.0, front + 0.42 * (i - 1) + 0.2));
      g.add(box(sw - 0.1, 0.012, 0.02, m.lit, deckX - 0.25, 0.052 - i * 0.14, front + 0.42 * i - 0.005));
    }
    // Pale pebbles along the right edge.
    const pebble = new IcosahedronGeometry(0.035, 0);
    const stones = new InstancedMesh(pebble, std(0xcfc6b4, 0.9), 320);
    const d = new Object3D();
    for (let i = 0; i < 320; i++) {
      d.position.set(deckX + deckW / 2 + 0.04 + rnd() * 0.24, -0.28 + rnd() * 0.02, back + rnd() * (deckD + 0.8));
      d.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      d.updateMatrix();
      stones.setMatrixAt(i, d.matrix);
    }
    g.add(stones);

    // Flat roof: dark fascia, timber ceiling, a rectangle of light and downlights.
    const roof = new Group();
    const roofW = right - left + 0.36;
    const roofD = -back + 0.46;
    const roofZ = (back + 0.46) / 2;
    roof.add(box(roofW, 0.24, roofD, m.metal, deckX, H + 0.14, roofZ));
    const timber = surfaces.cladding.map.clone();
    timber.repeat.set(roofW / 2.2, roofD / 0.9);
    timber.needsUpdate = true;
    roof.add(plain(at(new Mesh(new BoxGeometry(roofW - 0.16, 0.012, roofD - 0.16), new MeshBasicMaterial({ map: timber, color: 0x9a6338, toneMapped: false })), deckX, H + 0.014, roofZ)));
    for (const z of [0.46 - 0.32, back + 0.22]) roof.add(plain(box(roofW - 0.6, 0.012, 0.035, m.lit, deckX, H + 0.004, z)));
    for (const x of [left + 0.12, right - 0.12]) roof.add(plain(box(0.035, 0.012, roofD - 0.62, m.lit, x, H + 0.004, roofZ)));
    for (let i = -2; i <= 2; i++) roof.add(plain(cylinder(0.04, 0.04, 0.008, m.lit, deckX + i * roofW * 0.18, H + 0.004, -D * 0.3)));
    g.add(roof);
    into.shell.push({ object: roof, visible: (c) => c.y < H + 0.25 });

    // Posts at the outer corners, clear of the glazing.
    const posts = [[left, 0.3], [W / 2 + 0.14, 0], [W / 2 + 0.14, -D]];
    if (has('left')) posts.push([-W / 2 - 0.14, 0], [-W / 2 - 0.14, -D]);
    else posts.push([-W / 2 - 0.14, 0]);
    for (const [x, z] of posts) g.add(box(0.14, H + 0.04, 0.14, m.metal, x, (H + 0.04) / 2, z));

    // Ring pendant over the table.
    const tableX = Math.min(W * 0.22, W / 2 - 1);
    const tableZ = -D * 0.52;
    const ring = new Mesh(new TorusGeometry(0.46, 0.028, 10, 56), m.lit);
    ring.rotation.x = Math.PI / 2;
    g.add(at(ring, tableX, H - 0.55, tableZ), cylinder(0.006, 0.006, 0.55, m.metal, tableX - 0.06, H - 0.27, tableZ), cylinder(0.006, 0.006, 0.55, m.metal, tableX + 0.06, H - 0.27, tableZ));

    // Furniture: the dining set on the right, the sofa group on the left.
    g.add(dining(tableX, tableZ, Math.min(2.2, Math.max(1.3, W * 0.36)), m));
    const sofaW = Math.min(2.4, Math.max(1.4, W * 0.4));
    const sofaX = -W / 2 + sofaW / 2 + 0.45;
    const sofaZ = -D + 0.72;
    g.add(carpet(sofaW + 0.7, 1.8, sofaX, sofaZ + 0.55), sofa(sofaW, sofaX, sofaZ, 0, m), lowTable(sofaX + 0.2, sofaZ + 1.0, 0.95, 0.6, m, 8), shade(sofaW + 0.5, 1.4, sofaX, sofaZ, 0.6));
    g.add(tree(-W / 2 + 0.28, -D * 0.45, 1.75, 5, m));
    const behind = tree(Math.min(W / 2 - 0.35, sofaX + sofaW / 2 + 0.55), back + 0.45, 1.7, 12, m);

    // The house behind: pale render, timber cladding, a lit sliding door, the upper floor.
    const house = new Group();
    if (!box4) {
      const wallW = right - left + 3.2;
      const wallX = left + wallW / 2 - 2.2;
      const render = surface('plaster', wallW, H + 0.3, 1.6);
      house.add(plain(box(wallW, H + 0.3, 0.2, render, wallX, (H + 0.3) / 2, back - 0.12)));
      house.add(slats(right - left, H + 0.02, (left + right) / 2, back - 0.02));
      const doorW = Math.min(3, W * 0.55);
      const warm = std(0x2a1c12, 0.1, { metalness: 0.9, emissive: new Color(0xffa24e), emissiveIntensity: 0.18 });
      house.add(plain(box(doorW + 0.12, 2.3, 0.06, m.metal, -0.1, 1.15, back + 0.045)));
      for (let i = 0; i < 3; i++) house.add(plain(box(doorW / 3 - 0.06, 2.2, 0.02, warm, -0.1 - doorW / 3 + (doorW / 3) * i, 1.14, back + 0.08)));
      const floorY = H + 0.3;
      house.add(box(wallW + 0.3, 0.16, 0.5, m.metal, wallX, floorY + 0.08, back - 0.05));
      house.add(plain(box(wallW, 2.4, 0.2, surface('plaster', wallW, 2.4, 1.6), wallX, floorY + 1.36, back - 0.12)));
      house.add(slats(wallW * 0.24, 2.4, wallX + wallW * 0.26, back - 0.01, 0x9a6c48, floorY + 0.16));
      for (const [dx, w] of [[-wallW * 0.24, wallW * 0.34], [wallW * 0.06, 1]]) {
        house.add(box(w + 0.1, 1.5, 0.05, m.metal, wallX + dx, floorY + 1.45, back));
        const n = Math.max(1, Math.round(w / 0.8));
        for (let i = 0; i < n; i++) house.add(box(w / n - 0.06, 1.4, 0.02, warm, wallX + dx - w / 2 + (w / n) * (i + 0.5), floorY + 1.45, back + 0.04));
      }
      house.add(box(wallW + 0.5, 0.22, 0.6, m.metal, wallX, floorY + 2.66, back - 0.05));
      for (const x of [left + 0.45, right - 0.45]) house.add(light(1.1, H, x, H / 2 + 0.1, back + 0.06, 0.35));
      house.add(behind);
      g.add(house);
    }
    into.house = box4 ? null : house;

    // Garden: olive trees, hedges, flowers and path lights.
    const olive = new Group();
    olive.add(tree(left - 0.95, -0.15, 3.1, 31, m, false));
    g.add(olive, tree(right + 1.7, -D - 0.2, 2.6, 44, m, false));
    into.shell.push({ object: olive, visible: (c) => c.x > left - 1.4 });
    for (let i = 0; i < 9; i++) g.add(bush(right + 1.9 + rnd() * 0.4, back - 0.4 + i * 0.7 - 1.4, 0.55 + rnd() * 0.2, 60 + i));
    for (let i = 0; i < 6; i++) g.add(bush(left - 1.3 - rnd() * 0.4, back + 0.3 + i * 0.75, 0.45 + rnd() * 0.25, 80 + i));
    g.add(flowers(left - 0.25, front + 1.0, 7, 0xf2eedd, false), flowers(left + 0.3, front + 1.35, 9, 0xf2eedd, false));
    g.add(flowers(right + 0.65, front + 0.75, 13, 0x8d74b8, true), flowers(right + 1.1, front + 0.35, 15, 0x8d74b8, true));
    g.add(bollard(left - 0.35, 0.65, m), bollard(right + 0.75, -0.6, m), bollard(right + 0.75, -D + 0.1, m));

    into.lamps[0].position.set(sofaX, H - 0.35, sofaZ + 0.5);
    into.lamps[1].position.set(tableX, H - 0.75, tableZ);
    into.lamps[2].position.set(0, H - 0.25, 0.4);
    into.power = [6, 7, 4];
  };

  /* ---------- interior ---------- */

  const interior = ({ W, H, D, has }, into) => {
    const m = materials();
    const g = into.environment;
    const roomBack = -D - 1.7;
    const bx = W / 2 + 1.5;
    const reach = W / 2 + 2.5;
    const ceiling = H + 0.012;
    const paint = () => std(0x6b5a4c, 0.95);
    const part = (visible, ...meshes) => {
      const p = new Group();
      p.add(...meshes);
      g.add(p);
      into.shell.push({ object: p, visible });
      return p;
    };

    // Smooth greige stone floor through both rooms.
    g.add(floor(2 * reach + 6, 14 - roomBack, tiles(2 * reach + 6, 14 - roomBack, 1.2, 0xa1958a, 0.28, { metalness: 0.08, envMapIntensity: 0.3 }), 0, (14 + roomBack) / 2, -0.002));
    g.add(floor(2 * bx, -roomBack - 0.1, new ShadowMaterial({ opacity: 0.16 }), 0, roomBack / 2, 0.001));

    // Ceilings with light lines and downlights.
    const soffit = new MeshBasicMaterial({ color: 0x9d8977, toneMapped: false });
    const near = [plain(at(new Mesh(new BoxGeometry(2 * reach, 0.06, 14), soffit), 0, ceiling + 0.031, 7))];
    near.push(plain(box(2 * reach - 1.2, 0.012, 0.09, m.metal, 0, ceiling - 0.006, 1.9)));
    for (const x of [-W * 0.34, 0.1, W * 0.36]) for (const dx of [-0.12, 0, 0.12]) near.push(plain(box(0.085, 0.012, 0.075, m.lit, x + dx, ceiling - 0.014, 1.9)));
    near.push(plain(box(W + 1.2, 0.012, 0.028, m.lit, 0.2, ceiling - 0.014, 0.9)));
    for (const x of [-W * 0.55, -W * 0.3, W * 0.3, W * 0.55]) near.push(plain(cylinder(0.035, 0.035, 0.008, m.lit, x, ceiling - 0.008, 3.2)));
    part((c) => c.y < ceiling, ...near);
    const farZ = (roomBack - 0.08) / 2;
    part((c) => c.y < ceiling,
      plain(at(new Mesh(new BoxGeometry(2 * bx, 0.06, -roomBack - 0.08), new MeshBasicMaterial({ color: 0xa8917c, toneMapped: false })), 0, ceiling + 0.031, farZ)),
      plain(box(2 * bx - 0.2, 0.014, 0.05, m.lit, 0, ceiling - 0.008, roomBack + 0.16)),
      plain(box(bx * 1.3, 0.012, 0.025, m.lit, 0.15, ceiling - 0.008, -1.1)),
      ...[-0.36, -0.12, 0.12, 0.36].map((k) => plain(cylinder(0.035, 0.035, 0.008, m.lit, k * 2 * bx, ceiling - 0.008, -0.55))));

    // Where a wall of the glazing is missing, the opening ends at a timber-lined pier.
    for (const side of [-1, 1]) {
      const id = side < 0 ? 'left' : 'right';
      const from = has(id) ? bx : W / 2 + 0.08;
      part((c) => c.z > -0.1 || c.y < ceiling, slats(reach - from, ceiling, side * (from + reach) / 2, -0.06, 0x7c543a));
    }

    // Left side of the near room: slats and lit shelving. Right side: the marble fireplace.
    const leftWall = new Group();
    const lw = slats(14, ceiling, 0, 0, 0x6f4a33);
    lw.rotation.y = Math.PI / 2;
    lw.position.set(-reach, 0, 7);
    const lib = shelves(1.1, ceiling - 0.1, 0, 0, m, 71);
    lib.rotation.y = Math.PI / 2;
    lib.position.set(-reach + 0.06, 0, 1.4);
    leftWall.add(lw, lib, at(new Mesh(new TorusGeometry(0.09, 0.045, 10, 28), m.white), -reach + 0.22, 1.86, 1.55));
    part((c) => c.x > -reach, ...leftWall.children);
    const rightWall = [];
    const rw = slats(14, ceiling, 0, 0, 0x6f4a33);
    rw.rotation.y = -Math.PI / 2;
    rw.position.set(reach, 0, 7);
    const marble = std(0x2b2420, 0.14, { metalness: 0.35 });
    rightWall.push(rw, box(0.34, 1.15, 2.2, marble, reach - 0.2, 0.575, 2.1), box(0.02, 0.34, 1.5, std(0x050403, 0.3), reach - 0.375, 0.52, 2.1));
    const fire = random(3);
    for (let i = 0; i < 34; i++) {
      const tall = 0.07 + fire() * 0.17;
      const flame = new Mesh(new ConeGeometry(0.022 + fire() * 0.02, tall, 7), new MeshBasicMaterial({ color: fire() > 0.4 ? 0xff8a24 : 0xffc560, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      rightWall.push(at(flame, reach - 0.4, 0.37 + tall / 2, 1.42 + i * 0.04 + fire() * 0.02));
    }
    rightWall.push(tree(reach - 0.3, 1.45, 0.01, 1, m));
    const jar = cylinder(0.07, 0.11, 0.4, m.brass, reach - 0.2, 1.35, 1.4);
    const sprig = tree(reach - 0.22, 1.4, 0.95, 23, m, false);
    sprig.position.y = 1.15;
    rightWall.push(jar, sprig);
    part((c) => c.x < reach, ...rightWall);
    part((c) => c.z < 13.5, plain(box(2 * reach, ceiling, 0.1, paint(), 0, ceiling / 2, 14)));

    // Side walls of the dining room.
    for (const side of [-1, 1]) {
      const w = slats(-roomBack - 0.12, ceiling, 0, 0, 0x6f4a33);
      w.rotation.y = -side * Math.PI / 2;
      w.position.set(side * bx, 0, farZ);
      part((c) => c.x * side < bx, w);
    }

    // Back wall from left to right: window with drapes, stone panel, shelves, slats, shelves.
    const back = new Group();
    const room = 2 * bx;
    const winW = Math.min(1.5, room * 0.2);
    const stoneW = Math.min(1.3, room * 0.17);
    const shelfW = Math.min(0.62, room * 0.09);
    const panelW = room - winW - stoneW - 2 * shelfW;
    let x = -bx;
    back.add(plain(at(new Mesh(new BoxGeometry(winW, ceiling, 0.04), new MeshBasicMaterial({ color: 0xc9b99a, toneMapped: false })), x + winW / 2, ceiling / 2, roomBack - 0.03)));
    const view = random(41);
    const foliage = new InstancedMesh(new IcosahedronGeometry(0.035, 0), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 900);
    const leaf = new Object3D();
    const green = new Color();
    for (let i = 0; i < 900; i++) {
      leaf.position.set(x + 0.04 + view() * (winW - 0.08), Math.pow(view(), 1.4) * ceiling * 0.82, roomBack + view() * 0.02);
      leaf.rotation.set(view() * 6, view() * 6, view() * 6);
      leaf.scale.setScalar(0.6 + view());
      leaf.updateMatrix();
      foliage.setMatrixAt(i, leaf.matrix);
      foliage.setColorAt(i, green.setHSL(0.2 + view() * 0.08, 0.35, 0.1 + view() * 0.18));
    }
    back.add(foliage);
    for (let i = 0; i <= 2; i++) back.add(plain(box(0.05, ceiling, 0.07, m.metal, x + (winW * i) / 2, ceiling / 2, roomBack + 0.12)));
    for (const [from, to, colour, emissive] of [[0, 0.3, 0xd8cdbb, 0.22], [winW - 0.3, winW, 0x6a5444, 0]]) {
      const cloth = std(colour, 1, { emissive: new Color(colour), emissiveIntensity: emissive });
      for (let dx = from + 0.03; dx < to; dx += 0.06) back.add(cylinder(0.032, 0.042, ceiling - 0.04, cloth, x + dx, (ceiling - 0.04) / 2, roomBack + 0.22 + (Math.round(dx / 0.06) % 2) * 0.03));
    }
    x += winW;
    back.add(plain(box(stoneW, ceiling, 0.1, std(0x7b7168, 0.75), x + stoneW / 2, ceiling / 2, roomBack)));
    const rock = random(53);
    for (let i = 0; i < 160; i++) {
      const chip = new Mesh(new IcosahedronGeometry(0.07 + rock() * 0.11, 0), std([0x7b7168, 0x80766c, 0x766c64][i % 3], 0.7));
      chip.scale.set(1, 1.5, 0.12);
      chip.rotation.z = rock() * 3;
      back.add(at(chip, x + 0.2 + rock() * (stoneW - 0.4), 0.25 + rock() * (ceiling - 0.5), roomBack + 0.05));
    }
    x += stoneW;
    back.add(shelves(shelfW, ceiling - 0.1, x + shelfW / 2, roomBack + 0.02, m, 5));
    x += shelfW;
    back.add(slats(panelW, ceiling, x + panelW / 2, roomBack, 0x8d6244));
    back.add(light(panelW, 1.4, x + panelW / 2, ceiling - 0.72, roomBack + 0.07, 0.5));
    const sideY = 0.42;
    back.add(box(panelW - 0.1, 0.72, 0.42, m.oak, x + panelW / 2, sideY, roomBack + 0.24), box(panelW - 0.14, 0.01, 0.02, m.lit, x + panelW / 2, sideY + 0.365, roomBack + 0.44));
    const globe = new Mesh(new SphereGeometry(0.13, 24, 18), std(0xfff0d8, 0.3, { emissive: new Color(0xffbe74), emissiveIntensity: 1.8, toneMapped: false }));
    back.add(cylinder(0.04, 0.05, 0.26, m.metal, x + panelW * 0.82, sideY + 0.5, roomBack + 0.24), at(globe, x + panelW * 0.82, sideY + 0.76, roomBack + 0.24), light(1, 1, x + panelW * 0.82, sideY + 0.76, roomBack + 0.09, 0.6, 'halo'));
    x += panelW;
    back.add(shelves(shelfW, ceiling - 0.1, x + shelfW / 2, roomBack + 0.02, m, 17));
    part((c) => c.z > roomBack, back);

    // Dining set under a long linear lamp.
    const tableZ = (roomBack + 0.2) / 2 - 0.15;
    const length = Math.min(2.6, Math.max(1.5, W * 0.44));
    const tableX = Math.min(W * 0.1, 0.6);
    g.add(carpet(length + 1.6, 2.5, tableX, tableZ), dining(tableX, tableZ, length, m));
    g.add(box(length * 0.86, 0.05, 0.07, m.metal, tableX, H - 0.75, tableZ), box(length * 0.84, 0.012, 0.055, m.lit, tableX, H - 0.782, tableZ));
    for (const dx of [-length * 0.22, length * 0.22]) g.add(cylinder(0.005, 0.005, 0.72, m.metal, tableX + dx, H - 0.37, tableZ), cylinder(0.05, 0.05, 0.02, m.metal, tableX + dx, ceiling - 0.012, tableZ));
    g.add(tree(-bx + winW + 0.35, roomBack + 0.55, 1.6, 61, m), tree(-bx + 0.55, -1.0, 1.75, 67, m));

    // Living room in front: sofa along the left, block table, pale rug.
    const sofaX = -Math.max(W / 2 - 0.1, 1.9) - 0.1;
    g.add(carpet(3.6, 3.4, sofaX + 1.2, 2.7));
    g.add(sofa(2.5, Math.max(-reach + 0.65, sofaX), 2.6, Math.PI / 2, m), shade(1.6, 3, Math.max(-reach + 0.65, sofaX), 2.6, 0.55));
    g.add(lowTable(Math.max(-reach + 1.95, sofaX + 1.4), 2.9, 1.25, 0.8, m, 29));

    into.lamps[0].position.set(sofaX + 0.8, H - 0.4, 2.4);
    into.lamps[1].position.set(tableX, H - 1, tableZ);
    into.lamps[2].position.set(0.6, H - 0.3, 1.2);
    into.power = [7, 9, 8];
  };

  return { terrace, interior };
}
