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
  }
};

/** Upright terrace pictures, one for each footprint of the glazing (owner 2026-12-25). Walls that
 * stand behind the furniture (left and back of the free-standing box) are not drawn. */
const TERRACE = {
  box: {
    file: 'scene-terrace-box.webp',
    // The furniture and the near post: in front of the far walls, behind the near ones.
    mid: 'scene-terrace-box-mid.webp',
    size: [941, 1671],
    front: { quad: [[75, 760], [601, 648], [601, 1163], [75, 1068]], depth: [1160, 913] },
    right: { quad: [[662, 648], [878, 763], [878, 1053], [662, 1160]], depth: [-708, 927] },
    // Far walls, seen from inside the room: corners as on the screen, depth towards the outside.
    left: { quad: [[75, 760], [424, 810], [424, 1018], [75, 1068]], depth: [-708, 927], far: true },
    back: { quad: [[424, 810], [878, 763], [878, 1053], [424, 1018]], depth: [1160, 913], far: true }
  },
  left: {
    file: 'scene-terrace-left-2.webp',
    size: [941, 1672],
    front: { quad: [[672, 658], [893, 766], [893, 979], [672, 1072]], depth: [-1288, 859] },
    left: { quad: [[71, 716], [631, 657], [631, 1075], [71, 1012]], depth: [1127, 880] }
  },
  right: {
    file: 'scene-terrace-right-2.webp',
    size: [941, 1671],
    front: { quad: [[52, 947], [453, 724], [453, 1374], [52, 1177]], depth: [1695, 970] },
    right: { quad: [[529, 742], [898, 814], [898, 1246], [529, 1374]], depth: [-168, 1069] }
  },
  straight: {
    file: 'scene-terrace-straight.webp',
    size: [941, 1672],
    front: { quad: [[80, 617], [872, 617], [872, 1081], [80, 1081]], depth: [476, 900] }
  },
  u: {
    file: 'scene-terrace-straight.webp',
    size: [941, 1672],
    front: { quad: [[80, 617], [872, 617], [872, 1081], [80, 1081]], depth: [452, 966] },
    left: { quad: [[205, 729], [80, 617], [80, 1081], [205, 1044]], depth: [2400, 849] },
    right: { quad: [[872, 617], [737, 729], [737, 1044], [872, 1081]], depth: [-1500, 849] }
  }
};

/** The same for the interior (owner 2026-12-25): the partition follows the outline in the ceiling. */
const ROOM = {
  straight: {
    file: 'scene-interior-straight.webp',
    over: 'scene-interior-straight-front.webp',
    size: [1086, 1448],
    front: { quad: [[205, 615], [965, 581], [965, 1002], [205, 968]], depth: [600, 790] }
  },
  left: {
    file: 'scene-interior-box.webp',
    size: [1086, 1448],
    front: { quad: [[239, 609], [985, 542], [985, 1020], [239, 958]], depth: [1190, 790] },
    left: { quad: [[457, 676], [239, 609], [239, 958], [457, 919]], depth: [3000, 790] }
  },
  right: {
    file: 'scene-interior-right.webp',
    over: 'scene-interior-right-front.webp',
    size: [1086, 1448],
    front: { quad: [[112, 621], [732, 562], [732, 1022], [112, 962]], depth: [1129, 790] },
    right: { quad: [[732, 562], [922, 671], [922, 911], [732, 1022]], depth: [-1668, 790] }
  },
  u: {
    file: 'scene-interior-box.webp',
    size: [1086, 1448],
    front: { quad: [[239, 609], [794, 559], [794, 1004], [239, 958]], depth: [1190, 790] },
    left: { quad: [[457, 676], [239, 609], [239, 958], [457, 919]], depth: [3000, 790] },
    right: { quad: [[794, 559], [950, 650], [950, 920], [794, 1004]], depth: [-1772, 790] }
  }
};

/** The picture of a project. The wide terrace picture stays for a straight wall on a wide screen. */
export function photoFor(env, shape, aspect) {
  if (env === 'interior') return ROOM[shape] ?? ROOM.straight;
  if (env !== 'terrace') return undefined;
  return shape === 'straight' && aspect >= 1 ? PHOTOS.terrace : TERRACE[shape] ?? PHOTOS.terrace;
}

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
export function photoMatrix({ quad, depth, far: farSide }, [wx, wy, ww, wh], W, H) {
  const h = homography(quad);
  // Normalise so that w = 1 in the middle of the wall; about 10 m to the camera.
  const middle = h[6] * 0.5 + h[7] * 0.5 + h[8];
  const [a, b, c, d, e, f, g, i, j] = h.map((n) => n / middle);
  // On a far wall the outside lies away from the camera, on a near one towards it.
  const k = farSide ? -0.1 : 0.1;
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
