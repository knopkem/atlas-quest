import { describe, expect, it } from 'vitest';
import type { BuildingRecord, LoadedMapPack, MapManifest } from '@atlas/map-format';
import { SeededRandom } from '@atlas/core';
import { Building } from './building';
import { Terrain } from './terrain';
import { GameWorld } from './world';

const manifest: MapManifest = {
  formatVersion: 1,
  generatorVersion: 'test',
  id: 'test-map',
  name: 'Test Map',
  generatedAt: '2026-01-01T00:00:00Z',
  contentHash: '0'.repeat(64),
  seed: 1,
  bounds: { west: 0, south: 0, east: 0.01, north: 0.01, centerLon: 0.005, centerLat: 0.005 },
  projection: {
    name: 'local-tangent',
    centerLon: 0.005,
    centerLat: 0.005,
    equatorialRadiusMetres: 6371008.8,
  },
  world: { minX: -64, minZ: -64, width: 128, depth: 128, minHeight: 0, maxHeight: 0 },
  terrain: { cellSize: 1, width: 128, height: 128, chunkCells: 128, chunks: [] },
  buildings: { chunkSizeMetres: 128, totalCount: 0, chunks: [] },
  props: { chunkSizeMetres: 128, totalCount: 0, chunks: [] },
  spawns: [
    { x: -40, z: -40, heading: 0 },
    { x: 40, z: 40, heading: 3 },
  ],
  attributionFile: 'attribution.json',
};

function record(nx = 12, nz = 10, height = 15): BuildingRecord {
  return {
    id: 1,
    originX: 0,
    originZ: 0,
    cos: 1,
    sin: 0,
    nx,
    nz,
    baseY: 0,
    style: 0,
    color: [200, 190, 170],
    roofColor: [160, 90, 70],
    seed: 7,
    heights: new Uint8Array(nx * nz).fill(height),
  };
}

describe('voxel building damage', () => {
  it('creates interior materials lazily and destroys a local hole', () => {
    const building = new Building(record());
    expect(building.voxels).toBeNull();
    expect(building.solidWorld(0, 5, 4.5)).toBe(true);
    building.ensureVoxels();
    expect(building.voxels).not.toBeNull();
    expect(building.solidWorld(0, 5, 4.5)).toBe(true);
    const pack = { manifest, terrain: [], buildings: [record()], props: [] } as unknown as LoadedMapPack;
    const world = new GameWorld(pack);
    const target = world.buildings[0]!;
    const result = world.damageBuilding(target, [5.4, 5, 0], [1, 0, 0], 123);
    expect(result.removedVoxels).toBeGreaterThan(10);
    expect(target.solidWorld(5.4, 5, 0)).toBe(false);
    expect(target.solidWorld(0, 5, -4.5)).toBe(true);
  });

  it('produces identical damage for the same seed and position', () => {
    const make = () => {
      const pack = {
        manifest,
        terrain: [],
        buildings: [record(16, 16, 18)],
        props: [],
      } as unknown as LoadedMapPack;
      const world = new GameWorld(pack);
      world.damageBuilding(world.buildings[0]!, [8, 8, 0], [1, 0, 0], 999);
      world.damageBuilding(world.buildings[0]!, [8, 9, 2], [1, 0, 0], 1001);
      return world.buildings[0]!.voxels!.slice();
    };
    expect(make()).toEqual(make());
  });

  it('can propagate localized damage into a structural collapse', () => {
    const pack = {
      manifest,
      terrain: [],
      buildings: [{ ...record(18, 18, 24), seed: 19 }],
      props: [],
    } as unknown as LoadedMapPack;
    const world = new GameWorld(pack);
    const target = world.buildings[0]!;
    let collapsed = false;
    for (let index = 0; index < 40 && !collapsed; index++) {
      const angle = (index / 8) * Math.PI * 2;
      const x = target.originX + Math.cos(angle) * 5;
      const z = target.originZ + Math.sin(angle) * 5;
      const result = world.damageBuilding(target, [x, 2.5 + (index % 4), z], [1, 0, 0], 2000 + index * 97);
      collapsed = result.collapsedAll;
    }
    expect(collapsed).toBe(true);
    expect(target.collapsed).toBe(true);
  });

  it('craters terrain deterministically', () => {
    const pack = { manifest, terrain: [], buildings: [], props: [] } as unknown as LoadedMapPack;
    const world = new GameWorld(pack);
    world.terrain.crater(0, 0, 2, 1, new SeededRandom(4));
    expect(world.terrain.height(0, 0)).toBeLessThan(0);
  });

  it('animates directional tree falls and crushes cars only once', () => {
    const props = [
      { x: -1, z: 0, baseHeight: 0, yaw: 0, kind: 1, variant: 0, colorIndex: 0, flags: 0, scale: 10 },
      { x: 1, z: 0, baseHeight: 0, yaw: 0, kind: 2, variant: 0, colorIndex: 0, flags: 0, scale: 1 },
    ];
    const pack = { manifest, terrain: [], buildings: [], props } as unknown as LoadedMapPack;
    const world = new GameWorld(pack);
    const hits: number[] = [];
    world.flattenProps(0, 0, 3, hits, 1, 0);
    expect(hits).toEqual([0, 1]);
    expect(world.propTiltAt(0)).toBe(0);
    expect(world.propFallDirectionXAt(0)).toBe(1);
    expect(world.propFallDirectionZAt(0)).toBe(0);
    expect(world.isPropOccupied(1)).toBe(true);

    world.updateProps(0.5);
    expect(world.propTiltAt(0)).toBeGreaterThan(0);
    expect(world.propTiltAt(0)).toBeLessThan(1.5);
    world.updateProps(10);
    expect(world.propTiltAt(0)).toBe(1.5);
    world.flattenProps(0, 0, 3, hits, 1, 0);
    expect(hits).toEqual([]);

    world.reset();
    expect(world.propTiltAt(0)).toBe(0);
    expect(world.isPropOccupied(1)).toBe(false);
  });

  it('preserves directional reference roof heights and facade UVs', () => {
    const building = new Building({
      ...record(2, 1, 10),
      flags: 1,
      roofEdges: new Uint8Array([0, 4, 0, 4, 0, 4, 0, 4]),
      roofMaterials: new Uint8Array([1, 1]),
      roofPalette: new Uint8Array(33).fill(128),
    });
    const mesh = building.mesh();
    const raisedEdge = Array.from({ length: mesh.vertices.length / 12 }, (_, index) => {
      const offset = index * 12;
      return { y: mesh.vertices[offset + 1], u: mesh.vertices[offset + 6], v: mesh.vertices[offset + 7] };
    }).find((vertex) => vertex.y === 11);
    expect(raisedEdge).toBeDefined();
    expect(raisedEdge!.u).toBeGreaterThan(0);
    expect(raisedEdge!.v).toBe(0);
  });

  it('decodes reference ground kind and aerial brightness per cell', () => {
    const terrain = new Terrain({ ...manifest, features: { referenceGround: true } }, [
      {
        cx: 0,
        cz: 0,
        width: 2,
        height: 1,
        heights: new Float32Array([0, 0]),
        kinds: new Uint8Array([0x3b, 0x48]),
      },
    ]);
    expect(terrain.kinds[0]).toBe(131);
    expect(terrain.sourceBrightness[0]).toBeCloseTo(1.15);
    expect(terrain.kind(manifest.world.minX + 0.25, manifest.world.minZ + 0.25)).toBe(3);
    expect(terrain.kinds[1]).toBe(132);
    expect(terrain.sourceBrightness[1]).toBeCloseTo(1.0);
  });
});
