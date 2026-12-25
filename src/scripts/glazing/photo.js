/**
 * Photographic scenes: the configured walls are projected into the opening of a still picture.
 * Corners are in picture pixels, in the order top left, top right, bottom right, bottom left.
 * `depth` is the vanishing point of the lines running from the wall into the room.
 */
import { Matrix4 } from 'three';

export const PHOTOS = {
  terrace: {
    file: 'scene-terrace.webp',
    size: [1671, 941],
    front: { quad: [[255, 264], [1122, 166], [1122, 783], [255, 702]], depth: [1840, 539] },
    right: { quad: [[1177, 170], [1509, 355], [1509, 662], [1177, 785]], depth: [-1867, 504] }
  },
  interior: {
    file: 'scene-interior.webp',
    // What stands in the room before the glazing, drawn over it.
    over: 'scene-interior-front.webp',
    size: [1671, 941],
    front: { quad: [[350, 118], [1505, 40], [1505, 742], [350, 708]], depth: [900, 430] }
  }
};

/** The part of the picture shown at this aspect ratio: as much as fits, always with the walls in it. */
export function photoWindow(photo, aspect, walls) {
  const [iw, ih] = photo.size;
  const points = walls.flatMap((id) => photo[id].quad);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(Math.min(iw, ih * aspect), (x1 - x0) * 1.04, (y1 - y0) * 1.04 * aspect);
  const h = w / aspect;
  const place = (size, side, middle) => (side >= size ? (size - side) / 2 : Math.min(size - side, Math.max(0, middle - side / 2)));
  return [place(iw, w, (x0 + x1) / 2), place(ih, h, (y0 + y1) / 2), w, h];
}

/* Homography from the unit square (u to the right, v up) to the quad. */
function homography(quad) {
  const unit = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const rows = [];
  unit.forEach(([u, v], i) => {
    const [x, y] = quad[i];
    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  });
  for (let c = 0; c < 8; c++) {
    let pivot = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[pivot][c])) pivot = r;
    [rows[c], rows[pivot]] = [rows[pivot], rows[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = rows[r][c] / rows[c][c];
      for (let j = c; j < 9; j++) rows[r][j] -= k * rows[c][j];
    }
  }
  return [...rows.map((row, i) => row[8] / row[i]), 1];
}

/**
 * Projection for a wall W × H metres, in its own coordinates (x from the middle, y from the floor,
 * z towards the viewer outside). The wall fills the quad whatever its proportions are.
 */
export function photoMatrix({ quad, depth }, [wx, wy, ww, wh], W, H) {
  const h = homography(quad);
  // Normalise so that w = 1 in the middle of the wall; about 10 m to the camera.
  const middle = h[6] * 0.5 + h[7] * 0.5 + h[8];
  const [a, b, c, d, e, f, g, i, j] = h.map((n) => n / middle);
  const k = 0.1;
  // Columns: x, y, z, constant of the homogeneous picture point (X, Y, w).
  const X = [a / W, b / H, -k * depth[0], c + a * 0.5];
  const Y = [d / W, e / H, -k * depth[1], f + d * 0.5];
  const w = [g / W, i / H, -k, j + g * 0.5];
  const near = 0.2;
  const far = 6;
  const clipX = X.map((n, q) => (2 * (n - wx * w[q])) / ww - w[q]);
  const clipY = Y.map((n, q) => w[q] - (2 * (n - wy * w[q])) / wh);
  const clipZ = w.map((n, q) => (n * (far + near)) / (far - near) - (q === 3 ? (2 * far * near) / (far - near) : 0));
  return new Matrix4().set(...clipX, ...clipY, ...clipZ, ...w);
}
