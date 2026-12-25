import type { MapManifest, TerrainChunkData } from '@atlas/map-format';
import { clamp } from '@atlas/core';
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
  readonly sourceBrightness: Float32Array;
  readonly kinds: Uint8Array;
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
    this.markAllDirty();
  }

  markAllDirty(): void {
    const cxCount = Math.ceil(this.width / this.chunkCells);
    const czCount = Math.ceil(this.rows / this.chunkCells);
    for (let cz = 0; cz < czCount; cz++) {
      for (let cx = 0; cx < cxCount; cx++) this.dirtyChunks.add(`${cx},${cz}`);
    }
  }

  index(x: number, z: number): number {
    const ix = clamp(Math.floor(x), 0, this.width - 1);
    const iz = clamp(Math.floor(z), 0, this.rows - 1);
    return iz * this.width + ix;
  }

  rawHeight(x: number, z: number): number {
    const gx = Math.floor((x - this.minX) / this.cellSize);
    const gz = Math.floor((z - this.minZ) / this.cellSize);
    return this.heights[this.index(gx, gz)]!;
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
        const color: VertexColor = baseColor;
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
