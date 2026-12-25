import type { BuildingRecord } from '@atlas/map-format';
import type { Vec3 } from '@atlas/core';
import { MeshBuilder, type VertexColor } from './mesh';

export const STORY = { masonry: 3, skeleton: 4 } as const;

const REFERENCE_CORNERS = [
  [0, 1, 2, 3, 0, -1],
  [2, 3, 0, 1, 0, 1],
  [0, 2, 1, 3, -1, 0],
  [1, 3, 0, 2, 1, 0],
] as const;
const REFERENCE_DIRECTIONS = [
  [0, 0, -1],
  [0, 0, 1],
  [-1, 0, 0],
  [1, 0, 0],
] as const;
const REFERENCE_BOTTOM = -2;

function linearByte(byte: number): number {
  return (byte / 255) ** 2;
}

function wallColor(record: BuildingRecord): VertexColor {
  return {
    r: linearByte(record.color[0]),
    g: linearByte(record.color[1]),
    b: linearByte(record.color[2]),
  };
}

function roofColor(record: BuildingRecord): VertexColor {
  return {
    r: linearByte(record.roofColor[0]),
    g: linearByte(record.roofColor[1]),
    b: linearByte(record.roofColor[2]),
  };
}

export class Building {
  readonly id: number;
  readonly originX: number;
  readonly originZ: number;
  readonly cos: number;
  readonly sin: number;
  readonly nx: number;
  readonly nz: number;
  readonly baseY: number;
  readonly style: number;
  readonly color: VertexColor;
  readonly roofColor: VertexColor;
  readonly seed: number;
  readonly flags: number;
  readonly initialHeights: Uint8Array;
  readonly roofEdges: Uint8Array | null;
  readonly roofMaterials: Uint8Array | null;
  readonly roofPalette: Uint8Array | null;
  readonly maxHeight: number;
  readonly storyHeight: number;
  readonly skeleton: boolean;
  readonly boundingRadius: number;
  meshDirty = true;
  voxelVersion = 0;

  constructor(record: BuildingRecord) {
    this.id = record.id;
    this.originX = record.originX;
    this.originZ = record.originZ;
    this.cos = record.cos;
    this.sin = record.sin;
    this.nx = record.nx;
    this.nz = record.nz;
    this.baseY = record.baseY;
    this.style = record.style;
    this.color = wallColor(record);
    this.roofColor = roofColor(record);
    this.seed = record.seed;
    this.flags = record.flags ?? 0;
    this.initialHeights = record.heights.slice();
    this.roofEdges = record.roofEdges?.slice() ?? null;
    this.roofMaterials = record.roofMaterials?.slice() ?? null;
    this.roofPalette = record.roofPalette?.slice() ?? null;
    this.skeleton = this.style === 2 || this.style === 9 || this.style === 10;
    this.storyHeight = this.skeleton ? STORY.skeleton : STORY.masonry;
    let maximum = 0;
    for (const height of record.heights) maximum = Math.max(maximum, height);
    this.maxHeight = maximum;
    this.boundingRadius = Math.hypot(this.nx, this.nz) * 0.5 + 5;
  }

  toLocal(x: number, z: number): [number, number] {
    const dx = x - this.originX;
    const dz = z - this.originZ;
    return [dx * this.cos - dz * this.sin + this.nx * 0.5, dx * this.sin + dz * this.cos + this.nz * 0.5];
  }

  toWorld(u: number, v: number, y = 0): Vec3 {
    const a = u - this.nx * 0.5;
    const b = v - this.nz * 0.5;
    return [
      this.originX + a * this.cos + b * this.sin,
      this.baseY + y,
      this.originZ - a * this.sin + b * this.cos,
    ];
  }

  localDirection(x: number, z: number): Vec3 {
    return [x * this.cos + z * this.sin, 0, -x * this.sin + z * this.cos];
  }

  containsLocal(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.nx && z < this.nz;
  }

  columnHeight(x: number, z: number): number {
    if (!this.containsLocal(x, z)) return 0;
    return this.initialHeights[Math.floor(z) * this.nx + Math.floor(x)]!;
  }

  solidWorld(x: number, y: number, z: number): boolean {
    const [u, v] = this.toLocal(x, z);
    if (!this.containsLocal(Math.floor(u), Math.floor(v))) return false;
    const localY = y - this.baseY;
    if (localY < 0 || localY > this.columnHeight(u, v)) return false;
    return true;
  }

  private referenceRoofHeight(x: number, z: number, edge: number): number {
    const index = z * this.nx + x;
    const edges = this.roofEdges!;
    let minimum = 255;
    for (let side = 0; side < 4; side++) minimum = Math.min(minimum, edges[index * 4 + side]!);
    const wall = this.initialHeights[index]! - (minimum >> 2);
    return wall + edges[index * 4 + edge]! * 0.25;
  }

  private referenceRoofColor(material: number): VertexColor {
    const palette = this.roofPalette!;
    const offset = Math.min(material, 10) * 3;
    return {
      r: linearByte(palette[offset]!),
      g: linearByte(palette[offset + 1]!),
      b: linearByte(palette[offset + 2]!),
    };
  }

  private referenceMesh(): { vertices: Float32Array; indices: Uint32Array } {
    const builder = new MeshBuilder();
    const materials = this.roofMaterials!;
    const hasCell = (x: number, z: number): boolean =>
      x >= 0 && z >= 0 && x < this.nx && z < this.nz && this.initialHeights[z * this.nx + x]! > 0;
    const roofQuad = (
      x0: number,
      x1: number,
      z: number,
      a: number,
      b: number,
      c: number,
      d: number,
    ): void => {
      const rx = x1 - x0;
      const ry = d - a;
      const qy = b - c;
      let nx = -ry - qy;
      let ny = 2 * rx;
      let nz = rx * qy - ry * rx;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
      const normal = this.localDirection(nx, nz);
      normal[1] = ny;
      builder.quadUv(
        this.toWorld(x0, z, a),
        this.toWorld(x1, z, b),
        this.toWorld(x1, z + 1, d),
        this.toWorld(x0, z + 1, c),
        normal,
        this.referenceRoofColor(materials[z * this.nx + x0]!),
        17,
        [
          [x0, z],
          [x1, z],
          [x1, z + 1],
          [x0, z + 1],
        ],
      );
    };
    const wallQuad = (
      side: number,
      from: number,
      to: number,
      across: number,
      bottom0: number,
      bottom1: number,
      top0: number,
      top1: number,
    ): void => {
      const direction = REFERENCE_DIRECTIONS[side]!;
      const ax = side < 2 ? from : across;
      const az = side < 2 ? across : from;
      const bx = side < 2 ? to : across;
      const bz = side < 2 ? across : to;
      builder.quadUv(
        this.toWorld(ax, az, bottom0),
        this.toWorld(ax, az, top0),
        this.toWorld(bx, bz, top1),
        this.toWorld(bx, bz, bottom1),
        this.localDirection(direction[0], direction[2]),
        this.color,
        16,
        [
          [from, bottom0],
          [from, top0],
          [to, top1],
          [to, bottom1],
        ],
      );
    };

    for (let z = 0; z < this.nz; z++) {
      for (let x = 0; x < this.nx;) {
        const index = z * this.nx + x;
        if (this.initialHeights[index] === 0) {
          x++;
          continue;
        }
        let end = x + 1;
        const d0 = this.roofEdges![index * 4]!;
        const d2 = this.roofEdges![index * 4 + 2]!;
        if (this.roofEdges![index * 4 + 1] === d0 && this.roofEdges![index * 4 + 3] === d2) {
          while (end < this.nx) {
            const next = z * this.nx + end;
            if (
              this.initialHeights[next] !== this.initialHeights[index] ||
              materials[next] !== materials[index] ||
              this.roofEdges![next * 4] !== d0 ||
              this.roofEdges![next * 4 + 1] !== d0 ||
              this.roofEdges![next * 4 + 2] !== d2 ||
              this.roofEdges![next * 4 + 3] !== d2
            )
              break;
            end++;
          }
        }
        roofQuad(
          x,
          end,
          z,
          this.referenceRoofHeight(x, z, 0),
          this.referenceRoofHeight(end - 1, z, 1),
          this.referenceRoofHeight(x, z, 2),
          this.referenceRoofHeight(end - 1, z, 3),
        );
        x = end;
      }
    }

    for (let side = 0; side < 4; side++) {
      const corner = REFERENCE_CORNERS[side]!;
      const alongX = side < 2;
      const limit = alongX ? this.nx : this.nz;
      const crossLimit = alongX ? this.nz : this.nx;
      for (let across = 0; across < crossLimit; across++) {
        let run = -1;
        let runBottom = 0;
        let runTop = 0;
        for (let along = 0; along <= limit; along++) {
          let open = false;
          let bottom0 = 0;
          let bottom1 = 0;
          let top0 = 0;
          let top1 = 0;
          if (along < limit) {
            const x = alongX ? along : across;
            const z = alongX ? across : along;
            if (hasCell(x, z)) {
              top0 = this.referenceRoofHeight(x, z, corner[0]);
              top1 = this.referenceRoofHeight(x, z, corner[1]);
              const bx = x + corner[4];
              const bz = z + corner[5];
              bottom0 = REFERENCE_BOTTOM;
              bottom1 = REFERENCE_BOTTOM;
              if (hasCell(bx, bz)) {
                bottom0 = Math.min(this.referenceRoofHeight(bx, bz, corner[2]), top0);
                bottom1 = Math.min(this.referenceRoofHeight(bx, bz, corner[3]), top1);
              }
              open = top0 > bottom0 + 0.01 || top1 > bottom1 + 0.01;
            }
          }
          const smooth = open && top0 === top1 && bottom0 === bottom1;
          const position = across + (side === 1 || side === 3 ? 1 : 0);
          if (run >= 0 && !(smooth && top0 === runTop && bottom0 === runBottom)) {
            wallQuad(side, run, along, position, runBottom, runBottom, runTop, runTop);
            run = -1;
          }
          if (smooth && run < 0) {
            run = along;
            runBottom = bottom0;
            runTop = top0;
          } else if (open && !smooth) {
            wallQuad(side, along, along + 1, position, bottom0, bottom1, top0, top1);
          }
        }
      }
    }
    return builder.finish();
  }

  mesh(): { vertices: Float32Array; indices: Uint32Array } {
    if ((this.flags & 1) !== 0 && this.roofEdges && this.roofMaterials && this.roofPalette) {
      return this.referenceMesh();
    }
    const builder = new MeshBuilder();
    const cornerTop = (x: number, z: number, fallback: number): number => {
      let sum = 0;
      let count = 0;
      for (let dz = -1; dz <= 0; dz++) {
        for (let dx = -1; dx <= 0; dx++) {
          const height = this.columnHeight(x + dx, z + dz);
          if (height > 0) {
            sum += height;
            count++;
          }
        }
      }
      return count > 0 ? sum / count : fallback;
    };
    for (let z = 0; z < this.nz; z++) {
      for (let x = 0; x < this.nx; x++) {
        const height = this.initialHeights[z * this.nx + x]!;
        if (height === 0) continue;
        const h00 = cornerTop(x, z, height);
        const h10 = cornerTop(x + 1, z, height);
        const h11 = cornerTop(x + 1, z + 1, height);
        const h01 = cornerTop(x, z + 1, height);
        const emitWall = (
          u0: number,
          v0: number,
          u1: number,
          v1: number,
          top0: number,
          top1: number,
          nx: number,
          nz: number,
          neighbourHeight: number,
        ): void => {
          if (top0 <= neighbourHeight && top1 <= neighbourHeight) return;
          builder.quad(
            this.toWorld(u0, v0, neighbourHeight),
            this.toWorld(u1, v1, neighbourHeight),
            this.toWorld(u1, v1, top1),
            this.toWorld(u0, v0, top0),
            this.localDirection(nx, nz),
            this.color,
            16,
          );
        };
        const topA = this.toWorld(x, z + 1, h01);
        const topB = this.toWorld(x + 1, z + 1, h11);
        const topC = this.toWorld(x + 1, z, h10);
        const topD = this.toWorld(x, z, h00);
        const e1 = [topB[0] - topA[0], topB[1] - topA[1], topB[2] - topA[2]] as Vec3;
        const e2 = [topD[0] - topA[0], topD[1] - topA[1], topD[2] - topA[2]] as Vec3;
        let normal: Vec3 = [
          e1[1] * e2[2] - e1[2] * e2[1],
          e1[2] * e2[0] - e1[0] * e2[2],
          e1[0] * e2[1] - e1[1] * e2[0],
        ];
        if (normal[1] < 0) normal = [-normal[0], -normal[1], -normal[2]];
        const length = Math.hypot(...normal) || 1;
        normal = [normal[0] / length, normal[1] / length, normal[2] / length];
        builder.quad(topA, topB, topC, topD, normal, this.roofColor, 17);
        emitWall(x, z, x + 1, z, h00, h10, 0, -1, this.columnHeight(x, z - 1));
        emitWall(x + 1, z + 1, x, z + 1, h11, h01, 0, 1, this.columnHeight(x, z + 1));
        emitWall(x, z + 1, x, z, h01, h00, -1, 0, this.columnHeight(x - 1, z));
        emitWall(x + 1, z, x + 1, z + 1, h10, h11, 1, 0, this.columnHeight(x + 1, z));
      }
    }
    if ((this.flags & 1) === 0) this.addRoofDetails(builder);
    return builder.finish();
  }

  private addRoofDetails(builder: MeshBuilder): void {
    const dark: VertexColor = { r: 0.035, g: 0.035, b: 0.04 };
    const brick: VertexColor = { r: 0.18, g: 0.09, b: 0.05 };
    const skylight: VertexColor = { r: 0.02, g: 0.04, b: 0.055 };
    const vent: VertexColor = { r: 0.11, g: 0.105, b: 0.095 };
    const hash = (x: number, z: number, salt: number): number => {
      let value = (this.seed ^ Math.imul(x + 11, 374761393) ^ Math.imul(z + 17, 668265263) ^ salt) >>> 0;
      value = Math.imul(value ^ (value >>> 13), 1274126177) >>> 0;
      return value ^ (value >>> 16);
    };
    const isFlatStyle = this.style === 1 || this.style === 2 || this.style === 4 || this.style === 10;
    const step = isFlatStyle ? 7 : 6;
    for (let z = 1; z < this.nz - 1; z += step) {
      for (let x = 1; x < this.nx - 1; x += step) {
        const height = this.initialHeights[z * this.nx + x]!;
        if (height < 4) continue;
        const selector = hash(x, z, 73);
        if (isFlatStyle) {
          if (selector % 5 === 0) {
            // Small framed roof skylight with a dark inset glass top.
            builder.box(
              this.toWorld(x - 0.2, z - 0.35, height + 0.02),
              this.toWorld(x + 1.2, z + 0.75, height + 0.28),
              vent,
              100,
            );
            builder.box(
              this.toWorld(x - 0.05, z - 0.2, height + 0.28),
              this.toWorld(x + 1.05, z + 0.6, height + 0.36),
              skylight,
              100,
            );
          } else if (selector % 4 === 0) {
            builder.box(
              this.toWorld(x + 0.1, z, height),
              this.toWorld(x + 0.7, z + 0.55, height + 0.55),
              vent,
              100,
            );
            builder.box(
              this.toWorld(x + 0.05, z - 0.05, height + 0.55),
              this.toWorld(x + 0.75, z + 0.6, height + 0.65),
              dark,
              100,
            );
          }
        } else {
          if (selector % 7 === 0 && height > 7) {
            // Dormers sit on a pitched surface and are intentionally decorative, not collision voxels.
            builder.box(
              this.toWorld(x - 0.15, z - 0.25, height - 0.15),
              this.toWorld(x + 1.25, z + 0.75, height + 0.9),
              this.color,
              18,
            );
            builder.box(
              this.toWorld(x - 0.25, z - 0.35, height + 0.9),
              this.toWorld(x + 1.35, z + 0.85, height + 1.12),
              this.roofColor,
              17,
            );
            builder.box(
              this.toWorld(x + 0.2, z - 0.29, height + 0.05),
              this.toWorld(x + 0.9, z - 0.25, height + 0.65),
              dark,
              20,
            );
          }
          if (selector % 11 === 0) {
            builder.box(
              this.toWorld(x + 0.15, z + 0.1, height),
              this.toWorld(x + 0.65, z + 0.55, height + 1.05),
              brick,
              18,
            );
            builder.box(
              this.toWorld(x + 0.08, z + 0.03, height + 1.05),
              this.toWorld(x + 0.72, z + 0.62, height + 1.18),
              dark,
              100,
            );
          }
        }
      }
    }
  }
}
