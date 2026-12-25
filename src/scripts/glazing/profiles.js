import { ExtrudeGeometry, Mesh, Shape } from 'three';

/** Extrudes catalogue sections (millimetres). `unit` is how many millimetres make one world unit. */
export const createProfiles = (unit) => {
  const path = (list, target) => {
    list.forEach(([u, v], i) => target[i ? 'lineTo' : 'moveTo'](u / unit, v / unit));
    return target;
  };
  const extrude = (points, holes, length, material) => {
    const shape = path(points, new Shape());
    shape.holes = holes.map((hole) => path(hole, new Shape()));
    const geometry = new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    geometry.translate(0, 0, -length / 2);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const turned = (list, flip) => (flip ? list.map(([u, v]) => [u, -v]) : list);
  return {
    /** A section laid along x, standing on y; flip = hanging downwards from y. */
    run(points, length, material, x, y, z, holes = [], flip = false) {
      const mesh = extrude(turned(points, flip), holes.map((h) => turned(h, flip)), length, material);
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(x, y, z);
      return mesh;
    },
    /** A section standing upright, centred on y; its second axis points along +x (dir 1) or -x. */
    post(points, length, material, x, y, z, dir = 1, holes = []) {
      // [across, up] -> the plan view [x, -z]
      const plan = (list) => list.map(([u, v]) => [v * dir, u]);
      const mesh = extrude(plan(points), holes.map(plan), length, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      return mesh;
    }
  };
};
