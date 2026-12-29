/**
 * 3D visualisation of the configured glazing (three.js). Units: metres.
 * z > 0 is outside (garden), z < 0 is inside (terrace). Backdrop photo, plant and table models
 * and surface textures are CC0 (public/assets/configurator/README.md).
 * Frames are rendered on demand; a still picture is then refined (anti-aliasing, soft shadows,
 * sky occlusion) by averaging jittered frames, so rotating stays fast.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, Box3, BoxGeometry, BufferGeometry, Camera, CanvasTexture, Color,
  CylinderGeometry, DirectionalLight, EquirectangularReflectionMapping, Group, HemisphereLight, Line,
  LineBasicMaterial, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OrthographicCamera,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Raycaster,
  RepeatWrapping, Scene, ShadowMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader,
  TorusGeometry, Vector2, Vector3, WebGLRenderer, Matrix4
} from 'three';
import { fixatorSides, isTiara, lockFamily, lockOf, foldingLeaves, frameOf } from './model.js';
import { foldingOf, guillotineOf, slidingOf, stem } from './sections.js';
import { createProfiles } from './profiles.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';

import { photoFor, photoMatrix, photoWindow } from './photo.js';

const ASSETS = '/assets/configurator/';
const MODELS = ['potted_plant_01', 'potted_plant_02', 'potted_plant_04', 'coffee_table_round_01', 'fern_02', 'grass_medium_02', 'shrub_01'];
const SURFACES = ['deck', 'plaster', 'cladding', 'parquet'];
/** Turns the panorama so that the flower beds are behind the terrace. */
const SKY_YAW = Math.PI * 0.62;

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
  anodized: { hex: 0xcdced0, metalness: 0.95, roughness: 0.34 }
};

const MOODS = {
  day: { sky: 0xffffff, env: 1.35, sun: 0xfff0d8, sunPower: 2.7, fill: 1.1, hemi: 0.7, exposure: 1.2, lamp: 0 },
  evening: { sky: 0x6c5f86, env: 0.45, sun: 0xff9448, sunPower: 1.7, fill: 0.35, hemi: 0.3, exposure: 1.25, lamp: 10 },
  studio: { sky: null, env: 1.0, sun: 0xffffff, sunPower: 1.6, fill: 1.0, hemi: 0.7, exposure: 1.05, lamp: 0 }
};

/** Seeded pseudo-random so the scene looks the same on every visit. */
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

const labelSprite = (text, fill = 'rgba(255,255,255,.94)', ink = '#17201c') => {
  const texture = canvasTexture(512, 128, (g, w, h) => {
    g.font = '600 56px system-ui, sans-serif';
    const tw = g.measureText(text).width + 56;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect((w - tw) / 2, 22, tw, 84, 42);
    g.fill();
    g.fillStyle = ink;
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

/** Frees what a rebuild replaces. Loaded models and their textures stay cached. */
const dispose = (root) => {
  if (root.userData.shared) return;
  root.children.forEach(dispose);
  root.geometry?.dispose();
  for (const m of [root.material].flat()) {
    if (!m) continue;
    m.map?.dispose();
    m.normalMap?.dispose();
    m.dispose();
  }
};

/** Which wall each end of a wall joins (-1 left, 1 right, seen from outside that wall). */
const CORNERS = { front: { '-1': 'left', 1: 'right' }, left: { '-1': 'back', 1: 'front' }, right: { '-1': 'front', 1: 'back' }, back: { '-1': 'right', 1: 'left' } };

export async function createScene(host, { onSashTap } = {}) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const loader = new TextureLoader();
  const texture = async (file, colour) => {
    const map = await loader.loadAsync(ASSETS + file);
    if (colour) map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return map;
  };
  const surfaces = {};
  const [panorama] = await Promise.all([
    loader.loadAsync(`${ASSETS}sky-garden${small ? '-s' : ''}.jpg`),
    ...SURFACES.map(async (name) => {
      const [map, normalMap] = await Promise.all([texture(`${name}.webp`, true), texture(`${name}-n.webp`, false)]);
      surfaces[name] = { map, normalMap };
    })
  ]);
  panorama.colorSpace = SRGBColorSpace;
  panorama.mapping = EquirectangularReflectionMapping;
  panorama.anisotropy = renderer.capabilities.getMaxAnisotropy();
  host.appendChild(renderer.domElement);

  // Still pictures are averaged on a 2D canvas laid over the live one.
  const still = document.createElement('canvas');
  still.setAttribute('aria-hidden', 'true');
  still.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .25s';
  host.appendChild(still);
  const stillContext = still.getContext('2d');

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(panorama).texture;

  const camera = new PerspectiveCamera(36, 16 / 10, 0.5, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.minDistance = 0.45;
  controls.maxDistance = 20;
  controls.maxPolarAngle = Math.PI * 0.51;
  // Vertical swipes keep scrolling the page on phones; horizontal drags rotate the model.
  renderer.domElement.style.touchAction = 'pan-y';

  const directional = (mapSize, reach) => {
    const light = new DirectionalLight(0xffffff, 1);
    light.castShadow = true;
    light.shadow.mapSize.set(mapSize, mapSize);
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 40 });
    light.shadow.bias = -0.0003;
    light.shadow.normalBias = 0.02;
    return light;
  };
  const sun = directional(small ? 1024 : 2048, 9);
  const SUN = new Vector3(-4.5, 7, 9);
  // Light of the sky: its direction changes between samples, which averages into soft occlusion.
  const fill = directional(1024, 9);
  const SKY_LIGHT = new Vector3(1.5, 10, 3);
  sun.position.copy(SUN);
  fill.position.copy(SKY_LIGHT);
  const hemi = new HemisphereLight(0xf4f6fa, 0xc4ab8c, 0.75);
  const lamp = new PointLight(0xffb774, 0, 9, 1.6);
  scene.add(hemi, sun, fill, lamp);

  // Height the panorama was shot from; the sphere sits so that its ground is our ground.
  const sky = new GroundedSkybox(panorama, 1.7, 45, 96);
  sky.material.toneMapped = false;
  sky.position.y = 1.7 - 0.07;
  sky.rotation.y = SKY_YAW;
  scene.environmentRotation.y = SKY_YAW;
  scene.add(sky);
  const lawnShadow = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.25 }));
  lawnShadow.rotation.x = -Math.PI / 2;
  lawnShadow.position.y = -0.065;
  lawnShadow.receiveShadow = true;
  scene.add(lawnShadow);

  let houseWall = null;
  let shell = [];
  /** Warm lights of the interior: floor lamp, pendant, near room. */
  const lamps = [new PointLight(0xffc48a, 0, 6, 1.8), new PointLight(0xffc48a, 0, 6, 1.8), new PointLight(0xfff0dc, 0, 9, 1.4)];
  scene.add(...lamps);
  /** Hides whatever would stand between the camera and the glazing. */
  const cull = () => {
    if (houseWall) houseWall.visible = camera.position.z > houseLimit();
    for (const { object, visible: seen } of shell) object.visible = seen(camera.position);
  };

  const environment = new Group();
  const construction = new Group();
  const dimensions = new Group();
  scene.add(environment, construction, dimensions);

  let sashes = [];
  let state = null;
  // How far the glazing is open to the left and to the right, and where each is heading.
  const openAmount = { left: 0, right: 0 };
  const openTarget = { left: 0, right: 0 };
  /** Walls of the photo in the order they were drawn, for taps. */
  let drawn = [];
  let cameraTween = null;
  let frame = 0;
  let visible = true;
  let mood = 'day';
  let showDimensions = true;
  let wasNarrow = null;

  /* ---------- rendering ---------- */

  const SAMPLES = small ? 16 : 32;
  const FADE_FRAMES = 14;
  let sample = 0;
  let settle = 0;
  const jitter = random(123);

  // The jittered frames are summed off screen; meanwhile the overlay holds the ordinary frame,
  // so the visitor never sees the picture or its shadows tremble.
  const average = document.createElement('canvas');
  const averageContext = average.getContext('2d');

  const stopRefining = () => {
    clearTimeout(settle);
    sample = 0;
  };
  /** Called right after a live frame is drawn: both changes reach the screen together. */
  const hideStill = () => {
    still.style.transition = 'none';
    still.style.opacity = '0';
  };

  const refine = () => {
    frame = 0;
    if (!visible) return;
    const { width, height } = renderer.domElement;
    if (!sample) {
      still.width = average.width = width;
      still.height = average.height = height;
      draw();
      stillContext.globalAlpha = 1;
      stillContext.drawImage(renderer.domElement, 0, 0);
      still.style.transition = 'none';
      still.style.opacity = '1';
    }
    // Camera shifted by part of a pixel, sun within a small disc, sky light anywhere overhead.
    const [dx, dy] = [jitter() - 0.5, jitter() - 0.5];
    const spread = () => (jitter() - 0.5) * 1.1;
    sun.position.set(SUN.x + spread(), SUN.y + spread(), SUN.z + spread());
    const a = jitter() * Math.PI * 2;
    const r = Math.sqrt(jitter()) * 9;
    fill.position.set(Math.cos(a) * r, 7, Math.sin(a) * r);
    draw(dx, dy);
    sun.position.copy(SUN);
    fill.position.copy(SKY_LIGHT);
    sample++;
    averageContext.globalAlpha = 1 / sample;
    averageContext.drawImage(renderer.domElement, 0, 0);
    if (sample < SAMPLES) frame = requestAnimationFrame(refine);
    else {
      fade = 0;
      frame = requestAnimationFrame(reveal);
    }
  };
  // The finished average replaces the ordinary frame gradually.
  let fade = 0;
  const reveal = () => {
    frame = 0;
    fade++;
    stillContext.globalAlpha = 1 / (FADE_FRAMES - fade + 1);
    stillContext.drawImage(average, 0, 0);
    if (fade < FADE_FRAMES) frame = requestAnimationFrame(reveal);
  };

  /* ---------- photographic scene ---------- */

  let view = 'angle';
  const images = {};
  const backdrops = {};
  const photoCamera = new Camera();
  const eye = new Vector3(0, 1.4, 8);

  const photoOf = () => (view === 'angle' && state && mood !== 'studio'
    ? photoFor(state.env, state.shape, renderer.domElement.width / renderer.domElement.height) : null);

  /** The window of the picture as a texture; what falls outside it is a soft blur of its edges. */
  const backdrop = (file, [x, y, w, h], cutout = false) => {
    const image = images[file];
    if (!image) {
      images[file] = null;
      loader.load(ASSETS + file, (map) => { images[file] = map.image; invalidate(); });
    }
    if (!image) return null;
    const key = [file, Math.round(w), Math.round(h)].join(':');
    if (!backdrops[file] || backdrops[file].key !== key) {
      backdrops[file]?.texture.dispose();
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w);
      canvas.height = Math.round(h);
      const g = canvas.getContext('2d');
      const tiny = document.createElement('canvas');
      tiny.width = 40;
      tiny.height = 24;
      // A cut-out stays transparent around the picture.
      if (!cutout) {
        tiny.getContext('2d').drawImage(image, 0, 0, 40, 24);
        g.drawImage(tiny, 0, 0, canvas.width, canvas.height);
        g.fillStyle = 'rgba(14,11,9,.45)';
        g.fillRect(0, 0, canvas.width, canvas.height);
      }
      g.drawImage(image, -x, -y);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      backdrops[file] = { key, texture };
    }
    return backdrops[file].texture;
  };

  // The cut-out is laid over the walls with the same framing as the picture.
  const overMaterial = new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const overScene = new Scene();
  overScene.add(new Mesh(new PlaneGeometry(2, 2), overMaterial));
  const overCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /** Draws the frame: the 3D surroundings, or the walls set into the picture. */
  const draw = (dx = 0, dy = 0) => {
    const photo = photoOf();
    const { width, height } = renderer.domElement;
    const walls = photo ? construction.children.map((g) => g.userData.wall).filter((id) => photo[id]) : [];
    const window_ = photo && photoWindow(photo, width / height, walls);
    const texture = photo && backdrop(photo.file, window_);
    const over = texture && photo.over ? backdrop(photo.over, window_, true) : null;
    const shown = !texture;
    environment.visible = dimensions.visible = shown;
    const high = state?.env === 'balcony' && mood !== 'studio';
    sky.visible = lawnShadow.visible = shown && mood !== 'studio' && !high;
    for (const g of construction.children) g.visible = true;
    scene.background = mood === 'studio' ? new Color(0xeef0ee) : high ? citySky(mood === 'evening') : null;
    controls.enabled = shown;
    if (shown) {
      if (dx || dy) camera.setViewOffset(width, height, dx, dy, width, height);
      renderer.render(scene, camera);
      if (dx || dy) camera.clearViewOffset();
      return;
    }
    scene.background = texture;
    // Evening pictures: less sky in the reflections, so anthracite stays anthracite and glass stays clear.
    const light = [renderer.toneMappingExposure, scene.environmentIntensity];
    renderer.toneMappingExposure *= 0.62;
    scene.environmentIntensity *= 0.45;
    renderer.autoClear = false;
    renderer.clear();
    photoCamera.position.copy(eye);
    photoCamera.updateMatrixWorld();
    // Far walls first, then what stands in front of them, then the near walls.
    const layer = (file) => {
      const map = file && backdrop(file, window_, true);
      if (!map) return;
      overMaterial.map = map;
      renderer.render(overScene, overCamera);
    };
    const order = [...walls].sort((a, b) => Number(!photo[a].far) - Number(!photo[b].far));
    let between = photo.mid;
    drawn = order;
    for (const id of order) {
      if (between && !photo[id].far) {
        layer(between);
        between = null;
        scene.background = null;
      }
      const group = construction.children.find((g) => g.userData.wall === id);
      for (const g of construction.children) g.visible = g === group;
      group.updateMatrixWorld();
      const unplaced = group.matrixWorld.clone().invert();
      // A far wall is seen from inside: mirrored, so three flips the faces to match.
      if (photo[id].far) group.scale.x = -1;
      group.updateMatrixWorld(true);
      const length = state.walls.find((w) => w.id === id).width / 1000;
      // picture ← wall ← world ← camera: the camera sits at `eye` only so that reflections look right.
      group.userData.toScreen = new Matrix4()
        .makeTranslation((2 * dx) / width, (-2 * dy) / height, 0)
        .multiply(photoMatrix(photo[id], window_, length, state.height / 1000));
      photoCamera.projectionMatrix
        .copy(group.userData.toScreen)
        .multiply(unplaced)
        .multiply(photoCamera.matrixWorld);
      photoCamera.projectionMatrixInverse.copy(photoCamera.projectionMatrix).invert();
      renderer.clearDepth();
      renderer.render(scene, photoCamera);
      scene.background = null;
      group.scale.x = 1;
      group.updateMatrixWorld(true);
    }
    if (over) {
      overMaterial.map = over;
      renderer.render(overScene, overCamera);
    }
    for (const g of construction.children) g.visible = true;
    [renderer.toneMappingExposure, scene.environmentIntensity] = light;
    renderer.autoClear = true;
  };

  const render = () => {
    frame = 0;
    live = false;
    let more = false;
    const behind = () => ['left', 'right'].filter((side) => openAmount[side] !== openTarget[side]);
    if (behind().length) {
      const step = 0.016;
      // Whatever is open closes first, then the other side starts.
      const closing = behind().filter((side) => openTarget[side] < openAmount[side]);
      for (const side of closing.length ? closing : behind()) {
        const [at, to] = [openAmount[side], openTarget[side]];
        openAmount[side] = to > at ? Math.min(to, at + step) : Math.max(to, at - step);
      }
      applyOpening();
      more = behind().length > 0;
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
    cull();
    // Close up the near plane moves in, so a profile is not cut open.
    const near = camera.position.distanceTo(controls.target) < 2.2 ? 0.06 : 0.5;
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    draw();
    hideStill();
    if (more) invalidate();
    else settle = setTimeout(() => { if (!frame) frame = requestAnimationFrame(refine); }, 160);
  };
  let live = false;
  const invalidate = () => {
    stopRefining();
    if (frame && live) return;
    if (frame) cancelAnimationFrame(frame);
    live = visible;
    frame = visible ? requestAnimationFrame(render) : 0;
  };
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => { cameraTween = null; });

  // Hide the house once the camera goes behind its facade.
  const houseLimit = () => -(state ? size(state).D : 3);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const narrow = camera.aspect < 1.2;
    if (state && wasNarrow !== null && narrow !== wasNarrow) setView(view, false);
    wasNarrow = narrow;
    invalidate();
  };
  new ResizeObserver(() => resize()).observe(host);

  /* ---------- models ---------- */

  const models = {};
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modelsReady = Promise.all(MODELS.map(async (name) => {
    const { scene: model } = await gltf.loadAsync(`${ASSETS}${name}.glb`);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material.transparent || o.material.alphaTest) Object.assign(o.material, { transparent: false, alphaTest: 0.5, depthWrite: true, alphaToCoverage: true });
    });
    const bounds = new Box3().setFromObject(model);
    models[name] = { model, bounds };
  })).catch((error) => console.warn('Scene models unavailable', error));

  /** A copy of a loaded model, `height` metres tall, standing on y = 0 at x, z. */
  const prop = (name, height, x, z, turn = 0, y = 0) => {
    const holder = new Group();
    const source = models[name];
    if (!source) return holder;
    const { min, max } = source.bounds;
    const k = height / (max.y - min.y);
    const copy = source.model.clone();
    copy.position.set(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
    const inner = new Group();
    inner.scale.setScalar(k);
    inner.add(copy);
    inner.userData.shared = true;
    holder.add(inner);
    holder.position.set(x, y, z);
    holder.rotation.y = turn;
    return holder;
  };

  /* ---------- shared materials and props ---------- */

  const std = (color, roughness = 0.8, extra = {}) => new MeshStandardMaterial({ color, roughness, ...extra });
  const cylinder = (rt, rb, h, material, x, y, z) => {
    const mesh = new Mesh(new CylinderGeometry(rt, rb, h, 36), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  /** A material whose texture repeats every `tile` metres on a w × h surface. */
  const surface = (name, w, h, tile, extra = {}) => {
    const map = surfaces[name].map.clone();
    const normalMap = surfaces[name].normalMap.clone();
    for (const t of [map, normalMap]) {
      t.repeat.set(w / tile, h / tile);
      t.needsUpdate = true;
    }
    // Painted render keeps only the relief of its texture: the photographed stains look dirty here.
    if (name === 'plaster') {
      map.dispose();
      return new MeshStandardMaterial({ normalMap, color: 0xf1ece3, roughness: 0.92, ...extra });
    }
    return new MeshStandardMaterial({ map, normalMap, roughness: 0.75, ...extra });
  };
  const slab = (name, w, h, d, tile, x, y, z, extra) => box(w, h, d, surface(name, w, h > d ? h : d, tile, extra), x, y, z);
  const floor = (w, d, material, x, z, y = 0) => {
    const mesh = new Mesh(new PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    return mesh;
  };

  const sofa = (width, x, z, colour = 0xd8d0c2, tones = [0x41483c, 0xa9603a, 0xece7dc]) => {
    const g = new Group();
    const cloth = std(colour, 1);
    const wood = surface('cladding', 2, 0.4, 2, { color: 0x9c8474, roughness: 0.45 });
    g.add(soft(width, 0.09, 0.86, wood, 0, 0.19, 0, 0.03));
    for (const lx of [-width / 2 + 0.09, width / 2 - 0.09]) {
      for (const lz of [-0.32, 0.32]) g.add(cylinder(0.028, 0.018, 0.15, std(0x23201d, 0.4), lx, 0.075, lz));
    }
    const seats = width > 1.7 ? 3 : 2;
    const sw = (width - 0.2) / seats;
    for (let i = 0; i < seats; i++) {
      const cx = -width / 2 + 0.1 + sw * (i + 0.5);
      g.add(soft(sw - 0.015, 0.2, 0.68, cloth, cx, 0.335, 0.07, 0.075));
      const rest = soft(sw - 0.015, 0.44, 0.2, cloth, cx, 0.63, -0.27, 0.095);
      rest.rotation.x = -0.12;
      g.add(rest);
    }
    for (const ax of [-width / 2 + 0.06, width / 2 - 0.06]) g.add(soft(0.14, 0.34, 0.86, cloth, ax, 0.4, 0, 0.065));
    const pillow = (tone, px, turn) => {
      const p = soft(0.42, 0.4, 0.15, std(tone, 1), px, 0.66, -0.1, 0.07);
      p.rotation.set(-0.24, turn * 0.6, turn);
      g.add(p);
    };
    pillow(tones[0], -width / 2 + 0.37, 0.14);
    pillow(tones[1], width / 2 - 0.4, -0.16);
    pillow(tones[2], width / 2 - 0.72, 0.1);
    g.position.set(x, 0, z);
    return g;
  };

  const books = (x, y, z) => {
    const g = new Group();
    [0x2f3a42, 0xc9bda9, 0x8c5a3c].forEach((tone, i) => g.add(box(0.26 - i * 0.02, 0.028, 0.19 - i * 0.01, std(tone, 0.7), x, y + 0.014 + i * 0.029, z)));
    return g;
  };

  const lounge = (width, x, z) => {
    const g = new Group();
    g.add(sofa(width, x, z));
    g.add(prop('coffee_table_round_01', 0.42, x + 0.3, z + 0.95));
    g.add(prop('potted_plant_04', 0.2, x + 0.18, z + 0.95, 0, 0.42), books(x + 0.45, 0.42, z + 0.98));
    g.add(floor(width + 0.7, 1.75, std(0xcfc6b4, 1), x, z + 0.55, 0.008));
    return g;
  };

  /** Modern two-storey house; its ground floor is the back of the terrace. */
  const house = (W, H, z, evening) => {
    const g = new Group();
    const wallW = W + 3.4;
    const x = 0.5;
    const top = H + 0.34;
    const frame = std(0x1d1f22, 0.35, { metalness: 0.7 });
    const pane = () => std(0x9db3c1, 0.16, { metalness: 1, envMapIntensity: 0.9, emissive: new Color(0xffb45e), emissiveIntensity: evening ? 0.55 : 0 });
    const glow = std(0xfff2dc, 0.6, { emissive: new Color(0xffc27a), emissiveIntensity: evening ? 3 : 0.25 });
    const glazed = (w, h, cx, y, leaves) => {
      g.add(box(w + 0.1, h + 0.1, 0.06, frame, cx, y, z + 0.12));
      for (let i = 0; i < leaves; i++) g.add(box(w / leaves - 0.05, h - 0.02, 0.02, pane(), cx - w / 2 + (w / leaves) * (i + 0.5), y, z + 0.155));
    };

    g.add(slab('plaster', wallW, top, 0.24, 1.6, x, top / 2, z - 0.02));
    glazed(Math.min(2.8, W * 0.52), 2.2, x * 0.4, 1.12, 3);
    // Timber slats beside the door.
    const slats = wallW * 0.22;
    const sx = x - wallW / 2 + slats / 2 + 0.25;
    g.add(box(slats, H, 0.03, std(0x1c130d, 0.8), sx, H / 2, z + 0.115));
    const timber = surface('cladding', 0.07, H, 1.4, { color: 0xd9c3ae, roughness: 0.55 });
    for (let i = 0, n = Math.floor(slats / 0.11); i < n; i++) g.add(box(0.062, H, 0.05, timber, sx - slats / 2 + (i + 0.5) * (slats / n), H / 2, z + 0.15));
    for (const lx of [x + wallW / 2 - 0.55, x + wallW / 2 - 1.05]) g.add(box(0.07, 0.3, 0.06, glow, lx, 1.75, z + 0.13));

    // Upper floor.
    const upper = 2.7;
    g.add(box(wallW + 0.5, 0.2, 0.7, frame, x, top + 0.1, z + 0.05));
    g.add(slab('plaster', wallW, upper, 0.24, 1.6, x, top + 0.2 + upper / 2, z - 0.02));
    g.add(slab('cladding', wallW * 0.36, upper, 0.1, 2, x + wallW * 0.3, top + 0.2 + upper / 2, z + 0.1, { color: 0xcfb8a4 }));
    glazed(wallW * 0.34, 1.75, x - wallW * 0.21, top + 1.45, 3);
    glazed(0.9, 1.75, x + wallW * 0.3, top + 1.45, 1);
    g.add(box(wallW + 0.6, 0.22, 0.75, frame, x, top + 0.31 + upper, z + 0.05));
    return g;
  };

  /* ---------- interior ---------- */

  /** Misty ridges in a dark frame, drawn in code. */
  const artwork = () => canvasTexture(512, 640, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#d9cdbb');
    sky.addColorStop(1, '#8d8175');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const rnd = random(77);
    ['#8b8076', '#665c54', '#47403a', '#2c2825'].forEach((tone, layer) => {
      g.fillStyle = tone;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (0.45 + layer * 0.13) + Math.sin(x / 90 + layer * 2) * 34 + rnd() * 26);
      g.lineTo(w, h);
      g.fill();
    });
  });

  /* Light and soft shade painted on flat sheets: the look of baked lighting at no render cost. */
  const gradient = (kind) => canvasTexture(128, 128, (g, w, h) => {
    const paint = kind === 'wash' ? g.createLinearGradient(0, 0, 0, h) : g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    paint.addColorStop(0, 'rgba(255,255,255,1)');
    paint.addColorStop(kind === 'wash' ? 0.35 : 0.5, `rgba(255,255,255,${kind === 'wash' ? 0.38 : 0.55})`);
    paint.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = paint;
    g.fillRect(0, 0, w, h);
  });
  const sheet = (w, h, kind, options) => new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: gradient(kind), transparent: true, depthWrite: false, toneMapped: false, ...options }));
  /** Warm light falling on a wall: from a strip downwards (`wash`) or around a lamp (`halo`). */
  const light = (w, h, x, y, z, strength, kind = 'wash') => {
    const mesh = sheet(w, h, kind, { color: 0xffb368, opacity: strength, blending: AdditiveBlending });
    mesh.position.set(x, y, z);
    return mesh;
  };
  /** Contact shadow under a piece of furniture. */
  const shade = (w, d, x, z, strength = 0.6) => {
    const mesh = sheet(w, d, 'halo', { color: 0x000000, opacity: strength });
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.016, z);
    return mesh;
  };

  const carpet = (w, d, x, z) => {
    const map = canvasTexture(256, 192, (g, cw, ch) => {
      g.fillStyle = '#4f463e';
      g.fillRect(0, 0, cw, ch);
      const rnd = random(5);
      for (let i = 0; i < 5200; i++) {
        const tone = 50 + Math.floor(rnd() * 75);
        g.fillStyle = `rgba(${tone + 14},${tone + 4},${tone - 8},.35)`;
        g.fillRect(rnd() * cw, rnd() * ch, 2 + rnd() * 9, 1 + rnd() * 2);
      }
    });
    return floor(w, d, new MeshStandardMaterial({ map, roughness: 1 }), x, z, 0.009);
  };

  /** Walls and ceilings light the room but never shade it: the sun is outside of them. */
  const plain = (mesh) => {
    mesh.castShadow = false;
    return mesh;
  };

  const armchair = (x, z, turn, colour) => {
    const g = new Group();
    const cloth = std(colour, 1);
    g.add(soft(0.74, 0.2, 0.72, cloth, 0, 0.33, 0.02, 0.09));
    const back = soft(0.74, 0.5, 0.2, cloth, 0, 0.62, -0.3, 0.095);
    back.rotation.x = -0.16;
    g.add(back);
    for (const ax of [-0.39, 0.39]) g.add(soft(0.13, 0.3, 0.72, cloth, ax, 0.42, 0, 0.062));
    for (const lx of [-0.34, 0.34]) for (const lz of [-0.28, 0.3]) g.add(cylinder(0.022, 0.014, 0.24, std(0x2a201a, 0.4), lx, 0.12, lz));
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    return g;
  };

  /**
   * A dark, warmly lit lounge behind the glazing: graphite walls, walnut slats with hidden light,
   * glass pendant globes, caramel and graphite furniture. The lit wall behind the glazing keeps the
   * profiles readable against the dark room.
   */
  const interior = (W, H, D, cfg, evening, sofaWidth) => {
    const roomBack = -D - 1.3;
    const bx = W / 2 + 1.35;
    // Floor to ceiling: both ceilings sit on the top profile, so no empty band is left above it.
    const ceiling = H + 0.012;
    const front = H + 0.012;
    const metal = std(0x151517, 0.32, { metalness: 0.85 });
    const brass = std(0xb08b56, 0.28, { metalness: 1 });
    const lit = std(0xffe9cc, 0.5, { emissive: new Color(0xffb76a), emissiveIntensity: evening ? 3.4 : 2.2 });
    const paint = () => std(0x2e2a28, 0.93);
    const stone = () => std(0x423b36, 0.9);
    const power = evening ? 1 : 0.72;
    const wall = (w, h, d, x, y, z, material = paint()) => plain(box(w, h, d, material, x, y, z));
    /** A part of the room shell and the rule that hides it when the camera is on its far side. */
    const part = (visible, ...meshes) => {
      const g = new Group();
      g.add(...meshes);
      environment.add(g);
      shell.push({ object: g, visible });
      return g;
    };
    const walnut = (w, h, tone = 0x8d674c) => surface('cladding', w, h, 1.4, { color: tone, roughness: 0.4 });
    /** Vertical slats over a dark base, centred on x. */
    const slats = (into, width, height, x, z) => {
      into.add(wall(width, height, 0.02, x, height / 2, z, std(0x18100b, 0.8)));
      const wood = walnut(0.06, height);
      for (let i = 0, n = Math.max(1, Math.round(width / 0.09)); i < n; i++) into.add(plain(box(0.052, height, 0.04, wood, x - width / 2 + (i + 0.5) * (width / n), height / 2, z + 0.025)));
    };

    environment.add(floor(2 * bx + 9, 14 - roomBack, surface('parquet', 2 * bx + 9, 14 - roomBack, 2.6, { roughness: 0.42, color: 0x6f573f, envMapIntensity: 0.12 }), 0, (14 + roomBack) / 2, -0.002));
    environment.add(floor(2 * bx, -roomBack - 0.1, new ShadowMaterial({ opacity: 0.18 }), 0, roomBack / 2, 0.001));

    // The wall the glazing stands in. A side with a glazed wall stays open up to the room corner.
    const reach = bx + 4;
    const facade = [];
    for (const side of [-1, 1]) {
      const id = side < 0 ? 'left' : 'right';
      const from = cfg.walls.some((w) => w.id === id) ? bx : W / 2 + 0.012;
      facade.push(wall(reach - from, front, 0.16, side * (from + reach) / 2, front / 2, -0.04, stone()));
      facade.push(wall(reach - from, 0.07, 0.02, side * (from + reach) / 2, 0.035, 0.05, std(0x1d1a17, 0.5)));
    }
    if (!cfg.walls.some((w) => w.id === 'left')) {
      const panel = new Group();
      slats(panel, 0.98, front, -W / 2 - 0.62, 0.05);
      facade.push(panel);
    }
    // A tall black sconce on the right, lighting the wall up and down.
    if (!cfg.walls.some((w) => w.id === 'right')) {
      const x = W / 2 + 0.55;
      facade.push(box(0.07, 0.62, 0.05, metal, x, 1.65, 0.07), box(0.014, 0.52, 0.012, lit, x, 1.65, 0.102), light(0.8, 1.5, x, 1.65, 0.046, 0.5 * power, 'halo'));
    }
    part((c) => c.y < front, ...facade);
    // A side run of glazing ends in a pilaster, not in the open.
    for (const w of cfg.walls) {
      if (w.id !== 'left' && w.id !== 'right') continue;
      environment.add(plain(box(0.14, front, 0.14, stone(), (w.id === 'left' ? -1 : 1) * (W / 2), front / 2, -w.width / 1000 - 0.075)));
    }

    // Near room: timber slat ceiling with downlights and two light lines, side walls and a far wall
    // for the view from behind. The slats are unlit: seen from below, lamps would leave them black.
    const timber = surfaces.cladding.map.clone();
    timber.repeat.set(0.3, 9);
    timber.needsUpdate = true;
    const soffit = new MeshBasicMaterial({ map: timber, color: evening ? 0x8a6446 : 0x9c7b60, toneMapped: false });
    const slatted = [];
    for (let x = -W / 2 - 2.4; x <= W / 2 + 2.4; x += 0.17) slatted.push(plain(box(0.1, 0.02, 13.9, soffit, x, front - 0.006, 7.05)));
    for (let i = -2; i <= 2; i++) slatted.push(plain(cylinder(0.04, 0.04, 0.008, lit, i * W * 0.22, front - 0.018, 0.55)));
    part((c) => c.y < front - 0.05,
      ...slatted,
      wall(2 * reach, 0.08, 14, 0, front + 0.04, 7, new MeshBasicMaterial({ color: 0x25221f, toneMapped: false })),
      plain(box(0.05, 0.015, 3.2, lit, -W / 2 - 0.1, front - 0.022, 2)),
      plain(box(0.05, 0.015, 3.2, lit, W / 2 + 0.1, front - 0.022, 2)));
    for (const side of [-1, 1]) part((c) => c.x * side < reach, wall(0.1, front, 14, side * reach, front / 2, 7));
    part((c) => c.z < 13.5, wall(2 * reach, front, 0.1, 0, front / 2, 14));

    // Far room: a dropped ceiling with a light cove along the back wall.
    part((c) => c.y < ceiling,
      wall(2 * bx, 0.08, -roomBack - 0.12, 0, ceiling + 0.04, (roomBack - 0.12) / 2, new MeshBasicMaterial({ color: 0x2b2724, toneMapped: false })),
      plain(box(2 * bx - 0.3, 0.02, 0.05, lit, 0, ceiling - 0.012, roomBack + 0.2)));
    for (const side of [-1, 1]) {
      const x = side * bx;
      part((c) => c.x * side < bx,
        wall(0.1, ceiling + 3, -roomBack - 0.12, x, (ceiling + 3) / 2, (roomBack - 0.12) / 2),
        box(0.02, 0.07, -roomBack - 0.12, metal, x - side * 0.06, 0.035, (roomBack - 0.12) / 2));
    }

    // Back wall: lit shelving, a walnut feature wall behind the sofa, a tall window with drapes.
    const back = new Group();
    const roomW = 2 * bx;
    const winW = Math.min(roomW * 0.34, 2.4);
    const solid = roomW - winW;
    const winX = bx - winW / 2;
    const winLeft = winX - winW / 2;
    back.add(wall(solid, ceiling, 0.1, -bx + solid / 2, ceiling / 2, roomBack));
    back.add(wall(winW, 3.28, 0.1, winX, ceiling + 1.36, roomBack));
    back.add(wall(solid, 3, 0.1, -bx + solid / 2, ceiling + 1.5, roomBack));
    for (let i = 0; i <= 2; i++) back.add(plain(box(0.055, ceiling - 0.28, 0.07, metal, bx - 0.02 - ((winW - 0.04) * i) / 2, (ceiling - 0.28) / 2, roomBack + 0.02)));
    for (const y of [0.02, ceiling * 0.68, ceiling - 0.3]) back.add(plain(box(winW, 0.05, 0.07, metal, winX, y, roomBack + 0.02)));
    const drape = std(0x6b5747, 1);
    for (const [from, to] of [[winLeft - 0.1, winLeft + 0.36], [bx - 0.42, bx - 0.04]]) {
      for (let x = from; x < to; x += 0.072) {
        const fold = new Mesh(new CylinderGeometry(0.036, 0.052, ceiling - 0.06, 12), drape);
        fold.position.set(x, (ceiling - 0.06) / 2, roomBack + 0.14 + (Math.round((x - from) / 0.072) % 2) * 0.032);
        back.add(fold);
      }
    }
    back.add(plain(box(winW + 0.4, 0.035, 0.035, metal, winX - 0.06, ceiling - 0.05, roomBack + 0.17)));

    const niche = Math.min(1.15, solid * 0.3);
    const nx = Math.max(-bx + 0.12, -W / 2 - 0.2) + niche / 2;
    back.add(plain(box(niche, ceiling - 0.08, 0.05, walnut(niche, ceiling, 0x4a362a), nx, (ceiling - 0.08) / 2, roomBack + 0.07)));
    back.add(box(niche - 0.06, 0.42, 0.34, std(0x232120, 0.35, { metalness: 0.3 }), nx, 0.25, roomBack + 0.27), box(niche - 0.3, 0.012, 0.012, brass, nx, 0.36, roomBack + 0.446));
    [0.42, 0.6, 0.78].forEach((level, i) => {
      const y = ceiling * level;
      back.add(box(niche - 0.14, 0.03, 0.26, metal, nx, y, roomBack + 0.23));
      back.add(box(niche - 0.14, 0.008, 0.02, lit, nx, y - 0.022, roomBack + 0.34));
      back.add(light(niche - 0.1, 0.34, nx, y - 0.19, roomBack + 0.105, 0.55 * power));
      const rnd = random(31 + i);
      for (let k = 0; k < 4; k++) {
        const tall = 0.15 + rnd() * 0.1;
        back.add(box(0.036, tall, 0.17, std([0xcdbba2, 0x2c2a29, 0x9a6a44][k % 3], 0.6), nx - niche * 0.34 + i * niche * 0.14 + k * 0.045, y + 0.016 + tall / 2, roomBack + 0.23));
      }
      back.add(cylinder(0.032 + rnd() * 0.02, 0.05, 0.14 + rnd() * 0.08, std([0x1f1d1c, 0xb59a76, 0x6d4a32][i], 0.28), nx + niche * (0.26 - i * 0.05), y + 0.1, roomBack + 0.23));
    });

    // Sofa group between the shelving and the window.
    const sofaX = Math.min(Math.max(nx + niche / 2 + sofaWidth / 2 + 0.12, -0.35), winLeft);
    const panelLeft = Math.max(nx + niche / 2 + 0.03, sofaX - sofaWidth / 2 - 0.12);
    const panelRight = Math.min(winLeft - 0.14, sofaX + sofaWidth / 2 + 0.12);
    if (panelRight - panelLeft > 0.3) {
      const mid = (panelLeft + panelRight) / 2;
      slats(back, panelRight - panelLeft, ceiling - 0.02, mid, roomBack + 0.06);
      for (const x of [panelLeft - 0.015, panelRight + 0.015]) back.add(plain(box(0.014, ceiling - 0.1, 0.02, lit, x, ceiling / 2, roomBack + 0.085)), light(0.5, ceiling, x, ceiling / 2, roomBack + 0.108, 0.32 * power, 'halo'));
    }
    back.add(light(Math.min(solid - 0.2, 4), 1.1, -bx + solid / 2, ceiling - 0.56, roomBack + 0.11, 0.42 * power));
    const picture = new MeshStandardMaterial({ map: artwork(), roughness: 0.7 });
    back.add(box(0.8, 1, 0.03, brass, sofaX, 1.68, roomBack + 0.125));
    back.add(box(0.76, 0.96, 0.012, picture, sofaX, 1.68, roomBack + 0.146));
    environment.add(back);
    shell.push({ object: back, visible: (c) => c.z > roomBack });

    const z = roomBack + 0.62;
    const chairX = Math.min(sofaX + sofaWidth / 2 + 0.55, bx - 0.65);
    environment.add(carpet(sofaWidth + 1.3, 2.15, sofaX + 0.2, z + 0.72));
    environment.add(shade(sofaWidth + 0.5, 1.3, sofaX, z + 0.05, 0.7), shade(1.25, 1.25, chairX, z + 0.95), shade(1, 1, sofaX + 0.12, z + 0.98, 0.55));
    environment.add(sofa(sofaWidth, sofaX, z, 0x46423f, [0xa8703f, 0xc08a55, 0xd8c7ac]));
    environment.add(prop('coffee_table_round_01', 0.4, sofaX + 0.12, z + 0.98));
    environment.add(prop('potted_plant_04', 0.2, sofaX, z + 0.96, 0, 0.4), books(sofaX + 0.28, 0.4, z + 1.02));
    environment.add(armchair(chairX, z + 0.95, -1.05, 0xa4693b));
    environment.add(prop('potted_plant_01', 1.55, bx - 0.55, roomBack + 0.6, 0.6));
    environment.add(prop('potted_plant_02', 0.6, -bx + 0.45, Math.min(-0.5, roomBack + 1.55), 1.2));

    // A floor lamp at the sofa and a ring chandelier over the table.
    const lampX = sofaX - sofaWidth / 2 - 0.12;
    environment.add(cylinder(0.16, 0.17, 0.035, metal, lampX, 0.018, z), cylinder(0.014, 0.014, 1.55, brass, lampX, 0.79, z));
    const arc = new Mesh(new TorusGeometry(0.34, 0.012, 10, 40, Math.PI), brass);
    arc.position.set(lampX + 0.34, 1.565, z);
    environment.add(arc);
    environment.add(cylinder(0.035, 0.14, 0.11, metal, lampX + 0.68, 1.5, z), plain(cylinder(0.126, 0.126, 0.012, lit, lampX + 0.68, 1.444, z)));

    // Three glass globes at different heights beside the sofa; they stay clear of the picture.
    const globeX = Math.min(sofaX + sofaWidth / 2 + 0.22, winLeft - 0.1);
    const bulb = std(0xfff0d8, 0.3, { emissive: new Color(0xffc37a), emissiveIntensity: evening ? 2.4 : 1.5 });
    const globes = [[-0.2, H - 0.34, 0.095], [0.06, H - 0.62, 0.13], [0.3, H - 0.44, 0.08]];
    for (const [dx, y, radius] of globes) {
      const globe = new Mesh(new SphereGeometry(radius, 24, 18), bulb);
      globe.position.set(globeX + dx, y, z + 0.25);
      environment.add(globe, cylinder(0.003, 0.003, ceiling - y - radius, metal, globeX + dx, (ceiling + y + radius) / 2, z + 0.25), cylinder(0.018, 0.018, 0.04, brass, globeX + dx, y + radius + 0.015, z + 0.25));
    }

    // Foreground greenery in the near room, clear of the opening.
    environment.add(prop('potted_plant_02', 0.75, -W / 2 - 0.6, 0.55, 0.4));
    environment.add(prop('potted_plant_01', 1.5, W / 2 + 0.75, 0.6, 2.2));
    lamps[0].position.set(lampX + 0.68, 1.35, z + 0.15);
    lamps[1].position.set(globeX + 0.06, H - 0.75, z + 0.4);
    lamps[2].position.set(0, front - 0.3, 2.2);
  };

  /* ---------- environment ---------- */

  /** W, H: front opening; D: how far the side walls run back, metres. */
  /* ---------- balcony of an apartment block, high above the city ---------- */

  let dusk;
  const citySky = (evening) => {
    dusk ??= {};
    const key = evening ? 'evening' : 'day';
    if (dusk[key]) return dusk[key];
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 256;
    const c = canvas.getContext('2d');
    const shade = c.createLinearGradient(0, 0, 0, 256);
    const stops = evening ? [[0, '#101a30'], [0.45, '#3b3d60'], [0.66, '#c9775a'], [1, '#2a2830']] : [[0, '#6f9fd6'], [0.45, '#b9d3ec'], [0.66, '#eef1ee'], [1, '#aab3b4']];
    for (const [at, colour] of stops) shade.addColorStop(at, colour);
    c.fillStyle = shade;
    c.fillRect(0, 0, 4, 256);
    dusk[key] = new CanvasTexture(canvas);
    dusk[key].colorSpace = SRGBColorSpace;
    return dusk[key];
  };

  const balcony = (W, H, D, cfg, evening, sofaWidth) => {
    sky.visible = false;
    lawnShadow.visible = false;
    scene.background = citySky(evening);
    const has = (id) => cfg.walls.some((w) => w.id === id && w.type !== 'none');
    /** A part of the building, hidden while the camera is on its far side. */
    const part = (visible, ...meshes) => {
      const g = new Group();
      g.add(...meshes);
      environment.add(g);
      shell.push({ object: g, visible });
    };
    const stone = std(0xe4dbcd, 0.82, { envMapIntensity: 0.25 });
    const dark = std(0x202124, 0.45, { metalness: 0.6 });
    const timber = surface('cladding', W + 1.4, H, 1.4, { color: 0xa9805f, roughness: 0.45 });
    const warm = std(0xfff0d8, 0.6, { emissive: new Color(0xffc27a), emissiveIntensity: evening ? 2.2 : 0.2 });
    const pane = std(0x31475a, 0.06, { metalness: 0.75, emissive: new Color(0xffb46a), emissiveIntensity: evening ? 0.12 : 0 });
    const floorH = H + 0.295;
    const span = W / 2 + 0.16;
    const reach = span + 6.5;
    const back = -D - 0.14;
    const front = 0.2;
    const deep = front - back;
    const middle = (front + back) / 2;
    const clear = std(0xbfd6de, 0.05, { metalness: 0.3, transparent: true, opacity: 0.28, depthWrite: false });
    // Our own floor, the slab under it and the one above, which is the neighbours' balcony.
    environment.add(floor(2 * span, D + 0.3, surface('deck', 2 * span, D + 0.3, 1.8, { roughness: 0.5 }), 0, -D / 2 + 0.05));
    for (const level of [-1, 0, 1, 2]) {
      const y = level * floorH - 0.15;
      environment.add(box(2 * span + 0.2, 0.28, deep + 0.1, stone, 0, y, middle), box(2 * span + 0.2, 0.04, 0.03, dark, 0, y + 0.13, front + 0.055));
      if (level === 0 || level === 1) environment.add(box(2 * span, 0.018, 0.02, warm, 0, y - 0.14, front + 0.02));
      if (level === 0) continue;
      // Glass railings of the balconies above and below, on three sides.
      environment.add(box(2 * span + 0.2, 0.045, 0.05, dark, 0, y + 1.2, front), box(2 * span + 0.1, 1.0, 0.012, clear, 0, y + 0.66, front));
      for (const dir of [-1, 1]) environment.add(box(0.05, 0.045, deep, dark, dir * (span + 0.08), y + 1.2, middle), box(0.012, 1.0, deep, clear, dir * (span + 0.07), y + 0.66, middle), box(0.04, 1.06, 0.04, dark, dir * (span + 0.08), y + 0.67, front));
    }
    for (let i = -1; i <= 1; i++) environment.add(cylinder(0.045, 0.045, 0.012, warm, i * W * 0.3, H + 0.005, -0.45));
    // Side walls of the balcony where that side is not glazed; slim posts in the corners where it is.
    for (const [id, dir] of [['left', -1], ['right', 1]]) {
      const x = dir * (W / 2 + 0.17);
      if (has(id)) {
        for (const z of [0, -D]) environment.add(box(0.13, H + 0.04, 0.13, dark, dir * (W / 2 + 0.085), H / 2, z));
      } else part((c) => c.x * dir < Math.abs(x), box(0.3, H + 0.04, D + 0.2, stone, x, H / 2, -D / 2 - 0.02), box(0.04, 0.5, 0.06, warm, x, H * 0.66, 0.11));
    }
    // The front of the house behind the balconies, down to the street.
    const low = -26;
    const high = 3 * floorH;
    const house = [box(2 * reach, high - low, 0.1, stone, 0, (high + low) / 2, back - 0.2)];
    for (let level = -7; level <= 2; level++) {
      const y = level * floorH;
      house.push(box(2 * reach, 0.1, 0.06, dark, 0, y - 0.15, back - 0.12));
      for (let x = -reach + 0.9; x < reach - 0.6; x += 1.55) {
        if (Math.abs(x) < span + 0.55) continue;
        house.push(box(1.15, H - 0.35, 0.03, pane, x, y + H / 2, back - 0.13), box(0.04, H - 0.35, 0.04, dark, x, y + H / 2, back - 0.11));
      }
      // Doors onto the other balconies.
      if (level !== 0) house.push(box(Math.min(W - 0.6, 2.8), H - 0.35, 0.03, pane, 0, y + H / 2, back - 0.13));
    }
    part((c) => c.z > back, ...house);
    // The flat behind our glazing: timber wall, lit doors, a lounge.
    if (!has('back')) {
      const door = Math.min(W - 0.6, 2.8);
      const meshes = [box(2 * span, H, 0.1, timber, 0, H / 2, back - 0.08),
        box(door, H - 0.3, 0.02, std(0x6d5a48, 0.3, { metalness: 0.3, emissive: new Color(0xffc98a), emissiveIntensity: evening ? 0.6 : 0.16 }), 0, (H - 0.3) / 2, back - 0.02),
        box(door + 0.05, 0.06, 0.06, dark, 0, H - 0.3, back), box(door + 0.2, 0.015, 0.02, warm, 0, H - 0.22, back)];
      for (let i = 0; i <= 3; i++) meshes.push(box(0.05, H - 0.3, 0.06, dark, -door / 2 + (door * i) / 3, (H - 0.3) / 2, back));
      part((c) => c.z > back, ...meshes);
      environment.add(lounge(Math.min(sofaWidth, W * 0.5), -Math.min(W * 0.14, 1), -D + 0.55));
    }
    stone.envMap = silverRoom();
    stone.envMapIntensity = evening ? 0.2 : 0.45;
    environment.add(prop('potted_plant_01', 1.1, W / 2 - 0.35, -D + 0.4, 0.7), prop('potted_plant_02', 0.6, -W / 2 + 0.35, -0.45, 2));
    // The city around: towers far off, their windows lit in the evening.
    const rnd = random(41);
    const towers = (evening ? [0x2b3040, 0x343a4a, 0x3d3a42, 0x262b38] : [0xaebdcb, 0x93a7b9, 0xd8d2c8, 0x7f93a6]).map((colour) => new MeshBasicMaterial({ color: colour }));
    const lights = new MeshBasicMaterial({ color: 0xffd9a0 });
    const ground = -26;
    environment.add(floor(300, 300, new MeshBasicMaterial({ color: evening ? 0x1d2028 : 0x9aa79c }), 0, -D / 2, ground));
    for (let i = 0; i < 170; i++) {
      const angle = rnd() * Math.PI * 2;
      const far = 34 + rnd() * 80;
      const tall = 10 + rnd() * rnd() * 42;
      const wide = 3 + rnd() * 5;
      const x = Math.sin(angle) * far;
      const z = Math.cos(angle) * far - D / 2;
      environment.add(box(wide, tall, wide, towers[i % 4], x, ground + tall / 2, z));
      if (evening) for (let k = 0; k < 6; k++) environment.add(box(0.35, 0.45, wide + 0.05, lights, x + (rnd() - 0.5) * (wide - 0.5), ground + 1 + rnd() * (tall - 2), z));
    }
  };

  const buildEnvironment = (W, H, D, cfg) => {
    dispose(environment);
    environment.clear();
    houseWall = null;
    shell = [];
    const studio = mood === 'studio';
    const evening = mood === 'evening';
    const box4 = cfg.shape === 'box';
    sky.visible = !studio;
    lawnShadow.visible = !studio;
    scene.background = studio ? new Color(0xeef0ee) : null;
    if (studio) {
      environment.add(floor(W + 3, D + 3, std(0xe4e7e5, 0.9), 0, -D / 2, -0.002));
      return;
    }

    const frame = std(0x1d1f22, 0.4, { metalness: 0.65 });
    const glow = std(0xfff2dc, 0.6, { emissive: new Color(0xffc27a), emissiveIntensity: evening ? 3 : 0.2 });
    const sofaWidth = Math.min(2.3, Math.max(1.35, W * 0.46));
    const spread = Math.max(W / 2, 1.6);

    if (cfg.env === 'interior') return interior(W, H, D, cfg, evening, sofaWidth);
    if (cfg.env === 'balcony') return balcony(W, H, D, cfg, evening, sofaWidth);

    // ---------- terrace ----------
    const deckD = D + (box4 ? 2.4 : 1.9);
    const deckW = W + 2.6;
    const deckZ = -D + deckD / 2 - (box4 ? 1.1 : 0.4);
    environment.add(floor(deckW, deckD, surface('deck', deckW, deckD, 1.8, { roughness: 0.55 }), 0, deckZ));
    environment.add(box(deckW, 0.06, deckD, std(0x4f3b2c, 0.85), 0, -0.033, deckZ));

    // Flat roof with a dark fascia, timber ceiling, slim columns.
    // The posts stand right against the side profiles of the glazing.
    const half = W / 2 + 0.075;
    const roofD = D + 0.42;
    environment.add(box(W + 0.72, 0.2, roofD, frame, 0, H + 0.106, -D / 2));
    environment.add(slab('cladding', W + 0.56, 0.012, roofD - 0.16, 1.6, 0, H + 0.008, -D / 2, { color: 0xe6d3c0 }));
    for (const x of [-half, half]) {
      for (const z of [0, -D]) environment.add(box(0.13, H + 0.04, 0.13, frame, x, (H + 0.04) / 2, z));
    }
    // A side run shorter than the terrace gets its own post at its far end.
    for (const w of cfg.walls) {
      const len = w.width / 1000;
      if ((w.id === 'left' || w.id === 'right') && D - len > 0.2) environment.add(box(0.13, H + 0.04, 0.13, frame, (w.id === 'left' ? -1 : 1) * half, (H + 0.04) / 2, -len - 0.06));
    }
    for (let i = -1; i <= 1; i++) environment.add(cylinder(0.045, 0.045, 0.012, glow, i * W * 0.3, H + 0.005, -0.5));

    if (!box4) {
      houseWall = house(W, H, -D - 0.14, evening);
      environment.add(houseWall);
    }
    environment.add(lounge(sofaWidth, -Math.min(W * 0.14, 1), box4 ? -D / 2 - 0.45 : -D + 0.62));

    // Planting around the deck.
    environment.add(prop('potted_plant_01', 1.2, -half - 0.48, 0.25, 0.4), prop('potted_plant_02', 0.6, -half - 0.95, 0.55, 2));
    environment.add(prop('potted_plant_01', 0.95, half + 0.5, 0.2, 2.6));
    const rnd = random(77);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const kind = ['grass_medium_02', 'shrub_01', 'fern_02'][(i + (side > 0 ? 1 : 0)) % 3];
        const height = kind === 'shrub_01' ? 0.75 : kind === 'fern_02' ? 0.4 : 0.34;
        environment.add(prop(kind, height + rnd() * 0.15, side * (spread + 1.75 + rnd() * 0.3), -D + 0.2 + i * ((D + 1.3) / 5), Math.PI / 2 + rnd() * 0.3, -0.06));
      }
    }
  };

  /* ---------- construction ---------- */

  /* Profiles with their real cross-section (sections.js, millimetres). */
  const { run, post } = createProfiles(1000);
  const rect = (from, to, low, high) => [[from, low], [to, low], [to, high], [from, high]];
  const rod = (radius, length, material, x, y, z, axis = 'y') => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 24), material);
    mesh.position.set(x, y, z);
    if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    return mesh;
  };
  const leaf = (width, height, thickness, material, x, y) => {
    const pane = box(width, height, thickness, material, x, y, 0);
    pane.castShadow = false;
    pane.renderOrder = 2;
    return pane;
  };

  /* ---- sliding ---- */

  /** Threshold, head and side frames of a sliding wall. */
  const slidingFrame = (group, section, W, H, tracks, alu, corners) => {
    const lanes = Math.max(3, tracks);
    const half = (lanes * section.pitch) / 2 + 2;
    const centres = Array.from({ length: lanes }, (_, i) => (i - (lanes - 1) / 2) * section.pitch);
    const length = W + 0.02;
    const rails = (y, flipped) => {
      group.add(run(rect(-half, half, 0, section.base), length, alu, 0, y, 0, [], flipped));
      for (const c of centres) group.add(run(stem(section.base, section.track).map(([u, v]) => [u + c, v]), length, alu, 0, y, 0, [], flipped));
      for (const edgeU of [-half, half - 1.6]) group.add(run(rect(edgeU, edgeU + 1.6, 0, Math.min(section.track, section.base + 5)), length, alu, 0, y, 0, [], flipped));
    };
    rails(0, false);
    if (section.top === 'track') rails(H, true);
    else {
      // A closed box over one channel per sash.
      const roof = section.frame - 15;
      group.add(run(rect(-half, half, roof, section.frame), length, alu, 0, H - section.frame / 1000, 0, [rect(-half + 1.6, -0.8, roof + 1.6, section.frame - 1.6), rect(0.8, half - 1.6, roof + 1.6, section.frame - 1.6)]));
      for (let i = 0; i <= lanes; i++) {
        const u = Math.max(-half, Math.min(half - 1.6, (i - lanes / 2) * section.pitch - 0.8));
        group.add(run(rect(u, u + 1.6, 0, roof), length, alu, 0, H - section.frame / 1000, 0));
      }
    }
    // Side profiles: a back web with a fin between every two tracks.
    for (const dir of [-1, 1]) {
      if (corners.has(dir)) continue;
      group.add(box(0.008, H, half / 500, alu, dir * (W / 2 + section.side / 1000 - 0.011), H / 2, 0));
      for (let i = 0; i <= lanes; i++) {
        const z = Math.max(-half + 0.8, Math.min(half - 0.8, (i - lanes / 2) * section.pitch));
        group.add(box(section.side / 1000 - 0.006, H, 0.0016, alu, dir * (W / 2 + section.side / 2000 - 0.01), H / 2, z / 1000));
      }
    }
    return { depth: half / 500, pitch: section.pitch / 1000 };
  };

  /** A sash of a sliding wall, centred on half the opening height. */
  const slidingPanel = (section, width, H, materials) => {
    const { alu, glass, edge, plug } = materials;
    const g = new Group();
    const { rail, topRail } = section;
    const bottom = section.gap / 1000 - H / 2;
    const top = H / 2 - (section.top === 'track' ? section.gap / 1000 : (section.frame - 16) / 1000);
    const from = bottom + (rail.height - rail.pocket) / 1000;
    const to = top - (topRail.height - topRail.pocket) / 1000;
    const thickness = section.glass / 1000;
    g.add(leaf(width - 0.008, to - from, thickness, glass, 0, (from + to) / 2));
    const long = width - (section.stile ? 0.004 : 0.064);
    g.add(run(rail.outline, long, alu, 0, bottom, 0, rail.holes));
    g.add(run(topRail.outline, long, alu, 0, top, 0, topRail.holes, true));
    if (section.stile) return { g, from, to, framed: true };
    // Black end pieces with the rollers close the rails.
    const w = rail.width / 2;
    for (const dir of [-1, 1]) {
      const x = dir * (width / 2 - 0.017);
      g.add(run(rect(-w, w, 4, rail.height - rail.pocket), 0.03, plug, x, bottom, 0));
      g.add(run(rect(-w, w, rail.height - rail.pocket, rail.height), 0.03, alu, x, bottom, 0, [rect(-5.3, 5.3, rail.height - rail.pocket + 0.1, rail.height - 0.1)]));
      g.add(run(rect(-topRail.width / 2, topRail.width / 2, 0, topRail.height - topRail.pocket), 0.03, plug, x, top, 0, [], true));
      const strip = box(0.004, to - from, 0.012, edge, dir * (width / 2 - 0.006), (from + to) / 2, 0);
      strip.castShadow = false;
      g.add(strip);
    }
    return { g, from, to };
  };

  /* ---- hardware on the glass, after the fittings pages of the catalogues ---- */

  /** `face` is half the thickness of what the fitting sits on; y is measured from the sash centre. */
  const addHandle = (parent, cfg, x, y, face, { grip, steel }) => {
    for (const side of [-1, 1]) {
      const z = side * (face + 0.004);
      if (cfg.handle === 'knob') {
        // 1038: a ring ∅32 with a finger hole.
        const ring = new Mesh(new TorusGeometry(0.012, 0.0045, 12, 32), grip);
        ring.position.set(x, y, z);
        parent.add(ring, rod(0.009, 0.003, steel, x, y, side * (face + 0.001), 'z'));
      } else if (cfg.handle === 'knobSolid') {
        parent.add(rod(0.016, 0.01, grip, x, y, z, 'z'), rod(0.011, 0.014, grip, x, y, z, 'z'));
      } else if (cfg.handle === 'knob45' || cfg.handle === 'disc') {
        // 1045: ∅45, aluminium or stainless.
        const material = cfg.handle === 'disc' ? steel : grip;
        const rim = new Mesh(new TorusGeometry(0.0205, 0.002, 10, 40), material);
        rim.position.set(x, y, side * (face + 0.012));
        parent.add(rod(0.0225, 0.012, material, x, y, side * (face + 0.006), 'z'), rim);
      } else if (cfg.handle === 'bar' || cfg.handle === 'bar600') {
        // 5016S 450 mm on holes 300 apart; 5016 600 mm on 400.
        const [length, holes] = cfg.handle === 'bar600' ? [0.6, 0.4] : [0.45, 0.3];
        parent.add(rod(0.0125, length, grip, x, y, side * (face + 0.05)));
        for (const d of [-holes / 2, holes / 2]) parent.add(rod(0.006, 0.05, steel, x, y + d, side * (face + 0.025), 'z'));
      }
    }
  };
  /** Glass lock (two rounded halves meeting at the edge of the leaf), for folding doors. */
  const addGlassLock = (parent, edgeX, dir, y, { steel, grip }) => {
    for (const side of [-1, 1]) {
      const z = side * 0.016;
      parent.add(box(0.035, 0.066, 0.022, steel, edgeX - dir * 0.018, y, z), rod(0.033, 0.022, steel, edgeX - dir * 0.036, y, z, 'z'));
    }
    parent.add(rod(0.011, 0.03, grip, edgeX - dir * 0.036, y, -0.035, 'z'));
  };

  /* ---- locks of the sliding systems, as their catalogues mount them ---- */

  const addLock = (g, o, { alu, steel, plug }) => {
    const { family, lock, side, sw, leading, railBottom, railFace, lockY, H } = o;
    const edgeX = side * (sw / 2);
    const room = -(railFace + 0.001);
    /** A profile on the outer edge of the end sash, carrying a mortise lock (B15173, 27 x 75). */
    const stile = () => {
      g.add(box(0.05, H - 0.1, 0.027, alu, edgeX - side * 0.025, 0, 0));
      return edgeX - side * 0.025;
    };
    if (family === 'slim') {
      if (!leading) return;
      if (lock === 'latch') {
        const x = edgeX - side * 0.08;
        g.add(box(0.018, 0.08, 0.012, steel, x, railBottom + 0.052, room - 0.006), rod(0.005, 0.03, steel, x, railBottom + 0.01, room - 0.006), box(0.026, 0.008, 0.008, plug, x, railBottom + 0.07, room - 0.015));
      } else if (lock === 'key') {
        const x = edgeX - side * 0.12;
        for (const s of [-1, 1]) g.add(box(0.045, 0.045, 0.016, steel, x, railBottom + 0.05, s * (railFace + 0.008)), rod(0.009, 0.01, plug, x, railBottom + 0.05, s * (railFace + 0.02), 'z'));
      }
    }
    if (lock === 'glass' && o.meeting) {
      // 5023N: one rounded half on each of the two sashes that meet, 100 mm below a knob.
      for (const s of [-1, 1]) g.add(box(0.03, 0.07, 0.016, steel, edgeX - side * 0.015, lockY - 0.1, s * 0.013), rod(0.035, 0.016, steel, edgeX - side * 0.03, lockY - 0.1, s * 0.013, 'z'));
      g.add(rod(0.01, 0.02, plug, edgeX - side * 0.036, lockY - 0.1, -0.03, 'z'));
    }
    if (family === 'next') {
      if (lock === 'smart' && (leading || o.meeting)) {
        // B05484: a body on the glass, two holes 40 apart, 31 from the edge.
        const x = edgeX - side * 0.031;
        g.add(box(0.036, 0.074, 0.018, plug, x, lockY, -0.016), box(0.012, 0.074, 0.02, plug, x - side * 0.02, lockY, -0.032));
        for (const d of [-0.02, 0.02]) g.add(rod(0.008, 0.006, steel, x, lockY + d, 0.008, 'z'));
      }
      if (!leading) return;
      if (lock === 'key') {
        const x = stile();
        g.add(box(0.026, 0.066, 0.006, steel, x, lockY, -0.017), rod(0.0085, 0.008, plug, x, lockY, -0.021, 'z'), box(0.004, 0.022, 0.009, steel, x, lockY - 0.012, -0.02));
      } else if (lock === 'espag') {
        const x = stile();
        for (const s of [-1, 1]) g.add(box(0.03, 0.07, 0.01, steel, x, lockY, s * 0.019), box(0.022, 0.022, 0.02, steel, x, lockY, s * 0.033), box(0.022, 0.12, 0.014, steel, x, lockY - 0.05, s * 0.048));
        g.add(rod(0.008, 0.006, plug, x, lockY + 0.19, -0.016, 'z'));
      } else if (lock === 'latch') {
        const x = stile();
        g.add(box(0.022, 0.182, 0.006, plug, x, lockY, -0.017), box(0.01, 0.07, 0.008, steel, x, lockY, -0.021));
      }
    }
    if (family === 'max' && (leading || o.meeting)) {
      // The handle is a flush part of the stile; a keyed lock 5100A / 5100K sits below it.
      const x = edgeX - side * 0.035;
      g.add(box(0.026, 0.19, 0.005, plug, x, lockY, -0.0155));
      if (lock === 'latch') g.add(box(0.012, 0.05, 0.007, steel, x, lockY, -0.019));
      if (lock === 'apecs' || lock === 'kale') g.add(rod(0.012, 0.008, steel, x, lockY - 0.16, -0.017, 'z'), box(0.003, 0.011, 0.009, plug, x, lockY - 0.16, -0.02));
    }
  };

  /* ---- walls ---- */

  const buildWall = (cfg, wall, materials) => {
    const { alu, glass, edge, plug, steel } = materials;
    const overlap = Number(cfg.overlap ?? 13) / 1000;
    const group = new Group();
    const list = [];
    const W = wall.width / 1000;
    const H = (wall.height ?? cfg.height) / 1000;
    if (wall.type === 'none') return { group, list };
    const n = wall.sashes;
    const sw = W / n;

    if (wall.type === 'guillotine') {
      const g4 = guillotineOf(wall.system);
      const deep = g4.depth / 1000;
      const headH = g4.box.height / 1000;
      const inner = rect(-g4.depth / 2 + 4, g4.depth / 2 - 4, 4, g4.box.height - 34);
      group.add(run(g4.box.outline, W + 0.08, alu, 0, H - headH, 0, [inner]));
      group.add(box(W + 0.08, 0.004, deep, alu, 0, 0.002, 0));
      for (const z of [-deep / 2 + 0.002, deep / 2 - 0.002]) group.add(box(W, 0.025, 0.004, alu, 0, 0.0125, z));
      // Side profiles with three channels; the same between two modules.
      const posts = [-W / 2, W / 2, ...Array.from({ length: n - 1 }, (_, i) => -W / 2 + sw * (i + 1))];
      for (const x of posts) {
        group.add(box(0.016, H - headH, deep, alu, x + (x < -W / 2 + 0.01 ? -0.02 : x > W / 2 - 0.01 ? 0.02 : 0), (H - headH) / 2, 0));
        for (let i = 0; i <= 3; i++) {
          const z = ((i - 1.5) * g4.lane) / 1000;
          group.add(box(Math.abs(x) > W / 2 - 0.01 ? 0.04 : 0.056, H - headH, 0.002, alu, x, (H - headH) / 2, z));
        }
      }
      const ph = (H - headH - 0.02) / 3;
      const d = g4.sash;
      const rail = g4.rail / 1000;
      for (let m = 0; m < n; m++) {
        const cx = -W / 2 + sw * (m + 0.5);
        for (let level = 0; level < 3; level++) {
          const g = new Group();
          const width = sw - 0.044;
          const height = ph + 0.03;
          if (g4.unit) {
            // Glazing unit: two panes and the black spacer around them.
            for (const z of [-0.006, 0.006]) {
              const pane = leaf(width - 0.03, height - 0.03, 0.005, glass, 0, 0);
              pane.position.z = z;
              g.add(pane);
            }
            for (const [w, h, x, y] of [[width - 0.06, 0.01, 0, height / 2 - rail], [width - 0.06, 0.01, 0, rail - height / 2], [0.01, height - 2 * rail, width / 2 - rail, 0], [0.01, height - 2 * rail, rail - width / 2, 0]]) g.add(box(w, h, 0.007, plug, x, y, 0));
          } else g.add(leaf(width - 0.03, height - 0.03, 0.008, glass, 0, 0));
          const half = d / 2;
          const channel = [[-half, 0], [half, 0], [half, g4.rail], [half - 3, g4.rail], [half - 3, 8], [-half + 3, 8], [-half + 3, g4.rail], [-half, g4.rail]];
          g.add(run(channel, width, alu, 0, -height / 2, 0));
          g.add(run(channel, width, alu, 0, height / 2, 0, [], true));
          for (const dir of [-1, 1]) g.add(post(channel.map(([u, v]) => [u, v * 0.64]), height - 2 * rail, alu, dir * (width / 2), 0, 0, -dir));
          // Meeting hook between neighbouring sashes.
          if (level < 2) g.add(box(width, 0.035, 0.006, alu, 0, height / 2 - 0.018, -(half / 1000 + 0.003)));
          if (level > 0) g.add(box(width, 0.035, 0.006, alu, 0, -height / 2 + 0.018, half / 1000 + 0.003));
          if (g4.handrail && level === 2) g.add(run([[-58.5, 0], [58.5, 0], [58.5, 16], [40, 25], [15, 28], [-15, 28], [-40, 25], [-58.5, 16]], width + 0.03, alu, 0, height / 2, 0));
          if (g4.handle && level === 0) g.add(box(0.022, 0.13, 0.024, steel, width / 2 - 0.05, 0, -(half / 1000 + 0.018)));
          const base = 0.01 + ph * (level + 0.5);
          g.position.set(cx, base, ((1 - level) * g4.lane) / 1000);
          group.add(g);
          // Down: the upper sashes come to the bottom one. Up: the lower sashes go to the top one.
          list.push({ group: g, type: wall.type, base, lift: wall.lift === 'up' ? (2 - level) * ph : -level * ph });
        }
      }
      return { group, list };
    }

    const sliding = wall.type === 'sliding';
    const folding = wall.type === 'folding';
    const section = sliding ? slidingOf(wall.system) : null;
    const family = folding ? foldingOf(wall.system) : null;
    let depth = 0.06;
    let pitch = 0;
    // Indoors two walls meet glass to glass (catalogue, 90° corner): no side profile and no post
    // there, only one 20 × 20 corner profile. Ends of this wall (-1 left, 1 right) that are such.
    const corners = new Set(cfg.env === 'interior' && (sliding || wall.type === 'fixed')
      ? Object.entries(CORNERS[wall.id] ?? {})
        .filter(([, next]) => cfg.walls.some((w) => w.id === next && (w.type === 'sliding' || w.type === 'fixed')))
        .map(([dir]) => Number(dir))
      : []);
    // Of the two walls at a corner, the front or back one carries the corner profile.
    const owner = wall.id === 'front' || wall.id === 'back';
    // Outer half width of a fixed frame, its sides in metres, and the width of one of its panes.
    const reach = W / 2 + 0.025;
    const frame = Object.fromEntries(Object.entries(frameOf(wall.frame)).map(([side, mm]) => [side, mm / 1000]));
    const ends = [-1, 1].map((dir) => (corners.has(dir)
      ? { out: W / 2, side: 0.004 } : { out: reach, side: dir < 0 ? frame.left : frame.right }));
    const paneWidth = (ends[0].out + ends[1].out - ends[0].side - ends[1].side) / n;
    const leaves = folding ? foldingLeaves({ system: wall.system, width: W * 1000, sashes: n, opening: wall.opening }) : null;

    if (sliding) ({ depth, pitch } = slidingFrame(group, section, W, H, wall.tracks, alu, corners));
    else if (folding) {
      depth = family.depth / 1000;
      group.add(run(family.head.outline, W + 0.04, alu, 0, H - family.head.height / 1000, 0, family.head.holes));
      if (family.floor) group.add(run(family.head.outline, W + 0.04, alu, 0, family.head.height / 1000, 0, family.head.holes, true));
      for (const dir of [-1, 1]) group.add(post(family.jamb, H, alu, dir * (W / 2 + family.side / 1000 - 0.01), H / 2, 0, -dir));
      if (wall.system === 'atrium') {
        // The parking: a branch of the top track, 1300 long and 686 into the room (catalogue B501461/3).
        const tall = family.head.height / 1000;
        for (const dir of new Set(leaves.map((l) => l.stack))) {
          const jamb = -dir * W / 2;
          const reach = Math.min(1.3, W / 2);
          const piece = (length, x, z, turn = 0) => {
            const bar = box(length, tall, 0.05, alu, x, H - tall / 2, z);
            bar.rotation.y = turn;
            group.add(bar);
          };
          piece(reach - 0.4, jamb + dir * (reach - 0.4) / 2, -0.686);
          piece(Math.hypot(0.4, 0.686), jamb + dir * (reach - 0.2), -0.343, -dir * Math.atan2(0.686, 0.4));
          piece(0.05, jamb + dir * 0.03, -0.343, Math.PI / 2);
        }
      }
    } else {
      // Fixed glazing (owner 2026-12-25): a 20 × 20 or 20 × 36 profile on each side, as chosen.
      // Like the side profiles of the other systems, the frame runs up to the posts.
      depth = 0.02;
      const { top, bottom, left, right } = frame;
      const [a, b] = ends;
      const long = a.out + b.out;
      group.add(box(long, bottom, depth, alu, (b.out - a.out) / 2, bottom / 2, 0));
      group.add(box(long, top, depth, alu, (b.out - a.out) / 2, H - top / 2, 0));
      for (const [dir, end, size] of [[-1, a, left], [1, b, right]]) {
        if (!corners.has(dir)) group.add(box(size, H - top - bottom, depth, alu, dir * (end.out - size / 2), bottom + (H - top - bottom) / 2, 0));
        else if (owner) group.add(box(0.02, H, 0.02, alu, dir * W / 2, H / 2, 0));
      }
    }

    if (sliding && cfg.stopper && cfg.stopper !== 'none') {
      // Fixators 1042/1043: a small body on the side profile at the bottom, room side.
      const outer = section.side / 1000 - 0.01;
      for (const dir of [-1, 1]) {
        const x = dir * (corners.has(dir) ? W / 2 - 0.03 : W / 2 + outer / 2);
        group.add(box(0.045, 0.026, 0.024, steel, x, 0.06, -depth / 2 - 0.012), rod(0.01, 0.018, steel, x - dir * 0.008, 0.06, -depth / 2 - 0.032, 'z'));
      }
      // The set is one short and one long: say which side gets which.
      const sides = fixatorSides(wall.opening);
      (cfg.fixatorLabels ?? []).forEach((text, i) => {
        const sprite = labelSprite(text, '#d23b2f', '#fff');
        sprite.scale.set(1, 0.25, 1);
        sprite.position.set((sides[i ? 'long' : 'short'] === 'left' ? -1 : 1) * (W / 2 - 0.24), 0.24, -depth / 2 - 0.05);
        group.add(sprite);
      });
    }

    const perSide = wall.opening === 'center' ? Math.ceil(n / 2) : n;
    for (let i = 0; i < (leaves ? leaves.length : n); i++) {
      const fold = leaves?.[i];
      const lw = fold ? fold.width / 1000 : sw;
      const fromRight = wall.opening === 'right' || (wall.opening === 'center' && i >= perSide);
      const order = fromRight ? n - 1 - i : i;
      const x = fold ? -W / 2 + fold.from / 1000 + lw / 2
        : sliding ? -W / 2 + sw * (i + 0.5) : ends[0].side - ends[0].out + paneWidth * (i + 0.5);
      const side = fold ? fold.dir : fromRight ? -1 : 1;
      const count = wall.opening === 'center' ? (fromRight ? n - perSide : perSide) : n;
      // The leading sash carries the handle: last of a sliding stack, first (door) of a folding one.
      const leading = fold ? fold.leading : sliding ? order === count - 1 : order === 0;
      let g;
      let face = 0.005;
      let z = 0;
      let railFace = 0.012;
      let railBottom = 0.02 - H / 2;

      if (sliding) {
        const real = slidingPanel(section, sw + overlap, H, materials);
        g = real.g;
        face = section.glass / 2000;
        railFace = section.rail.width / 2000;
        railBottom = section.gap / 1000 - H / 2;
        const edgeAt = (sw + overlap) / 2;
        const tall = real.to - real.from;
        const middle = (real.from + real.to) / 2;
        if (real.framed) {
          // MAX SLIM: stiles on both sides of every sash, the wide ones at the ends of the opening.
          for (const dir of [-1, 1]) {
            const meets = dir < 0 ? i > 0 : i < n - 1;
            const wide = (meets ? section.stile.meet : section.stile.end) / 1000;
            g.add(box(wide, tall + 0.05, section.rail.width / 1000, alu, dir * (edgeAt - wide / 2), middle, 0));
          }
        } else {
          for (const [meets, dir] of [[i > 0, -1], [i < n - 1, 1]]) {
            if (!meets) continue;
            // NEXT: seal profile 20 x 8.5 (B15162); SLIM/SMART/TRACK: side seal 4462, 14.5 x 15.
            const [w, d] = section.joint === 'alu' ? [0.02, 0.0085] : [0.015, 0.0145];
            g.add(box(w, tall, d, alu, dir * (edgeAt - w / 2), middle, 0));
          }
        }
        z = (order - (wall.tracks - 1) / 2) * pitch;
      } else if (folding) {
        g = new Group();
        const { sash } = family;
        const bottom = family.gap / 1000 - H / 2;
        const top = H / 2 - family.top / 1000;
        const from = bottom + (sash.height - sash.pocket) / 1000;
        const to = top - (sash.height - sash.pocket) / 1000;
        if (family.stile) {
          // A glazing unit: two panes with the dark spacer round them, in a frame on all four sides.
          const pane = Number(cfg.unit ?? 4);
          for (const z of [-1, 1]) {
            const one = leaf(lw - 0.006, to - from, pane / 1000, glass, 0, (from + to) / 2);
            one.position.z = z * (family.glass - pane) / 2000;
            g.add(one);
          }
        } else g.add(leaf(lw - 0.004, to - from, family.glass / 1000, glass, 0, (from + to) / 2));
        g.add(run(sash.outline, lw - 0.012, alu, 0, bottom, 0, sash.holes));
        g.add(run(sash.outline, lw - 0.012, alu, 0, top, 0, sash.holes, true));
        const half = sash.width / 2;
        for (const dir of family.stile ? [-1, 1] : []) {
          // Side profiles; the wider one under the handle on the free edge of the door.
          const wide = (leading && dir === side ? family.stile.handle : family.stile.width) / 1000;
          g.add(box(wide, top - bottom, family.stile.depth / 1000, alu, dir * (lw / 2 - 0.003 - wide / 2), (top + bottom) / 2, 0));
        }
        for (const dir of family.stile ? [] : [-1, 1]) {
          const cx = dir * (lw / 2 - 0.0035);
          for (const [y, flip] of [[bottom, false], [top, true]]) g.add(run(rect(-half, half, 0, sash.height), 0.006, plug, cx, y, 0, [], flip));
          const strip = box(0.003, to - from, 0.012, edge, dir * (lw / 2 - 0.002), (from + to) / 2, 0);
          strip.castShadow = false;
          g.add(strip);
        }
        face = family.glass / 2000;
        railFace = sash.width / 2000;
        railBottom = bottom;
      } else {
        g = new Group();
        // The panes sit in the frame, with only their polished edges between them: no overlap.
        const tall = H - frame.top - frame.bottom + 0.008;
        const middle = (frame.bottom - frame.top) / 2;
        g.add(leaf(paneWidth - 0.004, tall, 0.01, glass, 0, middle));
        for (const [meets, dir] of [[i > 0, -1], [i < n - 1, 1]]) {
          if (!meets) continue;
          const strip = box(0.002, tall, 0.012, edge, dir * (paneWidth / 2 - 0.002), middle, 0);
          strip.castShadow = false;
          g.add(strip);
        }
      }

      const handleY = Math.min(1.1, H * 0.55) - H / 2;
      // A sliding wall is pushed either way: handles on both end sashes and where two halves meet.
      const grips = new Set();
      if (folding && leading && !isTiara(wall.system)) grips.add(side);
      if (sliding && !section.stile) {
        if (i === 0) grips.add(-1);
        if (i === n - 1) grips.add(1);
        if (leading && wall.opening === 'center') grips.add(side);
      }
      for (const dir of grips) addHandle(g, cfg, dir * (lw / 2 - 0.1), handleY, face, materials);
      // On a sliding wall the corner profile is glued to the end sash and leaves with it.
      if (sliding && owner) {
        for (const dir of corners) {
          if (i === (dir < 0 ? 0 : n - 1)) g.add(box(0.02, H - 0.05, 0.02, alu, dir * (lw / 2 - 0.006), 0, 0));
        }
      }
      // MOMENTUM: hinges between the linked sashes, on the face that closes as they fold.
      if (folding && wall.system === 'momentum' && fold.role !== 'door' && fold.k < fold.count - (wall.opening === 'center' ? 1 : 2)) {
        const face2 = (fold.k % 2 ? -1 : 1) * (family.sash.width / 2000 + 0.006);
        for (const y of [-H / 2 + 0.1, H / 2 - 0.16]) g.add(rod(0.011, 0.07, steel, fold.stack * lw / 2, y, face2, 'y'), box(0.05, 0.06, 0.006, steel, fold.stack * lw / 2, y, face2));
      }
      // One glass lock where two leaves meet.
      // TIARA doors lock into the frame, not to the neighbouring glass.
      if (folding && leading && wall.system === 'tiara-max') {
        // Kit B05351/B05355: a knob through the glass near the free edge; a cable through it draws
        // the plastic locks in the top and bottom profiles.
        const x = side * (lw / 2 - 0.09);
        const low = -H / 2 + family.gap / 1000 + 0.027;
        const high = H / 2 - family.top / 1000 - 0.027;
        g.add(rod(0.022, 0.036, materials.grip, x, handleY, -(face + 0.018), 'z'), rod(0.024, 0.006, steel, x, handleY, -(face + 0.003), 'z'), rod(0.016, 0.006, steel, x, handleY, face + 0.003, 'z'));
        for (const y of [low, high]) {
          g.add(box(0.07, 0.046, 0.038, plug, side * (lw / 2 - 0.045), y, 0), rod(0.0014, Math.abs(y - handleY), steel, x, (y + handleY) / 2, -(face + 0.002)));
        }
      }
      if (folding && leading && wall.system === 'tiara-twin') {
        // Kit B05325-1: a lever handle-lock in the side profile of the door, rod bolts top and bottom.
        const x = side * (lw / 2 - 0.003 - family.stile.handle / 2000);
        const z = -(family.stile.depth / 2000);
        g.add(box(0.034, 0.24, 0.01, plug, x, handleY, z - 0.005), rod(0.013, 0.028, materials.grip, x, handleY + 0.03, z - 0.022, 'z'), box(0.024, 0.14, 0.014, materials.grip, x, handleY - 0.035, z - 0.04));
        for (const y of [-H / 2 + family.gap / 1000 - 0.012, H / 2 - family.top / 1000 + 0.012]) g.add(rod(0.006, 0.03, steel, x, y, 0));
      }
      if (folding && leading && !isTiara(wall.system) && !(wall.opening === 'center' && fold.stack < 0)) addGlassLock(g, side * (lw / 2), side, handleY - (cfg.handle === 'bar' || cfg.handle === 'bar600' ? 0 : 0.1), materials);
      if (folding && !leading && fold.role !== 'door') {
        // Sash fixator B8501438 on the bottom profile, its pin going down.
        const lx = side * (lw / 2 - 0.09);
        g.add(box(0.035, 0.07, 0.012, plug, lx, railBottom + 0.05, -(railFace + 0.006)), rod(0.008, 0.012, steel, lx, railBottom + 0.065, -(railFace + 0.016), 'z'), rod(0.006, 0.03, steel, lx, railBottom + 0.004, -(railFace + 0.008)));
      }
      if (sliding) addLock(g, { family: lockFamily(wall.system), lock: lockOf(wall, cfg.lock), section, sw, side, leading, meeting: wall.opening === 'center' && order === count - 1, lockY: handleY, railBottom, railFace, H }, materials);

      g.position.set(x, H / 2, z);
      group.add(g);
      list.push({ group: g, type: wall.type, x, z, order, index: i, side, sw: lw, count, W, fold, momentum: wall.system === 'momentum', center: wall.opening === 'center', park: wall.park });
    }
    return { group, list };
  };

  let silver;
  const silverRoom = () => {
    if (silver) return silver;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    const shade = c.createLinearGradient(0, 0, 0, 128);
    for (const [at, value] of [[0, 250], [0.42, 205], [0.55, 150], [1, 120]]) shade.addColorStop(at, `rgb(${value},${value},${value})`);
    c.fillStyle = shade;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = 'rgb(255,255,255)';
    for (const x of [30, 120, 205]) c.fillRect(x, 22, 16, 64);
    silver = new CanvasTexture(canvas);
    silver.colorSpace = SRGBColorSpace;
    silver.mapping = EquirectangularReflectionMapping;
    return silver;
  };

  const buildConstruction = (cfg) => {
    dispose(construction);
    construction.clear();
    sashes = [];

    const colour = PROFILE_COLORS[cfg.color] ?? PROFILE_COLORS['7016'];
    const tint = GLASS[cfg.glass] ?? GLASS.clear;
    const materials = {
      alu: std(colour.hex, colour.roughness, { metalness: colour.metalness > 0.8 ? colour.metalness : colour.metalness * 0.45, envMapIntensity: 0.32 }),
      glass: new MeshPhysicalMaterial({
        color: tint.color, roughness: Math.max(0.08, tint.roughness), metalness: 0, transparent: true, opacity: tint.opacity,
        envMapIntensity: 0.7, depthWrite: false
      }),
      edge: std(0x9fc4bb, 0.6, { transparent: true, opacity: 0.35 }),
      plug: std(0x1a1b1c, 0.75),
      steel: std(0xc9ccce, 0.22, { metalness: 1 }),
      // The handle takes the profile colour.
      grip: std(colour.hex, Math.max(0.2, colour.roughness - 0.15), { metalness: Math.max(0.4, colour.metalness) })
    };
    // Silver anodizing mirrors its surroundings, and the garden around turned it green: it gets a
    // neutral grey surrounding of its own.
    if (cfg.color === 'anodized') {
      for (const material of [materials.alu, materials.grip]) {
        material.envMap = silverRoom();
        material.envMapIntensity = mood === 'evening' ? 0.55 : 1;
        material.metalness = 0.85;
        material.roughness = 0.36;
      }
    }
    const { W, D } = size(cfg);
    // Each wall is built facing +z and then turned so that +z points out of the room. Side walls
    // start at the front corner, each as long as its own opening.
    const half = (id) => (cfg.walls.find((w) => w.id === id)?.width ?? D * 1000) / 2000;
    const place = { front: [0, 0, 0], left: [-W / 2, -half('left'), -Math.PI / 2], right: [W / 2, -half('right'), Math.PI / 2], back: [0, -D, Math.PI] };
    for (const wall of cfg.walls) {
      const built = buildWall(cfg, wall, materials);
      const [x, z, turn] = place[wall.id];
      built.group.position.set(x, 0, z);
      built.group.rotation.y = turn;
      built.group.userData.wall = wall.id;
      // A lower opening is closed above by a header up to the roof line of the tallest one.
      const short = (cfg.height - (wall.height ?? cfg.height)) / 1000;
      if (short > 0.001 && wall.type !== 'none') built.group.add(box(wall.width / 1000 + 0.04, short, 0.09, std(0x24262a, 0.55, { metalness: 0.4 }), 0, (cfg.height / 1000) - short / 2, 0));
      construction.add(built.group);
      sashes.push(...built.list);
    }
    applyOpening();
  };

  /** Footprint of the project in metres. */
  const size = (cfg) => {
    const wall = (id) => cfg.walls.find((w) => w.id === id);
    const sides = [wall('left'), wall('right')].filter(Boolean).map((w) => w.width);
    return { W: wall('front').width / 1000, H: cfg.height / 1000, D: sides.length ? Math.max(...sides) / 1000 : 3 };
  };

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));

  function applyOpening() {
    // Folding and guillotine walls have one way to open: either slider drives them.
    const amount = Math.max(openAmount.left, openAmount.right);
    for (const s of sashes) {
      // From the centre each half of a folding wall answers to its own slider too.
      const own = s.type === 'folding' && s.center ? openAmount[s.fold.stack > 0 ? 'left' : 'right'] : amount;
      if (s.type === 'guillotine') {
        s.group.position.y = s.base + s.lift * ease(amount);
      } else if (s.type === 'sliding') {
        // From the centre each half answers to its own side; otherwise the whole stack goes
        // to the side asked for, the sash at that end staying in front.
        // A wall with a corner opens only away from it, whichever way the slider went.
        const toLeft = s.park ? s.park === 'left' : s.center ? s.side > 0 : openAmount.left >= openAmount.right;
        const open = s.park ? amount : openAmount[toLeft ? 'left' : 'right'];
        const rank = s.center ? s.order : toLeft ? s.index : s.count - 1 - s.index;
        const parked = (toLeft ? 1 : -1) * (-s.W / 2 + s.sw / 2 + rank * 0.025);
        s.group.position.x = s.x + (parked - s.x) * ease(open);
      } else if (s.type === 'folding') {
        const { k, count, stack, role } = s.fold;
        const jamb = -stack * s.W / 2;
        if (role === 'door') {
          // The swing door turns on its own jamb, before anything else moves.
          const p = ease(clamp01(s.momentum ? own * 4 : own * count));
          const turn = (Math.PI / 2) * p;
          const hinge = -s.side * s.W / 2 + s.side * 0.03;
          const arm = s.sw / 2 - 0.03;
          s.group.position.x = hinge + s.side * arm * Math.cos(turn);
          s.group.position.z = -arm * Math.sin(turn);
          s.group.rotation.y = s.side * turn;
        } else if (s.momentum) {
          // Concertina: every sash keeps its middle on the track, the half sash pivots at the jamb.
          const p = ease(s.center ? own : clamp01((own - 0.25) / 0.75));
          const full = role === 'half' ? s.sw * 2 : s.sw;
          const turn = Math.acos(Math.min(1, 0.075 / full)) * p;
          s.group.position.x = jamb + stack * (0.035 * p + Math.cos(turn) * (role === 'half' ? full / 4 : k * full));
          s.group.position.z = role === 'half' ? -(full / 4) * Math.sin(turn) : 0;
          s.group.rotation.y = stack * turn * (k % 2 ? -1 : 1);
        } else {
          // One after another: run along the track to the parking, then turn across it.
          const p = clamp01(own * count - k);
          const slide = ease(clamp01(p / 0.6));
          const q = ease(clamp01((p - 0.6) / 0.4));
          const park = jamb + stack * (0.12 + k * 0.075);
          s.group.position.x = s.x + (park + stack * (s.sw / 2) - s.x) * slide - stack * (s.sw / 2) * q;
          s.group.position.z = -0.343 * q;
          s.group.rotation.y = stack * (Math.PI / 2) * q;
        }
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
    const front = cfg.walls.find((w) => w.id === 'front');
    label(`${front?.height ?? cfg.height} мм`, right + 0.12, H / 2, 0);
    for (const wall of cfg.walls) {
      if (wall.id !== 'left' && wall.id !== 'right') continue;
      const x = (wall.id === 'left' ? -1 : 1) * (W / 2 + 0.3);
      const length = wall.width / 1000;
      segment([x, 0.05, -length], [x, 0.05, 0]);
      label(wall.height && wall.height !== front?.height ? `${wall.width} × ${wall.height} мм` : `${wall.width} мм`, x, 0.25, -length / 2);
    }
  };

  /* ---------- camera ---------- */

  const viewPosition = (name) => {
    const { W, H, D } = size(state);
    // The close-up looks at the leading edge of a parked stack: sash rails on one side, bare tracks
    // on the other.
    const frontWall = state.walls.find((w) => w.id === 'front');
    const away = frontWall?.opening === 'right' ? -1 : 1;
    const edgeX = away * (-W / 2 + W / Math.max(1, frontWall?.sashes || 1));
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
      angle: state.env === 'balcony'
        ? at(state.shape === 'right' ? 0.42 : -0.42, sides ? 0.24 : 0.1, reach * 1.16)
        : at(sides ? (state.shape === 'right' ? 0.34 : -0.34) : -0.16, sides ? 0.3 : 0.08, reach * (inside ? 1 : 1.04)),
      outside: at(0, 0.04, reach * 1.1),
      inside: at(Math.PI, 0.04, reach * 1.1),
      side: at(-1.15, 0.2, reach * 1.1),
      top: at(0.001, 1.3, reach * 1.25),
      detail: new Vector3(edgeX + away * 0.42, 0.42, 0.42)
    };
    const t = name === 'detail' ? new Vector3(edgeX, 0.05, 0) : target;
    return { position: views[name] ?? views.angle, target: t };
  };

  /** `keep`: leave the camera alone when this view is already on, so a turned model stays turned. */
  const setView = (name, animate = true, keep = false) => {
    if (!state || (keep && name === view)) return;
    view = name;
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
    if (m.sky !== null) sky.material.color.set(m.sky);
    scene.environmentIntensity = m.env;
    sun.color.set(m.sun);
    sun.intensity = m.sunPower;
    fill.color.set(mood === 'evening' ? 0x8c9ad0 : 0xdfeaff);
    fill.intensity = m.fill;
    hemi.intensity = m.hemi;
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
    // The tapped half of a wall says which way it opens (seen from outside, as the sliders).
    const photo = photoOf();
    if (photo) {
      for (const id of [...drawn].reverse()) {
        const wall = state.walls.find((w) => w.id === id);
        const toScreen = construction.children.find((g) => g.userData.wall === id)?.userData.toScreen;
        if (!toScreen || !['sliding', 'folding', 'guillotine'].includes(wall?.type)) continue;
        // Where the line of sight crosses the plane of this wall, in the wall's own metres.
        const inverse = toScreen.clone().invert();
        const from = new Vector3(pointer.x, pointer.y, -1).applyMatrix4(inverse);
        const to = new Vector3(pointer.x, pointer.y, 1).applyMatrix4(inverse);
        const k = from.z / (from.z - to.z);
        const x = from.x + (to.x - from.x) * k;
        const y = from.y + (to.y - from.y) * k;
        // A far wall is seen from inside, so its own left is on the right of the screen.
        if (Math.abs(x) <= wall.width / 2000 && y >= 0 && y <= state.height / 1000) return onSashTap?.((photo[id].far ? -x : x) < 0 ? 'left' : 'right');
      }
      return;
    }
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(sashes.map((s) => s.group), true)[0];
    if (!hit) return;
    let group = hit.object;
    while (group.parent && !group.userData.wall) group = group.parent;
    onSashTap?.(group.worldToLocal(hit.point.clone()).x < 0 ? 'left' : 'right');
  });

  let currentMood = '';
  let envKey = '';
  let frameKey = '';

  const api = {
    update(cfg) {
      const first = !state;
      state = cfg;
      mood = MOODS[cfg.mood] ? cfg.mood : 'day';
      showDimensions = cfg.dimensions !== false;
      if (currentMood !== mood) applyMood();
      currentMood = mood;
      const { W, H, D } = size(cfg);
      const key = [mood, cfg.env, cfg.shape, W, H, D, ...cfg.walls.map((w) => `${w.id}${w.width}`)].join(':');
      if (envKey !== key) buildEnvironment(W, H, D, cfg);
      envKey = key;
      lamp.position.set(0, H - 0.2, -D * 0.7);
      const indoors = cfg.env === 'interior' && mood !== 'studio';
      lamp.intensity = indoors ? Math.max(MOODS[mood].lamp * 0.5, 1.5) : MOODS[mood].lamp;
      // A room is darker than the open air: less sky light, a lower exposure.
      scene.environmentIntensity = MOODS[mood].env * (indoors ? 0.55 : 1);
      renderer.toneMappingExposure = MOODS[mood].exposure * (indoors ? 0.96 : 1);
      lamps.forEach((light, i) => { light.intensity = indoors ? (mood === 'evening' ? [8, 10, 9] : [5, 7, 5])[i] : 0; });
      buildConstruction(cfg);
      buildDimensions(cfg);
      if (first) resize();
      // New sizes are framed again in the view the visitor is in.
      const frame = [cfg.env, cfg.shape, W, H, D].join(':');
      if (frame !== frameKey) setView(view, false);
      frameKey = frame;
      invalidate();
    },
    /** 0 = closed, 1 = fully open. `animate` false follows a slider directly. */
    setOpen(amount, animate = true) {
      for (const side of ['left', 'right']) openTarget[side] = Math.min(1, Math.max(0, amount[side]));
      if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        Object.assign(openAmount, openTarget);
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
      const before = view;
      const ratio = renderer.getPixelRatio();
      stopRefining();
      hideStill();
      renderer.setPixelRatio(1);
      // A photo view is taken in the shape it has on the screen: the client gets the picture they
      // saw, and no other photograph has to load first.
      const [wide, high] = view === 'angle' && photoOf() && size.x && size.y
        ? [1200, Math.round((1200 * size.y) / size.x)] : [1600, 1000];
      renderer.setSize(wide, high, false);
      camera.aspect = wide / high;
      camera.updateProjectionMatrix();
      setView(view, false);
      cull();
      draw();
      const data = renderer.domElement.toDataURL('image/jpeg', 0.9);
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      camera.aspect = size.x / size.y;
      camera.updateProjectionMatrix();
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      view = before;
      invalidate();
      return data;
    },
    setVisible(value) {
      visible = value;
      invalidate();
    }
  };

  // Plants and the table arrive after the first picture; the surroundings are then rebuilt.
  modelsReady.then(() => {
    envKey = '';
    if (state) api.update(state);
  });
  return api;
}
