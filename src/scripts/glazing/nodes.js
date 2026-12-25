/**
 * Close-up views of the joints of a sliding system, assembled or taken apart. Simplified models
 * drawn after the assembly pages of the technical catalogues, small grooves simplified.
 * Units: 1 = 50 mm.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight,
  Group, HemisphereLight, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, Scene, Sprite, SpriteMaterial, SRGBColorSpace,
  TorusGeometry, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { slidingOf, stem } from './sections.js';
import { lockFamily } from './model.js';
import { createProfiles } from './profiles.js';

export const NODES = ['corner', 'track', 'joint', 'handle', 'lock', 'stopper', 'stopperLong'];

export function createNodes(host, palette) {
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new Scene();
  scene.background = new Color(0xf1f5f3);
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;
  const sun = new DirectionalLight(0xffffff, 1.3);
  sun.position.set(4, 7, 6);
  scene.add(sun, new HemisphereLight(0xffffff, 0x9aa8a1, 0.5));
  const camera = new PerspectiveCamera(32, 1.25, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.enablePan = false;

  const material = (color, roughness, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness });
  const steel = material(0xd4d7d9, 0.22, 1);
  const felt = material(0x151515, 1);
  const nylon = material(0xe8e4da, 0.6);
  const rubber = material(0x26282a, 0.8);
  const glass = new MeshPhysicalMaterial({ color: 0xbfe3da, roughness: 0.05, transparent: true, opacity: 0.34, depthWrite: false });
  let alu = material(0x383e42, 0.42, 0.55);

  const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const rod = (radius, length, mat, x, y, z, axis = 'y') => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 32), mat);
    mesh.position.set(x, y, z);
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    return mesh;
  };
  const { run, post } = createProfiles(50);
  const rect = (from, to, low, high) => [[from, low], [to, low], [to, high], [from, high]];
  const lanesOf = (section, rails) => {
    const half = (rails * section.pitch) / 2 + 2;
    return { half, depth: (half * 2) / 50, centres: Array.from({ length: rails }, (_, i) => (i - (rails - 1) / 2) * section.pitch) };
  };
  /** Threshold: base plate, a stem per lane and the edges. */
  const threshold = (section, rails, length, x, y, flip = false) => {
    const { half, centres } = lanesOf(section, rails);
    return [
      run(rect(-half, half, 0, section.base), length, alu, x, y, 0, [], flip),
      ...centres.map((c) => run(stem(section.base, section.track).map(([u, v]) => [u + c, v]), length, alu, x, y, 0, [], flip)),
      ...[-half, half - 1.6].map((u) => run(rect(u, u + 1.6, 0, Math.min(section.track, section.base + 5)), length, alu, x, y, 0, [], flip))
    ];
  };
  /** The head of the frame, its top at y. */
  const header = (section, rails, length, x, y) => {
    if (section.top === 'track') return threshold(section, rails, length, x, y, true);
    const { half } = lanesOf(section, rails);
    const roof = section.frame - 15;
    const base = y - section.frame / 50;
    return [
      run(rect(-half, half, roof, section.frame), length, alu, x, base, 0, [rect(-half + 1.6, -0.8, roof + 1.6, section.frame - 1.6), rect(0.8, half - 1.6, roof + 1.6, section.frame - 1.6)]),
      ...Array.from({ length: rails + 1 }, (_, i) => {
        const u = Math.max(-half, Math.min(half - 1.6, (i - rails / 2) * section.pitch - 0.8));
        return run(rect(u, u + 1.6, 0, roof), length, alu, x, base, 0);
      })
    ];
  };
  /** Side profile: back web and a fin between every two lanes; x is its outer face. */
  const side = (section, rails, height, x, y) => {
    const { half } = lanesOf(section, rails);
    return [
      box(0.14, height, half / 25, alu, x + 0.07, y, 0),
      ...Array.from({ length: rails + 1 }, (_, i) => {
        const u = Math.max(-half + 0.8, Math.min(half - 0.8, (i - rails / 2) * section.pitch));
        return box(section.side / 50 - 0.14, height, 0.032, alu, x + 0.14 + (section.side / 50 - 0.14) / 2, y, u / 50);
      })
    ];
  };

  const badge = (number) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const g = canvas.getContext('2d');
    g.fillStyle = '#07583a';
    g.beginPath();
    g.arc(48, 48, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '700 52px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(number, 48, 52);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false, toneMapped: false }));
    sprite.scale.set(0.3, 0.3, 1);
    sprite.renderOrder = 10;
    return sprite;
  };

  /** Each part: { key, items, away: [x, y, z] when taken apart, at: badge position }. */
  const red = material(0xd23b2f, 0.45);
  const builders = {
    // Frame corner. SLIM, SMART, TRACK: plug-in connectors (1041) and no visible screws.
    // NEXT, MAX SLIM: the side profile is screwed into the channels of the head profile.
    corner(o) {
      const section = slidingOf(o.system);
      const { rails } = o;
      const { half, depth, centres } = lanesOf(section, rails);
      const z = centres[0] / 50;
      const headHeight = (section.top === 'track' ? section.track : section.frame) / 50;
      const head = header(section, rails, 2.3, 0.15, 1.5);
      const top = 1.5 - (section.top === 'track' ? section.gap : section.frame - 16) / 50;
      const rail = section.topRail;
      const sashRail = run(rail.outline, 1.8, alu, 0.2, top, z, rail.holes, true);
      const low = top - (rail.height - rail.pocket) / 50;
      const sash = [sashRail, box(1.8, 1.7, section.glass / 50, glass, 0.2, low - 0.85, z)];
      const parts = [
        { key: 'head', items: head, away: [0.1, 0.75, 0], at: [1.25, 1.75, 0] },
        { key: 'jamb', items: side(section, rails, 2.6, -1.3, 0.2), away: [-0.85, 0, 0], at: [-1.35, -0.6, depth / 2] },
        { key: 'sash', items: sash, away: [0.35, -0.55, 0.9], at: [0.4, -0.1, z] }
      ];
      if (section.head === 'screws') {
        const screws = [-half + 6, half - 6].flatMap((u) => [1.5 - headHeight + 0.15, 1.38].flatMap((y) => [
          rod(0.035, 0.5, steel, -1.12, y, u / 50, 'x'), rod(0.075, 0.05, steel, -1.38, y, u / 50, 'x')
        ]));
        parts.push({ key: 'screws', items: screws, away: [-1.55, 0.35, 0], at: [-1.6, 1.8, 0] });
      } else {
        const connector = [box(0.34, 0.14, depth - 0.1, nylon, -1.14, 1.43, 0), box(0.14, 0.6, depth - 0.1, nylon, -1.24, 1.1, 0)];
        for (const c of centres) connector.push(box(0.3, 0.1, 0.12, nylon, -0.9, 1.43, c / 50), box(0.1, 0.3, 0.12, nylon, -1.24, 0.68, c / 50));
        parts.push({ key: 'connector', items: connector, away: [-0.45, 0.5, 0], at: [-1.6, 1.8, 0] });
      }
      if (o.jamb === 'felt') parts.push({ key: 'felt', items: [box(0.05, 2.2, 0.14, felt, -1.3 + section.side / 50 - 0.1, 0.1, z)], away: [-0.25, -0.1, 0.6], at: [-0.55, 0.7, z + 0.15] });
      return { parts, view: [3.6, -1.2, 5], target: [-0.2, 0.55, 0] };
    },
    // Threshold, the bottom sash profile and the single roller in its black end piece (1006).
    track(o) {
      const section = slidingOf(o.system);
      const { rails } = o;
      const { depth, centres } = lanesOf(section, rails);
      const z = centres[centres.length - 1] / 50;
      const sill = threshold(section, rails, 2.6, 0, -1.2);
      const bottom = -1.2 + section.gap / 50;
      const { rail } = section;
      const top = bottom + rail.height / 50;
      const shoe = run(rail.outline, 1.8, alu, 0.15, bottom, z, rail.holes);
      const w = rail.width / 2;
      const end = run(rect(-w, w, 6, rail.height - rail.pocket), 0.5, felt, -1.0, bottom, z, [rect(-3, 3, 6.1, 22)]);
      const wheelY = -1.2 + section.track / 50 + 0.24;
      const roller = [
        rod(0.24, 0.1, steel, -1.0, wheelY, z, 'z'), rod(0.075, 0.2, rubber, -1.0, wheelY, z, 'z'),
        box(0.44, 0.1, 0.16, steel, -0.9, wheelY + 0.3, z), rod(0.03, 0.4, steel, -0.75, wheelY + 0.55, z)
      ];
      return {
        parts: [
          { key: 'sill', items: sill, away: [0, -0.35, 0], at: [1.45, -1.05, depth / 2] },
          { key: 'rollers', items: roller, away: [-0.7, 0.05, 0.75], at: [-1.2, -0.75, z] },
          { key: 'endCap', items: [end], away: [-0.95, 0.55, 0.3], at: [-1.3, 0.4, z] },
          { key: 'shoe', items: [shoe], away: [0, 0.6, 0.35], at: [1.1, 0.1, z + 0.2] },
          { key: 'glass', items: [box(1.8, 1.3, section.glass / 50, glass, 0.15, top - rail.pocket / 50 + 0.65, z)], away: [0, 1.5, 0.35], at: [0.3, top + 0.5, z + 0.1] }
        ],
        view: [4.2, 2.1, 5.2],
        target: [-0.1, 0.05, 0.2]
      };
    },
    // Where two sashes meet: side seal 4462 with felt (SLIM, SMART, TRACK) or the 20 x 8.5 seal
    // profile B15162 (NEXT).
    joint(o) {
      const section = slidingOf(o.system);
      const overlap = Number(o.overlap) / 50;
      const z = section.pitch / 100;
      const thick = section.glass / 50;
      const a = [box(1.5, 1.9, thick, glass, -0.75 + overlap / 2, 0, -z)];
      const b = [box(1.5, 1.9, thick, glass, 0.75 - overlap / 2, 0, z)];
      const stile = (x, at, dir) => {
        if (section.joint === 'alu') return [box(0.4, 2, 0.17, alu, x + dir * 0.2, 0, at)];
        const half = 7.25;
        const channel = [[-half, 0], [half, 0], [half, 15], [half - 2, 15], [half - 2, 2], [-half + 2, 2], [-half + 2, 15], [-half, 15]];
        return [post(channel, 2, alu, x - dir * 0.04, 0, at, dir)];
      };
      const parts = [
        { key: 'glassA', items: a, away: [-0.55, 0, -0.45], at: [-1.25, 0.6, -z] },
        { key: 'glassB', items: b, away: [0.55, 0, 0.45], at: [1.25, 0.6, z] },
        { key: 'stile', items: stile(overlap / 2, -z, -1), away: [-0.15, 0.35, -0.45], at: [overlap / 2, 1.3, -z] },
        // One profile: a long brush reaches the other glass. Two profiles: two shorter brushes.
        { key: 'brush', items: o.seal === 'two' ? [-0.05, 0.05].map((x) => box(0.07, 1.9, 0.13, felt, x, 0, 0)) : [box(0.09, 1.9, 0.17, felt, 0, 0, 0.022)], away: [0, -0.45, 0], at: [0.05, -1.2, 0] }
      ];
      if (o.seal === 'two') {
        // NEXT with two profiles uses B15183: each has a hook and the two interlock.
        const second = stile(-overlap / 2, z, 1);
        if (section.joint === 'alu') {
          parts[2].items.push(box(0.05, 2, 0.14, alu, overlap / 2 - 0.19, 0, -z + 0.15));
          second.push(box(0.05, 2, 0.14, alu, -overlap / 2 + 0.19, 0, z - 0.15));
        }
        parts.push({ key: 'stile2', items: second, away: [0.15, 0.35, 0.45], at: [-overlap / 2, 1.3, z] });
      }
      return { parts, view: [1.6, 3.2, 4.6], target: [0, 0.1, 0] };
    },
    // Fittings of the catalogues: knobs 1038 (ø32) and 1045 (ø45), door bars 5016S (450, holes
    // 300) and 5016 (600, holes 400), surface bolt 5009/2, two-sided key lock 1030/2.
    handle(o) {
      const section = slidingOf(o.system);
      const pane = [box(2, 2.4, section.glass / 50, glass, 0, 0, 0)];
      const isBar = o.handle === 'bar' || o.handle === 'bar600';
      const barLength = o.handle === 'bar600' ? 2.2 : 1.65;
      const face = (sgn) => {
        if (o.handle === 'none') return [];
        if (isBar) return [rod(0.125, barLength, alu, 0, 0, sgn * 0.6), ...[-1 / 3, 1 / 3].map((y) => rod(0.06, 0.5, steel, 0, y * barLength, sgn * 0.35, 'z'))];
        if (o.handle === 'knobSolid') return [rod(0.32, 0.2, alu, 0, 0, sgn * 0.2, 'z'), rod(0.22, 0.28, alu, 0, 0, sgn * 0.24, 'z')];
        if (o.handle === 'knob45' || o.handle === 'disc') {
          const mat = o.handle === 'disc' ? steel : alu;
          const rim = new Mesh(new TorusGeometry(0.41, 0.04, 12, 48), mat);
          rim.position.z = sgn * 0.34;
          return [rod(0.45, 0.24, mat, 0, 0, sgn * 0.22, 'z'), rim];
        }
        const ring = new Mesh(new TorusGeometry(0.23, 0.09, 20, 48), alu);
        ring.position.z = sgn * 0.19;
        return [ring, rod(0.18, 0.06, steel, 0, 0, sgn * 0.12, 'z')];
      };
      const parts = [{ key: 'glass', items: pane, away: [0, 0, 0], at: [0.75, 0.95, 0] }];
      if (o.handle !== 'none') {
        parts.push(
          { key: 'front', items: face(1), away: [0, 0, 1], at: [-0.55, 0.45, 0.2] },
          { key: 'back', items: face(-1), away: [0, 0, -1], at: [0.55, -0.45, -0.2] },
          // A bar handle goes through the glass at its two posts, a button at its centre.
          { key: 'washers', items: (isBar ? [-barLength / 3, barLength / 3] : [0]).flatMap((y) => [...[-0.12, 0.12].map((z) => rod(isBar ? 0.1 : 0.14, 0.03, nylon, 0, y, z, 'z')), rod(0.045, 0.4, steel, 0, y, 0, 'z')]), away: [0.75, 0, 0], at: [0.05, -0.2, 0.1] }
        );
      }
      return { parts, arrows: o.handle === 'none' ? [] : [{ at: [0, 0.02, 0.8], to: [0, 0, -1] }, { at: [0, 0.02, -0.8], to: [0, 0, 1] }], view: [3.3, 1.1, 4.2], target: [0, -0.15, 0] };
    },
    // The locks of the catalogues, each where it is mounted. Units: 1 = 50 mm.
    lock(o) {
      const section = slidingOf(o.system);
      const family = lockFamily(o.system);
      const thick = section.glass / 50;
      const front = thick / 2;
      const keys = (x, y, z) => [0, 0.16].flatMap((d) => {
        const bow = new Mesh(new TorusGeometry(0.11, 0.035, 10, 24), steel);
        bow.position.set(x + d, y - d, z);
        return [bow, box(0.34, 0.06, 0.03, steel, x + d + 0.26, y - d, z)];
      });
      const screw = (x, y, z) => [rod(0.03, 0.26, rubber, x, y, z, 'z'), rod(0.06, 0.04, rubber, x, y, z + 0.13, 'z')];
      if (family === 'slim' && o.lock !== 'glass') {
        // 5009/2 and 1030/2 sit on the bottom sash profile behind the roller.
        const { rail } = section;
        const bottom = -1;
        const face = rail.width / 100;
        const y = bottom + 1.0;
        const base = [run(rail.outline, 2.4, alu, 0, bottom, 0, rail.holes), box(2.4, 1.2, thick, glass, 0, bottom + rail.height / 50 - rail.pocket / 50 + 0.6, 0)];
        const bolt = o.lock === 'latch';
        const body = bolt
          ? [box(0.36, 1.5, 0.22, steel, -0.35, y, face + 0.11), rod(0.09, 0.7, steel, -0.35, bottom - 0.05, face + 0.11), box(0.3, 0.14, 0.16, rubber, -0.35, y + 0.4, face + 0.3)]
          : [box(0.9, 0.9, 0.3, steel, -0.35, y, face + 0.15), rod(0.2, 0.12, rubber, -0.35, y, face + 0.35, 'z'), box(0.9, 0.9, 0.3, steel, -0.35, y, -face - 0.15)];
        const parts = [
          { key: 'lockBase', items: base, away: [0, 0, 0], at: [1.25, bottom + 0.6, face + 0.1] },
          { key: 'lockBody', items: body, away: [-0.15, 0, 0.9], at: [-1.1, y + 0.3, face + 0.3] },
          { key: 'selfTap', items: [-0.55, 0.55].flatMap((d) => screw(-0.35, y + d, face + 0.3)), away: [-0.15, 0, 1.6], at: [-1.1, y - 0.6, face + 0.4] },
          bolt
            ? { key: 'lockKeeper', items: [rod(0.16, 0.14, steel, -0.35, bottom - 0.55, face + 0.11)], away: [0, -0.5, 0], at: [0.2, bottom - 0.6, face + 0.2] }
            : { key: 'lockKeys', items: keys(-0.55, y, face + 0.75), away: [-0.2, 0, 1.3], at: [0.35, y + 0.35, face + 0.9] }
        ];
        return { parts, view: [3.4, 1.6, 5.2], target: [-0.1, -0.15, 0.5] };
      }
      if (o.lock === 'glass') {
        // 5023N: two rounded halves on the two sashes of a centre opening.
        const half = (dir) => [box(0.5, 1.2, 0.34, steel, dir * 0.32, 0, front + 0.17), rod(0.6, 0.34, steel, dir * 0.57, 0, front + 0.17, 'z')];
        const parts = [
          { key: 'glass', items: [box(1.9, 2.4, thick, glass, -0.98, 0, 0), box(1.9, 2.4, thick, glass, 0.98, 0, 0)], away: [0, 0, 0], at: [-1.6, 0.95, front] },
          { key: 'lockBody', items: [...half(-1), rod(0.2, 0.2, rubber, -0.5, 0, front + 0.44, 'z'), box(0.34, 0.1, 0.12, steel, -0.5, 0, front + 0.58)], away: [-0.35, 0, 0.8], at: [-1.2, -0.7, front + 0.4] },
          { key: 'lockKeeper', items: half(1), away: [0.35, 0, 0.8], at: [1.2, -0.7, front + 0.4] }
        ];
        return { parts, view: [2.8, 1.2, 4.6], target: [0, 0, 0.5] };
      }
      if (family === 'next' && o.lock === 'smart') {
        const holes = [-0.4, 0.4];
        const body = [box(0.7, 1.5, 0.36, rubber, 0.25, 0, front + 0.18), box(0.26, 1.5, 0.4, rubber, -0.2, 0, front + 0.56), box(0.34, 1.5, 0.14, rubber, -0.45, 0, front + 0.76)];
        const parts = [
          { key: 'glass', items: [box(2.4, 2.4, thick, glass, 0, 0, 0)], away: [0, 0, 0], at: [0.95, 0.95, front] },
          { key: 'lockBody', items: body, away: [-0.2, 0, 0.9], at: [-0.75, 0.9, front + 0.7] },
          { key: 'washers', items: [box(0.5, 1.3, 0.08, rubber, 0.25, 0, -front - 0.04), ...holes.flatMap((y) => [rod(0.11, 0.06, steel, 0.25, y, -front - 0.12, 'z'), rod(0.05, 0.5, steel, 0.25, y, 0, 'z')])], away: [0.1, 0, -1], at: [0.8, -0.6, -front - 0.1] }
        ];
        return { parts, arrows: [{ at: [0.25, 0.02, -1], to: [0, 0, 1] }], view: [3.6, 1.2, 4.4], target: [0, 0, 0.2] };
      }
      // Mortise locks and flush handles in a side profile of the end sash.
      const next = family === 'next';
      const depth = (next ? 27 : 26) / 50;
      const face = depth / 2;
      const base = [
        box(1.1, 4.2, 0.05, alu, -0.2, 0, face - 0.025), box(1.1, 4.2, 0.05, alu, -0.2, 0, -face + 0.025),
        box(0.05, 4.2, depth, alu, -0.73, 0, 0), box(0.05, 4.2, depth, alu, 0.1, 0, 0),
        box(1.3, 4.2, thick, glass, 0.95, 0, 0)
      ];
      const y = 0.2;
      const plate = (height, mat = steel) => box(0.42, height, 0.07, mat, -0.33, y, face + 0.035);
      const parts = [{ key: 'lockBase', items: base, away: [0, 0, 0], at: [1.2, 1.7, face] }];
      const add = (key, items, away, at) => parts.push({ key, items, away, at });
      const hook = [box(0.12, 0.36, 0.14, steel, -0.82, y + 0.25, 0), box(0.3, 0.12, 0.14, steel, -0.93, y + 0.42, 0)];
      if (next && o.lock === 'key') {
        add('lockBody', [plate(2.2), rod(0.17, 0.09, steel, -0.33, y, face + 0.1, 'z'), box(0.05, 0.22, 0.1, rubber, -0.33, y - 0.02, face + 0.11), ...hook], [-0.4, 0, 0.9], [-1.25, 1.2, face]);
        add('lockKeys', keys(-0.55, y - 0.1, face + 0.9), [-0.3, 0, 1.3], [0.45, -0.4, face + 1]);
      } else if (next && o.lock === 'espag') {
        add('lockRod', [box(0.3, 4.0, 0.05, steel, -0.33, 0, face + 0.03), ...[-1.7, -0.8, 0.9, 1.75].map((h) => rod(0.08, 0.14, steel, -0.33, h, face + 0.1, 'z'))], [0, 0, 0.55], [-0.95, 1.8, face + 0.1]);
        add('lockBody', [box(0.55, 1.35, 0.2, steel, -0.33, y, face + 0.16), box(0.4, 0.4, 0.4, steel, -0.33, y + 0.1, face + 0.46), box(0.4, 1.9, 0.26, steel, -0.33, y - 0.65, face + 0.75), rod(0.17, 0.12, rubber, -0.33, y + 0.45, face + 0.3, 'z')], [-0.5, 0, 1.2], [-1.35, -0.3, face + 0.6]);
        add('lockKeys', keys(-0.55, y + 0.45, face + 0.9), [-0.5, 0, 1.7], [0.45, y + 0.8, face + 1.1]);
      } else if (next) {
        add('lockBody', [plate(3.6, rubber), box(0.2, 1.3, 0.06, steel, -0.33, y, face + 0.09), box(0.2, 0.2, 0.07, red, -0.33, y + 0.8, face + 0.09), ...hook], [-0.4, 0, 0.9], [-1.25, 1.3, face]);
      } else {
        const lever = o.lock === 'latch' ? [box(0.22, 0.9, 0.1, steel, -0.33, y, face + 0.1), ...hook] : [box(0.2, 1.4, 0.03, steel, -0.33, y, face + 0.075)];
        add('lockBody', [plate(3.6, rubber), ...lever], [-0.4, 0, 0.9], [-1.25, 1.3, face]);
        if (o.lock === 'apecs' || o.lock === 'kale') {
          add('lockKeeper', [box(0.34, 1.9, 0.3, steel, -0.33, -1.0, 0), box(0.14, 0.4, 0.14, steel, -0.8, o.lock === 'kale' ? -0.65 : -0.8, 0), rod(0.1, 0.06, rubber, -0.33, -1.35, 0.18, 'z')], [-1.3, -0.3, 0], [-2.0, -1.3, 0.2]);
          add('lockKeys', keys(-0.55, -1.35, face + 0.8), [-0.3, 0, 1.2], [0.45, -1.6, face + 0.9]);
        }
      }
      return { parts, view: [3.6, 1.6, 7.2], target: [-0.3, 0, 0.6] };
    },
    // Fixator (assembly page "fixators of the sashes"): a small body screwed to the side profile
    // at the bottom, room side; its pin passes through it into the bottom sash profile.
    stopper(o) {
      const section = slidingOf(o.system);
      const { rails } = o;
      const { depth, centres } = lanesOf(section, rails);
      const front = depth / 2;
      const long = o.pin === 'long';
      // Short pin: the sash on the nearest lane; long pin: the sash on the farthest one.
      const z = (long ? centres[0] : centres[centres.length - 1]) / 50;
      const x = -1.08;
      const { rail } = section;
      const bottom = -1.2 + section.gap / 50;
      const y = bottom + 0.55;
      const jamb = side(section, rails, 3.2, -1.55, 0.35);
      const sill = threshold(section, rails, 2.9, -0.1, -1.2);
      const top = bottom + rail.height / 50;
      const sash = [
        run(rail.outline, 1.9, alu, -0.02, bottom, z, rail.holes),
        run(rect(-rail.width / 2, rail.width / 2, 4, rail.height - rail.pocket), 0.2, felt, -1.07, bottom, z),
        box(1.9, 1.3, section.glass / 50, glass, -0.02, top - rail.pocket / 50 + 0.65, z)
      ];
      const reach = front + 0.11 - z;
      const body = [
        box(0.46, 0.27, 0.22, steel, -1.2, y, front + 0.11),
        rod(0.1, 0.16, steel, x, y, front + 0.29, 'z'),
        rod(0.078, 0.02, rubber, x, y, front + 0.38, 'z'),
        rod(0.045, reach, steel, x, y, front + 0.11 - reach / 2, 'z')
      ];
      const screws = [-0.065, 0.065].flatMap((d) => [rod(0.02, 0.34, rubber, -1.34, y + d, front + 0.08, 'z'), rod(0.045, 0.03, rubber, -1.34, y + d, front + 0.24, 'z')]);
      const out = long ? 1.15 : 0.75;
      return {
        parts: [
          { key: 'jamb', items: jamb, away: [0, 0, 0], at: [-1.35, 1.75, front] },
          { key: 'sill', items: sill, away: [0, -0.25, 0], at: [1.2, -1.15, front] },
          { key: 'sash', items: sash, away: [0.45, 0, 0], at: [0.4, 1.1, z + 0.1] },
          { key: long ? 'pinLong' : 'pinShort', items: body, away: [0, 0, out], at: [-0.75, y + 0.3, front + 0.3] },
          { key: 'selfTap', items: screws, away: [0, 0, out + 0.4], at: [-1.62, y - 0.4, front + 0.25] }
        ],
        arrows: [
          { at: [x, y + 0.01, front + 0.2 + out * 0.3], to: [0, 0, -1] },
          { at: [-1.34, y, front + 0.2 + out + 0.14], to: [0, 0, -1] }
        ],
        view: [4.2, 2.6, 6],
        target: [-0.5, -0.15, 0.6]
      };
    },
    // The set as delivered: the short fixator above, the long one below.
    fixator() {
      const one = (reach, y) => {
        const body = [box(0.92, 0.54, 0.34, steel, 0, y, 0), rod(0.2, 0.32, steel, 0.24, y, 0.32, 'z'), rod(0.155, 0.04, rubber, 0.24, y, 0.5, 'z'), rod(0.09, reach, steel, 0.24, y, -0.17 - reach / 2, 'z')];
        for (const d of [-0.13, 0.13]) {
          const hole = new Mesh(new TorusGeometry(0.06, 0.018, 10, 24), rubber);
          hole.position.set(-0.28, y + d, 0.175);
          body.push(hole);
        }
        return body;
      };
      const screws = [0.42, -0.42].flatMap((y) => [-0.13, 0.13].flatMap((d) => [rod(0.035, 0.6, rubber, -0.28, y + d, 0.75, 'z'), rod(0.08, 0.06, rubber, -0.28, y + d, 1.07, 'z')]));
      return {
        parts: [
          { key: 'fixShort', items: one(0.7, 0.42), away: [0, 0, 0], at: [0.62, 0.6, 0.2] },
          { key: 'fixLong', items: one(1.5, -0.42), away: [0, 0, 0], at: [0.62, -0.6, 0.2] },
          { key: 'selfTap', items: screws, away: [0, 0, 0.3], at: [-0.6, 0.75, 1] }
        ],
        view: [3.9, 1.8, 2.9],
        target: [0, 0, -0.35]
      };
    }
  };

  // The two ends of the opening: the same mounting with a short and with a long pin.
  const mounting = builders.stopper;
  builders.stopper = (o) => mounting({ ...o, pin: 'short' });
  builders.stopperLong = (o) => mounting({ ...o, pin: 'long' });

  /** An arrow of the assembly scheme: shaft and head pointing along `to`. */
  const arrow = ({ at, to }) => {
    const group = new Group();
    const head = new Mesh(new ConeGeometry(0.1, 0.2, 20), red);
    head.position.y = 0.16;
    group.add(head, rod(0.04, 0.26, red, 0, -0.06, 0));
    group.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...to).normalize());
    group.position.set(...at);
    return group;
  };

  let current = null;
  let amount = 0;
  let goal = 0;
  let frame = 0;

  const place = () => {
    for (const part of current.parts) {
      part.group.position.set(...part.away.map((v) => v * amount));
      part.badge.position.set(...part.at.map((v, i) => v + part.away[i] * amount));
    }
    current.pointers.forEach((mesh) => { mesh.visible = amount > 0.45; });
  };
  const draw = () => {
    frame = 0;
    if (amount !== goal) {
      amount = goal > amount ? Math.min(goal, amount + 0.05) : Math.max(goal, amount - 0.05);
      place();
      invalidate();
    }
    renderer.render(scene, camera);
  };
  const invalidate = () => { if (!frame) frame = requestAnimationFrame(draw); };
  controls.addEventListener('change', invalidate);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(host);

  const clear = () => {
    if (!current) return;
    scene.remove(current.root);
    current.root.traverse((o) => {
      o.geometry?.dispose();
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
    });
    current = null;
  };

  /** Builds a node for the chosen options and returns the part names in badge order. */
  const show = (name, options) => {
    clear();
    const colour = palette[options.color] ?? palette['7016'];
    alu.dispose();
    alu = material(colour.hex, colour.roughness, colour.metalness);
    const node = builders[name](options);
    const root = new Group();
    node.parts.forEach((part, i) => {
      part.group = new Group();
      part.group.add(...part.items);
      part.badge = badge(i + 1);
      root.add(part.group, part.badge);
    });
    const pointers = (node.arrows ?? []).map(arrow);
    if (pointers.length) root.add(...pointers);
    scene.add(root);
    current = { ...node, root, pointers };
    controls.target.set(...node.target);
    // Narrow screens stand further back so the whole node stays in the picture.
    const back = camera.aspect < 1.2 ? 1.45 : 1.05;
    camera.position.copy(new Vector3(...node.view).multiplyScalar(back));
    controls.update();
    place();
    invalidate();
    return node.parts.map((part) => part.key);
  };

  return {
    show,
    explode(apart, animate = true) {
      goal = apart ? 1 : 0;
      if (!animate) {
        amount = goal;
        if (current) place();
      }
      invalidate();
    },
    /** JPEG of a node taken apart, for the commercial offer. */
    snapshot(name, options, spread = 0.6, { labels = true, closer = 1 } = {}) {
      const size = [renderer.domElement.width, renderer.domElement.height];
      const ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(900, 560, false);
      camera.aspect = 900 / 560;
      camera.updateProjectionMatrix();
      const keys = show(name, options);
      amount = goal = spread;
      camera.position.sub(controls.target).multiplyScalar(1.18).add(controls.target);
      camera.position.sub(controls.target).multiplyScalar(closer).add(controls.target);
      place();
      current.parts.forEach((part) => { part.badge.visible = labels; });
      renderer.render(scene, camera);
      current.parts.forEach((part) => { part.badge.visible = true; });
      const image = renderer.domElement.toDataURL('image/jpeg', 0.9);
      amount = goal = 0;
      renderer.setPixelRatio(ratio);
      renderer.setSize(size[0] / ratio, size[1] / ratio, false);
      resize();
      return { keys, image };
    }
  };
}
