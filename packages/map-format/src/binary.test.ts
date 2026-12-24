import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeBuildingChunk, decodePropChunk, decodeTerrainChunk } from './binary';
import { parseMapManifest, parseMapRegistry } from './manifest';

const root = new URL('../../..', import.meta.url);

describe('map format readers', () => {
  it('decodes all Leipzig and Prague chunks and validates their manifests', () => {
    const registry = parseMapRegistry(
      JSON.parse(readFileSync(new URL('public/maps/index.json', root), 'utf8')),
    );
    expect(registry.maps).toHaveLength(2);
    for (const entry of registry.maps) {
      const directory = new URL(`public/maps/${entry.id}/`, root);
      const manifest = parseMapManifest(
        JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8')),
      );
      for (const ref of manifest.terrain.chunks) {
        const bytes = new Uint8Array(readFileSync(new URL(ref.path, directory)));
        expect(bytes.byteLength).toBe(ref.byteLength);
        expect(decodeTerrainChunk(bytes, ref.x, ref.z).width).toBeGreaterThan(0);
      }
      let buildings = 0;
      for (const ref of manifest.buildings.chunks) {
        buildings += decodeBuildingChunk(
          new Uint8Array(readFileSync(new URL(ref.path, directory))),
          ref.path,
        ).length;
      }
      expect(buildings).toBe(manifest.buildings.totalCount);
      let props = 0;
      for (const ref of manifest.props.chunks) {
        props += decodePropChunk(new Uint8Array(readFileSync(new URL(ref.path, directory))), ref.path).length;
      }
      expect(props).toBe(manifest.props.totalCount);
    }
  });

  it('decodes directional roof payloads for every built-in city', () => {
    const registry = parseMapRegistry(
      JSON.parse(readFileSync(new URL('public/maps/index.json', root), 'utf8')),
    );
    for (const entry of registry.maps) {
      const directory = new URL(`public/maps/${entry.id}/`, root);
      const manifest = parseMapManifest(
        JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8')),
      );
      expect(manifest.features?.referenceGround ?? false).toBe(entry.id === 'leipzig-center');
      const ref = manifest.buildings.chunks[0]!;
      const building = decodeBuildingChunk(
        new Uint8Array(readFileSync(new URL(ref.path, directory))),
        ref.path,
      )[0]!;
      expect(building.flags).toBe(1);
      expect(building.roofEdges).toHaveLength(building.nx * building.nz * 4);
      expect(building.roofMaterials).toHaveLength(building.nx * building.nz);
      expect(building.roofPalette).toHaveLength(33);
    }
  });

  it('rejects traversal paths and corrupt lengths', () => {
    const bad: { terrain: { chunks: Array<{ path: string }> } } = JSON.parse(
      readFileSync(new URL('public/maps/leipzig-center/manifest.json', root), 'utf8'),
    ) as { terrain: { chunks: Array<{ path: string }> } };
    bad.terrain.chunks[0]!.path = '../secret.bin';
    expect(() => parseMapManifest(bad)).toThrow();
    expect(() => decodeTerrainChunk(new Uint8Array([1, 2, 3]), 0, 0)).toThrow();
  });
});
