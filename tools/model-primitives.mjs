/**
 * Minimal deterministic Y-up metre geometry builder and glTF 2.0 binary writer.
 * Curated source models are authored with local origin at the ground-level footprint centre.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const C = {
  dark: '#0d0c12',
  shadow: '#19171f',
  slateDark: '#2c2a30',
  slate: '#43414a',
  slateLight: '#5d5b62',
  greyMid: '#7c7a7c',
  greyLight: '#9c9a96',
  stoneLight: '#bcb9b0',
  cream: '#dcd9cc',
  white: '#f7f4ea',
  patinaDark: '#2d5c50',
  patina: '#438978',
  patinaLight: '#67b3a0',
  bronzeDark: '#2f5247',
  brownDark: '#2e2823',
  brown: '#4a4138',
  tanDark: '#6b5f50',
  sandstoneDark: '#8d7f6a',
  sandstone: '#ae9f86',
  sandstoneLight: '#d0c2a5',
  ochre: '#9b7146',
  ochreLight: '#d6b27c',
  ochrePale: '#eed6a4',
  glassDark: '#14243a',
  glass: '#1d3a57',
  glassLight: '#2a5777',
  copperBlue: '#3b7d95',
  copperBright: '#5fa8b0',
  skyBlue: '#6c86a8',
  paleBlue: '#a4bccb',
  brickDark: '#4a2624',
  brick: '#6f3a2e',
  tileRed: '#944f3a',
  terracotta: '#b86a4e',
  rust: '#c94a2c',
  gold: '#dd9527',
  goldDark: '#b0661a',
};

function hexToLinear(hex) {
  const v = hex.replace('#', '');
  const rgb = [0, 2, 4].map((o) => parseInt(v.slice(o, o + 2), 16) / 255);
  return rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}

const colorCache = new Map();
function linearColor(hex) {
  if (!colorCache.has(hex)) colorCache.set(hex, hexToLinear(hex));
  return colorCache.get(hex);
}

/** Exact top surface height above base of ModelBuilder.hipRoof(w, h, d) at local (x, z). */
export function hipRoofSurfaceY(w, h, d, x, z) {
  const halfW = w / 2,
    halfD = d / 2;
  if (halfD <= 0) return h;
  const inset = Math.min(w * 0.22, d * 0.42);
  const rx = Math.max(0.5, halfW - inset);
  const hipTerm = halfW > rx ? Math.max(0, (Math.abs(x) - rx) / (halfW - rx)) : 0;
  const sideTerm = Math.abs(z) / halfD;
  return Math.max(0, h * (1 - Math.max(sideTerm, hipTerm)));
}

/** Exact top surface height above base of ModelBuilder.hipRoofZ(w, h, d) at local (x, z). */
export function hipRoofSurfaceYZ(w, h, d, x, z) {
  return hipRoofSurfaceY(d, h, w, z, x);
}

function mIdentity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function mMul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mTranslate(x, y, z) {
  const m = mIdentity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

function mRotY(a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

function mRotX(a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

function mRotZ(a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function mScale(sx, sy, sz) {
  const m = mIdentity();
  m[0] = sx;
  m[5] = sy;
  m[10] = sz;
  return m;
}

function applyPoint(m, p) {
  const [x, y, z] = p;
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export class ModelBuilder {
  constructor(name) {
    this.name = name;
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.indices = [];
    this.stack = [mIdentity()];
  }

  get matrix() {
    return this.stack[this.stack.length - 1];
  }

  with(mat, fn) {
    this.stack.push(mMul(this.matrix, mat));
    try {
      fn();
    } finally {
      this.stack.pop();
    }
  }

  translate(x, y, z, fn) {
    this.with(mTranslate(x, y, z), fn);
  }
  rotateY(a, fn) {
    this.with(mRotY(a), fn);
  }
  rotateX(a, fn) {
    this.with(mRotX(a), fn);
  }
  rotateZ(a, fn) {
    this.with(mRotZ(a), fn);
  }
  scale(sx, sy, sz, fn) {
    this.with(mScale(sx, sy, sz), fn);
  }

  tri(a, b, c, colorHex) {
    const p0 = applyPoint(this.matrix, a);
    const p1 = applyPoint(this.matrix, b);
    const p2 = applyPoint(this.matrix, c);
    const n = cross(sub(p1, p0), sub(p2, p0));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-8) return;
    n[0] /= len;
    n[1] /= len;
    n[2] /= len;
    const col = linearColor(colorHex);
    const base = this.positions.length / 3;
    for (const p of [p0, p1, p2]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(n[0], n[1], n[2]);
      this.colors.push(col[0], col[1], col[2]);
    }
    this.indices.push(base, base + 1, base + 2);
  }

  quad(a, b, c, d, colorHex) {
    this.tri(a, b, c, colorHex);
    this.tri(a, c, d, colorHex);
  }

  /** Axis-aligned local box with base at y=0, centred on x,z. */
  box(w, h, d, colorHex, { topColor = colorHex, bottom = false } = {}) {
    const x = w / 2,
      z = d / 2;
    this.quad([-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z], colorHex);
    this.quad([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z], colorHex);
    this.quad([x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z], colorHex);
    this.quad([-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z], colorHex);
    this.quad([-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z], topColor);
    if (bottom) this.quad([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], colorHex);
  }

  /** Triangular gable prism, base at y=0; ridge parallel to x (or z when axis='z'). */
  prismGable(w, h, d, colorHex, { axis = 'x', gableColor = colorHex } = {}) {
    const run = () => {
      const x = w / 2,
        z = d / 2;
      this.quad([-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0], colorHex);
      this.quad([x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, h, 0], colorHex);
      this.tri([x, 0, z], [x, 0, -z], [x, h, 0], gableColor);
      this.tri([-x, 0, -z], [-x, 0, z], [-x, h, 0], gableColor);
      this.quad([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], colorHex);
    };
    if (axis === 'z') this.rotateY(-Math.PI / 2, () => run());
    else run();
  }

  pyramid(w, h, d, colorHex) {
    const x = w / 2,
      z = d / 2;
    this.tri([-x, 0, z], [x, 0, z], [0, h, 0], colorHex);
    this.tri([x, 0, -z], [-x, 0, -z], [0, h, 0], colorHex);
    this.tri([x, 0, z], [x, 0, -z], [0, h, 0], colorHex);
    this.tri([-x, 0, -z], [-x, 0, z], [0, h, 0], colorHex);
    this.quad([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], colorHex);
  }

  hipRoof(w, h, d, colorHex) {
    const x = w / 2,
      z = d / 2;
    const inset = Math.min(w * 0.22, d * 0.42);
    const rx = Math.max(0.5, x - inset);
    this.quad([-x, 0, z], [x, 0, z], [rx, h, 0], [-rx, h, 0], colorHex);
    this.quad([x, 0, -z], [-x, 0, -z], [-rx, h, 0], [rx, h, 0], colorHex);
    this.tri([x, 0, z], [x, 0, -z], [rx, h, 0], colorHex);
    this.tri([-x, 0, -z], [-x, 0, z], [-rx, h, 0], colorHex);
    // Ridge cap beam at the top ridge for a crisp roof line.
    if (rx > 0.6) this.translate(0, h - 0.05, 0, () => this.box(rx * 2 + 0.2, 0.4, 0.5, colorHex));
  }

  /** Hip roof whose ridge runs along local z (for narrow deep blocks). Base at y=0. */
  hipRoofZ(w, h, d, colorHex) {
    this.rotateY(Math.PI / 2, () => this.hipRoof(d, h, w, colorHex));
  }

  /** Mansard roof: steep lower skirt up to h*0.68 then a shallow hip top. Base at y=0. */
  mansardRoof(w, h, d, colorHex) {
    const lowerH = h * 0.68;
    const insetX = Math.min(w * 0.12, 4.5);
    const insetZ = Math.min(d * 0.2, 4.5);
    const x0 = w / 2,
      z0 = d / 2,
      x1 = x0 - insetX,
      z1 = z0 - insetZ;
    this.quad([-x0, 0, z0], [x0, 0, z0], [x1, lowerH, z1], [-x1, lowerH, z1], colorHex);
    this.quad([x0, 0, -z0], [-x0, 0, -z0], [-x1, lowerH, -z1], [x1, lowerH, -z1], colorHex);
    this.quad([x0, 0, z0], [x0, 0, -z0], [x1, lowerH, -z1], [x1, lowerH, z1], colorHex);
    this.quad([-x0, 0, -z0], [-x0, 0, z0], [-x1, lowerH, z1], [-x1, lowerH, -z1], colorHex);
    this.translate(0, lowerH, 0, () => this.hipRoof(x1 * 2, h - lowerH, z1 * 2, colorHex));
  }

  /** Parapet walls around a rectangle (outer width w along x, depth d along z), base at y=0. */
  parapet(w, d, height, thickness, colorHex, { merlons = false } = {}) {
    const hw = w / 2 - thickness / 2;
    const hd = d / 2 - thickness / 2;
    this.translate(0, 0, hd, () => this.box(w, height, thickness, colorHex));
    this.translate(0, 0, -hd, () => this.box(w, height, thickness, colorHex));
    this.translate(hw, 0, 0, () => this.box(thickness, height, d - thickness * 2, colorHex));
    this.translate(-hw, 0, 0, () => this.box(thickness, height, d - thickness * 2, colorHex));
    if (merlons) {
      const step = Math.max(1.8, height * 1.6);
      for (let x = -w / 2 + thickness; x <= w / 2 - thickness; x += step) {
        for (const z of [-hd, hd])
          this.translate(x, height, z, () =>
            this.box(thickness * 1.05, height * 0.8, thickness * 1.05, colorHex),
          );
      }
      for (let z = -d / 2 + thickness + step * 0.5; z <= d / 2 - thickness - step * 0.3; z += step) {
        for (const x of [-hw, hw])
          this.translate(x, height, z, () =>
            this.box(thickness * 1.05, height * 0.8, thickness * 1.05, colorHex),
          );
      }
    }
  }

  lathe(
    profile,
    segments,
    colorHex,
    { arc = Math.PI * 2, startAngle = 0, capBottom = false, capTop = false } = {},
  ) {
    const angleAt = (i) => startAngle + (arc * i) / segments;
    for (let i = 0; i < segments; i++) {
      const a0 = angleAt(i);
      const a1 = angleAt(i + 1);
      for (let p = 0; p < profile.length - 1; p++) {
        const [r0, y0] = profile[p];
        const [r1, y1] = profile[p + 1];
        const p00 = [r0 * Math.cos(a0), y0, r0 * Math.sin(a0)];
        const p01 = [r0 * Math.cos(a1), y0, r0 * Math.sin(a1)];
        const p10 = [r1 * Math.cos(a0), y1, r1 * Math.sin(a0)];
        const p11 = [r1 * Math.cos(a1), y1, r1 * Math.sin(a1)];
        if (Math.abs(y1 - y0) < 1e-6 && Math.abs(r1 - r0) < 1e-6) continue;
        this.quad(p00, p10, p11, p01, colorHex);
      }
    }
    if (capBottom) {
      const [r0, y0] = profile[0];
      for (let i = 0; i < segments; i++) {
        const a0 = angleAt(i),
          a1 = angleAt(i + 1);
        this.tri(
          [0, y0, 0],
          [r0 * Math.cos(a1), y0, r0 * Math.sin(a1)],
          [r0 * Math.cos(a0), y0, r0 * Math.sin(a0)],
          colorHex,
        );
      }
    }
    if (capTop) {
      const [r1, y1] = profile[profile.length - 1];
      for (let i = 0; i < segments; i++) {
        const a0 = angleAt(i),
          a1 = angleAt(i + 1);
        this.tri(
          [0, y1, 0],
          [r1 * Math.cos(a0), y1, r1 * Math.sin(a0)],
          [r1 * Math.cos(a1), y1, r1 * Math.sin(a1)],
          colorHex,
        );
      }
    }
  }

  cylinder(r, h, segments, colorHex, { rTop = r, capTop = true, capBottom = false } = {}) {
    this.lathe(
      [
        [r, 0],
        [rTop, h],
      ],
      segments,
      colorHex,
      { capTop, capBottom },
    );
  }

  dome(radius, height, segments, colorHex, { style = 'hemisphere' } = {}) {
    const profile = [];
    if (style === 'onion') {
      const pts = [
        [radius * 0.9, 0],
        [radius * 1.0, height * 0.16],
        [radius * 0.96, height * 0.36],
        [radius * 0.72, height * 0.58],
        [radius * 0.32, height * 0.8],
        [radius * 0.07, height * 0.94],
        [0.05, height],
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        for (let sub = 0; sub < 2; sub++) {
          const t = sub / 2;
          profile.push([pts[i][0] * (1 - t) + pts[i + 1][0] * t, pts[i][1] * (1 - t) + pts[i + 1][1] * t]);
        }
      }
      profile.push(pts[pts.length - 1]);
    } else {
      for (let i = 0; i <= 8; i++) {
        const t = (i / 8) * (Math.PI / 2);
        profile.push([Math.max(0.05, radius * Math.cos(t)), height * Math.sin(t)]);
      }
    }
    this.lathe(profile, segments, colorHex, { capBottom: true });
  }

  /**
   * Wall slab with a curved arch opening. Local x is wall width, y up, z depth; opening is centred at x=0.
   * Arch springs at `springY` and rises `archRise` above it (kept below `h`).
   */
  archWall(
    w,
    h,
    depth,
    openingW,
    springY,
    archRise,
    colorHex,
    { shape = 'round', segments = 12, trimColor = null } = {},
  ) {
    const half = openingW / 2;
    const hw = w / 2;
    if (half >= hw) throw new Error('archWall opening wider than wall');
    const yArch = (x) => {
      const u = Math.min(1, Math.abs(x) / half);
      return (
        springY + archRise * (shape === 'pointed' ? Math.pow(1 - u, 0.68) : Math.sqrt(Math.max(0, 1 - u * u)))
      );
    };
    // Left & right piers up to spring line, and solid outer corners above arch ends.
    this.translate((-hw - half) / 2, 0, 0, () => this.box(hw - half, h, depth, colorHex));
    this.translate((hw + half) / 2, 0, 0, () => this.box(hw - half, h, depth, colorHex));

    const z0 = -depth / 2,
      z1 = depth / 2;
    const xs = [];
    for (let i = 0; i <= segments; i++) xs.push(-half + (openingW * i) / segments);
    for (let i = 0; i < segments; i++) {
      const xa = xs[i],
        xb = xs[i + 1];
      const ya = yArch(xa),
        yb = yArch(xb);
      // Front & back spandrel strips.
      this.quad([xa, ya, z1], [xb, yb, z1], [xb, h, z1], [xa, h, z1], colorHex);
      this.quad([xb, yb, z0], [xa, ya, z0], [xa, h, z0], [xb, h, z0], colorHex);
      // Vault soffit between the arch curves.
      this.quad([xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xb, yb, z0], colorHex);
      if (trimColor) {
        const band = 0.7;
        this.quad(
          [xa, ya, z1 + 0.05],
          [xb, yb, z1 + 0.05],
          [xb, yb + band, z1 + 0.05],
          [xa, ya + band, z1 + 0.05],
          trimColor,
        );
        this.quad(
          [xb, yb, z0 - 0.05],
          [xa, ya, z0 - 0.05],
          [xa, ya + band, z0 - 0.05],
          [xb, yb + band, z0 - 0.05],
          trimColor,
        );
      }
    }
    // Close tiny triangular/rectangular wedges between arch spring ends and piers if segmental archRise.
    void yArch;
  }

  /** Classical pediment whose triangular gable faces local +z and -z (front width w along x, projection d along z). */
  pediment(w, h, d, colorHex, { trimColor = C.stoneLight } = {}) {
    this.box(w + 0.8, 0.7, d + 0.4, trimColor);
    this.translate(0, 0.7, 0, () =>
      this.prismGable(d, h - 0.7, w, colorHex, { axis: 'z', gableColor: colorHex }),
    );
  }

  column(r, h, colorHex, { segments = 10, baseColor = C.stoneLight } = {}) {
    this.box(r * 2.7, 0.5, r * 2.7, baseColor);
    this.translate(0, 0.5, 0, () => this.cylinder(r, h - 1.3, segments, colorHex));
    this.translate(0, h - 0.8, 0, () => this.box(r * 2.8, 0.8, r * 2.8, baseColor));
  }

  /** Thin rectangular beam connecting two exact local-space points a and b. */
  beam(a, b, thickness, colorHex) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    const ux = dx / len,
      uy = dy / len,
      uz = dz / len;
    // Reference vector not parallel to segment direction.
    const ref = Math.abs(uy) < 0.92 ? [0, 1, 0] : [1, 0, 0];
    let sx = uy * ref[2] - uz * ref[1];
    let sy = uz * ref[0] - ux * ref[2];
    let sz = ux * ref[1] - uy * ref[0];
    const sl = Math.hypot(sx, sy, sz) || 1;
    sx /= sl;
    sy /= sl;
    sz /= sl;
    const vx = uy * sz - uz * sy,
      vy = uz * sx - ux * sz,
      vz = ux * sy - uy * sx;
    const h = thickness / 2;
    const corner = (p, sSign, vSign) => [
      p[0] + sx * h * sSign + vx * h * vSign,
      p[1] + sy * h * sSign + vy * h * vSign,
      p[2] + sz * h * sSign + vz * h * vSign,
    ];
    const a00 = corner(a, -1, -1),
      a10 = corner(a, 1, -1),
      a11 = corner(a, 1, 1),
      a01 = corner(a, -1, 1);
    const b00 = corner(b, -1, -1),
      b10 = corner(b, 1, -1),
      b11 = corner(b, 1, 1),
      b01 = corner(b, -1, 1);
    this.quad(a00, b00, b10, a10, colorHex);
    this.quad(a10, b10, b11, a11, colorHex);
    this.quad(a11, b11, b01, a01, colorHex);
    this.quad(a01, b01, b00, a00, colorHex);
  }

  cross(size, colorHex) {
    this.box(size * 0.18, size, size * 0.18, colorHex);
    this.translate(0, size * 0.68, 0, () => this.box(size * 0.62, size * 0.16, size * 0.18, colorHex));
  }

  /** Simple stylised figure for rooftop sculpture/quadriga silhouettes. */
  figure(h, colorHex) {
    this.box(h * 0.16, h * 0.45, h * 0.14, colorHex);
    this.translate(0, h * 0.42, 0, () => this.box(h * 0.32, h * 0.36, h * 0.2, colorHex));
    this.translate(0, h * 0.78, 0, () => this.cylinder(h * 0.11, h * 0.17, 8, colorHex, { rTop: h * 0.06 }));
  }

  /** Repeated window bays slightly proud of a facade plane (avoids z-fighting and reads at diorama scale). */
  windowRow({
    count,
    spacing = 4,
    y,
    winW,
    winH,
    color = C.glassDark,
    side = 'front',
    extent = 0,
    inset = 0,
  }) {
    for (let i = 0; i < count; i++) {
      const pos = (i - (count - 1) / 2) * spacing;
      if (side === 'front') this.translate(pos, y, extent + inset, () => this.box(winW, winH, 0.22, color));
      else if (side === 'back')
        this.translate(pos, y, -extent + inset, () => this.box(winW, winH, 0.22, color));
      else if (side === 'right')
        this.translate(extent + inset, y, pos, () => this.box(0.22, winH, winW, color));
      else if (side === 'left')
        this.translate(-extent + inset, y, pos, () => this.box(0.22, winH, winW, color));
    }
  }

  get triangleCount() {
    return this.indices.length / 3;
  }

  bounds() {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        const v = this.positions[i + a];
        min[a] = Math.min(min[a], v);
        max[a] = Math.max(max[a], v);
      }
    }
    return { min: min.map((v) => Number(v.toFixed(3))), max: max.map((v) => Number(v.toFixed(3))) };
  }

  writeGlb(filePath, metadata = {}) {
    const pos = new Float32Array(this.positions);
    const norm = new Float32Array(this.normals);
    const col = new Float32Array(this.colors);
    const idx = new Uint32Array(this.indices);

    const chunks = [];
    const bufferViews = [];
    let byteOffset = 0;
    const pushBuffer = (typed, target) => {
      const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
      const padded = Buffer.alloc(Math.ceil(bytes.length / 4) * 4);
      bytes.copy(padded);
      bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length, target });
      chunks.push(padded);
      byteOffset += padded.length;
    };
    pushBuffer(pos, 34962);
    pushBuffer(norm, 34962);
    pushBuffer(col, 34962);
    pushBuffer(idx, 34963);
    const binLength = byteOffset;
    const bin = Buffer.concat(chunks);

    const bounds = this.bounds();
    const json = {
      asset: { version: '2.0', generator: 'Atlas Quest curated low-poly landmark modeler' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: this.name, mesh: 0 }],
      meshes: [
        {
          name: this.name,
          primitives: [
            {
              attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 },
              indices: 3,
              material: 0,
              mode: 4,
            },
          ],
        },
      ],
      materials: [
        {
          name: `${this.name}-palette`,
          pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 },
        },
      ],
      accessors: [
        {
          bufferView: 0,
          byteOffset: 0,
          componentType: 5126,
          count: pos.length / 3,
          type: 'VEC3',
          min: bounds.min,
          max: bounds.max,
        },
        { bufferView: 1, byteOffset: 0, componentType: 5126, count: norm.length / 3, type: 'VEC3' },
        { bufferView: 2, byteOffset: 0, componentType: 5126, count: col.length / 3, type: 'VEC3' },
        { bufferView: 3, byteOffset: 0, componentType: 5125, count: idx.length, type: 'SCALAR' },
      ],
      bufferViews,
      extras: { units: 'metres', upAxis: 'Y', origin: 'ground-footprint-centre', ...metadata },
    };
    let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
    if (jsonBytes.length % 4 !== 0) {
      const pad = Buffer.alloc(4 - (jsonBytes.length % 4), 0x20);
      jsonBytes = Buffer.concat([jsonBytes, pad]);
    }
    const total = 12 + 8 + jsonBytes.length + 8 + binLength;
    const out = Buffer.alloc(total);
    out.write('glTF', 0, 'ascii');
    out.writeUInt32LE(2, 4);
    out.writeUInt32LE(total, 8);
    out.writeUInt32LE(jsonBytes.length, 12);
    out.writeUInt32LE(0x4e4f534a, 16);
    jsonBytes.copy(out, 20);
    out.writeUInt32LE(binLength, 20 + jsonBytes.length);
    out.writeUInt32LE(0x004e4942, 24 + jsonBytes.length);
    bin.copy(out, 28 + jsonBytes.length);

    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, out);
    return { bytes: total, triangles: this.triangleCount, bounds };
  }
}
