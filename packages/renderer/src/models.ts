import { cross3, dot3, normalize3, scale3, sub3, type Vec3 } from '@atlas/core';
import { MeshBuilder, type VertexColor } from '@atlas/world';

export interface ModelGeometry {
  vertices: Float32Array;
  indices: Uint32Array;
}

type Color = VertexColor;
const C = (r: number, g: number, b: number): Color => ({ r, g, b });
const PAINT: Color = C(1, 1, 1);
const DETAIL_KIND = 104;

function addFace(
  builder: MeshBuilder,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  center: Vec3,
  color: Color,
  kind: number,
): void {
  let normal = normalize3(cross3(sub3(c, a), sub3(b, a)));
  const middle: Vec3 = [
    (a[0] + b[0] + c[0] + d[0]) / 4,
    (a[1] + b[1] + c[1] + d[1]) / 4,
    (a[2] + b[2] + c[2] + d[2]) / 4,
  ];
  const outward = sub3(middle, center);
  if (dot3(normal, outward) < 0) normal = scale3(normal, -1);
  builder.quad(a, b, c, d, normal, color, kind);
}

function addBody(builder: MeshBuilder, bottom: Vec3[], top: Vec3[], color: Color, kind: number): void {
  const all = [...bottom, ...top];
  const center = all.reduce(
    (sum, point) => [sum[0] + point[0] / 8, sum[1] + point[1] / 8, sum[2] + point[2] / 8] as Vec3,
    [0, 0, 0] as Vec3,
  );
  addFace(builder, bottom[0]!, bottom[1]!, bottom[2]!, bottom[3]!, center, color, kind);
  addFace(builder, top[0]!, top[1]!, top[2]!, top[3]!, center, color, kind);
  for (let index = 0; index < 4; index++) {
    const next = (index + 1) % 4;
    addFace(builder, bottom[index]!, bottom[next]!, top[next]!, top[index]!, center, color, kind);
  }
}

/** Original coordinate order: y, halfWidth, frontZ (negative), backZ (positive). */
function trapez(
  builder: MeshBuilder,
  y0: number,
  b0: number,
  v0: number,
  h0: number,
  y1: number,
  b1: number,
  v1: number,
  h1: number,
  color: Color,
  kind = 101,
  offsetX = 0,
): void {
  const bottom: Vec3[] = [
    [offsetX - b0, y0, v0],
    [offsetX + b0, y0, v0],
    [offsetX + b0, y0, h0],
    [offsetX - b0, y0, h0],
  ];
  const top: Vec3[] = [
    [offsetX - b1, y1, v1],
    [offsetX + b1, y1, v1],
    [offsetX + b1, y1, h1],
    [offsetX - b1, y1, h1],
  ];
  addBody(builder, bottom, top, color, kind);
}

function box(
  builder: MeshBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  color: Color,
  kind = 100,
): void {
  builder.box([x0, y0, z0], [x1, y1, z1], color, kind);
}

function frustum(
  builder: MeshBuilder,
  a: Vec3,
  b: Vec3,
  r0: number,
  r1: number,
  sides: number,
  color: Color,
  kind = 100,
): void {
  const axis = normalize3(sub3(b, a));
  const reference = Math.abs(axis[1]) < 0.9 ? ([0, 1, 0] as Vec3) : ([1, 0, 0] as Vec3);
  const u = normalize3(cross3(axis, reference));
  const v = normalize3(cross3(axis, u));
  const ring = (origin: Vec3, radius: number, index: number): Vec3 => {
    const angle = (index / sides) * Math.PI * 2;
    return [
      origin[0] + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * radius,
      origin[1] + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * radius,
      origin[2] + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * radius,
    ];
  };
  for (let index = 0; index < sides; index++) {
    const next = (index + 1) % sides;
    addFace(
      builder,
      ring(a, r0, index),
      ring(a, r0, next),
      ring(b, r1, next),
      ring(b, r1, index),
      scale3([a[0] + b[0], a[1] + b[1], a[2] + b[2]], 0.5),
      color,
      kind,
    );
  }
}

function crown(
  builder: MeshBuilder,
  center: Vec3,
  radius: Vec3,
  color: Color,
  random: () => number,
  rings = 4,
  segments = 7,
): void {
  const points: Vec3[][] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const row: Vec3[] = [];
    for (let segment = 0; segment < segments; segment++) {
      const phi = (Math.PI * ring) / rings;
      const jitter = ring > 0 && ring < rings ? 0.8 + random() * 0.34 : 1;
      const theta = (Math.PI * 2 * (segment + (ring % 2) * 0.5)) / segments;
      row.push([
        center[0] + Math.sin(phi) * Math.cos(theta) * radius[0] * jitter,
        center[1] + Math.cos(phi) * 0.92 * radius[1] * jitter,
        center[2] + Math.sin(phi) * Math.sin(theta) * radius[2] * jitter,
      ]);
    }
    points.push(row);
  }
  for (let ring = 0; ring < rings; ring++) {
    const factor = 1.22 - (0.5 * ring) / (rings - 1);
    const shade: Color = C(color.r * factor, color.g * factor, color.b * factor);
    for (let segment = 0; segment < segments; segment++) {
      const next = (segment + 1) % segments;
      addFace(
        builder,
        points[ring]![segment]!,
        points[ring]![next]!,
        points[ring + 1]![next]!,
        points[ring + 1]![segment]!,
        center,
        shade,
        105,
      );
    }
  }
}

function tankModel(part: 'hull' | 'turret' | 'gun', player: boolean): ModelGeometry {
  const builder = new MeshBuilder();
  const L2: Color = player ? C(0.2288, 0.185, 0.0884) : C(0.104, 0.095, 0.0936);
  const L3: Color = player ? C(0.594, 0.4995, 0.2295) : C(0.27, 0.2565, 0.243);
  const P: Color = player ? C(0.86, 0.5, 0.05) : C(0.62, 0.05, 0.04);
  const G: Color = C(0.03, 0.029, 0.03);
  const M: Color = C(0.13, 0.125, 0.12);
  if (part === 'hull') {
    trapez(builder, 0.45, 1.1, -2.7, 3.0, 1.05, 1.1, -3.35, 3.35, L2, DETAIL_KIND);
    trapez(builder, 1.0, 1.7, -3.45, 3.35, 1.3, 1.35, -1.75, 3.25, PAINT, 101);
    box(builder, -1.1, 1.6, 1.95, 1.1, 1.72, 3.1, L2, DETAIL_KIND);
    box(builder, -0.85, 1.72, 2.15, 0.85, 1.76, 2.9, G);
    for (const side of [-1, 1]) {
      trapez(builder, 0, 0.42, -2.45, 2.55, 1.12, 0.42, -3.5, 3.5, G, 100, side * 1.55);
      for (let wheel = 0; wheel < 5; wheel++) {
        const z = -2.2 + wheel * 1.1;
        frustum(builder, [side * 1.96, 0.46, z], [side * 2.02, 0.46, z], 0.36, 0.36, 8, M);
      }
      box(builder, side * 1.6 - 0.44, 1.12, -3.3, side * 1.6 + 0.44, 1.34, 3.4, L3, DETAIL_KIND);
      box(builder, side * 1.6 - 0.44, 1.12, -3.52, side * 1.6 + 0.44, 1.35, -2.75, P);
      box(builder, side * 0.85 - 0.28, 0.75, 3.3, side * 0.85 + 0.28, 1.15, 3.45, M);
    }
  } else if (part === 'turret') {
    box(builder, -1.78, 0.1, -1.95, 1.78, 0.16, 2.35, G);
    addBody(
      builder,
      [
        [-0.85, 0.14, -1.85],
        [0.85, 0.14, -1.85],
        [1.55, 0.14, 1.3],
        [-1.55, 0.14, 1.3],
      ],
      [
        [-0.7, 0.85, -1.35],
        [0.7, 0.85, -1.35],
        [1.25, 0.98, 1.25],
        [-1.25, 0.98, 1.25],
      ],
      L3,
      DETAIL_KIND,
    );
    box(builder, -1.3, 0.25, 1.3, 1.3, 0.8, 2.15, L2, DETAIL_KIND);
    box(builder, -1.05, 0.97, 0.72, 1.05, 1.03, 1.22, P);
    frustum(builder, [0.52, 0.85, 0.05], [0.52, 1.22, 0.05], 0.44, 0.4, 8, L2, DETAIL_KIND);
    frustum(builder, [0.52, 1.22, 0.05], [0.52, 1.27, 0.05], 0.28, 0.26, 8, G);
    box(builder, -0.85, 0.85, -0.75, -0.4, 1.15, -0.3, M);
    box(builder, -1.08, 0.7, 1.75, -0.96, 2.5, 1.87, G);
  } else {
    box(builder, -0.48, -0.3, -0.45, 0.48, 0.32, 0.3, L2, DETAIL_KIND);
    frustum(builder, [0, 0, -0.3], [0, 0, -2.1], 0.2, 0.19, 8, PAINT, 101);
    frustum(builder, [0, 0, -2.0], [0, 0, -2.8], 0.27, 0.27, 8, L2, DETAIL_KIND);
    frustum(builder, [0, 0, -2.8], [0, 0, -4.9], 0.17, 0.17, 8, PAINT, 101);
    frustum(builder, [0, 0, -4.4], [0, 0, -4.92], 0.24, 0.24, 8, G);
  }
  return builder.finish();
}

function seeded(seed: number): { next: () => number; range: (a: number, b: number) => number } {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return { next, range: (a, b) => a + (b - a) * next() };
}

function treeModel(variant: number, random: ReturnType<typeof seeded>): ModelGeometry {
  const builder = new MeshBuilder();
  const mix = (a: Color, b: Color): Color => {
    const t = random.next();
    return C(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
  };
  const bark = C(0.185, 0.125, 0.08);
  const origin: Vec3 = [0, 0, 0];
  if (variant === 0) {
    frustum(builder, origin, [0, 0.3, 0], 0.13, 0.1, 5, bark);
    for (let level = 0; level < 6; level++) {
      const y = 0.1 + level * 0.145;
      frustum(
        builder,
        [random.range(-0.04, 0.04), y, 0],
        [0, Math.min(1, y + 0.3), 0],
        1 - level * 0.155,
        0.02,
        8,
        C(0.04 + level * 0.006, 0.105 + level * 0.014, 0.048),
      );
    }
  } else if (variant === 1) {
    const leaf = C(0.105, 0.205, 0.036);
    frustum(builder, origin, [0, 0.42, 0], 0.1, 0.07, 6, bark);
    crown(builder, [0, 0.6, 0], [0.8, 0.34, 0.8], leaf, random.next);
    for (let index = 0; index < 6; index++) {
      const angle = (Math.PI * 2 * (index + random.next() * 0.5)) / 6;
      crown(
        builder,
        [Math.cos(angle) * 0.55, 0.44 + 0.1 * (index % 2), Math.sin(angle) * 0.55],
        [0.44, 0.17, 0.44],
        mix(leaf, C(0.165, 0.275, 0.05)),
        random.next,
      );
    }
    crown(builder, [0.05, 0.84, -0.05], [0.46, 0.17, 0.46], C(0.175, 0.29, 0.055), random.next);
  } else if (variant === 2) {
    const leaf = C(0.078, 0.155, 0.032);
    frustum(builder, origin, [0.04, 0.4, 0], 0.13, 0.09, 6, bark);
    for (let index = 0; index < 8; index++) {
      const angle = (Math.PI * 2 * index) / 7 + random.range(0, 0.4);
      const radius = index < 7 ? 0.62 : 0;
      const scale = random.range(0.9, 1.15);
      crown(
        builder,
        [
          Math.cos(angle) * radius,
          0.47 + random.range(-0.05, 0.12) + (index === 7 ? 0.26 : 0),
          Math.sin(angle) * radius,
        ],
        [0.48 * scale, 0.2 * scale, 0.48 * scale],
        mix(leaf, C(0.14, 0.215, 0.045)),
        random.next,
      );
    }
    crown(builder, [0, 0.6, 0], [0.62, 0.28, 0.62], leaf, random.next);
  } else if (variant === 3) {
    frustum(builder, origin, [0, 0.3, 0], 0.1, 0.08, 6, bark);
    for (let index = 0; index < 5; index++) {
      const radius = 0.85 - Math.abs(index - 1.4) * 0.17;
      crown(
        builder,
        [random.range(-0.15, 0.15), 0.28 + index * 0.15, random.range(-0.15, 0.15)],
        [radius, 0.17, radius],
        C(0.11 + index * 0.014, 0.2 + index * 0.016, 0.045 + index * 0.002),
        random.next,
      );
    }
  } else if (variant === 4) {
    frustum(builder, origin, [0.05, 0.7, 0], 0.08, 0.04, 5, C(0.56, 0.54, 0.49));
    for (let index = 0; index < 6; index++) {
      const angle = index * 2.4;
      crown(
        builder,
        [Math.cos(angle) * 0.38, 0.42 + index * 0.09, Math.sin(angle) * 0.38],
        [0.46, 0.13, 0.46],
        mix(C(0.2, 0.29, 0.055), C(0.3, 0.35, 0.08)),
        random.next,
      );
    }
  } else {
    for (let index = 0; index < 5; index++) {
      const angle = index * 1.7;
      const radius = index === 4 ? 0 : 0.42;
      crown(
        builder,
        [Math.cos(angle) * radius, 0.4 + (index === 4 ? 0.18 : 0), Math.sin(angle) * radius],
        [0.58, 0.44, 0.58],
        mix(C(0.095, 0.17, 0.04), C(0.17, 0.24, 0.055)),
        random.next,
        3,
        6,
      );
    }
  }
  return builder.finish();
}

function carModel(variant: number): ModelGeometry {
  const builder = new MeshBuilder();
  const white = PAINT;
  const glass = C(0.07, 0.1, 0.13);
  const tire = C(0.035, 0.035, 0.04);
  const wheel = (positions: number[], x: number, radius: number): void => {
    for (const z of positions)
      for (const side of [-1, 1])
        frustum(builder, [side * (x - 0.26), radius, z], [side * x, radius, z], radius, radius, 8, tire);
  };
  const lights = (frontZ: number, backZ: number, x: number, y: number): void => {
    for (const side of [-1, 1]) {
      box(
        builder,
        side * x - 0.17,
        y,
        frontZ - 0.04,
        side * x + 0.17,
        y + 0.2,
        frontZ + 0.1,
        C(0.85, 0.82, 0.65),
      );
      box(
        builder,
        side * x - 0.14,
        y,
        backZ - 0.1,
        side * x + 0.14,
        y + 0.2,
        backZ + 0.04,
        C(0.5, 0.03, 0.03),
      );
    }
  };
  if (variant === 0) {
    wheel([-1.05, 1.05], 0.8, 0.32);
    trapez(builder, 0.28, 0.8, -1.65, 1.65, 0.86, 0.78, -1.58, 1.62, white, 101);
    trapez(builder, 0.84, 0.75, -0.95, 1.55, 1.48, 0.62, -0.42, 1.38, glass);
    box(builder, -0.62, 1.42, -0.45, 0.62, 1.52, 1.4, white, 101);
    lights(-1.62, 1.62, 0.55, 0.55);
  } else if (variant === 1) {
    wheel([-1.4, 1.4], 0.9, 0.34);
    trapez(builder, 0.28, 0.88, -2.3, 2.3, 0.85, 0.86, -2.22, 2.26, white, 101);
    trapez(builder, 0.84, 0.82, -0.95, 2.22, 1.42, 0.67, -0.3, 1.98, glass);
    box(builder, -0.67, 1.38, -0.34, 0.67, 1.48, 2.0, white, 101);
    lights(-2.27, 2.27, 0.62, 0.56);
  } else if (variant === 2) {
    wheel([-1.35, 1.35], 0.96, 0.42);
    trapez(builder, 0.42, 0.93, -2.2, 2.15, 1.08, 0.91, -2.12, 2.12, white, 101);
    trapez(builder, 1.06, 0.88, -0.85, 2.08, 1.68, 0.74, -0.35, 1.95, glass);
    box(builder, -0.74, 1.64, -0.4, 0.74, 1.76, 1.98, white, 101);
    lights(-2.16, 2.14, 0.66, 0.74);
  } else if (variant === 3) {
    wheel([-1.33, 1.33], 0.9, 0.34);
    trapez(builder, 0.28, 0.88, -2.15, 2.15, 0.85, 0.86, -2.08, 2.1, white, 101);
    trapez(builder, 0.85, 0.82, -0.9, 1.55, 1.29, 0.66, -0.26, 1.25, glass);
    box(builder, -0.66, 1.27, -0.3, 0.66, 1.35, 1.27, white, 101);
    lights(-2.15, 2.15, 0.62, 0.56);
  } else {
    wheel([-1.6, 1.6], 0.9, 0.36);
    trapez(builder, 0.28, 0.88, -2.6, 2.6, 0.85, 0.86, -2.5, 2.55, white, 101);
    trapez(builder, 0.85, 0.86, -2.45, 2.55, 2.15, 0.8, -1.6, 2.5, white, 101);
    box(builder, -0.72, 1.25, -2.4, 0.72, 1.8, -1.45, glass);
    box(builder, -0.88, 1.35, -1.45, 0.88, 1.8, -0.5, glass);
    lights(-2.6, 2.6, 0.62, 0.56);
  }
  return builder.finish();
}

function lampModel(): ModelGeometry {
  const builder = new MeshBuilder();
  const metal = C(0.1, 0.12, 0.11);
  frustum(builder, [0, 0, 0], [0, 5.2, 0], 0.11, 0.08, 5, metal);
  box(builder, -0.09, 5.1, -0.9, 0.09, 5.25, 0.1, metal);
  box(builder, -0.2, 4.95, -1.25, 0.2, 5.2, -0.65, C(0.8, 0.74, 0.5));
  return builder.finish();
}

function benchModel(): ModelGeometry {
  const builder = new MeshBuilder();
  const metal = C(0.1, 0.12, 0.11);
  const wood = C(0.29, 0.17, 0.08);
  for (const x of [-0.7, 0.7]) box(builder, x - 0.06, 0, -0.25, x + 0.06, 0.42, 0.25, metal);
  box(builder, -0.95, 0.4, -0.28, 0.95, 0.5, 0.28, wood);
  box(builder, -0.95, 0.55, 0.22, 0.95, 0.95, 0.32, wood);
  return builder.finish();
}

export function createModels(): Map<string, ModelGeometry> {
  const models = new Map<string, ModelGeometry>();
  const treeRandom = seeded(77);
  for (let variant = 0; variant < 6; variant++) {
    for (let leaf = 0; leaf < 2; leaf++) models.set(`tree${variant}${leaf}`, treeModel(variant, treeRandom));
  }
  for (let variant = 0; variant < 5; variant++) models.set(`car${variant}`, carModel(variant));
  models.set('lamp', lampModel());
  models.set('bench', benchModel());
  const cube = new MeshBuilder();
  cube.box([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], C(1, 1, 1), 102);
  models.set('cube', cube.finish());
  for (let team = 0; team < 2; team++) {
    models.set(`hull${team}`, tankModel('hull', team === 0));
    models.set(`turret${team}`, tankModel('turret', team === 0));
    models.set(`gun${team}`, tankModel('gun', team === 0));
  }
  return models;
}
