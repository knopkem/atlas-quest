import { parseMapManifest, type MapManifest } from './manifest';

export interface TerrainChunkData {
  cx: number;
  cz: number;
  width: number;
  height: number;
  /** Heights in metres, row-major. */
  heights: Float32Array;
  /** Ground kind per cell, row-major. */
  kinds: Uint8Array;
}

export interface BuildingRecord {
  id: number;
  originX: number;
  originZ: number;
  cos: number;
  sin: number;
  nx: number;
  nz: number;
  baseY: number;
  style: number;
  color: [number, number, number];
  roofColor: [number, number, number];
  seed: number;
  flags?: number;
  heights: Uint8Array;
  roofEdges?: Uint8Array;
  roofMaterials?: Uint8Array;
  roofPalette?: Uint8Array;
}

export const PropKind = {
  Tree: 1,
  Car: 2,
  Lamp: 3,
  Bench: 4,
} as const;
export type PropKindValue = (typeof PropKind)[keyof typeof PropKind];

export interface PropRecord {
  x: number;
  z: number;
  baseHeight: number;
  yaw: number;
  kind: PropKindValue;
  variant: number;
  colorIndex: number;
  flags: number;
  scale: number;
}

export interface LoadedMapPack {
  manifest: MapManifest;
  terrain: TerrainChunkData[];
  buildings: BuildingRecord[];
  props: PropRecord[];
}

class Reader {
  readonly view: DataView;
  offset = 0;

  constructor(
    private readonly bytes: Uint8Array,
    private readonly label: string,
  ) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get remaining(): number {
    return this.bytes.byteLength - this.offset;
  }

  ensure(count: number): void {
    if (count < 0 || this.offset + count > this.bytes.byteLength) {
      throw new Error(
        `${this.label}: truncated at byte ${this.offset} (needed ${count}, remaining ${this.remaining})`,
      );
    }
  }

  magic(expected: string): void {
    this.ensure(4);
    const actual = String.fromCharCode(...this.bytes.subarray(this.offset, this.offset + 4));
    this.offset += 4;
    if (actual !== expected) throw new Error(`${this.label}: expected magic ${expected}, found ${actual}`);
  }

  u8(): number {
    this.ensure(1);
    return this.view.getUint8(this.offset++);
  }

  u16(): number {
    this.ensure(2);
    const value = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return value;
  }

  u32(): number {
    this.ensure(4);
    const value = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return value;
  }

  i16(): number {
    this.ensure(2);
    const value = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return value;
  }

  f32(): number {
    this.ensure(4);
    const value = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    if (!Number.isFinite(value)) throw new Error(`${this.label}: non-finite float at ${this.offset - 4}`);
    return value;
  }

  end(): void {
    if (this.remaining !== 0) throw new Error(`${this.label}: ${this.remaining} trailing bytes`);
  }
}

export function decodeTerrainChunk(bytes: Uint8Array, cx: number, cz: number): TerrainChunkData {
  const r = new Reader(bytes, `terrain chunk ${cx},${cz}`);
  r.magic('TRN1');
  const version = r.u16();
  if (version !== 1) throw new Error(`Unsupported terrain version ${version}`);
  const width = r.u16();
  const height = r.u16();
  r.u16();
  const count = width * height;
  if (width === 0 || height === 0 || r.remaining !== count * 3) {
    throw new Error(`terrain chunk ${cx},${cz}: invalid byte length ${r.remaining} for ${width}x${height}`);
  }
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i++) heights[i] = r.i16() / 4;
  const kinds = new Uint8Array(count);
  for (let i = 0; i < count; i++) kinds[i] = r.u8();
  r.end();
  return { cx, cz, width, height, heights, kinds };
}

export function decodeBuildingChunk(bytes: Uint8Array, label = 'building chunk'): BuildingRecord[] {
  const r = new Reader(bytes, label);
  r.magic('BLD1');
  if (r.u16() !== 1) throw new Error(`${label}: unsupported version`);
  const count = r.u16();
  const result: BuildingRecord[] = [];
  for (let index = 0; index < count; index++) {
    const id = r.u32();
    const originX = r.f32();
    const originZ = r.f32();
    const cos = r.f32();
    const sin = r.f32();
    const nx = r.u16();
    const nz = r.u16();
    const baseY = r.f32();
    const style = r.u8();
    const red = r.u8();
    const green = r.u8();
    const blue = r.u8();
    const roofRed = r.u8();
    const roofGreen = r.u8();
    const roofBlue = r.u8();
    const flags = r.u8();
    const seed = r.u32();
    const cells = nx * nz;
    if (nx === 0 || nz === 0 || nx > 512 || nz > 512 || Math.abs(Math.hypot(cos, sin) - 1) > 1e-3) {
      throw new Error(`${label}: invalid building record ${index}`);
    }
    const takeBytes = (count: number): Uint8Array => {
      r.ensure(count);
      const bytes = new Uint8Array(
        r.view.buffer.slice(r.view.byteOffset + r.offset, r.view.byteOffset + r.offset + count),
      );
      r.offset += count;
      return bytes;
    };
    const record: BuildingRecord = {
      id,
      originX,
      originZ,
      cos,
      sin,
      nx,
      nz,
      baseY,
      style,
      color: [red, green, blue],
      roofColor: [roofRed, roofGreen, roofBlue],
      seed,
      flags,
      heights: takeBytes(cells),
    };
    if ((flags & 1) !== 0) {
      record.roofEdges = takeBytes(cells * 4);
      record.roofMaterials = takeBytes(cells);
      record.roofPalette = takeBytes(33);
    }
    result.push(record);
  }
  r.end();
  return result;
}

const VALID_PROPS = new Set<number>([1, 2, 3, 4]);

export function decodePropChunk(bytes: Uint8Array, label = 'prop chunk'): PropRecord[] {
  const r = new Reader(bytes, label);
  r.magic('PRP1');
  if (r.u16() !== 1) throw new Error(`${label}: unsupported version`);
  const count = r.u16();
  if (r.remaining !== count * 24) throw new Error(`${label}: invalid byte length for ${count} records`);
  const result: PropRecord[] = [];
  for (let index = 0; index < count; index++) {
    const x = r.f32();
    const z = r.f32();
    const baseHeight = r.f32();
    const yaw = r.f32();
    const kind = r.u8();
    if (!VALID_PROPS.has(kind)) throw new Error(`${label}: invalid prop kind ${kind}`);
    result.push({
      x,
      z,
      baseHeight,
      yaw,
      kind: kind as PropKindValue,
      variant: r.u8(),
      colorIndex: r.u8(),
      flags: r.u8(),
      scale: r.f32(),
    });
  }
  r.end();
  return result;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type FetchLike = (input: string) => Promise<Response>;

async function fetchBytes(
  url: string,
  expectedLength: number,
  expectedSha256: string,
  fetchImpl: FetchLike,
  verifyHashes: boolean,
): Promise<Uint8Array> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength !== expectedLength) {
    throw new Error(`${url}: expected ${expectedLength} bytes, received ${buffer.byteLength}`);
  }
  const bytes = new Uint8Array(buffer);
  if (verifyHashes) {
    const digest = await sha256Hex(bytes);
    if (digest !== expectedSha256) throw new Error(`${url}: SHA-256 mismatch`);
  }
  return bytes;
}

export async function loadMapPack(
  manifestUrl: string,
  options: { fetchImpl?: FetchLike; verifyHashes?: boolean } = {},
): Promise<LoadedMapPack> {
  const fetchImpl = options.fetchImpl ?? ((url: string) => fetch(url));
  const verifyHashes = options.verifyHashes ?? Boolean(globalThis.crypto?.subtle);
  const response = await fetchImpl(manifestUrl);
  if (!response.ok) throw new Error(`Failed to load ${manifestUrl}: HTTP ${response.status}`);
  const manifest = parseMapManifest(await response.json());
  const baseOrigin =
    typeof globalThis.location !== 'undefined' ? globalThis.location.href : 'http://localhost/';
  const base = new URL('.', new URL(manifestUrl, baseOrigin)).href;

  const [terrain, buildingChunks, propChunks] = await Promise.all([
    Promise.all(
      manifest.terrain.chunks.map(async (ref) => {
        const bytes = await fetchBytes(base + ref.path, ref.byteLength, ref.sha256, fetchImpl, verifyHashes);
        return decodeTerrainChunk(bytes, ref.x, ref.z);
      }),
    ),
    Promise.all(
      manifest.buildings.chunks.map(async (ref) =>
        decodeBuildingChunk(
          await fetchBytes(base + ref.path, ref.byteLength, ref.sha256, fetchImpl, verifyHashes),
          ref.path,
        ),
      ),
    ),
    Promise.all(
      manifest.props.chunks.map(async (ref) =>
        decodePropChunk(
          await fetchBytes(base + ref.path, ref.byteLength, ref.sha256, fetchImpl, verifyHashes),
          ref.path,
        ),
      ),
    ),
  ]);

  const buildings = buildingChunks.flat();
  const props = propChunks.flat();
  if (buildings.length !== manifest.buildings.totalCount) throw new Error('Loaded building count mismatch');
  if (props.length !== manifest.props.totalCount) throw new Error('Loaded prop count mismatch');
  return { manifest, terrain, buildings, props };
}
