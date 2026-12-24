import type { BuildingRecord } from '@atlas/map-format';
import type { Vec3 } from '@atlas/core';
import { MeshBuilder, type VertexColor } from './mesh';

export const Material = {
  Air: 0,
  Wall: 1,
  Ceiling: 2,
  Interior: 3,
  Pillar: 4,
  Glass: 5,
  Room: 9,
} as const;

export type MaterialValue = (typeof Material)[keyof typeof Material];

export const EFFECT = [0, 1.3, 1.05, 1.35, 0.72, 2.9, 1, 1, 1, 1] as const;
export const STORY = { masonry: 3, skeleton: 4 } as const;

const isSolidMaterial = (material: number): boolean =>
  material !== Material.Air && material !== Material.Room;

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
  voxels: Uint8Array | null = null;
  collapsed = false;
  removedMass = 0;
  initialMass = 1;
  initialSupport = 1;
  currentSupport = 1;
  private initialMassComputed = false;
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

  ensureVoxels(): Uint8Array {
    if (this.voxels) return this.voxels;
    const count = this.nx * this.nz * this.maxHeight;
    const voxels = new Uint8Array(count);
    const grid = this.nx * this.nz;
    let initialMass = 0;
    let initialSupport = 0;
    for (let z = 0; z < this.nz; z++) {
      for (let x = 0; x < this.nx; x++) {
        const cell = z * this.nx + x;
        const height = this.initialHeights[cell]!;
        if (height === 0) continue;
        let minimumNeighbour = height;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const neighbour = this.columnHeight(x + dx, z + dz);
          minimumNeighbour = Math.min(minimumNeighbour, neighbour);
        }
        const longHall = this.style === 4 || this.style === 5;
        const fx = longHall ? 9 : 7;
        const fz = longHall ? 9 : 6;
        let interior = x % fx === 0 || z % fz === 0;
        let pillar = false;
        if (this.skeleton) {
          const edgeX = this.columnHeight(x - 1, z) === 0 || this.columnHeight(x + 1, z) === 0;
          const edgeZ = this.columnHeight(x, z - 1) === 0 || this.columnHeight(x, z + 1) === 0;
          pillar =
            (x % 7 === 0 && z % 6 === 0) ||
            (edgeZ && x % 7 === 0) ||
            (edgeX && z % 6 === 0) ||
            (edgeX && edgeZ);
          interior =
            x % 21 >= 7 &&
            x % 21 <= 14 &&
            z % 18 >= 6 &&
            z % 18 <= 12 &&
            (x % 21 === 7 || x % 21 === 14 || z % 18 === 6 || z % 18 === 12);
        }
        for (let y = 0; y < height; y++) {
          let material: number = Material.Room;
          if (pillar) material = Material.Pillar;
          else if (y >= minimumNeighbour && (minimumNeighbour === 0 || height - minimumNeighbour > 2)) {
            material = this.skeleton && y > 0 && y < height - 1 ? Material.Glass : Material.Wall;
          } else if (
            y >= minimumNeighbour ||
            y === height - 1 ||
            y === 0 ||
            (y % this.storyHeight === 0 && !longHall)
          ) {
            material = Material.Ceiling;
          } else if (interior) material = Material.Interior;
          voxels[y * grid + cell] = material;
          if (material !== Material.Room && material !== Material.Glass) initialMass++;
          if (y === 1 && material !== Material.Room && material !== Material.Glass) initialSupport++;
        }
      }
    }
    this.voxels = voxels;
    this.initialMassComputed = true;
    this.initialMass = Math.max(1, initialMass);
    this.initialSupport = Math.max(1, initialSupport);
    this.currentSupport = this.initialSupport;
    return voxels;
  }

  get hasGeneratedInterior(): boolean {
    return this.initialMassComputed;
  }

  materialAtLocal(u: number, y: number, v: number): number {
    if (!this.containsLocal(Math.floor(u), Math.floor(v)) || y < 0 || y >= this.maxHeight)
      return Material.Air;
    const x = Math.floor(u);
    const z = Math.floor(v);
    if (this.voxels) return this.voxels[Math.floor(y) * this.nx * this.nz + z * this.nx + x]!;
    const height = this.initialHeights[z * this.nx + x]!;
    return y < height ? Material.Wall : Material.Air;
  }

  solidLocal(u: number, y: number, v: number): boolean {
    return isSolidMaterial(this.materialAtLocal(u, y, v));
  }

  solidWorld(x: number, y: number, z: number): boolean {
    const [u, v] = this.toLocal(x, z);
    if (!this.containsLocal(Math.floor(u), Math.floor(v))) return false;
    const localY = y - this.baseY;
    if (localY < 0 || localY >= this.maxHeight + 2) return false;
    return this.solidLocal(u, localY, v);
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
    if (!this.voxels && (this.flags & 1) !== 0 && this.roofEdges && this.roofMaterials && this.roofPalette) {
      return this.referenceMesh();
    }
    const builder = new MeshBuilder();
    if (!this.voxels) {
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

    const voxels = this.voxels;
    const grid = this.nx * this.nz;
    const get = (x: number, y: number, z: number): number => {
      if (!this.containsLocal(x, z) || y < 0 || y >= this.maxHeight) return Material.Air;
      return voxels[y * grid + z * this.nx + x]!;
    };
    const faceColors: Record<number, VertexColor> = {
      [Material.Wall]: this.color,
      [Material.Ceiling]: { r: 0.09, g: 0.085, b: 0.08 },
      [Material.Interior]: { r: 0.22, g: 0.19, b: 0.14 },
      [Material.Pillar]: { r: 0.15, g: 0.145, b: 0.14 },
      [Material.Glass]: { r: 0.06, g: 0.14, b: 0.17 },
    };
    for (let y = 0; y < this.maxHeight; y++) {
      for (let z = 0; z < this.nz; z++) {
        for (let x = 0; x < this.nx; x++) {
          const material = get(x, y, z);
          if (!isSolidMaterial(material)) continue;
          const color = faceColors[material] ?? this.color;
          const kind =
            material === Material.Glass
              ? 20
              : material === Material.Wall && y < (this.initialHeights[z * this.nx + x] ?? 0) - 1
                ? 21
                : 18;
          if (!isSolidMaterial(get(x, y, z + 1))) {
            builder.quad(
              this.toWorld(x, z + 1, y),
              this.toWorld(x + 1, z + 1, y),
              this.toWorld(x + 1, z + 1, y + 1),
              this.toWorld(x, z + 1, y + 1),
              this.localDirection(0, 1),
              color,
              kind,
            );
          }
          if (!isSolidMaterial(get(x, y, z - 1))) {
            builder.quad(
              this.toWorld(x + 1, z, y),
              this.toWorld(x, z, y),
              this.toWorld(x, z, y + 1),
              this.toWorld(x + 1, z, y + 1),
              this.localDirection(0, -1),
              color,
              kind,
            );
          }
          if (!isSolidMaterial(get(x - 1, y, z))) {
            builder.quad(
              this.toWorld(x, z + 1, y),
              this.toWorld(x, z, y),
              this.toWorld(x, z, y + 1),
              this.toWorld(x, z + 1, y + 1),
              this.localDirection(-1, 0),
              color,
              kind,
            );
          }
          if (!isSolidMaterial(get(x + 1, y, z))) {
            builder.quad(
              this.toWorld(x + 1, z, y),
              this.toWorld(x + 1, z + 1, y),
              this.toWorld(x + 1, z + 1, y + 1),
              this.toWorld(x + 1, z, y + 1),
              this.localDirection(1, 0),
              color,
              kind,
            );
          }
          if (!isSolidMaterial(get(x, y + 1, z))) {
            builder.quad(
              this.toWorld(x, z + 1, y + 1),
              this.toWorld(x + 1, z + 1, y + 1),
              this.toWorld(x + 1, z, y + 1),
              this.toWorld(x, z, y + 1),
              [0, 1, 0],
              material === Material.Ceiling ? color : this.roofColor,
              19,
            );
          }
          if (y > 0 && !isSolidMaterial(get(x, y - 1, z))) {
            builder.quad(
              this.toWorld(x, z, y),
              this.toWorld(x + 1, z, y),
              this.toWorld(x + 1, z + 1, y),
              this.toWorld(x, z + 1, y),
              [0, -1, 0],
              color,
              19,
            );
          }
        }
      }
    }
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

  reset(): void {
    this.voxels = null;
    this.collapsed = false;
    this.removedMass = 0;
    this.initialMass = 1;
    this.initialSupport = 1;
    this.currentSupport = 1;
    this.initialMassComputed = false;
    this.meshDirty = true;
    this.voxelVersion++;
  }
}
