import type { MapManifest, TerrainChunkData } from '@atlas/map-format';
import { clamp, type SeededRandom } from '@atlas/core';
import { MeshBuilder, type VertexColor } from './mesh';

export const GroundKind = {
  Grass: 0,
  Asphalt: 1,
  Pavement: 2,
  Plaza: 3,
  Courtyard: 4,
  RoadMarking: 5,
  Water: 6,
  Parking: 7,
  Forest: 8,
  Dirt: 9,
  Rail: 11,
  Cobble: 12,
  Scrub: 13,
  Garden: 14,
  Rubble: 15,
  ReferenceBase: 128,
} as const;

const REFERENCE_LOGICAL: Record<number, number> = {
  1: GroundKind.Asphalt,
  2: GroundKind.Pavement,
  3: GroundKind.Plaza,
  4: GroundKind.Courtyard,
  6: GroundKind.Water,
  7: GroundKind.Parking,
  8: GroundKind.Pavement,
  9: GroundKind.Dirt,
  10: GroundKind.Dirt,
  11: GroundKind.Rail,
  12: GroundKind.Cobble,
  13: GroundKind.Forest,
  14: GroundKind.Garden,
};

const COLORS: Record<number, VertexColor> = {
  0: { r: 0.085, g: 0.135, b: 0.035 },
  1: { r: 0.085, g: 0.082, b: 0.095 },
  2: { r: 0.22, g: 0.21, b: 0.19 },
  3: { r: 0.26, g: 0.23, b: 0.2 },
  4: { r: 0.17, g: 0.16, b: 0.14 },
  5: { r: 0.52, g: 0.51, b: 0.46 },
  6: { r: 0.03, g: 0.14, b: 0.24 },
  7: { r: 0.12, g: 0.115, b: 0.12 },
  8: { r: 0.055, g: 0.11, b: 0.028 },
  9: { r: 0.16, g: 0.1, b: 0.045 },
  11: { r: 0.11, g: 0.1, b: 0.095 },
  12: { r: 0.17, g: 0.15, b: 0.13 },
  13: { r: 0.11, g: 0.12, b: 0.04 },
  14: { r: 0.09, g: 0.14, b: 0.04 },
  15: { r: 0.19, g: 0.17, b: 0.14 },
};

export class Terrain {
  readonly width: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly chunkCells: number;
  readonly minX: number;
  readonly minZ: number;
  readonly heights: Float32Array;
  readonly originalHeights: Float32Array;
  readonly originalKinds: Uint8Array;
  readonly sourceBrightness: Float32Array;
  readonly kinds: Uint8Array;
  readonly scorch: Uint8Array;
  readonly dirtyChunks = new Set<string>();

  constructor(manifest: MapManifest, chunks: TerrainChunkData[]) {
    this.width = manifest.terrain.width;
    this.rows = manifest.terrain.height;
    this.cellSize = manifest.terrain.cellSize;
    this.chunkCells = manifest.terrain.chunkCells;
    this.minX = manifest.world.minX;
    this.minZ = manifest.world.minZ;
    const count = this.width * this.rows;
    this.heights = new Float32Array(count);
    this.kinds = new Uint8Array(count);
    this.scorch = new Uint8Array(count);
    for (const chunk of chunks) {
      const startX = chunk.cx * this.chunkCells;
      const startZ = chunk.cz * this.chunkCells;
      for (let z = 0; z < chunk.height; z++) {
        const targetRow = startZ + z;
        if (targetRow >= this.rows) break;
        const destination = targetRow * this.width + startX;
        const source = z * chunk.width;
        const copyLength = Math.min(chunk.width, this.width - startX);
        if (copyLength <= 0) continue;
        this.heights.set(chunk.heights.subarray(source, source + copyLength), destination);
        this.kinds.set(chunk.kinds.subarray(source, source + copyLength), destination);
      }
    }
    this.sourceBrightness = new Float32Array(count).fill(1);
    if (manifest.features?.referenceGround) {
      for (let index = 0; index < count; index++) {
        const source = this.kinds[index]!;
        this.kinds[index] = GroundKind.ReferenceBase + (source >> 4);
        this.sourceBrightness[index] = 0.6 + (source & 15) * 0.05;
      }
    }
    this.originalHeights = this.heights.slice();
    this.originalKinds = this.kinds.slice();
    this.markAllDirty();
  }

  markAllDirty(): void {
    const cxCount = Math.ceil(this.width / this.chunkCells);
    const czCount = Math.ceil(this.rows / this.chunkCells);
    for (let cz = 0; cz < czCount; cz++) {
      for (let cx = 0; cx < cxCount; cx++) this.dirtyChunks.add(`${cx},${cz}`);
    }
  }

  private markDirtyCells(x0: number, z0: number, x1: number, z1: number): void {
    const c0x = Math.max(0, Math.floor(x0 / this.chunkCells) - 1);
    const c1x = Math.min(Math.ceil(this.width / this.chunkCells) - 1, Math.floor(x1 / this.chunkCells) + 1);
    const c0z = Math.max(0, Math.floor(z0 / this.chunkCells) - 1);
    const c1z = Math.min(Math.ceil(this.rows / this.chunkCells) - 1, Math.floor(z1 / this.chunkCells) + 1);
    for (let cz = c0z; cz <= c1z; cz++) {
      for (let cx = c0x; cx <= c1x; cx++) this.dirtyChunks.add(`${cx},${cz}`);
    }
  }

  index(x: number, z: number): number {
    const ix = clamp(Math.floor(x), 0, this.width - 1);
    const iz = clamp(Math.floor(z), 0, this.rows - 1);
    return iz * this.width + ix;
  }

  rawHeight(x: number, z: number): number {
    return this.heights[this.index(x, z)]!;
  }

  height(x: number, z: number): number {
    const u = clamp((x - this.minX) / this.cellSize - 0.5, 0, this.width - 1.001);
    const v = clamp((z - this.minZ) / this.cellSize - 0.5, 0, this.rows - 1.001);
    const ix = Math.floor(u);
    const iz = Math.floor(v);
    const tx = u - ix;
    const tz = v - iz;
    const h00 = this.heights[iz * this.width + ix]!;
    const h10 = this.heights[iz * this.width + ix + 1]!;
    const h01 = this.heights[(iz + 1) * this.width + ix]!;
    const h11 = this.heights[(iz + 1) * this.width + ix + 1]!;
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  kind(x: number, z: number): number {
    const gx = (x - this.minX) / this.cellSize;
    const gz = (z - this.minZ) / this.cellSize;
    const kind = this.kinds[this.index(gx, gz)]!;
    if (kind < GroundKind.ReferenceBase) return kind;
    const source = kind - GroundKind.ReferenceBase;
    return REFERENCE_LOGICAL[source] ?? GroundKind.Grass;
  }

  crater(x: number, z: number, radius: number, depth: number, random: SeededRandom): void {
    const cx = Math.floor((x - this.minX) / this.cellSize);
    const cz = Math.floor((z - this.minZ) / this.cellSize);
    const extent = Math.ceil((radius + 1.5) / this.cellSize);
    const x0 = Math.max(1, cx - extent);
    const x1 = Math.min(this.width - 2, cx + extent);
    const z0 = Math.max(1, cz - extent);
    const z1 = Math.min(this.rows - 2, cz + extent);
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const wx = this.minX + (i + 0.5) * this.cellSize;
        const wz = this.minZ + (j + 0.5) * this.cellSize;
        const distance = Math.hypot(wx - x, wz - z) + random.range(-0.25, 0.25);
        const index = j * this.width + i;
        if (distance < radius) {
          const falloff = 1 - (distance * distance) / (radius * radius);
          this.heights[index] = Math.max(-2.5, Math.round((this.heights[index]! - depth * falloff) * 4) / 4);
          this.scorch[index] = Math.max(
            this.scorch[index]!,
            Math.round(220 * (1 - (0.5 * distance) / radius)),
          );
        } else if (distance < radius + 0.8) {
          this.scorch[index] = Math.max(this.scorch[index]!, Math.round(random.range(20, 90)));
          if (random.next() < 0.45) this.heights[index] = Math.min(20, this.heights[index]! + 0.25);
        }
      }
    }
    this.markDirtyCells(x0, z0, x1, z1);
  }

  addRubble(x: number, z: number, radius: number, amount: number): void {
    const cx = Math.floor((x - this.minX) / this.cellSize);
    const cz = Math.floor((z - this.minZ) / this.cellSize);
    const extent = Math.max(1, Math.ceil(radius / this.cellSize));
    const x0 = Math.max(1, cx - extent);
    const x1 = Math.min(this.width - 2, cx + extent);
    const z0 = Math.max(1, cz - extent);
    const z1 = Math.min(this.rows - 2, cz + extent);
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const wx = this.minX + (i + 0.5) * this.cellSize;
        const wz = this.minZ + (j + 0.5) * this.cellSize;
        const distance = Math.hypot(wx - x, wz - z);
        if (distance > radius) continue;
        const index = j * this.width + i;
        const addition = amount * (1 - distance / (radius + 0.01));
        this.heights[index] = Math.min(this.originalHeights[index]! + 3.2, this.heights[index]! + addition);
        if (this.heights[index] > this.originalHeights[index]! + 0.15) this.kinds[index] = GroundKind.Rubble;
        this.scorch[index] = 0;
      }
    }
    this.markDirtyCells(x0, z0, x1, z1);
  }

  reset(): void {
    this.heights.set(this.originalHeights);
    this.kinds.set(this.originalKinds);
    this.scorch.fill(0);
    this.markAllDirty();
  }

  chunkMesh(cx: number, cz: number): { vertices: Float32Array; indices: Uint32Array } {
    const builder = new MeshBuilder();
    const startX = cx * this.chunkCells;
    const startZ = cz * this.chunkCells;
    const endX = Math.min(startX + this.chunkCells, this.width);
    const endZ = Math.min(startZ + this.chunkCells, this.rows);
    const cell = this.cellSize;
    const minX = this.minX;
    const minZ = this.minZ;
    const h = (x: number, z: number): number => {
      if (x < 0 || z < 0 || x >= this.width || z >= this.rows) return 0;
      return this.heights[z * this.width + x]!;
    };

    // Merge runs of equal heights and kinds along each row.
    for (let z = startZ; z < endZ; z++) {
      let x = startX;
      while (x < endX) {
        const height = h(x, z);
        const kind = this.kinds[z * this.width + x]!;
        let runEnd = x + 1;
        while (runEnd < endX && h(runEnd, z) === height && this.kinds[z * this.width + runEnd] === kind)
          runEnd++;
        const x0 = minX + x * cell;
        const x1 = minX + runEnd * cell;
        const z0 = minZ + z * cell;
        const z1 = z0 + cell;
        const brightness = this.sourceBrightness[z * this.width + x]!;
        const baseColor =
          kind >= GroundKind.ReferenceBase
            ? { r: brightness, g: brightness, b: brightness }
            : (COLORS[kind] ?? COLORS[0]!);
        const burned = this.scorch[z * this.width + x]! / 255;
        const color: VertexColor = {
          r: baseColor.r * (1 - burned * 0.75),
          g: baseColor.g * (1 - burned * 0.8),
          b: baseColor.b * (1 - burned * 0.8),
        };
        builder.quad(
          [x0, height, z1],
          [x1, height, z1],
          [x1, height, z0],
          [x0, height, z0],
          [0, 1, 0],
          color,
          kind,
        );
        x = runEnd;
      }
    }

    for (let z = startZ; z <= endZ && z < this.rows; z++) {
      for (let x = startX; x < endX; x++) {
        const current = h(x, z);
        const north = h(x, z - 1);
        const south = h(x, z + 1);
        const west = h(x - 1, z);
        const east = h(x + 1, z);
        const x0 = minX + x * cell;
        const x1 = x0 + cell;
        const z0 = minZ + z * cell;
        const z1 = z0 + cell;
        const color: VertexColor = { r: 0.12, g: 0.11, b: 0.09 };
        if (current > north)
          builder.quad(
            [x0, north, z0],
            [x1, north, z0],
            [x1, current, z0],
            [x0, current, z0],
            [0, 0, -1],
            color,
            30,
          );
        if (current > south)
          builder.quad(
            [x1, south, z1],
            [x0, south, z1],
            [x0, current, z1],
            [x1, current, z1],
            [0, 0, 1],
            color,
            30,
          );
        if (current > west)
          builder.quad(
            [x0, west, z1],
            [x0, west, z0],
            [x0, current, z0],
            [x0, current, z1],
            [-1, 0, 0],
            color,
            30,
          );
        if (current > east)
          builder.quad(
            [x1, east, z0],
            [x1, east, z1],
            [x1, current, z1],
            [x1, current, z0],
            [1, 0, 0],
            color,
            30,
          );
      }
    }
    return builder.finish();
  }
}
