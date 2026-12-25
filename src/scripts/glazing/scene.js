/**
 * 3D visualisation of the configured glazing (three.js). Units: metres.
 * z > 0 is outside (garden), z < 0 is inside (terrace). Everything is generated in code —
 * no external models or photos. Frames are rendered on demand only.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry,
  Color, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, IcosahedronGeometry, Line,
  LineBasicMaterial, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Raycaster,
  RepeatWrapping, Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry,
  Vector2, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const GLASS = {
  clear: { color: 0xd9f1ee, opacity: 0.13, roughness: 0.02 },
  graphite: { color: 0x2f353a, opacity: 0.45, roughness: 0.03 },
  bronze: { color: 0x8a6440, opacity: 0.4, roughness: 0.03 },
  satin: { color: 0xeef3f4, opacity: 0.82, roughness: 0.65 }
};

export const PROFILE_COLORS = {
  '7016': { hex: 0x383e42, metalness: 0.55, roughness: 0.42 },
  '9005': { hex: 0x101113, metalness: 0.5, roughness: 0.4 },
  '9016': { hex: 0xf1f2ee, metalness: 0.15, roughness: 0.38 },
  anodized: { hex: 0xb9bdc0, metalness: 0.95, roughness: 0.3 }
};

const MOODS = {
  day: {
    sky: ['#7fb2e5', '#cfe4f6', '#f4f1e6'], tree: ['#5f8355', '#47683f', '#7c9c66'], lawn: '#8aa465',
    sun: 0xfff1dc, sunPower: 2.6, hemi: [0xdcecff, 0x8d7a62, 1.0], exposure: 1.0, lamp: 0
  },
  evening: {
    sky: ['#1f2a52', '#8a5f7d', '#f4a65f'], tree: ['#22313a', '#18252b', '#2d3d42'], lawn: '#3c4a38',
    sun: 0xff9a55, sunPower: 1.6, hemi: [0x8090c8, 0x3a2c24, 0.75], exposure: 1.05, lamp: 9
  },
  studio: {
    sky: ['#ffffff', '#f3f5f4', '#e9ecea'], tree: null, lawn: '#e9ecea',
    sun: 0xffffff, sunPower: 1.8, hemi: [0xffffff, 0xbfc5c2, 1.3], exposure: 1.0, lamp: 0
  }
};

/** Seeded pseudo-random so the backdrop looks the same on every visit. */
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const canvasTexture = (w, h, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const skyTexture = (mood) => canvasTexture(2048, 1024, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h * 0.52);
  mood.sky.forEach((c, i) => grad.addColorStop(i / 2, c));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = mood.lawn;
  g.fillRect(0, h * 0.515, w, h);
  if (!mood.tree) return;
  const rnd = random(11);
  // Each layer is drawn sharp and blurred once: blurring every ellipse freezes slow phones.
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const t = sheet.getContext('2d');
  mood.tree.forEach((color, layer) => {
    t.clearRect(0, 0, w, h);
    t.fillStyle = color;
    for (let i = 0; i < 620; i++) {
      const x = rnd() * w;
      const r = 4 + rnd() * (15 - layer * 3);
      const y = h * (0.505 + layer * 0.006) - rnd() * r * 1.6;
      t.beginPath();
      t.ellipse(x, y, r, r * (0.8 + rnd() * 0.7), 0, 0, Math.PI * 2);
      t.fill();
    }
    g.filter = `blur(${3 - layer}px)`;
    g.drawImage(sheet, 0, 0);
  });
  g.filter = 'none';
});

const deckTexture = () => canvasTexture(1024, 1024, (g, w, h) => {
  const rnd = random(5);
  const boards = 8;
  const bw = w / boards;
  for (let i = 0; i < boards; i++) {
    const light = 34 + rnd() * 10;
    g.fillStyle = `hsl(28, 32%, ${light}%)`;
    g.fillRect(i * bw, 0, bw, h);
    for (let k = 0; k < 90; k++) {
      g.strokeStyle = `hsla(26, 35%, ${light - 12 + rnd() * 24}%, .35)`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      const x = i * bw + rnd() * bw;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + rnd() * 8 - 4, h * 0.33, x + rnd() * 8 - 4, h * 0.66, x, h);
      g.stroke();
    }
    g.fillStyle = 'rgba(20,12,6,.55)';
    g.fillRect(i * bw, 0, 4, h);
  }
});

const grassTexture = () => canvasTexture(512, 512, (g, w, h) => {
  const rnd = random(17);
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = Math.round(150 + rnd() * 105);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rnd() * w, rnd() * h, 1.5 + rnd() * 2, 2 + rnd() * 5);
  }
});

/** Soft diagonal reflections that make the panes read as glass. */
const glareTexture = () => canvasTexture(256, 512, (g, w, h) => {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const grad = g.createLinearGradient(0, h, w, h * 0.25);
  [[0, 0], [0.34, 0], [0.46, 0.6], [0.52, 0.05], [0.6, 0.3], [0.68, 0], [1, 0]]
    .forEach(([stop, a]) => grad.addColorStop(stop, `rgba(255,255,255,${a})`));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
});

const labelSprite = (text) => {
  const texture = canvasTexture(512, 128, (g, w, h) => {
    g.font = '600 56px system-ui, sans-serif';
    const tw = g.measureText(text).width + 56;
    g.fillStyle = 'rgba(255,255,255,.94)';
    g.beginPath();
    g.roundRect((w - tw) / 2, 22, tw, 84, 42);
    g.fill();
    g.fillStyle = '#17201c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false, transparent: true, toneMapped: false }));
  sprite.renderOrder = 20;
  return sprite;
};

const box = (w, h, d, material, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

const soft = (w, h, d, material, x, y, z, radius = 0.06) => {
  const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

const dispose = (root) => root.traverse((obj) => {
  obj.geometry?.dispose();
  for (const m of [obj.material].flat()) {
    if (!m) continue;
    m.map?.dispose();
    m.dispose();
  }
});

export function createScene(host, { onSashTap } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new PerspectiveCamera(36, 16 / 10, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minDistance = 1.5;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.53;
  // Vertical swipes keep scrolling the page on phones; horizontal drags rotate the model.
  renderer.domElement.style.touchAction = 'pan-y';

  const hemi = new HemisphereLight(0xffffff, 0x886655, 1);
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(-6, 9, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 4;
  const lamp = new PointLight(0xffb774, 0, 9, 1.6);
  scene.add(hemi, sun, lamp);

  const glareMap = glareTexture();
  let houseWall = null;

  const sky = new Mesh(new SphereGeometry(60, 48, 32), new MeshBasicMaterial({ side: BackSide, toneMapped: false, fog: false }));
  scene.add(sky);

  const environment = new Group();
  const construction = new Group();
  const dimensions = new Group();
  scene.add(environment, construction, dimensions);

  let sashes = [];
  let state = null;
  let openAmount = 0;
  let openTarget = 0;
  let cameraTween = null;
  let frame = 0;
  let visible = true;
  let mood = 'day';
  let showDimensions = true;

  const render = () => {
    frame = 0;
    let more = false;
    if (openAmount !== openTarget) {
      const step = 0.016;
      openAmount = openTarget > openAmount ? Math.min(openTarget, openAmount + step) : Math.max(openTarget, openAmount - step);
      applyOpening();
      more = openAmount !== openTarget;
    }
    if (cameraTween) {
      cameraTween.t = Math.min(1, cameraTween.t + 0.04);
      const k = 1 - (1 - cameraTween.t) ** 3;
      camera.position.lerpVectors(cameraTween.from, cameraTween.to, k);
      controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, k);
      controls.update();
      if (cameraTween.t === 1) cameraTween = null;
      else more = true;
    }
    // The house facade would block the view from indoors.
    if (houseWall) houseWall.visible = camera.position.z > -3.2;
    renderer.render(scene, camera);
    if (more) invalidate();
  };
  const invalidate = () => {
    if (!frame && visible) frame = requestAnimationFrame(render);
  };
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => { cameraTween = null; });

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(host);

  /* ---------- environment ---------- */

  const buildEnvironment = (W, H) => {
    dispose(environment);
    environment.clear();
    const studio = mood === 'studio';

    const deck = deckTexture();
    deck.wrapS = deck.wrapT = RepeatWrapping;
    deck.repeat.set((W + 5) / 1.2, 7 / 1.2);
    deck.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new Mesh(
      new PlaneGeometry(W + 5, 7),
      new MeshStandardMaterial(studio ? { color: 0xe4e7e5, roughness: 0.9 } : { map: deck, roughness: 0.62 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.002, -1.6);
    floor.receiveShadow = true;
    environment.add(floor);

    const grass = studio ? null : grassTexture();
    if (grass) {
      grass.wrapS = grass.wrapT = RepeatWrapping;
      grass.repeat.set(46, 46);
      grass.anisotropy = renderer.capabilities.getMaxAnisotropy();
    }
    const ground = new Mesh(new CircleGeometry(58, 64), new MeshStandardMaterial({ color: new Color(MOODS[mood].lawn), map: grass, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    environment.add(ground);
    houseWall = null;
    scene.fog = studio ? null : new Fog(new Color(MOODS[mood].sky[2]), 24, 58);
    if (studio) return;

    const timber = new MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.6, metalness: 0.2 });
    const half = W / 2 + 0.14;
    // Posts and roof rafters of the terrace.
    for (const x of [-half, half]) {
      environment.add(box(0.14, H + 0.22, 0.14, timber, x, (H + 0.22) / 2, 0));
      environment.add(box(0.14, H + 0.22, 0.14, timber, x, (H + 0.22) / 2, -3.4));
      environment.add(box(0.1, 0.16, 3.55, timber, x, H + 0.3, -1.7));
    }
    environment.add(box(W + 0.45, 0.2, 0.16, timber, 0, H + 0.19, 0));
    const rafters = Math.max(3, Math.round(W / 0.8));
    for (let i = 1; i < rafters; i++) {
      environment.add(box(0.06, 0.1, 3.5, timber, -half + (i * 2 * half) / rafters, H + 0.33, -1.7));
    }

    const fabric = new MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.95 });
    const wood = new MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.55 });
    const chair = (x, turn) => {
      const g = new Group();
      g.add(soft(0.72, 0.2, 0.7, fabric, 0, 0.34, 0));
      g.add(soft(0.72, 0.5, 0.18, fabric, 0, 0.62, -0.3));
      for (const side of [-0.38, 0.38]) g.add(soft(0.1, 0.34, 0.7, wood, side, 0.34, 0, 0.03));
      g.position.set(x, 0, -1.55);
      g.rotation.y = turn;
      return g;
    };
    const spread = Math.min(1.25, W * 0.26);
    environment.add(chair(-spread, 0.55), chair(spread, -0.55));
    const table = new Mesh(new CylinderGeometry(0.34, 0.34, 0.04, 40), wood);
    table.position.set(0, 0.45, -1.35);
    table.castShadow = true;
    const leg = new Mesh(new CylinderGeometry(0.035, 0.16, 0.44, 20), timber);
    leg.position.set(0, 0.22, -1.35);
    leg.castShadow = true;
    environment.add(table, leg);

    // House facade behind the terrace: plaster, a wide window, a timber accent and two wall lamps.
    const evening = mood === 'evening';
    const plaster = new MeshStandardMaterial({ color: 0xe7e0d3, roughness: 0.95 });
    const pane = new MeshStandardMaterial({
      color: 0x2c3a42, metalness: 0.6, roughness: 0.08,
      emissive: new Color(evening ? 0xffb45e : 0x000000), emissiveIntensity: evening ? 0.75 : 0
    });
    const glow = new MeshStandardMaterial({ color: 0xfff2dc, emissive: new Color(0xffc27a), emissiveIntensity: evening ? 2.4 : 0.15 });
    houseWall = new Group();
    const wallW = W + 1.6;
    const wallH = H + 0.75;
    houseWall.add(box(wallW, wallH, 0.2, plaster, 0, wallH / 2, -3.56));
    houseWall.add(box(wallW + 0.16, 0.14, 0.32, timber, 0, wallH + 0.07, -3.56));
    const winW = Math.min(2.6, W * 0.5);
    houseWall.add(box(winW + 0.1, 2.2, 0.04, timber, 0, 1.1, -3.45));
    for (const x of [-winW / 4, winW / 4]) houseWall.add(box(winW / 2 - 0.04, 2.08, 0.02, pane, x, 1.1, -3.42));
    const slats = new MeshStandardMaterial({ color: 0x8a6140, roughness: 0.6 });
    for (let i = 0; i < 7; i++) houseWall.add(box(0.055, wallH - 0.1, 0.05, slats, wallW / 2 - 0.14 - i * 0.1, wallH / 2, -3.44));
    for (const x of [-winW / 2 - 0.32, winW / 2 + 0.32]) houseWall.add(box(0.09, 0.24, 0.08, glow, x, 1.75, -3.42));
    environment.add(houseWall);

    const rug = new Mesh(new CircleGeometry(Math.min(1.5, W * 0.3), 56), new MeshStandardMaterial({ color: 0xbfb4a2, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.004, -1.45);
    rug.receiveShadow = true;
    environment.add(rug);

    // Thujas and shrubs at both sides of the garden, clear of the view through the glazing.
    const needles = new MeshStandardMaterial({ color: 0x3f6139, roughness: 0.95, flatShading: true });
    const garden = random(41);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = side * (W / 2 + 2 + garden() * 1.6);
        const z = -3.4 + i * 1.15 + garden() * 0.4;
        const tall = 1.2 + garden() * 1.3;
        const thuja = new Mesh(new IcosahedronGeometry(0.34, 2), needles);
        thuja.scale.set(1, tall / 0.6, 1);
        thuja.position.set(x, tall * 0.52, z);
        thuja.castShadow = true;
        environment.add(thuja);
        const shrub = new Mesh(new IcosahedronGeometry(0.2 + garden() * 0.14, 1), needles);
        shrub.position.set(x - side * 0.55, 0.14, z + 0.45);
        shrub.castShadow = true;
        environment.add(shrub);
      }
    }

    // Planters with foliage in the far corners.
    const pot = new MeshStandardMaterial({ color: 0x8d8880, roughness: 0.85 });
    const leaf = new MeshStandardMaterial({ color: 0x4d7245, roughness: 0.85, flatShading: true });
    const rnd = random(23);
    for (const x of [-W / 2 - 0.55, W / 2 + 0.55]) {
      const planter = new Mesh(new CylinderGeometry(0.28, 0.2, 0.55, 28), pot);
      planter.position.set(x, 0.275, -0.6);
      planter.castShadow = true;
      environment.add(planter);
      for (let i = 0; i < 26; i++) {
        const blob = new Mesh(new IcosahedronGeometry(0.09 + rnd() * 0.09, 1), leaf);
        blob.position.set(x + (rnd() - 0.5) * 0.42, 0.62 + rnd() * 0.75, -0.6 + (rnd() - 0.5) * 0.42);
        blob.castShadow = true;
        environment.add(blob);
      }
    }
  };

  /* ---------- construction ---------- */

  const buildConstruction = (cfg) => {
    dispose(construction);
    construction.clear();
    sashes = [];

    const W = cfg.width / 1000;
    const H = cfg.height / 1000;
    const colour = PROFILE_COLORS[cfg.color] ?? PROFILE_COLORS['7016'];
    const tint = GLASS[cfg.glass] ?? GLASS.clear;
    const alu = new MeshStandardMaterial({ color: colour.hex, metalness: colour.metalness, roughness: colour.roughness });
    const glass = new MeshPhysicalMaterial({
      color: tint.color, roughness: tint.roughness, metalness: 0, transparent: true, opacity: tint.opacity,
      clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7, depthWrite: false
    });
    const edge = new MeshStandardMaterial({ color: 0x9fd8cc, transparent: true, opacity: 0.75, roughness: 0.15, metalness: 0.2 });
    const steel = new MeshStandardMaterial({ color: 0xc9ccce, metalness: 1, roughness: 0.22 });

    const n = cfg.sashes;
    const sw = W / n;
    const perSide = cfg.opening === 'center' ? Math.ceil(n / 2) : n;
    const depth = cfg.type === 'sliding' ? Math.max(3, cfg.tracks) * 0.032 + 0.02 : cfg.type === 'guillotine' ? 0.15 : 0.08;
    const jamb = 0.045;

    // Outer frame: threshold, top track, side profiles.
    construction.add(box(W + jamb * 2, 0.018, depth, alu, 0, 0.009, 0));
    construction.add(box(W + jamb * 2, 0.085, depth, alu, 0, H - 0.0425, 0));
    for (const x of [-W / 2 - jamb / 2, W / 2 + jamb / 2]) construction.add(box(jamb, H, depth, alu, x, H / 2, 0));
    if (cfg.type === 'sliding') {
      for (let t = 0; t < cfg.tracks; t++) {
        const z = (t - (cfg.tracks - 1) / 2) * 0.032;
        construction.add(box(W, 0.006, 0.006, steel, 0, 0.022, z));
      }
    }

    const glare = new MeshBasicMaterial({
      map: glareMap.clone(), transparent: true, opacity: mood === 'evening' ? 0.06 : 0.12,
      blending: AdditiveBlending, depthWrite: false, toneMapped: false
    });
    const panel = (width, height, rail = 0.058) => {
      const g = new Group();
      const pane = box(width - 0.008, height - rail * 2, 0.01, glass);
      pane.castShadow = false;
      pane.renderOrder = 2;
      g.add(pane);
      const shine = new Mesh(new PlaneGeometry(width - 0.02, height - rail * 2), glare);
      shine.position.z = 0.006;
      shine.renderOrder = 3;
      g.add(shine);
      g.add(box(width - 0.004, rail, 0.028, alu, 0, -height / 2 + rail / 2, 0));
      g.add(box(width - 0.004, rail, 0.028, alu, 0, height / 2 - rail / 2, 0));
      for (const x of [-width / 2 + 0.006, width / 2 - 0.006]) {
        const strip = box(0.004, height - rail * 2, 0.012, edge, x, 0, 0);
        strip.castShadow = false;
        g.add(strip);
      }
      return g;
    };

    const addHandle = (parent, x) => {
      for (const z of [-0.022, 0.022]) {
        if (cfg.handle === 'knob') {
          const ring = new Mesh(new TorusGeometry(0.028, 0.008, 12, 32), steel);
          ring.position.set(x, 0, z);
          parent.add(ring);
        } else if (cfg.handle === 'bar') {
          const bar = new Mesh(new CylinderGeometry(0.011, 0.011, 0.45, 20), steel);
          bar.position.set(x, 0, z * 1.7);
          parent.add(bar);
          for (const y of [-0.17, 0.17]) parent.add(box(0.012, 0.012, Math.abs(z) * 1.7, steel, x, y, z * 0.85));
        }
      }
    };

    const sashHeight = H - 0.11;
    const sashY = 0.02 + sashHeight / 2;

    if (cfg.type === 'guillotine') {
      const ph = sashHeight / 3;
      for (let m = 0; m < n; m++) {
        const cx = -W / 2 + sw * (m + 0.5);
        if (m) construction.add(box(0.06, H, depth, alu, -W / 2 + sw * m, H / 2, 0));
        for (let level = 0; level < 3; level++) {
          const g = panel(sw - 0.05, ph + 0.02, 0.045);
          const base = 0.02 + ph * (level + 0.5);
          g.position.set(cx, base, (1 - level) * 0.038);
          construction.add(g);
          sashes.push({ group: g, base, lift: (2 - level) * ph });
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        const fromRight = cfg.opening === 'right' || (cfg.opening === 'center' && i >= perSide);
        const order = fromRight ? n - 1 - i : i;
        const x = -W / 2 + sw * (i + 0.5);
        const g = panel(cfg.type === 'sliding' ? sw + 0.013 : sw, sashHeight);
        // Sliding: each sash of a parking side has its own track; folding sashes share one.
        const z = cfg.type === 'sliding' ? (order - (cfg.tracks - 1) / 2) * 0.032 : 0;
        g.position.set(x, sashY, z);
        const side = fromRight ? -1 : 1;
        const sideCount = cfg.opening === 'center' ? (fromRight ? n - perSide : perSide) : n;
        // The leading sash carries the handle: last of a sliding stack, first (door) of a folding one.
        const leading = cfg.type === 'sliding' ? order === sideCount - 1 : order === 0;
        if (leading) addHandle(g, side * (sw / 2 - 0.09));
        construction.add(g);
        sashes.push({ group: g, x, z, order, side, sw, count: sideCount, W });
      }
    }
    applyOpening();
  };

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));

  function applyOpening() {
    if (!state) return;
    for (const s of sashes) {
      if (state.type === 'guillotine') {
        s.group.position.y = s.base + s.lift * ease(openAmount);
      } else if (state.type === 'sliding') {
        const parked = s.side * (-s.W / 2 + s.sw / 2 + s.order * 0.025);
        s.group.position.x = s.x + (parked - s.x) * ease(openAmount);
      } else {
        // Folding: sashes turn 90° one after another and stack at the parking side, inside.
        const local = ease(clamp01(openAmount * (s.count + 1) / 2 - s.order / 2));
        const parked = s.side * (-s.W / 2 + 0.035 + s.order * 0.048);
        s.group.position.x = s.x + (parked - s.x) * local;
        s.group.position.z = s.z + (-s.sw / 2 - 0.02 - s.z) * local;
        s.group.rotation.y = s.side * (Math.PI / 2) * local;
      }
    }
  }

  /* ---------- dimensions ---------- */

  const buildDimensions = (cfg) => {
    dispose(dimensions);
    dimensions.clear();
    if (!showDimensions) return;
    const W = cfg.width / 1000;
    const H = cfg.height / 1000;
    const line = new LineBasicMaterial({ color: mood === 'evening' ? 0xffffff : 0x17201c, depthTest: false, transparent: true });
    const segment = (a, b) => {
      const l = new Line(new BufferGeometry().setFromPoints([new Vector3(...a), new Vector3(...b)]), line);
      l.renderOrder = 19;
      dimensions.add(l);
    };
    const label = (text, x, y, z) => {
      const s = labelSprite(text);
      const scale = Math.min(1.5, Math.max(0.8, W * 0.22));
      s.scale.set(scale, scale / 4, 1);
      s.position.set(x, y, z);
      dimensions.add(s);
    };
    const top = H + 0.55;
    segment([-W / 2, top, 0], [W / 2, top, 0]);
    for (const x of [-W / 2, W / 2]) segment([x, H, 0], [x, top + 0.08, 0]);
    label(`${cfg.width} мм`, 0, top + 0.16, 0);
    const right = W / 2 + 0.42;
    segment([right, 0, 0], [right, H, 0]);
    for (const y of [0.002, H]) segment([W / 2, y, 0], [right + 0.08, y, 0]);
    label(`${cfg.height} мм`, right + 0.12, H / 2, 0);
  };

  /* ---------- camera ---------- */

  const viewPosition = (name) => {
    const W = state.width / 1000;
    const H = state.height / 1000;
    const target = new Vector3(0, H * 0.54, 0);
    const fov = (camera.fov * Math.PI) / 180;
    const fit = Math.max((W + 0.8) / (2 * Math.tan(fov / 2) * camera.aspect), (H + 1.4) / (2 * Math.tan(fov / 2)));
    const at = (azimuth, elevation, distance) => new Vector3(
      Math.sin(azimuth) * Math.cos(elevation) * distance,
      target.y + Math.sin(elevation) * distance,
      Math.cos(azimuth) * Math.cos(elevation) * distance
    );
    const views = {
      angle: at(camera.aspect < 1 ? -0.3 : -0.45, 0.1, fit * 1.08),
      outside: at(0, 0.03, fit * 1.14),
      inside: at(Math.PI, 0.03, fit * 1.14),
      side: at(-1.25, 0.12, fit),
      top: at(0.001, 1.25, fit * 1.1),
      detail: new Vector3(-W / 2 + 0.3, 0.75, 1.5)
    };
    const t = name === 'detail' ? new Vector3(-W / 2 + 0.45, 0.35, 0) : target;
    return { position: views[name] ?? views.angle, target: t };
  };

  const setView = (name, animate = true) => {
    if (!state) return;
    const { position, target } = viewPosition(name);
    if (!animate) {
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      invalidate();
      return;
    }
    cameraTween = { t: 0, from: camera.position.clone(), to: position, fromTarget: controls.target.clone(), toTarget: target };
    invalidate();
  };

  const applyMood = () => {
    const m = MOODS[mood];
    sky.material.map?.dispose();
    sky.material.map = skyTexture(m);
    sky.material.needsUpdate = true;
    hemi.color.set(m.hemi[0]);
    hemi.groundColor.set(m.hemi[1]);
    hemi.intensity = m.hemi[2];
    sun.color.set(m.sun);
    sun.intensity = m.sunPower;
    lamp.intensity = m.lamp;
    renderer.toneMappingExposure = m.exposure;
  };

  /* ---------- tap on a sash opens / closes ---------- */

  const ray = new Raycaster();
  const pointer = new Vector2();
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    if (ray.intersectObjects(sashes.map((s) => s.group), true).length) onSashTap?.();
  });

  let currentMood = '';
  let envKey = '';

  return {
    update(cfg) {
      const first = !state;
      const resized = !state || state.width !== cfg.width || state.height !== cfg.height;
      state = cfg;
      mood = MOODS[cfg.mood] ? cfg.mood : 'day';
      showDimensions = cfg.dimensions !== false;
      if (currentMood !== mood) applyMood();
      currentMood = mood;
      const key = `${mood}:${cfg.width}:${cfg.height}`;
      if (envKey !== key) buildEnvironment(cfg.width / 1000, cfg.height / 1000);
      envKey = key;
      lamp.position.set(0, cfg.height / 1000 - 0.15, -1.5);
      buildConstruction(cfg);
      buildDimensions(cfg);
      if (first) resize();
      if (resized) setView('angle', false);
      invalidate();
    },
    setOpen(open) {
      openTarget = open ? 1 : 0;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        openAmount = openTarget;
        applyOpening();
      }
      invalidate();
    },
    setView,
    /** JPEG of the given view, without moving the visitor's camera. */
    snapshot(view) {
      const position = camera.position.clone();
      const target = controls.target.clone();
      const size = renderer.getSize(new Vector2());
      const ratio = renderer.getPixelRatio();
      renderer.setPixelRatio(1);
      renderer.setSize(1600, 1000, false);
      camera.aspect = 1.6;
      camera.updateProjectionMatrix();
      setView(view, false);
      if (houseWall) houseWall.visible = camera.position.z > -3.2;
      renderer.render(scene, camera);
      const data = renderer.domElement.toDataURL('image/jpeg', 0.9);
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      camera.aspect = size.x / size.y;
      camera.updateProjectionMatrix();
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      invalidate();
      return data;
    },
    setVisible(value) {
      visible = value;
      invalidate();
    }
  };
}
