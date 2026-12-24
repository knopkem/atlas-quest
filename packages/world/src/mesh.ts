import type { Vec3 } from '@atlas/core';

export interface VertexColor {
  r: number;
  g: number;
  b: number;
}

/** 12-float vertex: position, normal, uv, color, material kind. */
export const VERTEX_STRIDE_FLOATS = 12;

export class MeshBuilder {
  private readonly vertices: number[] = [];
  private readonly indices: number[] = [];

  get vertexCount(): number {
    return this.vertices.length / VERTEX_STRIDE_FLOATS;
  }

  get triangleIndexCount(): number {
    return this.indices.length;
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, normal: Vec3, color: VertexColor, kind: number): void {
    const width = Math.max(0.001, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    const height = Math.max(0.001, Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]));
    this.quadUv(a, b, c, d, normal, color, kind, [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ]);
  }

  quadUv(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d: Vec3,
    normal: Vec3,
    color: VertexColor,
    kind: number,
    uvs: Array<[number, number]>,
  ): void {
    if (this.vertexCount >= 16_000_000) throw new Error('Mesh vertex limit exceeded');
    const base = this.vertexCount;
    const points = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      const p = points[i]!;
      const uv = uvs[i]!;
      this.vertices.push(
        p[0],
        p[1],
        p[2],
        normal[0],
        normal[1],
        normal[2],
        uv[0] * this.uvScaleX,
        uv[1] * this.uvScaleY,
        color.r,
        color.g,
        color.b,
        kind,
      );
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  uvScaleX = 1;
  uvScaleY = 1;

  box(min: Vec3, max: Vec3, color: VertexColor, kind = 0): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], color, kind);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], color, kind);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], color, kind);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], color, kind);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], color, kind);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], color, kind);
  }

  finish(): { vertices: Float32Array; indices: Uint32Array } {
    return {
      vertices: new Float32Array(this.vertices),
      indices: new Uint32Array(this.indices),
    };
  }
}
