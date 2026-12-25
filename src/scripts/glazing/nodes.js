/**
 * Close-up views of the joints of a sliding system, assembled or taken apart. Simplified models
 * drawn here to explain the construction: they are not manufacturing profiles. Units: 1 = 100 mm.
 */
import {
  ACESFilmicToneMapping, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight,
  ExtrudeGeometry, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PMREMGenerator, Scene, Shape, Sprite, SpriteMaterial, SRGBColorSpace,
  TorusGeometry, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const NODES = ['corner', 'track', 'joint', 'handle', 'stopper', 'stopperLong'];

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
  /** A profile: cross-section points [z, y] extruded along x. */
  const profile = (points, length, mat = alu) => {
    const shape = new Shape();
    points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    const geometry = new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    geometry.translate(0, 0, -length / 2);
    geometry.rotateY(Math.PI / 2);
    return new Mesh(geometry, mat);
  };
  /** U-channel of the given width and height, open upwards (down = false) or downwards. */
  const channel = (width, height, wall, down = false) => {
    const w = width / 2;
    const s = down ? -1 : 1;
    return [[-w, 0], [w, 0], [w, s * height], [w - wall, s * height], [w - wall, s * wall], [-w + wall, s * wall], [-w + wall, s * height], [-w, s * height]];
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
  const builders = {
    corner(o) {
      const rails = o.rails;
      const depth = rails * 0.32 + 0.2;
      const grooves = Array.from({ length: rails }, (_, i) => (i - (rails - 1) / 2) * 0.32);
      const head = [box(2.4, 0.12, depth, alu, 0.1, 1.5, 0), box(2.4, 0.42, 0.05, alu, 0.1, 1.23, depth / 2), box(2.4, 0.42, 0.05, alu, 0.1, 1.23, -depth / 2)];
      for (const z of grooves) for (const dz of [-0.11, 0.11]) head.push(box(2.4, 0.26, 0.035, alu, 0.1, 1.32, z + dz));
      const z = grooves[0];
      const sash = [profile(channel(0.18, 0.34, 0.035, true), 1.5).translateY(1.2).translateX(0.12), box(1.44, 1.5, 0.1, glass, 0.12, 0.18, z)];
      sash[0].position.z = z;
      const jamb = [box(0.3, 2.3, depth, alu, -1.25, 0.41, 0)];
      const parts = [
        { key: 'head', items: head, away: [0, 0.75, 0], at: [1.2, 1.8, 0] },
        { key: 'jamb', items: jamb, away: [-0.85, 0, 0], at: [-1.3, -0.4, depth / 2] },
        { key: 'sash', items: sash, away: [0.35, -0.6, 0.9], at: [0.3, 0.2, z] },
        { key: 'screws', items: [-0.4, 0.4].flatMap((s) => [rod(0.045, 0.34, steel, -1.25, 1.5, s, 'x'), rod(0.085, 0.05, steel, -1.43, 1.5, s, 'x')]), away: [-1.5, 0.35, 0], at: [-1.6, 1.75, 0] }
      ];
      if (o.jamb === 'felt') parts.push({ key: 'felt', items: [box(0.06, 2.1, 0.16, felt, -1.07, 0.3, z)], away: [-0.3, -0.1, 0.55], at: [-1.05, 0.9, z + 0.15] });
      return { parts, view: [3.4, -1.3, 4.6], target: [-0.2, 0.55, 0] };
    },
    track(o) {
      const rails = o.rails;
      const grooves = Array.from({ length: rails }, (_, i) => (i - (rails - 1) / 2) * 0.32);
      const depth = rails * 0.32 + 0.2;
      const sill = [box(2.4, 0.09, depth, alu, 0, -0.9, 0)];
      for (const z of grooves) sill.push(box(2.4, 0.16, 0.04, alu, 0, -0.78, z), rod(0.032, 2.4, steel, 0, -0.69, z, 'x'));
      const z = grooves[grooves.length - 1];
      const rollers = [box(0.6, 0.12, 0.09, nylon, -0.4, -0.39, z)];
      for (const x of [-0.58, -0.22]) rollers.push(rod(0.13, 0.085, steel, x, -0.53, z, 'z'), rod(0.035, 0.14, rubber, x, -0.53, z, 'z'));
      const shoe = profile(channel(0.2, 0.55, 0.04), 1.8);
      shoe.position.set(0, -0.44, z);
      return {
        parts: [
          { key: 'sill', items: sill, away: [0, -0.35, 0], at: [1.35, -0.75, depth / 2] },
          { key: 'rollers', items: rollers, away: [-0.1, 0.25, 0.85], at: [-0.75, -0.45, z] },
          { key: 'shoe', items: [shoe], away: [0, 0.75, 0.35], at: [0.95, -0.15, z + 0.15] },
          { key: 'glass', items: [box(1.76, 1.3, 0.1, glass, 0, 0.55, z)], away: [0, 1.55, 0.35], at: [0.2, 0.7, z + 0.1] }
        ],
        view: [3.8, 1.9, 4.6],
        target: [0, -0.1, 0.2]
      };
    },
    joint(o) {
      const overlap = Number(o.overlap) / 50;
      const a = [box(1.5, 1.9, 0.1, glass, -0.75 + overlap / 2, 0, -0.16)];
      const b = [box(1.5, 1.9, 0.1, glass, 0.75 - overlap / 2, 0, 0.16)];
      const stile = (x, z) => {
        const mesh = box(0.26, 2, 0.17, alu, x, 0, z);
        return [mesh, box(0.27, 0.06, 0.18, rubber, x, 1.02, z)];
      };
      const brush = (x, z) => box(0.08, 1.9, 0.11, felt, x, 0, z);
      const parts = [
        { key: 'glassA', items: a, away: [-0.55, 0, -0.45], at: [-1.25, 0.6, -0.1] },
        { key: 'glassB', items: b, away: [0.55, 0, 0.45], at: [1.25, 0.6, 0.25] },
        { key: 'stile', items: stile(overlap / 2, -0.16), away: [-0.15, 0.35, -0.45], at: [overlap / 2, 1.3, -0.16] },
        { key: 'brush', items: [brush(0, 0)], away: [0, -0.45, 0], at: [0.05, -1.2, 0] }
      ];
      if (o.seal === 'two') parts.push({ key: 'stile2', items: stile(-overlap / 2, 0.16), away: [0.15, 0.35, 0.45], at: [-overlap / 2, 1.3, 0.16] });
      return { parts, view: [1.6, 3.2, 4.6], target: [0, 0.1, 0] };
    },
    handle(o) {
      const pane = [box(2, 2.4, 0.1, glass, 0, 0, 0)];
      const isBar = o.handle === 'bar' || o.handle === 'bar600';
      const face = (side) => {
        if (o.handle === 'none') return [];
        if (isBar) {
          const length = o.handle === 'bar600' ? 2.2 : 1.55;
          return [rod(0.075, length, alu, 0, 0, side * 0.34), ...[-0.36, 0.36].map((y) => rod(0.05, 0.28, alu, 0, y * length, side * 0.19, 'z'))];
        }
        // Flat buttons: aluminium in the profile colour, or a larger stainless disc.
        if (o.handle === 'knobSolid') return [rod(0.32, 0.12, alu, 0, 0, side * 0.12, 'z'), rod(0.25, 0.06, alu, 0, 0, side * 0.2, 'z')];
        if (o.handle === 'disc') {
          const rim = new Mesh(new TorusGeometry(0.4, 0.03, 12, 48), steel);
          rim.position.z = side * 0.17;
          return [rod(0.45, 0.12, steel, 0, 0, side * 0.11, 'z'), rim];
        }
        const radius = o.handle === 'knob45' ? 0.45 : 0.32;
        const ring = new Mesh(new TorusGeometry(radius * 0.72, radius * 0.24, 20, 48), alu);
        ring.position.z = side * 0.17;
        return [ring, rod(radius * 0.6, 0.07, alu, 0, 0, side * 0.1, 'z')];
      };
      const parts = [{ key: 'glass', items: pane, away: [0, 0, 0], at: [0.75, 0.95, 0] }];
      if (o.handle !== 'none') {
        parts.push(
          { key: 'front', items: face(1), away: [0, 0, 1], at: [-0.55, 0.45, 0.2] },
          { key: 'back', items: face(-1), away: [0, 0, -1], at: [0.55, -0.45, -0.2] },
          // A bar handle goes through the glass at its two posts, a button at its centre.
          { key: 'washers', items: (isBar ? [-0.36, 0.36].map((y) => y * (o.handle === 'bar600' ? 2.2 : 1.55)) : [0]).flatMap((y) => [...[-0.075, 0.075].map((z) => rod(isBar ? 0.09 : 0.13, 0.03, nylon, 0, y, z, 'z')), rod(0.035, 0.34, steel, 0, y, 0, 'z')]), away: [0.75, 0, 0], at: [0.05, -0.2, 0.1] }
        );
      }
      if (o.lock !== 'none') {
        const y = o.handle === 'bar' ? -1.05 : o.handle === 'bar600' ? -1.3 : -0.75;
        const body = [rod(0.19, 0.3, steel, 0, y, 0.14, 'z'), box(0.34, 0.13, 0.08, alu, 0.22, y, -0.1)];
        if (o.lock === 'key') body.push(rod(0.055, 0.34, steel, 0, y, 0.48, 'z'), box(0.22, 0.14, 0.03, steel, 0, y, 0.7));
        parts.push({ key: o.lock === 'key' ? 'lockKey' : 'lockLatch', items: body, away: [0, -0.45, 0.55], at: [-0.4, y, 0.3] });
      }
      const arrows = o.handle === 'none' ? [] : [{ at: [0, 0.02, 0.62], to: [0, 0, -1] }, { at: [0, 0.02, -0.62], to: [0, 0, 1] }];
      return { parts, arrows, view: [3.3, 1.1, 4.2], target: [0, -0.15, 0] };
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
    },
    // Fixator (PanoramGlass assembly scheme, step 19): a body screwed to the side profile at the
    // bottom, room side; its pin passes through the profile into the end of the sash's bottom rail.
    stopper(o) {
      const rails = o.rails;
      const depth = rails * 0.32 + 0.2;
      const front = depth / 2;
      const grooves = Array.from({ length: rails }, (_, i) => (i - (rails - 1) / 2) * 0.32);
      const long = o.pin === 'long';
      // Short pin: the sash on the nearest track; long pin: the sash on the farthest one.
      const z = long ? grooves[0] : grooves[rails - 1];
      const x = -1.08;
      const y = -0.7;
      const jamb = [box(0.06, 1.5, depth, alu, -1.55, -0.2, 0), box(0.62, 1.5, 0.045, alu, -1.24, -0.2, front), box(0.62, 1.5, 0.045, alu, -1.24, -0.2, -front)];
      for (let i = 0; i <= rails; i++) jamb.push(box(0.62, 0.16, 0.035, alu, -1.24, 0.63, -front + (depth * i) / rails));
      jamb.push(box(0.62, 0.05, depth, alu, -1.24, 0.54, 0));
      const sill = [box(2.9, 0.07, depth, alu, -0.1, -0.98, 0)];
      for (const g of grooves) sill.push(box(2.9, 0.09, 0.04, alu, -0.1, -0.9, g), rod(0.025, 2.9, steel, -0.1, -0.84, g, 'x'));
      const shoe = profile(channel(0.2, 0.55, 0.04), 2.1);
      shoe.position.set(-0.07, -0.86, z);
      const cap = box(0.16, 0.55, 0.22, nylon, -1.14, -0.585, z);
      const holes = [-0.7, -0.5].map((h) => {
        const ring = new Mesh(new TorusGeometry(0.055, 0.016, 10, 24), rubber);
        ring.position.set(x, h, z + 0.115);
        return ring;
      });
      const sash = [shoe, cap, ...holes, box(2.0, 1.5, 0.1, glass, -0.07, 0.42, z)];
      const reach = front + 0.11 - z;
      const body = [
        box(0.46, 0.27, 0.17, steel, -1.2, y, front + 0.11),
        rod(0.1, 0.16, steel, x, y, front + 0.27, 'z'),
        rod(0.078, 0.02, rubber, x, y, front + 0.36, 'z'),
        rod(0.045, reach, steel, x, y, front + 0.11 - reach / 2, 'z')
      ];
      const screws = [-0.065, 0.065].flatMap((d) => [rod(0.02, 0.34, rubber, -1.34, y + d, front + 0.08, 'z'), rod(0.045, 0.03, rubber, -1.34, y + d, front + 0.22, 'z')]);
      const out = long ? 1.15 : 0.75;
      return {
        parts: [
          { key: 'jamb', items: jamb, away: [0, 0, 0], at: [-1.3, 0.85, front] },
          { key: 'sill', items: sill, away: [0, -0.25, 0], at: [1.2, -0.95, front] },
          { key: 'sash', items: sash, away: [0.45, 0, 0], at: [0.3, 0.55, z + 0.1] },
          { key: long ? 'pinLong' : 'pinShort', items: body, away: [0, 0, out], at: [-0.75, -0.42, front + 0.3] },
          { key: 'selfTap', items: screws, away: [0, 0, out + 0.4], at: [-1.62, -0.45, front + 0.25] }
        ],
        arrows: [
          { at: [x, y + 0.01, front + 0.2 + out * 0.3], to: [0, 0, -1] },
          { at: [-1.34, y, front + 0.2 + out + 0.14], to: [0, 0, -1] }
        ],
        view: [3.9, 2.4, 5.4],
        target: [-0.6, -0.4, 0.8]
      };
    }
  };

  // The two ends of the opening: the same mounting with a short and with a long pin.
  const mounting = builders.stopper;
  builders.stopper = (o) => mounting({ ...o, pin: 'short' });
  builders.stopperLong = (o) => mounting({ ...o, pin: 'long' });

  const red = material(0xd23b2f, 0.45);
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
    root.add(...pointers);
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
