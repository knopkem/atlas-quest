/** Deterministic shoreline repairs for areas where OSM water polygons cover verified building land. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function applyLandPatches(mapOutput, patches) {
  const manifestPath = join(mapOutput, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const cs = manifest.terrain.cellSize;
  const minX = manifest.world.minX;
  const minZ = manifest.world.minZ;
  for (const ref of manifest.terrain.chunks) {
    const path = join(mapOutput, ref.path);
    const bytes = readFileSync(path);
    const w = bytes.readUInt16LE(6);
    const h = bytes.readUInt16LE(8);
    const cellCount = w * h;
    const kindOffset = 16 + cellCount * 2;
    let changed = 0;
    for (let i = 0; i < cellCount; i++) {
      const zIndex = Math.floor(i / w);
      const xIndex = i % w;
      const worldX = minX + (ref.x * manifest.terrain.chunkCells + xIndex + 0.5) * cs;
      const worldZ = minZ + (ref.z * manifest.terrain.chunkCells + zIndex + 0.5) * cs;
      for (const patch of patches) {
        const inside = patch.width
          ? Math.abs(worldX - patch.x) <= patch.width / 2 && Math.abs(worldZ - patch.z) <= patch.depth / 2
          : Math.hypot(worldX - patch.x, worldZ - patch.z) <= patch.radius;
        if (inside && bytes[kindOffset + i] === 6) {
          bytes[kindOffset + i] = patch.kind ?? 0;
          changed++;
        }
      }
    }
    if (changed > 0) {
      writeFileSync(path, bytes);
      ref.sha256 = createHash('sha256').update(bytes).digest('hex');
      ref.byteLength = bytes.byteLength;
    }
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
