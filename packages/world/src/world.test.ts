import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LoadedMapPack } from '@atlas/map-format';
import { parseMapManifest } from '@atlas/map-format';
import { decodeBuildingChunk, decodePropChunk, decodeTerrainChunk } from '@atlas/map-format';
import { CityWorld } from './world';
import { buildingOverlapsLandmark, landmarkWorldBounds } from './landmarks';

const root = new URL('../../../', import.meta.url);

function loadPraguePack(): LoadedMapPack {
  const dir = new URL('public/maps/prague-old-town/', root);
  const manifest = parseMapManifest(JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8')));
  return {
    manifest,
    terrain: manifest.terrain.chunks.map((ref) =>
      decodeTerrainChunk(new Uint8Array(readFileSync(new URL(ref.path, dir))), ref.x, ref.z),
    ),
    buildings: manifest.buildings.chunks.flatMap((ref) =>
      decodeBuildingChunk(new Uint8Array(readFileSync(new URL(ref.path, dir))), ref.path),
    ),
    props: manifest.props.chunks.flatMap((ref) =>
      decodePropChunk(new Uint8Array(readFileSync(new URL(ref.path, dir))), ref.path),
    ),
  };
}

describe('static CityWorld', () => {
  it('builds static city geometry with terrain and buildings', () => {
    const pack = loadPraguePack();
    const world = new CityWorld(pack);
    expect(world.buildings).toHaveLength(1331);
    expect(world.terrain.cellSize).toBe(0.5);
    const heights = world.terrain.height(0, 0);
    expect(Number.isFinite(heights)).toBe(true);
    const mesh = world.buildings[0]!.mesh();
    expect(mesh.vertices.length).toBeGreaterThan(0);
    expect(mesh.indices.length % 3).toBe(0);
  });

  it('suppresses generic envelopes that overlap an explicit landmark footprint', () => {
    const pack = loadPraguePack();
    const posX = -9.3,
      posZ = 83.8;
    const overlappingBefore = pack.buildings.filter(
      (b) => Math.hypot(b.originX - posX, b.originZ - posZ) < 10,
    );
    expect(overlappingBefore.length).toBeGreaterThan(0);
    const fp = {
      position: [posX, 0, posZ] as [number, number, number],
      yaw: 0,
      localMin: [-7, 0, -7] as [number, number, number],
      localMax: [7, 70, 7] as [number, number, number],
    };
    expect(buildingOverlapsLandmark(overlappingBefore[0]!, fp)).toBe(true);
    const world = new CityWorld(pack, [fp]);
    expect(world.buildings.length).toBeLessThan(pack.buildings.length);
    expect(world.buildingAt(posX, 5, posZ)).toBeNull();
    const bounds = landmarkWorldBounds(fp.position, fp.yaw, fp.localMin, fp.localMax);
    expect(bounds.max[1]).toBe(70);
  });

  it('applies optional extra clearance around landmark envelopes only for generic suppression', () => {
    const pack = loadPraguePack();
    const candidate = pack.buildings[0]!;
    const fp = {
      position: [candidate.originX + 60, 0, candidate.originZ] as [number, number, number],
      yaw: 0,
      localMin: [-5, 0, -5] as [number, number, number],
      localMax: [5, 20, 5] as [number, number, number],
    };
    expect(buildingOverlapsLandmark(candidate, fp)).toBe(false);
    expect(buildingOverlapsLandmark(candidate, { ...fp, clearanceRadius: 40 })).toBe(true);
  });
});
