/**
 * LMR1 — compact explicit-landmark mesh format (little-endian, metre units, Y-up).
 *
 * Header (48 bytes):
 *   0  u8[4]  magic "LMR1"
 *   4  u32    version = 1
 *   8  u32    vertexCount
 *   12 u32    indexCount (multiple of 3)
 *   16 u32    materialCount (1..256)
 *   20 u32    flags (0)
 *   24 f32[6] minX, minY, minZ, maxX, maxY, maxZ (local metres)
 *
 * Material table (materialCount × 4 bytes): r, g, b (sRGB bytes), kind (default 120).
 * Vertices (vertexCount × 20 bytes):
 *   f32[3] position, i8[3] normal, u8 pad, u16 materialIndex, u16 reserved (0).
 * Indices (indexCount × u32): triangle vertex indices.
 */

export const LMR1_MAGIC = 'LMR1';
export const LMR1_VERSION = 1;
export const LMR1_HEADER_BYTES = 48;
export const LMR1_VERTEX_BYTES = 20;
export const LMR1_KIND_LANDMARK = 120;

export interface LmrMaterial {
  r: number;
  g: number;
  b: number;
  kind: number;
}

export interface LmrMesh {
  bounds: { min: [number, number, number]; max: [number, number, number] };
  materials: LmrMaterial[];
  /** Ready for renderer upload: 12 floats per vertex (pos3, normal3, uv2, linearColor3, kind). */
  vertices: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
}

export function decodeLmr1(bytes: Uint8Array): LmrMesh {
  if (bytes.byteLength < LMR1_HEADER_BYTES)
    throw new Error(`LMR1: truncated header (${bytes.byteLength} bytes)`);
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== LMR1_MAGIC) throw new Error(`LMR1: expected magic LMR1, found ${magic}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  if (version !== LMR1_VERSION) throw new Error(`LMR1: unsupported version ${version}`);
  const vertexCount = view.getUint32(8, true);
  const indexCount = view.getUint32(12, true);
  const materialCount = view.getUint32(16, true);
  const flags = view.getUint32(20, true);
  if (vertexCount === 0 || vertexCount > 2_000_000)
    throw new Error(`LMR1: invalid vertexCount ${vertexCount}`);
  if (indexCount < 3 || indexCount % 3 !== 0 || indexCount > 6_000_000)
    throw new Error(`LMR1: invalid indexCount ${indexCount}`);
  if (materialCount === 0 || materialCount > 256)
    throw new Error(`LMR1: invalid materialCount ${materialCount}`);
  if (flags !== 0) throw new Error(`LMR1: unsupported flags ${flags}`);

  const expected = LMR1_HEADER_BYTES + materialCount * 4 + vertexCount * LMR1_VERTEX_BYTES + indexCount * 4;
  if (bytes.byteLength !== expected)
    throw new Error(`LMR1: expected ${expected} bytes, found ${bytes.byteLength}`);

  const min: [number, number, number] = [
    view.getFloat32(24, true),
    view.getFloat32(28, true),
    view.getFloat32(32, true),
  ];
  const max: [number, number, number] = [
    view.getFloat32(36, true),
    view.getFloat32(40, true),
    view.getFloat32(44, true),
  ];
  for (let axis = 0; axis < 3; axis++) {
    if (!Number.isFinite(min[axis]) || !Number.isFinite(max[axis]) || min[axis]! > max[axis]!)
      throw new Error('LMR1: invalid declared bounds');
  }

  const materials: LmrMaterial[] = [];
  let cursor = LMR1_HEADER_BYTES;
  for (let m = 0; m < materialCount; m++) {
    materials.push({
      r: bytes[cursor]!,
      g: bytes[cursor + 1]!,
      b: bytes[cursor + 2]!,
      kind: bytes[cursor + 3]! || LMR1_KIND_LANDMARK,
    });
    cursor += 4;
  }

  const vertices = new Float32Array(vertexCount * 12);
  let computedMinX = Infinity,
    computedMinY = Infinity,
    computedMinZ = Infinity;
  let computedMaxX = -Infinity,
    computedMaxY = -Infinity,
    computedMaxZ = -Infinity;
  for (let v = 0; v < vertexCount; v++) {
    const x = view.getFloat32(cursor, true);
    const y = view.getFloat32(cursor + 4, true);
    const z = view.getFloat32(cursor + 8, true);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z))
      throw new Error(`LMR1: non-finite vertex position at ${v}`);
    const nx = view.getInt8(cursor + 12) / 127;
    const ny = view.getInt8(cursor + 13) / 127;
    const nz = view.getInt8(cursor + 14) / 127;
    const materialIndex = view.getUint16(cursor + 16, true);
    if (materialIndex >= materialCount)
      throw new Error(`LMR1: material index ${materialIndex} out of range at vertex ${v}`);
    const material = materials[materialIndex]!;
    const out = v * 12;
    vertices[out] = x;
    vertices[out + 1] = y;
    vertices[out + 2] = z;
    vertices[out + 3] = nx;
    vertices[out + 4] = ny;
    vertices[out + 5] = nz;
    // Planar UV fallback (unused by landmark kind >= 102 in the fragment shader).
    vertices[out + 6] = x * 0.1;
    vertices[out + 7] = y * 0.1;
    vertices[out + 8] = (material.r / 255) ** 2;
    vertices[out + 9] = (material.g / 255) ** 2;
    vertices[out + 10] = (material.b / 255) ** 2;
    vertices[out + 11] = material.kind;
    cursor += LMR1_VERTEX_BYTES;

    computedMinX = Math.min(computedMinX, x);
    computedMinY = Math.min(computedMinY, y);
    computedMinZ = Math.min(computedMinZ, z);
    computedMaxX = Math.max(computedMaxX, x);
    computedMaxY = Math.max(computedMaxY, y);
    computedMaxZ = Math.max(computedMaxZ, z);
  }
  const checkBounds = [
    [min[0], computedMinX, max[0], computedMaxX],
    [min[1], computedMinY, max[1], computedMaxY],
    [min[2], computedMinZ, max[2], computedMaxZ],
  ];
  for (const [dMin, cMin, dMax, cMax] of checkBounds) {
    if (Math.abs(dMin! - cMin!) > 0.01 || Math.abs(dMax! - cMax!) > 0.01)
      throw new Error('LMR1: declared bounds do not match vertex positions');
  }

  const indices = new Uint32Array(indexCount);
  for (let i = 0; i < indexCount; i++) {
    const index = view.getUint32(cursor, true);
    if (index >= vertexCount) throw new Error(`LMR1: index ${index} >= vertexCount at ${i}`);
    indices[i] = index;
    cursor += 4;
  }
  return {
    bounds: { min, max },
    materials,
    vertices,
    indices,
    triangleCount: indexCount / 3,
  };
}

export function encodeLmr1ForTest(
  positions: readonly [number, number, number][],
  normals: readonly [number, number, number][],
  indices: readonly number[],
  materials: readonly LmrMaterial[],
  materialIndices?: readonly number[],
): Uint8Array {
  if (positions.length !== normals.length) throw new Error('positions/normals mismatch');
  const usedMaterials = new Map<number, number>();
  for (let v = 0; v < positions.length; v++) {
    const m = materialIndices?.[v] ?? 0;
    if (!usedMaterials.has(m)) usedMaterials.set(m, usedMaterials.size);
  }
  const compactMaterials = [...usedMaterials.keys()].map((key) => materials[key]!);
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const [x, y, z] of positions) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  const total =
    LMR1_HEADER_BYTES +
    compactMaterials.length * 4 +
    positions.length * LMR1_VERTEX_BYTES +
    indices.length * 4;
  const out = new Uint8Array(total);
  out.set([0x4c, 0x4d, 0x52, 0x31], 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, 1, true);
  view.setUint32(8, positions.length, true);
  view.setUint32(12, indices.length, true);
  view.setUint32(16, compactMaterials.length, true);
  [minX, minY, minZ, maxX, maxY, maxZ].forEach((value, i) => view.setFloat32(24 + i * 4, value, true));
  let cursor = LMR1_HEADER_BYTES;
  for (const mat of compactMaterials) {
    out[cursor] = mat.r;
    out[cursor + 1] = mat.g;
    out[cursor + 2] = mat.b;
    out[cursor + 3] = mat.kind;
    cursor += 4;
  }
  positions.forEach(([x, y, z], v) => {
    view.setFloat32(cursor, x, true);
    view.setFloat32(cursor + 4, y, true);
    view.setFloat32(cursor + 8, z, true);
    view.setInt8(cursor + 12, Math.round(normals[v]![0] * 127));
    view.setInt8(cursor + 13, Math.round(normals[v]![1] * 127));
    view.setInt8(cursor + 14, Math.round(normals[v]![2] * 127));
    view.setUint16(cursor + 16, usedMaterials.get(materialIndices?.[v] ?? 0)!, true);
    cursor += LMR1_VERTEX_BYTES;
  });
  for (const index of indices) {
    view.setUint32(cursor, index, true);
    cursor += 4;
  }
  return out;
}
