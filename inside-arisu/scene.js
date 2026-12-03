/* Inside the Mind: the 3D card room behind the page.

   Everything in this file is drawn with code: no image files and no libraries.
   Each frame it renders a small, low-resolution picture of a dim room (a joker
   dealer behind a card table, one hanging lamp, red lasers coming in from the
   night sky), dithers it like an old video game, and stretches it to fill the
   window.

   You shouldn't need to edit this file. To switch the room off and use a plain
   dark table instead, set dealerRoom: false in the edit box at the top of index.html. */

(function () {
  'use strict';

  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const site = (typeof SITE !== 'undefined' && SITE) ? SITE : {};
  const ctx = canvas.getContext ? canvas.getContext('2d', { alpha: false }) : null;
  if (site.dealerRoom === false || !ctx) {
    canvas.hidden = true;
    return;
  }
  document.documentElement.classList.add('has-room');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- 1. Small maths helpers ---------- */

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;

  function smooth(e0, e1, x) {
    let t = (x - e0) / (e1 - e0);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  }

  function hash(x, y) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function bezier(p0, p1, p2, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
      out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2]]);
    }
    return out;
  }

  /* ---------- 2. Building shapes out of triangles ---------- */

  // materials
  const FELT = 1, WOOD = 2, BRICK = 3, FLOOR = 4, CEIL = 5, METAL = 6, SHADE_IN = 7, BULB = 8,
    SUIT = 9, MASK = 10, HAT_RED = 11, HAT_DARK = 12, BELL = 13, RUFF = 14, GLOVE = 15,
    CARD = 16, DARK = 18, ALARM = 19, FINGER = 20;

  function Mesh() { this.v = []; this.t = []; this.m = []; }

  Mesh.prototype.vert = function (x, y, z, u, v) {
    this.v.push(x, y, z, u || 0, v || 0);
    return this.v.length / 5 - 1;
  };

  Mesh.prototype.tri = function (a, b, c, mat) {
    this.t.push(a, b, c);
    this.m.push(mat);
  };

  Mesh.prototype.quad = function (a, b, c, d, mat, uv) {
    const q = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    const i0 = this.vert(a[0], a[1], a[2], q[0][0], q[0][1]);
    const i1 = this.vert(b[0], b[1], b[2], q[1][0], q[1][1]);
    const i2 = this.vert(c[0], c[1], c[2], q[2][0], q[2][1]);
    const i3 = this.vert(d[0], d[1], d[2], q[3][0], q[3][1]);
    this.tri(i0, i1, i2, mat);
    this.tri(i0, i2, i3, mat);
  };

  // an axis-aligned box; texture coordinates are in metres along each face
  Mesh.prototype.box = function (x0, y0, z0, x1, y1, z1, mat) {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    const fxy = [[0, 0], [sx, 0], [sx, sy], [0, sy]], fzy = [[0, 0], [sz, 0], [sz, sy], [0, sy]], fxz = [[0, 0], [sx, 0], [sx, sz], [0, sz]];
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], mat, fxy);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], mat, fxy);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], mat, fzy);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], mat, fzy);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], mat, fxz);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], mat, fxz);
  };

  // a squashed sphere; uvf(lx, ly, lz) can choose texture coordinates
  Mesh.prototype.ellipsoid = function (cx, cy, cz, rx, ry, rz, nu, nv, mat, uvf) {
    const base = this.v.length / 5;
    for (let j = 0; j <= nv; j++) {
      const th = Math.PI * j / nv, ly = Math.cos(th), sr = Math.sin(th);
      for (let i = 0; i <= nu; i++) {
        const ph = 2 * Math.PI * i / nu, lx = Math.sin(ph) * sr, lz = -Math.cos(ph) * sr;
        const uv = uvf ? uvf(lx, ly, lz) : [i / nu, j / nv];
        this.vert(cx + lx * rx, cy + ly * ry, cz + lz * rz, uv[0], uv[1]);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (j > 0) this.tri(a, b, d, mat);
        if (j < nv - 1) this.tri(a, d, c, mat);
      }
    }
  };

  // A head carved ring by ring, from the crown down to the chin, so it can have hard edges
  // (cheekbones, a V-shaped jaw, a pointed chin) instead of being a smooth egg.
  // Each ring: [v, y, wide, deep, fwd, ridge]
  //   v     where the ring sits on the face painting (1 = top, -1 = chin), as on a sphere
  //   y     height (in units of ry), wide / deep = ring size (units of rx / rz)
  //   fwd   moves the whole ring toward the viewer, ridge pushes only the middle of the
  //         front forward (a sharp crease down the face). The face looks toward -z.
  Mesh.prototype.carve = function (cx, cy, cz, rx, ry, rz, rings, nu, mat, uvf) {
    const base = this.v.length / 5, nv = rings.length - 1;
    rings.forEach(([v, y, wide, deep, fwd, ridge]) => {
      const sv = Math.sqrt(Math.max(0, 1 - v * v));
      for (let i = 0; i <= nu; i++) {
        const ph = 2 * Math.PI * i / nu, sx = Math.sin(ph), sz = -Math.cos(ph);
        let z = sz * deep * rz - (fwd || 0) * rz;
        if (sz < 0 && ridge) z -= ridge * rz * Math.pow(-sz, 8);
        const uv = uvf ? uvf(sx * sv, v, sz * sv) : [i / nu, v];
        this.vert(cx + sx * wide * rx, cy + y * ry, cz + z, uv[0], uv[1]);
      }
    });
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (j > 0) this.tri(a, b, d, mat);
        if (j < nv - 1) this.tri(a, d, c, mat);
      }
    }
  };

  // a tube along a path; each radius is a number or [across, deep]
  Mesh.prototype.tube = function (path, radii, sides, mat, ref, caps) {
    const n = path.length, base = this.v.length / 5, R = ref || [0, 0, 1];
    for (let i = 0; i < n; i++) {
      const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      let l = Math.hypot(tx, ty, tz) || 1;
      tx /= l; ty /= l; tz /= l;
      let nx = R[1] * tz - R[2] * ty, ny = R[2] * tx - R[0] * tz, nz = R[0] * ty - R[1] * tx;
      l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const r = radii[i], ra = Array.isArray(r) ? r[0] : r, rb = Array.isArray(r) ? r[1] : r;
      for (let k = 0; k <= sides; k++) {
        const ang = 2 * Math.PI * k / sides, c = Math.cos(ang) * ra, s = Math.sin(ang) * rb;
        this.vert(p[0] + nx * c + bx * s, p[1] + ny * c + by * s, p[2] + nz * c + bz * s, k / sides, i / (n - 1));
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const a = base + i * (sides + 1) + k, b = a + 1, c = a + sides + 1, d = c + 1;
        this.tri(a, b, d, mat);
        this.tri(a, d, c, mat);
      }
    }
    if (caps) {
      [0, n - 1].forEach((i) => {
        const p = path[i], centre = this.vert(p[0], p[1], p[2], 0.5, i / (n - 1));
        for (let k = 0; k < sides; k++) {
          const a = base + i * (sides + 1) + k;
          this.tri(centre, a, a + 1, mat);
        }
      });
    }
  };

  // a jester's collar: a ring of pleats sticking out from the neck
  Mesh.prototype.ruff = function (cx, cy, cz, rIn, rOut, pleats, mat) {
    const base = this.v.length / 5, N = pleats * 2;
    for (let i = 0; i <= N; i++) {
      const a = 2 * Math.PI * i / N, s = Math.sin(a), c = -Math.cos(a);
      const out = i % 2 ? rOut : rOut * 0.8, lift = i % 2 ? 0.02 : -0.025;
      this.vert(cx + s * rIn, cy + 0.01, cz + c * rIn, i / N, 0);
      this.vert(cx + s * out, cy + lift, cz + c * out * 0.85, i / N, 1);
    }
    for (let i = 0; i < N; i++) {
      const a = base + i * 2;
      this.tri(a, a + 2, a + 3, mat);
      this.tri(a, a + 3, a + 1, mat);
    }
  };

  const objects = [];
  let triCount = 0;

  function bake(mesh, cast) {
    const o = {
      local: new Float32Array(mesh.v),
      tris: new Uint16Array(mesh.t),
      world: new Float32Array(mesh.v.length / 5 * 3),
      m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
      cast: !!cast,
      dirty: true,
      tbase: triCount,
      mats: mesh.m
    };
    triCount += mesh.m.length;
    objects.push(o);
    return o;
  }

  // turn an object (yaw, pitch, roll) around a pivot point, then move it
  function pose(o, px, py, pz, yaw, pitch, roll, tx, ty, tz) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    const r00 = cy * cz + sy * sx * sz, r01 = -cy * sz + sy * sx * cz, r02 = sy * cx;
    const r10 = cx * sz, r11 = cx * cz, r12 = -sx;
    const r20 = -sy * cz + cy * sx * sz, r21 = sy * sz + cy * sx * cz, r22 = cy * cx;
    const m = o.m;
    m[0] = r00; m[1] = r01; m[2] = r02; m[3] = px + tx - (r00 * px + r01 * py + r02 * pz);
    m[4] = r10; m[5] = r11; m[6] = r12; m[7] = py + ty - (r10 * px + r11 * py + r12 * pz);
    m[8] = r20; m[9] = r21; m[10] = r22; m[11] = pz + tz - (r20 * px + r21 * py + r22 * pz);
    o.dirty = true;
  }

  /* ---------- 3. The room ---------- */

  const TABLE_Y = 0.78;
  const DZ = 0.92;                         // how far back the dealer sits
  const LAMP_Z = 0.12;
  const HEAD = [0, 1.49, DZ - 0.31];       // centre of the joker's face (he leans in over the table)
  const NECK = [0, 1.34, DZ - 0.25];
  const ANCHOR = [0, 2.9, LAMP_Z];         // where the lamp hangs from
  const BULB_AT = [0, 2.11, LAMP_Z];

  // walls, floor, ceiling, crates
  const room = new Mesh();
  room.quad([-2.6, 0, -2.6], [2.6, 0, -2.6], [2.6, 0, 2.4], [-2.6, 0, 2.4], FLOOR, [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.4], [-2.6, 2.4]]);
  room.quad([-2.6, 2.9, -2.6], [2.6, 2.9, -2.6], [2.6, 2.9, 2.4], [-2.6, 2.9, 2.4], CEIL);
  room.quad([-2.6, 0, 2.4], [2.6, 0, 2.4], [2.6, 2.9, 2.4], [-2.6, 2.9, 2.4], BRICK, [[0, 0], [5.2, 0], [5.2, 2.9], [0, 2.9]]);
  room.quad([-2.6, 0, -2.6], [-2.6, 0, 2.4], [-2.6, 2.9, 2.4], [-2.6, 2.9, -2.6], BRICK, [[0, 0], [5, 0], [5, 2.9], [0, 2.9]]);
  room.quad([2.6, 0, -2.6], [2.6, 0, 2.4], [2.6, 2.9, 2.4], [2.6, 2.9, -2.6], BRICK, [[0, 0], [5, 0], [5, 2.9], [0, 2.9]]);
  room.box(1.86, 1.98, 2.31, 2.04, 2.08, 2.4, ALARM);
  [-0.7, 0.9, 1.95].forEach((z) => room.box(-2.6, 2.76, z - 0.09, 2.6, 2.9, z + 0.09, WOOD));
  room.box(1.5, 0, 1.55, 2.35, 0.72, 2.35, WOOD);
  room.box(1.72, 0.72, 1.8, 2.3, 1.18, 2.32, WOOD);
  room.box(-2.4, 0, 1.7, -1.8, 0.52, 2.3, WOOD);
  bake(room, false);

  // the card table: felt, padded rim, a few cards
  const table = new Mesh();
  table.quad([-0.85, TABLE_Y, -0.55], [0.85, TABLE_Y, -0.55], [0.85, TABLE_Y, 0.55], [-0.85, TABLE_Y, 0.55], FELT,
    [[-0.85, -0.55], [0.85, -0.55], [0.85, 0.55], [-0.85, 0.55]]);
  table.box(-0.93, 0.74, -0.63, 0.93, 0.835, -0.55, WOOD);
  table.box(-0.93, 0.74, 0.55, 0.93, 0.835, 0.63, WOOD);
  table.box(-0.93, 0.74, -0.55, -0.85, 0.835, 0.55, WOOD);
  table.box(0.85, 0.74, -0.55, 0.93, 0.835, 0.55, WOOD);
  table.box(-0.9, 0.56, -0.6, 0.9, 0.74, 0.6, WOOD);
  [[-0.82, -0.52], [0.76, -0.52], [-0.82, 0.46], [0.76, 0.46]].forEach(([x, z]) => table.box(x, 0, z, x + 0.06, 0.56, z + 0.06, WOOD));
  [[-0.44, 0.33, 0.4], [-0.27, 0.4, -0.3], [0.34, 0.36, 0.25], [0.12, 0.46, 0.08], [-0.6, 0.14, 1.1], [0.62, -0.05, -0.7]].forEach(([x, z, a]) => {
    const w = 0.038, h = 0.053, c = Math.cos(a), s = Math.sin(a), y = TABLE_Y + 0.002;
    const p = (dx, dz) => [x + dx * c - dz * s, y, z + dx * s + dz * c];
    table.quad(p(-w, -h), p(w, -h), p(w, h), p(-w, h), CARD);
  });
  table.box(0.5, TABLE_Y, 0.12, 0.58, TABLE_Y + 0.03, 0.23, CARD);
  bake(table, true);

  // the dealer: hunched over the table, long arms, claw-tipped fingers
  const body = new Mesh();
  body.tube([[0, 0.5, DZ], [0, 0.85, DZ - 0.02], [0, 1.1, DZ - 0.1], [0, 1.24, DZ - 0.16], [0, 1.3, DZ - 0.19]],
    [[0.19, 0.13], [0.22, 0.14], [0.27, 0.16], [0.25, 0.15], [0.1, 0.08]], 10, SUIT, [0, 0, 1], true);
  body.tube([[0, 1.27, DZ - 0.18], [0, 1.37, DZ - 0.27]], [0.055, 0.05], 8, DARK, [0, 0, 1], false);
  body.ruff(0, 1.32, DZ - 0.23, 0.05, 0.26, 13, RUFF);

  const fingersMoving = [];
  [-1, 1].forEach((s) => {
    body.ellipsoid(s * 0.25, 1.21, DZ - 0.13, 0.1, 0.08, 0.09, 8, 6, SUIT);
    body.tube([[s * 0.28, 1.2, DZ - 0.13], [s * 0.43, 0.97, DZ - 0.3], [s * 0.38, 0.87, DZ - 0.46], [s * 0.3, 0.83, DZ - 0.58]],
      [0.068, 0.06, 0.053, 0.045], 8, SUIT, [1, 0, 0], false);
    body.tube([[s * 0.3, 0.834, DZ - 0.56], [s * 0.3, 0.828, DZ - 0.625]], [0.06, 0.058], 10, RUFF, [1, 0, 0], false);
    body.ellipsoid(s * 0.3, 0.806, DZ - 0.68, 0.055, 0.022, 0.068, 8, 6, GLOVE);
    body.tube([[s * 0.252, 0.81, DZ - 0.66], [s * 0.225, 0.8, DZ - 0.72], [s * 0.212, 0.788, DZ - 0.77]], [0.014, 0.011, 0.003], 5, FINGER, [1, 0, 0], false);
    [-0.04, -0.013, 0.013, 0.04].forEach((off) => {
      const x = s * 0.3 + off, sp = off * 0.6;
      const finger = s < 0 ? new Mesh() : body;
      finger.tube([[x, 0.81, DZ - 0.735], [x + sp * 0.5, 0.82, DZ - 0.8], [x + sp, 0.808, DZ - 0.86], [x + sp * 1.3, 0.792, DZ - 0.905], [x + sp * 1.4, 0.783, DZ - 0.935]],
        [0.0115, 0.01, 0.0085, 0.006, 0.002], 5, FINGER, [1, 0, 0], false);
      if (s < 0) fingersMoving.push({ obj: bake(finger, true), x, z: DZ - 0.735 });
    });
  });
  bake(body, true);

  // the head: a cracked white mask under a drooping three-pointed jester's hat
  const headMesh = new Mesh();
  const hy = HEAD[1], hz = HEAD[2];
  // a gaunt, sharp face: high cheekbones that stick out past the hat, hollow cheeks,
  // a V-shaped jaw and a long pointed chin that juts forward over the collar
  headMesh.carve(HEAD[0], hy, hz, 0.125, 0.175, 0.135, [
    //  v      y      wide  deep  fwd    ridge
    [1.00,  1.00,  0.00, 0.00, 0.00, 0],      // crown (under the hat)
    [0.82,  0.84,  0.55, 0.58, 0.00, 0],
    [0.55,  0.58,  0.86, 0.88, 0.00, 0],
    [0.32,  0.33,  0.97, 0.98, 0.05, 0.10],   // brow ridge
    [0.16,  0.15,  0.98, 0.92, 0.00, 0.12],   // eyes, set back under the brow
    [0.00, -0.02,  1.16, 0.96, 0.02, 0.14],   // cheekbones: the widest, sharpest ring
    [-0.20, -0.22, 0.92, 0.88, 0.06, 0.16],
    [-0.42, -0.46, 0.70, 0.82, 0.12, 0.18],   // hollow cheeks
    [-0.62, -0.70, 0.50, 0.70, 0.24, 0.20],   // jaw
    [-0.80, -0.94, 0.30, 0.48, 0.44, 0.20],
    [-0.93, -1.14, 0.13, 0.26, 0.70, 0.14],
    [-1.00, -1.32, 0.00, 0.00, 1.12, 0]       // the point of the chin, hooked forward
  ], 16, MASK, (lx, ly, lz) => (lz < 0.3 ? [lx, ly] : [5, 5]));
  headMesh.ellipsoid(0, hy + 0.09, hz + 0.01, 0.138, 0.11, 0.148, 12, 6, HAT_DARK);
  headMesh.tube([[0, hy + 0.05, hz], [0, hy + 0.11, hz]], [0.132, 0.137], 14, HAT_RED, [0, 0, 1], false);
  const horns = [
    { p: [[-0.07, hy + 0.15, hz], [-0.36, hy + 0.37, hz - 0.02], [-0.48, hy + 0.04, hz - 0.09]], mat: HAT_RED },
    { p: [[0.07, hy + 0.15, hz], [0.36, hy + 0.37, hz - 0.02], [0.48, hy + 0.04, hz - 0.09]], mat: HAT_RED },
    { p: [[0, hy + 0.18, hz + 0.02], [0.03, hy + 0.48, hz + 0.1], [0.02, hy + 0.3, hz - 0.25]], mat: HAT_DARK }
  ];
  horns.forEach((h) => {
    const path = bezier(h.p[0], h.p[1], h.p[2], 8);
    headMesh.tube(path, [0.07, 0.064, 0.056, 0.047, 0.037, 0.027, 0.018, 0.01], 6, h.mat, [0, 0, 1], false);
    const tip = h.p[2];
    headMesh.ellipsoid(tip[0], tip[1] - 0.02, tip[2], 0.03, 0.03, 0.03, 8, 6, BELL);
  });
  const head = bake(headMesh, true);

  // the hanging lamp
  const lampMesh = new Mesh();
  lampMesh.box(-0.007, 2.27, LAMP_Z - 0.007, 0.007, 2.9, LAMP_Z + 0.007, DARK);
  lampMesh.tube([[0, 2.3, LAMP_Z], [0, 2.25, LAMP_Z]], [0.065, 0.065], 10, METAL, [0, 0, 1], true);
  lampMesh.tube([[0, 2.26, LAMP_Z], [0, 2.08, LAMP_Z]], [0.06, 0.25], 12, METAL, [0, 0, 1], false);
  lampMesh.tube([[0, 2.255, LAMP_Z], [0, 2.085, LAMP_Z]], [0.055, 0.24], 12, SHADE_IN, [0, 0, 1], false);
  lampMesh.ellipsoid(0, 2.13, LAMP_Z, 0.045, 0.05, 0.045, 8, 6, BULB);
  const lampObj = bake(lampMesh, false);

  const triN = new Float32Array(triCount * 3);
  const triMat = new Uint8Array(triCount);
  objects.forEach((o) => { triMat.set(o.mats, o.tbase); });

  function transform(o) {
    const L = o.local, Wd = o.world, m = o.m, n = L.length / 5;
    for (let i = 0; i < n; i++) {
      const x = L[i * 5], y = L[i * 5 + 1], z = L[i * 5 + 2];
      Wd[i * 3] = m[0] * x + m[1] * y + m[2] * z + m[3];
      Wd[i * 3 + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
      Wd[i * 3 + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
    }
    const T = o.tris;
    for (let t = 0, tid = o.tbase; t < T.length; t += 3, tid++) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
      const ux = Wd[b] - Wd[a], uy = Wd[b + 1] - Wd[a + 1], uz = Wd[b + 2] - Wd[a + 2];
      const vx = Wd[c] - Wd[a], vy = Wd[c + 1] - Wd[a + 1], vz = Wd[c + 2] - Wd[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      triN[tid * 3] = nx / l;
      triN[tid * 3 + 1] = ny / l;
      triN[tid * 3 + 2] = nz / l;
    }
    o.dirty = false;
  }

  /* ---------- 4. Cameras ---------- */

  function Camera() {
    this.ex = 0; this.ey = 0; this.ez = 0;
    this.rx = 1; this.ry = 0; this.rz = 0;
    this.ux = 0; this.uy = 1; this.uz = 0;
    this.fx = 0; this.fy = 0; this.fz = 1;
    this.f = 100; this.cx = 0; this.cy = 0;
  }

  // yaw turns right, pitch > 0 looks down
  Camera.prototype.aim = function (ex, ey, ez, yaw, pitch) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
    this.ex = ex; this.ey = ey; this.ez = ez;
    this.fx = sy * cp; this.fy = -sp; this.fz = cy * cp;
    this.rx = cy; this.ry = 0; this.rz = -sy;
    this.ux = this.fy * this.rz - this.fz * this.ry;
    this.uy = this.fz * this.rx - this.fx * this.rz;
    this.uz = this.fx * this.ry - this.fy * this.rx;
  };

  // look along a direction that is roughly straight down (the lamp)
  Camera.prototype.down = function (ex, ey, ez, dx, dy, dz) {
    this.ex = ex; this.ey = ey; this.ez = ez;
    this.fx = dx; this.fy = dy; this.fz = dz;
    let rx = -dy, ry = dx;
    const l = Math.hypot(rx, ry) || 1;
    rx /= l; ry /= l;
    this.rx = rx; this.ry = ry; this.rz = 0;
    this.ux = dy * 0 - dz * ry;
    this.uy = dz * rx - dx * 0;
    this.uz = dx * ry - dy * rx;
  };

  const cam = new Camera();
  const lampCam = new Camera();
  const SHADOW = 160;
  lampCam.f = (SHADOW / 2) / Math.tan(1.1);
  lampCam.cx = SHADOW / 2;
  lampCam.cy = SHADOW / 2;

  /* ---------- 5. Drawing triangles ---------- */

  const NEAR = 0.05;
  let W = 0, H = 0;
  let depthBuf, triBuf, gX, gY, gZ, gU, gV, colour, image;
  const shadowMap = new Float32Array(SHADOW * SHADOW);

  function allocate() {
    const n = W * H;
    depthBuf = new Float32Array(n);
    triBuf = new Int32Array(n);
    gX = new Float32Array(n); gY = new Float32Array(n); gZ = new Float32Array(n);
    gU = new Float32Array(n); gV = new Float32Array(n);
    colour = new Float32Array(n * 3);
    image = ctx.createImageData(W, H);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
  }

  // fill one triangle into the picture, keeping the nearest surface for each pixel
  function rasterTri(P, a, b, c, tid) {
    let ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1];
    let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) return;
    if (area < 0) {
      const t = b; b = c; c = t;
      bx = P[b]; by = P[b + 1]; cx = P[c]; cy = P[c + 1];
      area = -area;
    }
    let x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    if (x1 < 0 || y1 < 0 || x0 >= W || y0 >= H) return;
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W - 1, Math.ceil(x1));
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1));
    const inv = 1 / area, za = P[a + 2], zb = P[b + 2], zc = P[c + 2];
    const d0 = by - cy, d1 = cy - ay, d2 = ay - by;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5, px = x0 + 0.5;
      let w0 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
      let w1 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
      let w2 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      let i = y * W + x0;
      for (let x = x0; x <= x1; x++, i++, w0 += d0, w1 += d1, w2 += d2) {
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const l0 = w0 * inv, l1 = w1 * inv, l2 = w2 * inv;
        const iz = l0 * za + l1 * zb + l2 * zc;
        if (iz <= depthBuf[i]) continue;
        depthBuf[i] = iz;
        triBuf[i] = tid;
        const r = 1 / iz;
        gX[i] = (l0 * P[a + 3] + l1 * P[b + 3] + l2 * P[c + 3]) * r;
        gY[i] = (l0 * P[a + 4] + l1 * P[b + 4] + l2 * P[c + 4]) * r;
        gZ[i] = (l0 * P[a + 5] + l1 * P[b + 5] + l2 * P[c + 5]) * r;
        gU[i] = (l0 * P[a + 6] + l1 * P[b + 6] + l2 * P[c + 6]) * r;
        gV[i] = (l0 * P[a + 7] + l1 * P[b + 7] + l2 * P[c + 7]) * r;
      }
    }
  }

  // the same, but only remembering depth (for the lamp's shadows)
  function rasterDepth(P, a, b, c) {
    let ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1];
    let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) return;
    if (area < 0) {
      const t = b; b = c; c = t;
      bx = P[b]; by = P[b + 1]; cx = P[c]; cy = P[c + 1];
      area = -area;
    }
    let x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
    if (x1 < 0 || y1 < 0 || x0 >= SHADOW || y0 >= SHADOW) return;
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(SHADOW - 1, Math.ceil(x1));
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(SHADOW - 1, Math.ceil(y1));
    const inv = 1 / area, za = P[a + 2], zb = P[b + 2], zc = P[c + 2];
    const d0 = by - cy, d1 = cy - ay, d2 = ay - by;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5, px = x0 + 0.5;
      let w0 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
      let w1 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
      let w2 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      let i = y * SHADOW + x0;
      for (let x = x0; x <= x1; x++, i++, w0 += d0, w1 += d1, w2 += d2) {
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const iz = (w0 * za + w1 * zb + w2 * zc) * inv;
        if (iz > shadowMap[i]) shadowMap[i] = iz;
      }
    }
  }

  const CV = new Float64Array(24), CL = new Float64Array(48), PJ = new Float64Array(48);

  // cut a triangle where it crosses the plane just in front of the camera
  function clipNear(src, n, dst) {
    let out = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 8, b = ((i + 1) % n) * 8, za = src[a + 2], zb = src[b + 2];
      if (za >= NEAR) {
        for (let k = 0; k < 8; k++) dst[out * 8 + k] = src[a + k];
        out++;
      }
      if ((za >= NEAR) !== (zb >= NEAR)) {
        const t = (NEAR - za) / (zb - za);
        for (let k = 0; k < 8; k++) dst[out * 8 + k] = src[a + k] + (src[b + k] - src[a + k]) * t;
        out++;
      }
    }
    return out;
  }

  function drawAll(c, shadow) {
    const ex = c.ex, ey = c.ey, ez = c.ez, rx = c.rx, ry = c.ry, rz = c.rz, ux = c.ux, uy = c.uy, uz = c.uz, fx = c.fx, fy = c.fy, fz = c.fz;
    const f = c.f, ccx = c.cx, ccy = c.cy;
    for (let oi = 0; oi < objects.length; oi++) {
      const o = objects[oi];
      if (shadow && !o.cast) continue;
      const Wd = o.world, L = o.local, T = o.tris;
      for (let t = 0, tid = o.tbase; t < T.length; t += 3, tid++) {
        let front = 0;
        for (let k = 0; k < 3; k++) {
          const vi = T[t + k], q = k * 8, wx = Wd[vi * 3], wy = Wd[vi * 3 + 1], wz = Wd[vi * 3 + 2];
          const dx = wx - ex, dy = wy - ey, dz = wz - ez;
          CV[q] = dx * rx + dy * ry + dz * rz;
          CV[q + 1] = dx * ux + dy * uy + dz * uz;
          CV[q + 2] = dx * fx + dy * fy + dz * fz;
          CV[q + 3] = wx; CV[q + 4] = wy; CV[q + 5] = wz;
          CV[q + 6] = L[vi * 5 + 3]; CV[q + 7] = L[vi * 5 + 4];
          if (CV[q + 2] >= NEAR) front++;
        }
        if (front === 0) continue;
        let src = CV, n = 3;
        if (front < 3) {
          n = clipNear(CV, 3, CL);
          src = CL;
          if (n < 3) continue;
        }
        for (let k = 0; k < n; k++) {
          const q = k * 8, iz = 1 / src[q + 2];
          // rounding to whole pixels gives the slightly wobbly old-console look
          PJ[q] = Math.round(ccx + f * src[q] * iz);
          PJ[q + 1] = Math.round(ccy - f * src[q + 1] * iz);
          PJ[q + 2] = iz;
          if (!shadow) {
            PJ[q + 3] = src[q + 3] * iz; PJ[q + 4] = src[q + 4] * iz; PJ[q + 5] = src[q + 5] * iz;
            PJ[q + 6] = src[q + 6] * iz; PJ[q + 7] = src[q + 7] * iz;
          }
        }
        for (let k = 1; k < n - 1; k++) {
          if (shadow) rasterDepth(PJ, 0, k * 8, (k + 1) * 8);
          else rasterTri(PJ, 0, k * 8, (k + 1) * 8, tid);
        }
      }
    }
  }

  /* ---------- 6. Colours and lights ---------- */

  let mr = 0, mg = 0, mb = 0, me = 0;   // the colour of the current pixel, and whether it glows
  let eyeGlow = 1, alarmK = 1, lampK = 1;   // lampK: how bright the hanging lamp is (it flickers)

  function heartShape(x, y) {
    const a = x * x + y * y - 1;
    return a * a * a - x * x * y * y * y <= 0;
  }

  // faded suit symbols printed on the felt: spade, heart, diamond, club
  function feltSuit(x, z) {
    if (z < 0.17 || z > 0.45) return;
    const slot = Math.round((x + 0.48) / 0.32);
    if (slot < 0 || slot > 3) return;
    const px = (x - (-0.48 + slot * 0.32)) / 0.072, py = (z - 0.31) / 0.072;
    let inside = false;
    if (slot === 0) inside = heartShape(px, -(py - 0.25)) || (py < -0.75 && py > -1.45 && Math.abs(px) < 0.12 + (-0.75 - py) * 0.4);
    else if (slot === 1) inside = heartShape(px, py);
    else if (slot === 2) inside = Math.abs(px) * 1.35 + Math.abs(py) < 1.1;
    else {
      inside = Math.hypot(px, py - 0.45) < 0.42 || Math.hypot(px + 0.43, py + 0.12) < 0.42 || Math.hypot(px - 0.43, py + 0.12) < 0.42 ||
        (py < -0.2 && py > -1.2 && Math.abs(px) < 0.1 + (-0.2 - py) * 0.3);
    }
    if (!inside) return;
    if (slot === 1 || slot === 2) { mr = 0.2; mg = 0.045; mb = 0.045; }
    else { mr = 0.02; mg = 0.055; mb = 0.04; }
  }

  // the joker's painted mask
  let pupilX = 0, pupilY = 0, grinK = 1, jawK = 0;
  const CRACKS = [
    [0.12, 0.98, 0.03, 0.72], [0.03, 0.72, 0.17, 0.54], [0.17, 0.54, 0.08, 0.38],
    [-0.52, 0.84, -0.38, 0.62], [-0.38, 0.62, -0.58, 0.45], [0.58, -0.28, 0.7, -0.56]
  ];

  function nearCrack(u, v) {
    for (let i = 0; i < CRACKS.length; i++) {
      const c = CRACKS[i], dx = c[2] - c[0], dy = c[3] - c[1];
      const t = clamp(((u - c[0]) * dx + (v - c[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(u - c[0] - dx * t, v - c[1] - dy * t) < 0.017) return true;
    }
    return false;
  }

  function face(u, v, x, y) {
    const n = noise(x * 70, y * 70) * 0.06 + noise(x * 9, y * 9) * 0.06;
    mr = 0.7 - n; mg = 0.68 - n; mb = 0.58 - n;
    if (u > 2) return;
    const au = Math.abs(u), side = u < 0 ? -1 : 1;

    // dark hollows around the eyes
    const hollow = Math.hypot((au - 0.33) / 0.3, (v - 0.15) / 0.3);
    if (hollow < 1) { const k = (1 - hollow) * 0.75; mr *= 1 - k; mg *= 1 - k; mb *= 1 - k * 0.9; }

    // slanted black eyes with tiny glowing pupils that follow you
    const ex = (au - 0.33) / 0.2, ey = (v - 0.16) / 0.13 - ex * 0.55;
    if (Math.abs(ex) + Math.abs(ey) < 1) {
      const px = (u - side * 0.33 - pupilX * 0.06) / 0.045, py = (v - 0.15 - pupilY * 0.035) / 0.05;
      const pd = px * px + py * py;
      if (pd < 1 && eyeGlow > 0.05) { mr = 1.8 * eyeGlow; mg = 0.04 * eyeGlow; mb = 0.05 * eyeGlow; me = 1; }
      else if (pd < 2.4 && eyeGlow > 0.05) { mr = 0.3 * eyeGlow; mg = 0; mb = 0.01; me = 1; }
      else { mr = 0.008; mg = 0.006; mb = 0.008; }
      return;
    }

    // a hollow, skull-like nose
    if (v < -0.02 && v > -0.14 && au < 0.07 * ((-0.02 - v) / 0.12)) { mr = 0.02; mg = 0.01; mb = 0.012; return; }

    // a stretched grin with sharp teeth, reaching up the cheeks
    const top = -0.27 + 0.42 * u * u * grinK, bot = -0.6 - jawK * 0.16 + 0.88 * u * u * grinK;
    if (v < top && v > bot) {
      const f = u * 13 + 40, gap = Math.abs(f - Math.floor(f) - 0.5) * 2;
      if (v > top - 0.13 * (1 - gap) || v < bot + 0.1 * (1 - gap)) { mr = 0.6; mg = 0.54; mb = 0.38; }
      else { mr = 0.035; mg = 0; mb = 0.005; }
      return;
    }
    if (au < 0.92 && v < top + 0.03 && v > bot - 0.03) { mr = 0.2; mg = 0.01; mb = 0.025; return; }

    // black streaks running down from the eyes
    if (au > 0.19 && au < 0.47 && v < 0.07 && v > -0.6) {
      const col = Math.floor((u + 1) * 28);
      if (hash(col, 11) > 0.45) {
        const len = 0.1 + hash(col, 5) * 0.45;
        if (v > 0.07 - len) {
          const k = 0.35 + 0.6 * ((v - 0.07 + len) / len);
          mr *= 1 - k; mg *= 1 - k; mb *= 1 - k;
          return;
        }
      }
    }

    if (nearCrack(u, v)) { mr = 0.08; mg = 0.06; mb = 0.06; }
  }

  function material(m, x, y, z, u, v) {
    me = 0;
    switch (m) {
      case FELT: {
        const n = noise(u * 55, v * 55) * 0.05 + noise(u * 7, v * 7) * 0.06;
        mr = 0.05 + n; mg = 0.15 + n * 1.3; mb = 0.1 + n;
        const edge = Math.min(0.85 - Math.abs(u), 0.55 - Math.abs(v));
        if (edge > 0.055 && edge < 0.068) { mr = 0.42; mg = 0.36; mb = 0.24; return; }
        feltSuit(u, v);
        return;
      }
      case WOOD: {
        const n = noise(u * 2 + v * 0.3, v * 38) * 0.08 + noise(u * 9, v * 9) * 0.04;
        mr = 0.15 + n; mg = 0.07 + n * 0.5; mb = 0.04 + n * 0.3;
        return;
      }
      case BRICK: {
        const row = Math.floor(v / 0.085), off = (row & 1) * 0.12, col = Math.floor((u + off) / 0.24);
        const bu = (u + off) - col * 0.24, bv = v - row * 0.085;
        const n = noise(u * 30, v * 30) * 0.05;
        const grime = noise(u * 1.3, v * 0.35) * 0.6 + 0.4;
        if (bu < 0.016 || bv < 0.013) { mr = 0.06 + n; mg = 0.055 + n; mb = 0.05 + n; }
        else {
          const h = hash(col, row) * 0.08;
          mr = (0.22 + h + n) * grime; mg = (0.085 + h * 0.4 + n) * grime; mb = (0.065 + h * 0.3 + n) * grime;
        }
        return;
      }
      case FLOOR: {
        const n = noise(u * 9, v * 9) * 0.06 + noise(u * 40, v * 40) * 0.03;
        mr = 0.1 + n; mg = 0.095 + n; mb = 0.09 + n;
        const fu = u * 1.6 - Math.floor(u * 1.6), fv = v * 1.6 - Math.floor(v * 1.6);
        if (fu < 0.025 || fv < 0.025) { mr *= 0.55; mg *= 0.55; mb *= 0.55; }
        return;
      }
      case CEIL: mr = 0.04; mg = 0.04; mb = 0.04; return;
      case METAL: {
        const n = noise(x * 40, (y + z) * 40) * 0.06;
        mr = 0.13 + n; mg = 0.13 + n * 0.8; mb = 0.12 + n * 0.6;
        return;
      }
      case SHADE_IN: { const k = 0.05 + 0.95 * lampK; mr = 0.85 * k; mg = 0.62 * k; mb = 0.36 * k; me = 1; return; }
      case BULB: { const k = 0.08 + 0.92 * lampK; mr = 2.2 * k; mg = 1.9 * k; mb = 1.3 * k; me = 1; return; }
      case SUIT: {
        const a = Math.floor(u * 10 + v * 6), b = Math.floor(u * 10 - v * 6);
        if ((a + b) & 1) { mr = 0.15; mg = 0.012; mb = 0.025; } else { mr = 0.022; mg = 0.02; mb = 0.026; }
        return;
      }
      case MASK: face(u, v, x, y); return;
      case HAT_RED: mr = 0.32; mg = 0.015; mb = 0.035; return;
      case HAT_DARK: mr = 0.045; mg = 0.04; mb = 0.05; return;
      case BELL: mr = 0.36; mg = 0.27; mb = 0.11; return;
      case RUFF:
        if (Math.floor(u * 12 + 0.25) & 1) { mr = 0.3; mg = 0.02; mb = 0.04; } else { mr = 0.58; mg = 0.54; mb = 0.44; }
        return;
      case GLOVE:
      case FINGER: {
        const n = noise(x * 80, z * 80) * 0.08;
        mr = 0.64 - n; mg = 0.61 - n; mb = 0.53 - n;
        if (noise(x * 30 + 7, z * 30) > 0.72) { mr = 0.3; mg = 0.05; mb = 0.05; }       // stains
        if (m === FINGER && v > 0.66) { mr = 0.05; mg = 0.015; mb = 0.02; }          // black claw tips
        return;
      }
      case CARD:
        if (u < 0.1 || u > 0.9 || v < 0.08 || v > 0.92) { mr = 0.7; mg = 0.66; mb = 0.56; } else { mr = 0.36; mg = 0.03; mb = 0.05; }
        return;
      case ALARM: mr = 1.4 * alarmK; mg = 0.08 * alarmK; mb = 0.1 * alarmK; me = 1; return;
      default: mr = 0.03; mg = 0.03; mb = 0.03;
    }
  }

  // the lamp moves, so its light is worked out each frame
  const lamp = { x: 0, y: 0, z: 0, dx: 0, dy: -1, dz: 0 };
  let dotX = 0, dotZ = 0;

  function shadowAt(x, y, z) {
    const c = lampCam, dx = x - c.ex, dy = y - c.ey, dz = z - c.ez;
    const vz = dx * c.fx + dy * c.fy + dz * c.fz;
    if (vz <= NEAR) return 1;
    const sx = Math.floor(c.cx + c.f * (dx * c.rx + dy * c.ry + dz * c.rz) / vz);
    const sy = Math.floor(c.cy - c.f * (dx * c.ux + dy * c.uy + dz * c.uz) / vz);
    if (sx < 0 || sy < 0 || sx >= SHADOW || sy >= SHADOW) return 1;
    const nearest = shadowMap[sy * SHADOW + sx];
    return nearest === 0 || vz <= 1 / nearest + 0.02 ? 1 : 0;
  }

  function shade() {
    const n = W * H, ex = cam.ex, ey = cam.ey, ez = cam.ez;
    for (let i = 0; i < n; i++) {
      const tid = triBuf[i], o = i * 3;
      if (tid < 0) { colour[o] = 0.004; colour[o + 1] = 0.005; colour[o + 2] = 0.006; continue; }
      const x = gX[i], y = gY[i], z = gZ[i];
      material(triMat[tid], x, y, z, gU[i], gV[i]);
      let r = mr, g = mg, b = mb;
      if (!me) {
        let nx = triN[tid * 3], ny = triN[tid * 3 + 1], nz = triN[tid * 3 + 2];
        if (nx * (ex - x) + ny * (ey - y) + nz * (ez - z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
        let lr = 0.011, lg = 0.013, lb = 0.017;

        // the hanging lamp: a warm spotlight that casts shadows
        let dx = lamp.x - x, dy = lamp.y - y, dz = lamp.z - z;
        let d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
        dx /= d; dy /= d; dz /= d;
        let k = nx * dx + ny * dy + nz * dz;
        if (k > 0) {
          const spot = smooth(0.12, 0.86, -(dx * lamp.dx + dy * lamp.dy + dz * lamp.dz));
          if (spot > 0) {
            k *= spot * 2.3 * lampK / (1 + 0.8 * d2);
            if (k > 0.003) k *= shadowAt(x, y, z) * 0.9 + 0.1;
            lr += k; lg += k * 0.78; lb += k * 0.52;
          }
        }

        // lamp light bouncing up off the felt: lights faces from below
        dx = -x; dy = 0.83 - y; dz = 0.05 - z;
        d2 = dx * dx + dy * dy + dz * dz; d = Math.sqrt(d2);
        k = (nx * dx + ny * dy + nz * dz) / d;
        if (k > 0 && ny < 0.2) { k *= (0.15 + 0.75 * lampK) / (1 + 4 * d2); lr += k * 0.6; lg += k * 0.3; lb += k * 0.17; }

        // red alarm light in the back corner (it slowly pulses)
        dx = 1.95 - x; dy = 1.95 - y; dz = 2.2 - z;
        d2 = dx * dx + dy * dy + dz * dz; d = Math.sqrt(d2);
        k = (nx * dx + ny * dy + nz * dz) / d;
        if (k > 0) { k *= alarmK / (1 + 0.9 * d2); lr += k * 0.7; lg += k * 0.04; lb += k * 0.06; }

        // a red glow behind the joker that outlines him against the dark
        dx = -0.45 - x; dy = 1.9 - y; dz = 1.55 - z;
        d2 = dx * dx + dy * dy + dz * dz; d = Math.sqrt(d2);
        k = (nx * dx + ny * dy + nz * dz) / d;
        if (k > 0) { k *= 0.55 / (1 + 1.3 * d2); lr += k; lg += k * 0.02; lb += k * 0.05; }

        // the laser dot on the table
        dx = dotX - x; dy = TABLE_Y + 0.03 - y; dz = dotZ - z;
        d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.09) {
          d = Math.sqrt(d2) || 1;
          k = Math.max(0, (nx * dx + ny * dy + nz * dz) / d) * 0.5 / (1 + 90 * d2);
          lr += k; lg += k * 0.02; lb += k * 0.03;
        }

        r *= lr; g *= lg; b *= lb;
      }
      const fog = smooth(3, 7.5, 1 / depthBuf[i]);
      colour[o] = r + (0.004 - r) * fog;
      colour[o + 1] = g + (0.005 - g) * fog;
      colour[o + 2] = b + (0.006 - b) * fog;
    }
  }

  /* ---------- 7. Lasers and dust ---------- */

  function toScreen(x, y, z, out) {
    const dx = x - cam.ex, dy = y - cam.ey, dz = z - cam.ez;
    const vz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    out[2] = vz;
    if (vz < NEAR) return false;
    out[0] = cam.cx + cam.f * (dx * cam.rx + dy * cam.ry + dz * cam.rz) / vz;
    out[1] = cam.cy - cam.f * (dx * cam.ux + dy * cam.uy + dz * cam.uz) / vz;
    return true;
  }

  function glowAt(px, py, iz, power, r, g, b) {
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    const i = py * W + px;
    if (depthBuf[i] > iz * 1.02) return;
    colour[i * 3] += power * r;
    colour[i * 3 + 1] += power * g;
    colour[i * 3 + 2] += power * b;
  }

  const A3 = [0, 0, 0], B3 = [0, 0, 0];
  function beam(ax, ay, az, bx, by, bz, power) {
    if (!toScreen(ax, ay, az, A3) || !toScreen(bx, by, bz, B3)) return;
    const steps = Math.ceil(Math.max(Math.abs(B3[0] - A3[0]), Math.abs(B3[1] - A3[1]))) + 1;
    const iza = 1 / A3[2], izb = 1 / B3[2];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(A3[0] + (B3[0] - A3[0]) * t), py = Math.round(A3[1] + (B3[1] - A3[1]) * t);
      const iz = iza + (izb - iza) * t, p = power * (0.55 + 0.45 * t);
      glowAt(px, py, iz, p, 1, 0.05, 0.07);
      glowAt(px + 1, py, iz, p * 0.25, 1, 0.05, 0.07);
      glowAt(px, py + 1, iz, p * 0.25, 1, 0.05, 0.07);
    }
  }

  function laserDot(x, y, z) {
    if (!toScreen(x, y, z, A3)) return;
    const cx = Math.round(A3[0]), cy = Math.round(A3[1]), iz = 1 / A3[2];
    for (let oy = -3; oy <= 3; oy++) {
      for (let ox = -3; ox <= 3; ox++) {
        const d = Math.hypot(ox, oy);
        if (d > 3.2) continue;
        glowAt(cx + ox, cy + oy, iz, d < 1 ? 2 : 0.5 / (d * d), 1, 0.06, 0.08);
      }
    }
  }

  const motes = [];
  for (let i = 0; i < 70; i++) {
    motes.push({ x: (hash(i, 1) * 2 - 1) * 0.7, y: 0.9 + hash(i, 2) * 1.15, z: LAMP_Z + (hash(i, 3) * 2 - 1) * 0.65, s: hash(i, 4) * 6.28 });
  }

  function dust(t) {
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const x = m.x + 0.05 * Math.sin(t * 0.21 + m.s), y = m.y + 0.06 * Math.sin(t * 0.13 + m.s * 2), z = m.z + 0.05 * Math.cos(t * 0.17 + m.s);
      let dx = x - lamp.x, dy = y - lamp.y, dz = z - lamp.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const spot = smooth(0.6, 0.95, (dx * lamp.dx + dy * lamp.dy + dz * lamp.dz) / d);
      if (spot <= 0 || !toScreen(x, y, z, A3)) continue;
      glowAt(Math.round(A3[0]), Math.round(A3[1]), 1 / A3[2], 0.16 * spot * lampK, 1, 0.85, 0.6);
    }
  }

  /* ---------- 8. Dither and show ---------- */

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
  const LEVELS = 11, STEP = 255 / LEVELS;

  function present() {
    const data = image.data;
    for (let y = 0, i = 0; y < H; y++) {
      const vy = y / H - 0.5;
      for (let x = 0; x < W; x++, i++) {
        const vx = x / W - 0.5;
        const vig = Math.max(0, 1 - (vx * vx * 1.1 + vy * vy * 1.5));
        const o = i * 3, p = i * 4, th = BAYER[((y & 3) << 2) | (x & 3)];
        const r = Math.sqrt(Math.max(0, colour[o] * vig));
        const g = Math.sqrt(Math.max(0, colour[o + 1] * vig + 0.0006));
        const b = Math.sqrt(Math.max(0, colour[o + 2] * vig + 0.0008));
        data[p] = Math.floor(r * LEVELS + th + 0.5) * STEP;
        data[p + 1] = Math.floor(g * LEVELS + th + 0.5) * STEP;
        data[p + 2] = Math.floor(b * LEVELS + th + 0.5) * STEP;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  /* ---------- 9. Animation, camera and the page ---------- */

  const pointer = { x: 0, y: 0 }, target = { x: 0, y: 0 };
  let lean = 0, leanTarget = 0;     // the joker leans in when the box is opened
  let mouseSeen = false;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouseSeen = true;
    target.x = clamp(e.clientX / window.innerWidth * 2 - 1, -1, 1);
    target.y = clamp(e.clientY / window.innerHeight * 2 - 1, -1, 1);
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouseSeen = false; });

  // tell the rest of the page (sound, floating dust) what the room is doing
  const tell = (name, detail) => document.dispatchEvent(new CustomEvent('room:' + name, { detail }));

  // The lamp flickers every so often. Each pattern is a list of [seconds, brightness].
  // Every step lasts at least 0.14 s, so it never flashes more than about 3 times a second.
  const FLICKERS = [
    [[0.14, 0.22], [0.24, 1], [0.3, 0.1], [0.2, 0.7]],
    [[0.6, 0.04], [0.16, 0.55], [0.28, 0.08], [0.22, 0.8]],
    [[0.2, 0.35], [0.36, 1], [0.16, 0.12]]
  ];
  let flickerAt = 8, flicker = null, lampSaid = 1;

  function lampLevel(t) {
    if (Math.abs(t - flickerAt) > 120) flickerAt = t + 6;        // the tab was asleep: start the count again
    if (!flicker && t >= flickerAt) flicker = { start: t, steps: FLICKERS[Math.floor(Math.random() * FLICKERS.length)] };
    if (flicker) {
      let s = t - flicker.start;
      for (let i = 0; i < flicker.steps.length; i++) {
        if (s < flicker.steps[i][0]) return flicker.steps[i][1];
        s -= flicker.steps[i][0];
      }
      flicker = null;
      flickerAt = t + 11 + Math.random() * 13;
    }
    return 1;
  }

  // The joker grins wider at his own card, and drums his claws if nobody does anything.
  let grinNow = 0, grinGoal = 0, grinSlow = false, idleK = 0, lastT = 0;
  let lastInput = performance.now() / 1000;
  const IDLE_S = 14;                    // seconds without input before he gets impatient
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((type) => {
    window.addEventListener(type, () => { lastInput = performance.now() / 1000; }, { passive: true });
  });
  const fingerUp = [false, false, false, false];

  // where the camera sits for the closed deck and for the dealt cards
  const EYES = { closed: [0, 1.3, -1.7], dealt: [0, 1.8, -1.3] };
  const framing = { closed: null, dealt: null };
  let mode = 'closed', fromMode = 'closed', switchAt = -10;
  const SWITCH_S = 1.5;

  // The joker's face goes in the gap the page leaves for it (#dealer-window).
  function measure(which) {
    const vh = window.innerHeight || 1;
    const el = document.getElementById('dealer-window');
    let top = vh * 0.2, h = vh * 0.24;
    if (el && el.offsetParent !== null) {
      const r = el.getBoundingClientRect();
      top = r.top + window.scrollY;
      h = r.height;
    }
    framing[which] = { ty: (top + h * 0.44) / vh, px: clamp(h * 0.74, 90, 185) / vh };
  }

  function frameCamera(t, still) {
    let k = still ? 1 : clamp((t - switchAt) / SWITCH_S, 0, 1);
    k = k * k * (3 - 2 * k);
    const A = framing[fromMode] || framing[mode], B = framing[mode];
    const ea = EYES[fromMode], eb = EYES[mode];
    const ex = mix(ea[0], eb[0], k) + pointer.x * 0.07;
    const ey = mix(ea[1], eb[1], k) - pointer.y * 0.035;
    const ez = mix(ea[2], eb[2], k);
    const ty = mix(A.ty, B.ty, k) * H, px = mix(A.px, B.px, k) * H;
    const dx = HEAD[0] - ex, dy = HEAD[1] - ey, dz = HEAD[2] - ez;
    const flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
    const f = clamp(px * dist / 0.33, (H / 2) / Math.tan(0.7), (H / 2) / Math.tan(0.24));
    cam.aim(ex, ey, ez, Math.atan2(dx, dz), Math.atan((H / 2 - ty) / f) - Math.atan2(dy, flat));
    cam.f = f;
    cam.cx = W / 2;
    cam.cy = H / 2;
  }

  function animate(t, still) {
    const m = still ? 0 : 1;
    if (still) { pointer.x = 0; pointer.y = 0; }
    else {
      if (!mouseSeen) { target.x = 0.5 * Math.sin(t * 0.23); target.y = 0.22 * Math.sin(t * 0.31 + 1); }
      pointer.x += (target.x - pointer.x) * 0.05;
      pointer.y += (target.y - pointer.y) * 0.05;
    }
    lean += ((still ? 1 : 0.05) * (leanTarget - lean));
    const dt = clamp(t - lastT, 0, 0.25);
    lastT = t;

    // the lamp flickers now and then
    lampK = still ? 1 : lampLevel(t);
    if (lampK !== lampSaid) { lampSaid = lampK; tell('lamp', { level: lampK }); }

    // a huge grin when you look at the Joker card; it fades slowly after you close it
    const g = still ? grinGoal : grinNow + (grinGoal - grinNow) * (1 - Math.exp(-dt * (grinGoal > grinNow ? 6 : grinSlow ? 0.3 : 1.4)));
    grinNow = g;
    const idle = !still && !viewing && t - lastInput > IDLE_S;
    idleK += ((idle ? 1 : 0) - idleK) * (1 - Math.exp(-dt * 1.5));

    // the joker watches your pointer, tilts his head slowly, and twitches now and then
    const twitch = m && (t % (idle ? 3.1 : 6.7)) < 0.16 ? 1 : 0;
    pose(head, NECK[0], NECK[1], NECK[2],
      -pointer.x * 0.42 + twitch * 0.1,
      -pointer.y * 0.2 - 0.08 - lean * 0.04 - g * 0.06,
      m * (0.16 * Math.sin(t * 0.29) + 0.05 * Math.sin(t * 0.83)) + twitch * 0.22 + g * 0.3 + idleK * 0.12,
      0, m * 0.004 * Math.sin(t * 1.4) + lean * 0.015, -lean * 0.09 - g * 0.07 - idleK * 0.04);
    pupilX = pointer.x;
    pupilY = -pointer.y;
    grinK = 1 + m * 0.05 * Math.sin(t * 0.45) - lean * 0.08 + g * 0.3;
    jawK = g;
    alarmK = still ? 0.85 : 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3));

    // his claws: a lazy tap now and then, or fast impatient drumming when nobody moves
    fingersMoving.forEach((fg, i) => {
      let lift = 0;
      if (m) {
        const slow = (t % 9) - (3 - i) * 0.13;
        if (slow > 0 && slow < 0.32) lift = Math.sin(slow / 0.32 * Math.PI) * 0.5;
        if (idleK > 0.5) {
          const fast = (t % 1.15) - (3 - i) * 0.11;
          if (fast > 0 && fast < 0.24) lift = Math.sin(fast / 0.24 * Math.PI) * 0.6;
        }
      }
      // the moment a claw comes back down, it taps the table
      if (fingerUp[i] && lift === 0) tell('tap', { finger: i, impatient: idleK > 0.5 });
      fingerUp[i] = lift > 0;
      pose(fg.obj, fg.x, 0.81, fg.z, 0, lift, 0, 0, 0, 0);
    });

    // the lamp swings a little
    pose(lampObj, ANCHOR[0], ANCHOR[1], ANCHOR[2], 0, m * 0.035 * Math.sin(t * 0.8), m * 0.05 * Math.sin(t * 0.61), 0, 0, 0);
    const L = lampObj.m;
    lamp.x = L[0] * BULB_AT[0] + L[1] * BULB_AT[1] + L[2] * BULB_AT[2] + L[3];
    lamp.y = L[4] * BULB_AT[0] + L[5] * BULB_AT[1] + L[6] * BULB_AT[2] + L[7] - 0.02;
    lamp.z = L[8] * BULB_AT[0] + L[9] * BULB_AT[1] + L[10] * BULB_AT[2] + L[11];
    lamp.dx = -L[1]; lamp.dy = -L[5]; lamp.dz = -L[9];
    lampCam.down(lamp.x, lamp.y, lamp.z, lamp.dx, lamp.dy, lamp.dz);

    // glowing eyes that blink every few seconds
    eyeGlow = still ? 1 : ((t % 5.3) < 0.14 && g < 0.5 ? 0 : 0.85 + 0.15 * Math.sin(t * 7.3));
    eyeGlow *= 1 + 0.5 * (1 - lampK) + 0.45 * g;     // brighter in the dark, and when he grins

    // a laser sight wandering across the table
    dotX = still ? -0.32 : 0.42 * Math.sin(t * 0.21) + 0.16 * Math.sin(t * 0.77);
    dotZ = still ? -0.28 : -0.22 + 0.24 * Math.sin(t * 0.17 + 1.3);

    frameCamera(t, still);
  }

  function render(t, still) {
    animate(t, still);
    for (let i = 0; i < objects.length; i++) if (objects[i].dirty) transform(objects[i]);
    shadowMap.fill(0);
    drawAll(lampCam, true);
    depthBuf.fill(0);
    triBuf.fill(-1);
    drawAll(cam, false);
    shade();
    beam(-2.0, 2.9, 1.1, dotX, TABLE_Y + 0.003, dotZ, 0.5);
    beam(1.4, 2.9, 0.25, 1.05, 0, -0.85, 0.3);
    laserDot(dotX, TABLE_Y + 0.003, dotZ);
    if (!still) dust(t);
    present();
  }

  let scaleDiv = 3.6;     // CSS pixels per picture pixel; grows if the computer is slow
  function resize() {
    const vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    const h = clamp(Math.round(vh / scaleDiv), 110, 260);
    const w = Math.max(40, Math.round(h * vw / vh));
    if (w !== W || h !== H) {
      W = w; H = h;
      canvas.width = W;
      canvas.height = H;
      allocate();
    }
    measure(mode);
    dirty = true;
  }

  let viewing = false, dirty = true, last = -1, avg = 0, frames = 0;
  const FRAME_MS = 1000 / 24;

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    const still = reduceMotion.matches;
    const gap = viewing ? 1000 / 12 : FRAME_MS;
    if (still ? !dirty : (!dirty && now - last < gap)) return;
    last = now;
    dirty = false;
    const t0 = performance.now();
    render(now / 1000, still);
    canvas.classList.add('is-ready');

    // keep things smooth on slower computers by drawing fewer, bigger pixels
    avg = avg * 0.9 + (performance.now() - t0) * 0.1;
    if (++frames > 30 && avg > 26 && scaleDiv < 6.5) {
      scaleDiv *= 1.25;
      frames = 0;
      resize();
    }
  }

  window.addEventListener('resize', resize);
  reduceMotion.addEventListener && reduceMotion.addEventListener('change', () => { dirty = true; });
  resize();
  requestAnimationFrame(loop);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(mode); dirty = true; });

  // script.js tells the room when the cards are dealt, gathered or opened
  window.CardRoom = {
    setState(next) {
      if (next !== 'closed' && next !== 'dealt') return;
      if (next !== mode) {
        fromMode = mode;
        mode = next;
        switchAt = performance.now() / 1000;
      }
      measure(mode);
      if (!framing[fromMode]) framing[fromMode] = framing[mode];
      dirty = true;
    },
    setViewing(on) {
      viewing = !!on;
      dirty = true;
    },
    setMood(mood) {
      leanTarget = mood === 'open' ? 1 : 0;
      dirty = true;
    },
    // 'hover' (a card he likes is under the mouse), 'open' (it is being read) or 'off'
    setJoker(how) {
      grinSlow = grinGoal === 1 && how === 'off';
      grinGoal = how === 'open' ? 1 : how === 'hover' ? 0.55 : 0;
      dirty = true;
    },
    // make the lamp flicker right now
    flicker() {
      if (reduceMotion.matches) return;
      flicker = { start: performance.now() / 1000, steps: FLICKERS[1] };
      dirty = true;
    },
    refresh() {
      measure(mode);
      dirty = true;
    },
    stats() {
      return { width: W, height: H, msPerFrame: Math.round(avg * 10) / 10 };
    }
  };
})();
