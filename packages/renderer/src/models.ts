import { cross3, dot3, normalize3, scale3, sub3, type Vec3 } from '@atlas/core';
import { MeshBuilder, type VertexColor } from '@atlas/world';

export interface ModelGeometry {
  vertices: Float32Array;
  indices: Uint32Array;
}

type Color = VertexColor;
const C = (r: number, g: number, b: number): Color => ({ r, g, b });
const PAINT: Color = C(1, 1, 1);

function trapezoid(
  builder: MeshBuilder,
  bottom: [number, number, number, number],
  top: [number, number, number, number],
  color: Color,
  kind = 101,
): void {
  const [by, bb, bz0, bz1] = bottom;
  const [ty, tb, tz0, tz1] = top;
  const b: Vec3[] = [
    [-bb, by, bz1],
    [bb, by, bz1],
    [bb, by, bz0],
    [-bb, by, bz0],
  ];
  const t: Vec3[] = [
    [-tb, ty, tz1],
    [tb, ty, tz1],
    [tb, ty, tz0],
    [-tb, ty, tz0],
  ];
  const middle: Vec3 = [0, (by + ty) * 0.5, (bz0 + bz1 + tz0 + tz1) * 0.25];
  const faces: Array<[Vec3, Vec3, Vec3, Vec3]> = [
    [b[0]!, b[1]!, t[1]!, t[0]!],
    [b[2]!, b[3]!, t[3]!, t[2]!],
    [b[1]!, b[2]!, t[2]!, t[1]!],
    [b[3]!, b[0]!, t[0]!, t[3]!],
    [t[0]!, t[1]!, t[2]!, t[3]!],
  ];
  for (const face of faces) {
    const a = face[0],
      second = face[1],
      third = face[2];
    const normal = normalize3(cross3(sub3(second, a), sub3(third, a)));
    const center: Vec3 = [
      (a[0] + second[0] + third[0]) / 3,
      (a[1] + second[1] + third[1]) / 3,
      (a[2] + second[2] + third[2]) / 3,
    ];
    const outward: Vec3 = [center[0], center[1] - middle[1], center[2] - middle[2]];
    const corrected = dot3(normal, outward) < 0 ? scale3(normal, -1) : normal;
    builder.quad(face[0], face[1], face[2], face[3], corrected, color, kind);
  }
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
  const ring = (center: Vec3, radius: number, index: number): Vec3 => {
    const angle = (index / sides) * Math.PI * 2;
    return [
      center[0] + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * radius,
      center[1] + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * radius,
      center[2] + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * radius,
    ];
  };
  for (let index = 0; index < sides; index++) {
    const next = (index + 1) % sides;
    const a0 = ring(a, r0, index);
    const a1 = ring(a, r0, next);
    const b1 = ring(b, r1, next);
    const b0 = ring(b, r1, index);
    const middle = scale3([a0[0] + a1[0] + b0[0], a0[1] + a1[1] + b0[1], a0[2] + a1[2] + b0[2]], 1 / 3);
    const segmentCenter = scale3([a[0] + b[0], a[1] + b[1], a[2] + b[2]], 0.5);
    const outward = normalize3(sub3(middle, segmentCenter));
    builder.quad(a0, a1, b1, b0, outward, color, kind);
  }
}

function treeModel(variant: number): ModelGeometry {
  const builder = new MeshBuilder();
  const bark = C(0.06, 0.035, 0.018);
  frustum(builder, [0, 0, 0], [0, 0.42, 0], 0.045, 0.032, 6, bark, 100);
  const greenA = C(0.035 + variant * 0.003, 0.1 + (variant % 3) * 0.018, 0.025);
  const greenB = C(greenA.r * 1.2, greenA.g * 1.12, greenA.b * 1.15);
  if (variant === 0 || variant === 5) {
    for (let level = 0; level < 5; level++) {
      const y = 0.2 + level * 0.14;
      frustum(
        builder,
        [0, y, 0],
        [0, y + 0.25, 0],
        0.34 - level * 0.045,
        0.02,
        8,
        level % 2 ? greenA : greenB,
        100,
      );
    }
  } else if (variant === 3) {
    for (let level = 0; level < 5; level++) {
      frustum(
        builder,
        [0, 0.22 + level * 0.12, 0],
        [0, 0.4 + level * 0.12, 0],
        0.22 - Math.abs(level - 1) * 0.02,
        0.08,
        8,
        level % 2 ? greenA : greenB,
        100,
      );
    }
  } else {
    const offsets = variant === 4 ? 7 : 6;
    for (let index = 0; index < offsets; index++) {
      const angle = (index / offsets) * Math.PI * 2;
      const radius = index === offsets - 1 ? 0 : 0.2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      frustum(
        builder,
        [x, 0.42 + (index % 2) * 0.05, z],
        [x, 0.78, z],
        0.24,
        0.09,
        7,
        index % 2 ? greenA : greenB,
        100,
      );
    }
    frustum(builder, [0, 0.5, 0], [0, 0.92, 0], 0.3, 0.1, 8, greenA, 100);
  }
  return builder.finish();
}

function carModel(variant: number): ModelGeometry {
  const builder = new MeshBuilder();
  const glass = C(0.025, 0.04, 0.055);
  const dark = C(0.018, 0.018, 0.02);
  const lamp = C(0.5, 0.45, 0.3);
  const length = variant === 4 ? 5.2 : variant === 1 ? 4.7 : 4.2;
  const height = variant === 2 || variant === 4 ? 1.15 : 0.95;
  builder.box([-0.88, 0.25, -length * 0.5], [0.88, 0.8, length * 0.5], PAINT, 101);
  builder.box(
    [-0.72, 0.8, -length * 0.28],
    [0.72, height, length * 0.25],
    variant === 4 ? PAINT : glass,
    variant === 4 ? 101 : 100,
  );
  for (const x of [-0.91, 0.91]) {
    for (const z of [-length * 0.32, length * 0.32])
      builder.box([x - 0.09, 0.05, z - 0.32], [x + 0.09, 0.5, z + 0.32], dark, 100);
  }
  builder.box([-0.65, 0.5, -length * 0.5 - 0.02], [-0.35, 0.68, -length * 0.5], lamp, 100);
  builder.box([0.35, 0.5, -length * 0.5 - 0.02], [0.65, 0.68, -length * 0.5], lamp, 100);
  return builder.finish();
}

function lampModel(): ModelGeometry {
  const builder = new MeshBuilder();
  const metal = C(0.05, 0.06, 0.055);
  const bulb = C(0.8, 0.65, 0.3);
  frustum(builder, [0, 0, 0], [0, 5.2, 0], 0.065, 0.045, 5, metal);
  builder.box([-0.05, 5.1, -0.85], [0.05, 5.2, 0.1], metal, 100);
  builder.box([-0.18, 4.95, -1.15], [0.18, 5.12, -0.65], bulb, 102);
  return builder.finish();
}

function benchModel(): ModelGeometry {
  const builder = new MeshBuilder();
  const wood = C(0.15, 0.075, 0.03);
  const metal = C(0.03, 0.035, 0.035);
  builder.box([-0.95, 0.4, -0.25], [0.95, 0.48, 0.25], wood, 100);
  builder.box([-0.95, 0.7, 0.18], [0.95, 0.9, 0.25], wood, 100);
  for (const x of [-0.7, 0.7]) builder.box([x - 0.05, 0, -0.2], [x + 0.05, 0.4, 0.2], metal, 100);
  return builder.finish();
}

function tankModels(part: 'hull' | 'turret' | 'gun', team: number): ModelGeometry {
  const builder = new MeshBuilder();
  const dark = C(0.025, 0.025, 0.028);
  const mid = C(0.32, 0.32, 0.31);
  const light = C(0.5, 0.5, 0.48);
  const accent = team === 0 ? C(1, 0.58, 0.06) : C(1, 0.2, 0.08);
  if (part === 'hull') {
    // Distinct side tracks and wheels instead of overlapping center volumes.
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -2.0 : 1.12;
      const x1 = side < 0 ? -1.12 : 2.0;

      builder.box([x0, 0.05, -3.35], [x1, 0.45, 3.25], dark, 100);
      for (let wheel = 0; wheel < 5; wheel++) {
        const z = -2.25 + wheel * 1.1;
        frustum(builder, [side * 1.88, 0.43, z], [side * 2.04, 0.43, z], 0.32, 0.32, 8, mid, 100);
      }
      // Side skirts with a crisp top edge.
      builder.box([side < 0 ? -1.98 : 1.2, 0.85, -3.1], [side < 0 ? -1.2 : 1.98, 1.16, 3.15], PAINT, 101);
      builder.box([side < 0 ? -1.99 : 1.21, 1.16, -3.1], [side < 0 ? -1.21 : 1.99, 1.23, 3.15], accent, 103);
    }
    // Lower hull, sloped glacis, engine deck and driver details.
    trapezoid(builder, [0.35, 1.15, -3.1, 2.9], [0.95, 1.15, -3.4, 3.35], mid, 101);
    trapezoid(builder, [0.88, 1.62, -3.5, 3.35], [1.38, 1.3, -1.85, 3.15], PAINT, 101);
    builder.box([-1.05, 1.38, 1.85], [1.05, 1.52, 3.1], mid, 101);
    builder.box([-0.8, 1.52, 2.1], [0.8, 1.57, 2.85], dark, 100);
    builder.box([-0.95, 1.38, -2.4], [-0.25, 1.52, -1.55], mid, 101);
    // Recognition lamps on the front corners.
    builder.box([-1.15, 1.22, -3.48], [-0.75, 1.36, -3.4], accent, 103);
    builder.box([0.75, 1.22, -3.48], [1.15, 1.36, -3.4], accent, 103);
  } else if (part === 'turret') {
    frustum(builder, [0, -0.12, 0], [0, 0.08, 0], 1.52, 1.48, 12, dark, 100);
    trapezoid(builder, [0, 1.5, -1.95, 1.55], [0.92, 1.12, -1.5, 1.2], PAINT, 101);
    // Gun mantlet, bustle and storage boxes make the turret silhouette readable.
    builder.box([-0.62, 0.2, -2.2], [0.62, 0.78, -1.4], light, 101);
    builder.box([-1.2, 0.16, 1.2], [1.2, 0.68, 2.05], mid, 101);
    builder.box([-1.32, 0.2, 0.25], [-1.05, 0.7, 1.1], mid, 100);
    builder.box([1.05, 0.2, 0.25], [1.32, 0.7, 1.1], mid, 100);
    // Team stripes on both cheeks.
    builder.box([-1.5, 0.55, -1.15], [-1.34, 0.8, -0.25], accent, 103);
    builder.box([1.34, 0.55, -1.15], [1.5, 0.8, -0.25], accent, 103);
    // Hatches, periscopes, and antenna.
    frustum(builder, [0.48, 0.88, 0.1], [0.48, 1.22, 0.1], 0.4, 0.37, 8, light, 101);
    frustum(builder, [0.48, 1.22, 0.1], [0.48, 1.27, 0.1], 0.25, 0.24, 8, dark, 100);
    builder.box([-0.88, 0.9, -0.8], [-0.45, 1.14, -0.35], mid, 101);
    builder.box([-1.0, 0.88, 1.55], [-0.92, 2.65, 1.63], dark, 100);
  } else {
    builder.box([-0.48, -0.28, -0.42], [0.48, 0.3, 0.3], mid, 101);
    frustum(builder, [0, 0, -0.3], [0, 0, -2.05], 0.23, 0.21, 8, PAINT, 101);
    frustum(builder, [0, 0, -1.95], [0, 0, -2.65], 0.29, 0.29, 8, light, 101);
    frustum(builder, [0, 0, -2.65], [0, 0, -4.85], 0.2, 0.19, 8, PAINT, 101);
    frustum(builder, [0, 0, -4.4], [0, 0, -4.92], 0.29, 0.29, 8, dark, 100);
    frustum(builder, [0, 0, -4.2], [0, 0, -4.28], 0.22, 0.22, 8, accent, 103);
  }
  return builder.finish();
}

export function createModels(): Map<string, ModelGeometry> {
  const models = new Map<string, ModelGeometry>();
  for (let variant = 0; variant < 6; variant++) models.set(`tree${variant}`, treeModel(variant));
  for (let variant = 0; variant < 5; variant++) models.set(`car${variant}`, carModel(variant));
  models.set('lamp', lampModel());
  models.set('bench', benchModel());
  const cube = new MeshBuilder();
  cube.box([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], C(1, 1, 1), 102);
  models.set('cube', cube.finish());
  for (let team = 0; team < 2; team++) {
    models.set(`hull${team}`, tankModels('hull', team));
    models.set(`turret${team}`, tankModels('turret', team));
    models.set(`gun${team}`, tankModels('gun', team));
  }
  return models;
}
