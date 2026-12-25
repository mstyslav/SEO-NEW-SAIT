/**
 * 3D visualisation of the configured glazing (three.js). Units: metres.
 * z > 0 is outside (garden), z < 0 is inside (terrace). Everything is generated in code —
 * no external models or photos. Frames are rendered on demand only.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry,
  Color, CylinderGeometry, DoubleSide, Object3D, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Line,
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
  let wasNarrow = null;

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
    if (houseWall) houseWall.visible = camera.position.z > houseLimit();
    renderer.render(scene, camera);
    if (more) invalidate();
  };
  const invalidate = () => {
    if (!frame && visible) frame = requestAnimationFrame(render);
  };
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => { cameraTween = null; });

  // Hide the back wall once the camera goes behind it.
  const houseLimit = () => -(state ? size(state).D : 3);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const narrow = camera.aspect < 1.2;
    if (state && wasNarrow !== null && narrow !== wasNarrow) setView('angle', false);
    wasNarrow = narrow;
    invalidate();
  };
  new ResizeObserver(() => resize()).observe(host);

  /* ---------- shared materials and props ---------- */

  const std = (color, roughness = 0.8, extra = {}) => new MeshStandardMaterial({ color, roughness, ...extra });
  const cylinder = (rt, rb, h, material, x, y, z) => {
    const mesh = new Mesh(new CylinderGeometry(rt, rb, h, 36), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  /** Thousands of small leaves in one draw call: reads as foliage, not as a green ball. */
  const foliage = (count, rx, ry, leafSize, colors, seed) => {
    const rnd = random(seed);
    const leaf = new PlaneGeometry(leafSize, leafSize * 0.55);
    const mesh = new InstancedMesh(leaf, std(0xffffff, 0.85, { side: DoubleSide }), count);
    const dummy = new Object3D();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const v = rnd() * 2 - 1;
      const r = Math.cbrt(rnd());
      const flat = Math.sqrt(1 - v * v);
      dummy.position.set(Math.cos(a) * flat * r * rx, v * r * ry, Math.sin(a) * flat * r * rx);
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tint.set(colors[Math.floor(rnd() * colors.length)]));
    }
    mesh.castShadow = true;
    return mesh;
  };

  const tree = (x, z, size, seed) => {
    const g = new Group();
    g.add(cylinder(0.06 * size, 0.11 * size, 1.6 * size, std(0x5a4636), 0, 0.8 * size, 0));
    const crown = foliage(2600, 1.15 * size, 0.95 * size, 0.125 * size, [0x56743f, 0x6d8a4c, 0x415c32, 0x7f9a58], seed);
    crown.position.y = 2.1 * size;
    g.add(crown);
    g.position.set(x, 0, z);
    return g;
  };

  const grasses = (x, z, seed, pot = true) => {
    const g = new Group();
    const rnd = random(seed);
    const base = pot ? 0.5 : 0;
    if (pot) g.add(cylinder(0.24, 0.17, 0.5, std(0xb3a999, 0.9), 0, 0.25, 0));
    const blade = new PlaneGeometry(0.018, 1);
    blade.translate(0, 0.5, 0);
    const mesh = new InstancedMesh(blade, std(0x74885a, 0.9, { side: DoubleSide }), 140);
    const dummy = new Object3D();
    for (let i = 0; i < 140; i++) {
      dummy.position.set((rnd() - 0.5) * 0.28, base, (rnd() - 0.5) * 0.28);
      dummy.rotation.set((rnd() - 0.5) * 0.8, rnd() * 3, (rnd() - 0.5) * 0.8);
      dummy.scale.set(1, 0.3 + rnd() * 0.45, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.castShadow = true;
    g.add(mesh);
    g.position.set(x, 0, z);
    return g;
  };

  const sofa = (width, z) => {
    const g = new Group();
    const cloth = std(0xe4ddd0, 0.96);
    const wood = std(0x4a3222, 0.5);
    g.add(soft(width, 0.1, 0.82, wood, 0, 0.2, 0, 0.03));
    for (const x of [-width / 2 + 0.08, width / 2 - 0.08]) g.add(box(0.07, 0.18, 0.6, wood, x, 0.09, 0));
    for (const x of [-width / 4, width / 4]) {
      g.add(soft(width / 2 - 0.12, 0.2, 0.7, cloth, x, 0.34, 0.05, 0.08));
      g.add(soft(width / 2 - 0.12, 0.42, 0.2, cloth, x, 0.62, -0.28, 0.09));
    }
    for (const x of [-width / 2 + 0.05, width / 2 - 0.05]) g.add(soft(0.12, 0.3, 0.82, wood, x, 0.4, 0, 0.04));
    const pillow = (color, x, turn) => {
      const p = soft(0.4, 0.38, 0.13, std(color, 0.95), x, 0.63, -0.12, 0.06);
      p.rotation.set(-0.2, 0, turn);
      g.add(p);
    };
    pillow(0x4c4540, -width / 2 + 0.38, 0.12);
    pillow(0xa4653f, width / 2 - 0.4, -0.14);
    g.position.set(0, 0, z);
    return g;
  };

  const coffeeTable = (x, z) => {
    const g = new Group();
    g.add(cylinder(0.44, 0.44, 0.05, std(0xd9d0c1, 0.35), 0, 0.42, 0));
    g.add(cylinder(0.2, 0.2, 0.4, std(0x2c241f, 0.45), 0, 0.2, 0));
    g.add(cylinder(0.06, 0.045, 0.11, std(0x3a3a38, 0.6), -0.14, 0.5, 0.05));
    const sprig = foliage(90, 0.09, 0.08, 0.05, [0x6d8a4c, 0x56743f], 3);
    sprig.position.set(-0.14, 0.62, 0.05);
    g.add(sprig, box(0.22, 0.025, 0.16, std(0x4a3a30, 0.7), 0.15, 0.458, -0.04));
    g.position.set(x, 0, z);
    return g;
  };

  const plank = (w, d, material, x, z, y = 0.004) => {
    const mesh = new Mesh(new PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    return mesh;
  };

  /** Vertical timber slats on a dark backing, facing +z. */
  const slatPanel = (w, h, x, z) => {
    const g = new Group();
    g.add(box(w, h, 0.03, std(0x2e2018, 0.7), 0, h / 2, 0));
    const wood = std(0x6e4a31, 0.55);
    const n = Math.max(2, Math.floor(w / 0.09));
    for (let i = 0; i < n; i++) g.add(box(0.045, h, 0.035, wood, -w / 2 + (i + 0.5) * (w / n), h / 2, 0.03));
    g.position.set(x, 0, z);
    return g;
  };

  const tiles = (w, d, z) => {
    const texture = canvasTexture(512, 512, (g, cw, ch) => {
      const rnd = random(9);
      for (let x = 0; x < 2; x++) {
        for (let y = 0; y < 2; y++) {
          g.fillStyle = `hsl(36, 22%, ${78 + rnd() * 5}%)`;
          g.fillRect((x * cw) / 2, (y * ch) / 2, cw / 2, ch / 2);
        }
      }
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `hsla(32, 20%, ${55 + rnd() * 40}%, .25)`;
        g.fillRect(rnd() * cw, rnd() * ch, 2 + rnd() * 9, 1 + rnd() * 2);
      }
      g.fillStyle = 'rgba(90,80,66,.35)';
      for (const p of [0, cw / 2]) {
        g.fillRect(p, 0, 3, ch);
        g.fillRect(0, p, cw, 3);
      }
    });
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(w / 1.6, d / 1.6);
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return plank(w, d, std(0xffffff, 0.45, { map: texture }), 0, z, -0.002);
  };

  /* ---------- environment ---------- */

  /** W, H: front opening; D: how far the side walls run back, metres. */
  const buildEnvironment = (W, H, D, cfg) => {
    dispose(environment);
    environment.clear();
    houseWall = null;
    const studio = mood === 'studio';
    const evening = mood === 'evening';
    const box4 = cfg.shape === 'box';
    scene.fog = studio ? null : new Fog(new Color(MOODS[mood].sky[2]), 26, 60);

    const grass = studio ? null : grassTexture();
    if (grass) {
      grass.wrapS = grass.wrapT = RepeatWrapping;
      grass.repeat.set(46, 46);
      grass.anisotropy = renderer.capabilities.getMaxAnisotropy();
    }
    const ground = plank(1, 1, std(MOODS[mood].lawn, 1, { map: grass }), 0, 0, -0.06);
    ground.geometry.dispose();
    ground.geometry = new CircleGeometry(58, 64);
    environment.add(ground);
    if (studio) {
      environment.add(plank(W + 3, D + 3, std(0xe4e7e5, 0.9), 0, -D / 2, -0.002));
      return;
    }

    const plaster = std(cfg.env === 'interior' ? 0xd9d1c4 : 0xe9e3d8, 0.95);
    const frame = std(0x26272a, 0.5, { metalness: 0.4 });
    const glow = std(0xfff2dc, 0.6, { emissive: new Color(0xffc27a), emissiveIntensity: evening ? 2.4 : 0.2 });
    const back = -D - (box4 ? 1.7 : 0.14);
    const sofaWidth = Math.min(2.2, Math.max(1.3, W * 0.45));
    const spread = Math.max(W / 2, 1.6);

    if (cfg.env === 'interior') {
      // A living room seen through the glazing; the camera stands in the neighbouring room.
      environment.add(tiles(W + 8, D + 8, -D / 2 + 1.5));
      const roomBack = -D - 1.2;
      const ceiling = H + 0.45;
      const sideW = 2.2;
      for (const s of [-1, 1]) {
        // A glazed side wall stays visible: no masonry in front of it.
        if (cfg.walls.some((w) => w.id === (s < 0 ? 'left' : 'right'))) continue;
        environment.add(box(sideW, ceiling, 0.16, plaster, s * (W / 2 + 0.07 + sideW / 2), ceiling / 2, -0.04));
      }
      environment.add(box(W + 0.14, ceiling - H - 0.02, 0.16, plaster, 0, (ceiling + H + 0.02) / 2, -0.04));

      // Back wall: shelving niche on the left, tall window with the garden on the right.
      houseWall = new Group();
      const roomW = W + 2.4;
      const winW = roomW * 0.42;
      const solid = roomW - winW;
      houseWall.add(box(solid, ceiling, 0.1, plaster, -roomW / 2 + solid / 2, ceiling / 2, roomBack));
      houseWall.add(box(winW, ceiling - H, 0.1, plaster, roomW / 2 - winW / 2, (ceiling + H) / 2, roomBack));
      for (let i = 0; i <= 3; i++) houseWall.add(box(0.05, H, 0.07, frame, roomW / 2 - (winW * i) / 3, H / 2, roomBack + 0.02));
      houseWall.add(slatPanel(solid * 0.26, ceiling - 0.05, -roomW / 2 + solid * 0.14, roomBack + 0.08));
      const niche = solid * 0.55;
      const nx = -roomW / 2 + solid * 0.6;
      houseWall.add(box(niche, H * 0.95, 0.04, std(0x3a2a20, 0.6), nx, (H * 0.95) / 2, roomBack + 0.07));
      const shelf = std(0xb08a5e, 0.45);
      [0.52, 0.66, 0.8].forEach((level, i) => {
        houseWall.add(box(niche * 0.86, 0.035, 0.28, shelf, nx, H * level, roomBack + 0.2));
        houseWall.add(box(niche * 0.86, 0.008, 0.02, glow, nx, H * level - 0.025, roomBack + 0.32));
        const rnd = random(31 + i);
        for (let k = 0; k < 6; k++) {
          houseWall.add(box(0.05, 0.16 + rnd() * 0.1, 0.18, std([0xe8e0d2, 0x8a7a68, 0x4b4e52][k % 3], 0.7), nx - niche * 0.3 + i * niche * 0.2 + k * 0.06, H * level + 0.12, roomBack + 0.2));
        }
        houseWall.add(cylinder(0.05, 0.09, 0.22, std(0x5d544b, 0.5), nx + niche * (0.3 - i * 0.22), H * level + 0.13, roomBack + 0.2));
      });
      environment.add(houseWall);
      environment.add(plank(Math.min(3.4, W * 0.75), 2.2, std(0xb9ab97, 1), 0, roomBack + 1.45));
      environment.add(sofa(sofaWidth, roomBack + 0.75), coffeeTable(0.15, roomBack + 1.7));
      // Indoor plant.
      const plant = new Group();
      plant.add(cylinder(0.2, 0.15, 0.55, std(0xcabfae, 0.8), 0, 0.275, 0));
      const leaves = foliage(260, 0.4, 0.55, 0.19, [0x3f6b3a, 0x558249, 0x2f5530], 12);
      leaves.position.y = 1.15;
      plant.add(leaves);
      plant.position.set(Math.min(W / 2 - 0.35, sofaWidth / 2 + 0.55), 0, roomBack + 0.55);
      environment.add(plant);
      // Garden behind the window.
      environment.add(tree(W / 2 - 0.3, roomBack - 3.2, 1.15, 51), tree(W / 2 + 1.6, roomBack - 5, 1.5, 52), tree(W / 2 - 2.2, roomBack - 6, 1.3, 53));
      return;
    }

    // ---------- terrace ----------
    const deck = deckTexture();
    deck.wrapS = deck.wrapT = RepeatWrapping;
    const deckD = D + (box4 ? 2.6 : 1.9);
    deck.repeat.set((W + 2.6) / 1.2, deckD / 1.2);
    deck.anisotropy = renderer.capabilities.getMaxAnisotropy();
    environment.add(plank(W + 2.6, deckD, std(0xffffff, 0.6, { map: deck }), 0, -D + deckD / 2 - 0.4, -0.002));
    environment.add(box(W + 2.6, 0.06, deckD, std(0x6b5340, 0.8), 0, -0.036, -D + deckD / 2 - 0.4));

    // Flat roof with a dark fascia on corner columns.
    const half = W / 2 + 0.17;
    const roofD = D + 0.5;
    const roof = box(W + 0.9, 0.2, roofD, std(0x2b2c2e, 0.6, { metalness: 0.3 }), 0, H + 0.13, -D / 2);
    environment.add(roof);
    environment.add(box(W + 0.7, 0.02, roofD - 0.2, std(0xe8e1d4, 0.9), 0, H + 0.02, -D / 2));
    const column = std(0xe6e0d5, 0.85);
    for (const x of [-half, half]) {
      for (const z of [0, -D]) environment.add(box(0.2, H + 0.04, 0.2, column, x, (H + 0.04) / 2, z));
    }
    for (let i = -1; i <= 1; i++) environment.add(cylinder(0.05, 0.05, 0.012, glow, i * W * 0.3, H + 0.005, -0.45));

    // House facade behind the terrace (a free-standing gazebo has none).
    if (!box4) {
      houseWall = new Group();
      const wallW = W + 1.2;
      const wallH = H + 0.2;
      houseWall.add(box(wallW, wallH, 0.2, plaster, 0, wallH / 2, back - 0.02));
      houseWall.add(box(wallW + 0.3, 0.16, 0.4, frame, 0, wallH + 0.08, back));
      houseWall.add(slatPanel(wallW * 0.24, wallH, -wallW * 0.34, back + 0.1));
      const doorW = Math.min(1.9, W * 0.38);
      const dx = wallW * 0.1;
      const pane = std(0x2f3d45, 0.06, { metalness: 0.7, emissive: new Color(evening ? 0xffb45e : 0x000000), emissiveIntensity: evening ? 0.7 : 0 });
      houseWall.add(box(doorW + 0.1, 2.16, 0.04, frame, dx, 1.08, back + 0.1));
      for (const x of [-doorW / 4, doorW / 4]) {
        houseWall.add(box(doorW / 2 - 0.05, 2.06, 0.02, pane, dx + x, 1.07, back + 0.13));
        houseWall.add(box(0.025, 0.5, 0.03, frame, dx + x * 0.25, 1.05, back + 0.16));
      }
      for (const x of [dx - doorW / 2 - 0.25, dx + doorW / 2 + 0.25]) houseWall.add(box(0.07, 0.22, 0.07, glow, x, 1.7, back + 0.13));
      environment.add(houseWall);
    }

    const lounge = box4 ? -D / 2 - 0.2 : -D + 0.62;
    const lx = -Math.min(W * 0.16, 1.1);
    environment.add(plank(sofaWidth + 0.6, 1.5, std(0xc9bda9, 1), lx, lounge + 0.35));
    const seat = sofa(sofaWidth, lounge);
    seat.position.x = lx;
    environment.add(seat, coffeeTable(lx + 0.45, lounge + 0.85));

    // Garden: pots with grasses by the columns, bushes and trees around.
    environment.add(grasses(-half - 0.45, 0.25, 61), grasses(half + 0.45, 0.25, 62));
    const rnd = random(77);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        environment.add(grasses(side * (spread + 1.5 + rnd() * 1.2), -D + i * 1.2 + rnd(), 70 + i + side, false));
      }
    }
    environment.add(
      tree(-spread - 2.6, -D - 2.6, 1.5, 81), tree(spread + 2.2, -D - 3.2, 1.3, 82),
      tree(-spread * 0.3, -D - 5.5, 1.9, 83), tree(spread + 4.5, -1.5, 1.2, 84), tree(-spread - 5, 0.5, 1.1, 85)
    );
  };

  /* ---------- construction ---------- */

  const buildWall = (cfg, wall, materials) => {
    const { alu, glass, edge, steel, glare } = materials;
    const group = new Group();
    const list = [];
    const W = wall.width / 1000;
    const H = cfg.height / 1000;
    if (wall.type === 'none') return { group, list };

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

    const n = wall.sashes;
    const sw = W / n;
    const perSide = wall.opening === 'center' ? Math.ceil(n / 2) : n;
    const depth = wall.type === 'sliding' ? Math.max(3, wall.tracks) * 0.032 + 0.02 : wall.type === 'guillotine' ? 0.15 : 0.06;
    const jamb = 0.045;

    group.add(box(W + jamb * 2, 0.018, depth, alu, 0, 0.009, 0));
    group.add(box(W + jamb * 2, 0.085, depth, alu, 0, H - 0.0425, 0));
    for (const x of [-W / 2 - jamb / 2, W / 2 + jamb / 2]) group.add(box(jamb, H, depth, alu, x, H / 2, 0));
    if (wall.type === 'sliding') {
      for (let t = 0; t < wall.tracks; t++) group.add(box(W, 0.006, 0.006, steel, 0, 0.022, (t - (wall.tracks - 1) / 2) * 0.032));
    }

    const sashHeight = H - 0.11;
    const sashY = 0.02 + sashHeight / 2;

    if (wall.type === 'guillotine') {
      const ph = sashHeight / 3;
      for (let m = 0; m < n; m++) {
        const cx = -W / 2 + sw * (m + 0.5);
        if (m) group.add(box(0.06, H, depth, alu, -W / 2 + sw * m, H / 2, 0));
        for (let level = 0; level < 3; level++) {
          const g = panel(sw - 0.05, ph + 0.02, 0.045);
          const base = 0.02 + ph * (level + 0.5);
          g.position.set(cx, base, (1 - level) * 0.038);
          group.add(g);
          list.push({ group: g, type: wall.type, base, lift: (2 - level) * ph });
        }
      }
      return { group, list };
    }

    for (let i = 0; i < n; i++) {
      const fromRight = wall.opening === 'right' || (wall.opening === 'center' && i >= perSide);
      const order = fromRight ? n - 1 - i : i;
      const x = -W / 2 + sw * (i + 0.5);
      const g = panel(wall.type === 'sliding' ? sw + 0.013 : sw, sashHeight);
      // Sliding: each sash of a parking side has its own track; other types share one plane.
      const z = wall.type === 'sliding' ? (order - (wall.tracks - 1) / 2) * 0.032 : 0;
      g.position.set(x, sashY, z);
      const side = fromRight ? -1 : 1;
      const count = wall.opening === 'center' ? (fromRight ? n - perSide : perSide) : n;
      // The leading sash carries the handle: last of a sliding stack, first (door) of a folding one.
      const leading = wall.type === 'sliding' ? order === count - 1 : order === 0;
      if (leading && wall.type !== 'fixed') addHandle(g, side * (sw / 2 - 0.09));
      group.add(g);
      list.push({ group: g, type: wall.type, x, z, order, side, sw, count, W });
    }
    return { group, list };
  };

  const buildConstruction = (cfg) => {
    dispose(construction);
    construction.clear();
    sashes = [];

    const colour = PROFILE_COLORS[cfg.color] ?? PROFILE_COLORS['7016'];
    const tint = GLASS[cfg.glass] ?? GLASS.clear;
    const materials = {
      alu: std(colour.hex, colour.roughness, { metalness: colour.metalness }),
      glass: new MeshPhysicalMaterial({
        color: tint.color, roughness: tint.roughness, metalness: 0, transparent: true, opacity: tint.opacity,
        clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.7, depthWrite: false
      }),
      edge: std(0x9fd8cc, 0.15, { transparent: true, opacity: 0.75, metalness: 0.2 }),
      steel: std(0xc9ccce, 0.22, { metalness: 1 }),
      glare: new MeshBasicMaterial({
        map: glareMap.clone(), transparent: true, opacity: mood === 'evening' ? 0.06 : 0.1,
        blending: AdditiveBlending, depthWrite: false, toneMapped: false
      })
    };
    const { W, D } = size(cfg);
    // Each wall is built facing +z and then turned so that +z points out of the room.
    const place = { front: [0, 0, 0], left: [-W / 2, -D / 2, -Math.PI / 2], right: [W / 2, -D / 2, Math.PI / 2], back: [0, -D, Math.PI] };
    for (const wall of cfg.walls) {
      const built = buildWall(cfg, wall, materials);
      const [x, z, turn] = place[wall.id];
      built.group.position.set(x, 0, z);
      built.group.rotation.y = turn;
      construction.add(built.group);
      sashes.push(...built.list);
    }
    applyOpening();
  };

  /** Footprint of the project in metres. */
  const size = (cfg) => {
    const wall = (id) => cfg.walls.find((w) => w.id === id);
    const side = wall('left') ?? wall('right');
    return { W: wall('front').width / 1000, H: cfg.height / 1000, D: side ? side.width / 1000 : 3 };
  };

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));

  function applyOpening() {
    for (const s of sashes) {
      if (s.type === 'guillotine') {
        s.group.position.y = s.base + s.lift * ease(openAmount);
      } else if (s.type === 'sliding') {
        const parked = s.side * (-s.W / 2 + s.sw / 2 + s.order * 0.025);
        s.group.position.x = s.x + (parked - s.x) * ease(openAmount);
      } else if (s.type === 'folding') {
        // Sashes turn 90° one after another and stack at the parking side, inside.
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
    const { W, H, D } = size(cfg);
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
    label(`${Math.round(W * 1000)} мм`, 0, top + 0.16, 0);
    const right = W / 2 + 0.42;
    segment([right, 0, 0], [right, H, 0]);
    for (const y of [0.002, H]) segment([W / 2, y, 0], [right + 0.08, y, 0]);
    label(`${cfg.height} мм`, right + 0.12, H / 2, 0);
    for (const wall of cfg.walls) {
      if (wall.id !== 'left' && wall.id !== 'right') continue;
      const x = (wall.id === 'left' ? -1 : 1) * (W / 2 + 0.3);
      const length = wall.width / 1000;
      const z0 = -D / 2 - length / 2;
      segment([x, 0.05, z0], [x, 0.05, z0 + length]);
      label(`${wall.width} мм`, x, 0.25, -D / 2);
    }
  };

  /* ---------- camera ---------- */

  const viewPosition = (name) => {
    const { W, H, D } = size(state);
    const sides = state.walls.length > 1;
    const target = new Vector3(0, H * (sides ? 0.45 : 0.54), sides ? -D * 0.35 : 0);
    const fov = (camera.fov * Math.PI) / 180;
    const narrow = camera.aspect < 1.2;
    const fit = Math.max((W + (narrow ? 1.15 : 1.3)) / (2 * Math.tan(fov / 2) * camera.aspect), (H + 1.3) / (2 * Math.tan(fov / 2)));
    const at = (azimuth, elevation, distance) => new Vector3(
      target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      target.y + Math.sin(elevation) * distance,
      target.z + Math.cos(azimuth) * Math.cos(elevation) * distance
    );
    const reach = fit + (sides ? D * 0.55 : 0);
    const inside = state.env === 'interior';
    const views = {
      angle: at(sides ? (state.shape === 'right' ? 0.34 : -0.34) : -0.16, sides ? 0.3 : 0.08, reach * (inside ? 1 : 1.04)),
      outside: at(0, 0.04, reach * 1.1),
      inside: at(Math.PI, 0.04, reach * 1.1),
      side: at(-1.15, 0.2, reach * 1.1),
      top: at(0.001, 1.3, reach * 1.25),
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
  let frameKey = '';

  return {
    update(cfg) {
      const first = !state;
      state = cfg;
      mood = MOODS[cfg.mood] ? cfg.mood : 'day';
      showDimensions = cfg.dimensions !== false;
      if (currentMood !== mood) applyMood();
      currentMood = mood;
      const { W, H, D } = size(cfg);
      const key = [mood, cfg.env, cfg.shape, W, H, D].join(':');
      if (envKey !== key) buildEnvironment(W, H, D, cfg);
      envKey = key;
      lamp.position.set(0, H - 0.2, -D * 0.7);
      lamp.intensity = cfg.env === 'interior' && mood !== 'studio' ? Math.max(MOODS[mood].lamp, 3) : MOODS[mood].lamp;
      buildConstruction(cfg);
      buildDimensions(cfg);
      if (first) resize();
      const view = [cfg.env, cfg.shape, W, H, D].join(':');
      if (view !== frameKey) setView('angle', false);
      frameKey = view;
      invalidate();
    },
    /** 0 = closed, 1 = fully open. `animate` false follows a slider directly. */
    setOpen(amount, animate = true) {
      openTarget = Math.min(1, Math.max(0, amount));
      if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
      if (houseWall) houseWall.visible = camera.position.z > houseLimit();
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
