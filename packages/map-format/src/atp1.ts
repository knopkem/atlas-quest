import { decodeBuildingChunk, decodePropChunk, decodeTerrainChunk, type LoadedMapPack } from './binary';
import { parseMapManifest } from './manifest';

export const ATP1_MAGIC = 'ATP1';
export const ATP1_VERSION = 1;
export const ATP1_HEADER_BYTES = 16;

export interface Atp1SectionEntry {
  path: string;
  /** Byte offset relative to the start of the binary section blob. */
  offset: number;
  byteLength: number;
  sha256: string;
  contentType?: string;
}

export interface CityBundleManifest {
  bundleVersion: 1;
  cityId: string;
  mapId: string;
  name: string;
  countryCode?: string;
  mapManifestPath: string;
  attributionPath: string;
  landmarksPath: string;
  blobByteLength?: number;
  [key: string]: unknown;
}

const HEX_64 = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertSafeSectionPath(path: string): void {
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    path.length > 240 ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('\0') ||
    path.split('/').some((part) => part === '' || part === '.' || part === '..' || part.trim() !== part)
  ) {
    throw new Error(`ATP1: unsafe section path ${JSON.stringify(path)}`);
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto SHA-256 is required to verify ATP1 bundles');
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Atp1Bundle {
  readonly manifest: Record<string, unknown>;
  readonly cityManifest: CityBundleManifest | null;
  readonly entries: readonly Atp1SectionEntry[];
  private readonly byPath = new Map<string, { entry: Atp1SectionEntry; start: number }>();
  private readonly source: Uint8Array;

  constructor(
    source: Uint8Array,
    manifest: Record<string, unknown>,
    entries: Atp1SectionEntry[],
    blobStart: number,
  ) {
    this.source = source;
    this.manifest = manifest;
    this.entries = entries;
    this.cityManifest = isCityBundleManifest(manifest) ? manifest : null;
    for (const entry of entries) {
      this.byPath.set(entry.path, { entry, start: blobStart + entry.offset });
    }
  }

  get byteLength(): number {
    return this.source.byteLength;
  }

  has(path: string): boolean {
    return this.byPath.has(path);
  }

  listPaths(prefix = ''): string[] {
    return this.entries
      .map((entry) => entry.path)
      .filter((path) => path.startsWith(prefix))
      .sort();
  }

  section(path: string): Uint8Array {
    const found = this.byPath.get(path);
    if (!found) throw new Error(`ATP1: missing section "${path}"`);
    return this.source.subarray(found.start, found.start + found.entry.byteLength);
  }

  text(path: string): string {
    return new TextDecoder('utf-8', { fatal: true }).decode(this.section(path));
  }

  json(path: string): unknown {
    try {
      return JSON.parse(this.text(path)) as unknown;
    } catch (error) {
      throw new Error(`ATP1: invalid JSON in section "${path}": ${String(error)}`);
    }
  }

  async verifySectionHashes(): Promise<void> {
    for (const entry of this.entries) {
      const digest = await sha256Hex(this.section(entry.path));
      if (digest !== entry.sha256) {
        throw new Error(`ATP1: SHA-256 mismatch in section "${entry.path}"`);
      }
    }
  }

  /** Decodes the embedded legacy map pack entirely from local section slices (no HTTP Range or extra requests). */
  loadMapPack(): LoadedMapPack {
    if (!this.cityManifest) throw new Error('ATP1: bundle is missing a city bundle manifest');
    const manifestPath = this.cityManifest.mapManifestPath;
    const mapManifest = parseMapManifest(this.json(manifestPath));
    const prefix = manifestPath.includes('/') ? manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1) : '';

    for (const chunk of mapManifest.terrain.chunks) {
      const section = this.section(prefix + chunk.path);
      if (section.byteLength !== chunk.byteLength)
        throw new Error(`ATP1: terrain section ${chunk.path} byte length mismatch`);
    }
    for (const group of [mapManifest.buildings.chunks, mapManifest.props.chunks]) {
      for (const chunk of group) {
        const section = this.section(prefix + chunk.path);
        if (section.byteLength !== chunk.byteLength)
          throw new Error(`ATP1: asset section ${chunk.path} byte length mismatch`);
      }
    }

    const terrain = mapManifest.terrain.chunks.map((ref) =>
      decodeTerrainChunk(this.section(prefix + ref.path), ref.x, ref.z),
    );
    const buildings = mapManifest.buildings.chunks.flatMap((ref) =>
      decodeBuildingChunk(this.section(prefix + ref.path), ref.path),
    );
    const props = mapManifest.props.chunks.flatMap((ref) =>
      decodePropChunk(this.section(prefix + ref.path), ref.path),
    );
    if (buildings.length !== mapManifest.buildings.totalCount)
      throw new Error('ATP1: loaded building count does not match embedded manifest');
    if (props.length !== mapManifest.props.totalCount)
      throw new Error('ATP1: loaded prop count does not match embedded manifest');
    return { manifest: mapManifest, terrain, buildings, props };
  }
}

export function isCityBundleManifest(value: Record<string, unknown>): value is CityBundleManifest {
  return (
    value.bundleVersion === 1 &&
    typeof value.cityId === 'string' &&
    typeof value.mapId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.mapManifestPath === 'string' &&
    typeof value.attributionPath === 'string' &&
    typeof value.landmarksPath === 'string'
  );
}

/** Structural ATP1 parser. Rejects bad magic/version, non-JSON headers, unsafe paths, overlaps, gaps and trailing bytes. */
export function parseAtp1(bytes: Uint8Array): Atp1Bundle {
  if (bytes.byteLength < ATP1_HEADER_BYTES)
    throw new Error(`ATP1: file too short (${bytes.byteLength} bytes)`);
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== ATP1_MAGIC) throw new Error(`ATP1: expected magic ATP1, found ${magic}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  if (version !== ATP1_VERSION) throw new Error(`ATP1: unsupported container version ${version}`);
  const manifestLength = view.getUint32(8, true);
  const indexLength = view.getUint32(12, true);
  const headerEnd = ATP1_HEADER_BYTES + manifestLength + indexLength;
  if (headerEnd > bytes.byteLength)
    throw new Error('ATP1: manifest or section index extends past end of file');

  const decoder = new TextDecoder('utf-8', { fatal: true });
  let manifest: unknown;
  let indexRaw: unknown;
  try {
    manifest = JSON.parse(
      decoder.decode(bytes.subarray(ATP1_HEADER_BYTES, ATP1_HEADER_BYTES + manifestLength)),
    ) as unknown;
  } catch {
    throw new Error('ATP1: manifest is not valid UTF-8 JSON');
  }
  try {
    indexRaw = JSON.parse(
      decoder.decode(bytes.subarray(ATP1_HEADER_BYTES + manifestLength, headerEnd)),
    ) as unknown;
  } catch {
    throw new Error('ATP1: section index is not valid UTF-8 JSON');
  }
  if (!isRecord(manifest)) throw new Error('ATP1: manifest must be a JSON object');
  if (!Array.isArray(indexRaw)) throw new Error('ATP1: section index must be an array');

  const blob = bytes.subarray(headerEnd);
  const seen = new Set<string>();
  const entries: Atp1SectionEntry[] = [];
  for (let i = 0; i < indexRaw.length; i++) {
    const raw = indexRaw[i] as unknown;
    if (!isRecord(raw)) throw new Error(`ATP1: index entry ${i} must be an object`);
    if (typeof raw.path !== 'string') throw new Error(`ATP1: index entry ${i} has no path`);
    assertSafeSectionPath(raw.path);
    if (seen.has(raw.path)) throw new Error(`ATP1: duplicate section path "${raw.path}"`);
    seen.add(raw.path);
    const { offset, byteLength, sha256 } = raw;
    if (!Number.isSafeInteger(offset) || (offset as number) < 0)
      throw new Error(`ATP1: invalid offset for "${raw.path}"`);
    if (!Number.isSafeInteger(byteLength) || (byteLength as number) < 0)
      throw new Error(`ATP1: invalid byteLength for "${raw.path}"`);
    if (typeof sha256 !== 'string' || !HEX_64.test(sha256))
      throw new Error(`ATP1: invalid sha256 for "${raw.path}"`);
    if ((offset as number) + (byteLength as number) > blob.byteLength)
      throw new Error(`ATP1: section "${raw.path}" extends past blob end`);
    const entry: Atp1SectionEntry = {
      path: raw.path,
      offset: offset as number,
      byteLength: byteLength as number,
      sha256,
    };
    if (raw.contentType !== undefined) {
      if (typeof raw.contentType !== 'string') throw new Error(`ATP1: invalid contentType`);
      entry.contentType = raw.contentType;
    }
    entries.push(entry);
  }

  const sorted = [...entries].sort((a, b) => a.offset - b.offset || a.path.localeCompare(b.path));
  let cursor = 0;
  for (const entry of sorted) {
    if (entry.offset !== cursor) {
      throw new Error(
        entry.offset > cursor
          ? `ATP1: gap of ${entry.offset - cursor} unreferenced bytes before "${entry.path}"`
          : `ATP1: overlapping section at "${entry.path}"`,
      );
    }
    cursor = entry.offset + entry.byteLength;
  }
  if (cursor !== blob.byteLength)
    throw new Error(`ATP1: ${blob.byteLength - cursor} trailing unreferenced bytes in blob`);

  return new Atp1Bundle(bytes, manifest, entries, headerEnd);
}

export async function openAtp1(
  bytes: Uint8Array,
  options: { verifyHashes?: boolean } = {},
): Promise<Atp1Bundle> {
  const bundle = parseAtp1(bytes);
  if (options.verifyHashes !== false) await bundle.verifySectionHashes();
  return bundle;
}

export interface EncodeSectionInput {
  path: string;
  bytes: Uint8Array;
  contentType?: string;
}

/** Deterministic ATP1 writer: sections are ordered by logical path and packed contiguously with zero padding gaps. */
export async function encodeAtp1(
  manifest: Record<string, unknown>,
  sections: readonly EncodeSectionInput[],
): Promise<Uint8Array> {
  const sorted = [...sections].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const seen = new Set<string>();
  const entries: Atp1SectionEntry[] = [];
  let offset = 0;
  for (const item of sorted) {
    assertSafeSectionPath(item.path);
    if (seen.has(item.path)) throw new Error(`ATP1: duplicate section path "${item.path}"`);
    seen.add(item.path);
    const entry: Atp1SectionEntry = {
      path: item.path,
      offset,
      byteLength: item.bytes.byteLength,
      sha256: await sha256Hex(item.bytes),
    };
    if (item.contentType !== undefined) entry.contentType = item.contentType;
    entries.push(entry);
    offset += item.bytes.byteLength;
  }

  const fullManifest: Record<string, unknown> = { ...manifest };
  if (isCityBundleManifest(manifest) || manifest.bundleVersion === 1) fullManifest.blobByteLength = offset;
  const encoder = new TextEncoder();
  const manifestBytes = encoder.encode(JSON.stringify(fullManifest));
  const indexBytes = encoder.encode(JSON.stringify(entries));
  const total = ATP1_HEADER_BYTES + manifestBytes.byteLength + indexBytes.byteLength + offset;
  const out = new Uint8Array(total);
  out.set([0x41, 0x54, 0x50, 0x31], 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, ATP1_VERSION, true);
  view.setUint32(8, manifestBytes.byteLength, true);
  view.setUint32(12, indexBytes.byteLength, true);
  out.set(manifestBytes, ATP1_HEADER_BYTES);
  out.set(indexBytes, ATP1_HEADER_BYTES + manifestBytes.byteLength);
  let cursor = headerEndOf(out);
  for (const item of sorted) {
    out.set(item.bytes, cursor);
    cursor += item.bytes.byteLength;
  }
  return out;
}

function headerEndOf(out: Uint8Array): number {
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  return ATP1_HEADER_BYTES + view.getUint32(8, true) + view.getUint32(12, true);
}

export interface BundleFetchProgress {
  loadedBytes: number;
  totalBytes: number | null;
  fraction: number | null;
}

export interface LoadCityBundleOptions {
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  signal?: AbortSignal;
  verifyHashes?: boolean;
  expectedByteLength?: number;
  expectedSha256?: string;
  onProgress?: (progress: BundleFetchProgress) => void;
}

/** Downloads the whole per-city bundle (with streaming progress), never relying on HTTP Range support. */
export async function loadCityBundle(url: string, options: LoadCityBundleOptions = {}): Promise<Atp1Bundle> {
  const fetchImpl =
    options.fetchImpl ?? ((input: string, init?: RequestInit) => globalThis.fetch(input, init));
  let response: Response;
  try {
    response = await fetchImpl(url, options.signal ? { signal: options.signal } : {});
  } catch (error) {
    if (options.signal?.aborted) throw new DOMException('City loading cancelled', 'AbortError');
    throw new Error(`Unable to download city bundle (${url}): ${String(error)}`);
  }
  if (!response.ok) throw new Error(`Unable to download city bundle (${url}): HTTP ${response.status}`);

  const totalHeader = response.headers.get('content-length');
  const parsedTotal = totalHeader ? Number(totalHeader) : Number.NaN;
  const totalBytes = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : null;
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  if (response.body) {
    const reader = response.body.getReader();
    try {
      for (;;) {
        if (options.signal?.aborted) {
          await reader.cancel().catch(() => undefined);
          throw new DOMException('City loading cancelled', 'AbortError');
        }
        const result = await reader.read();
        if (result.done) break;
        const chunk = new Uint8Array(result.value);
        chunks.push(chunk);
        loadedBytes += chunk.byteLength;
        options.onProgress?.({
          loadedBytes,
          totalBytes,
          fraction: totalBytes ? Math.min(1, loadedBytes / totalBytes) : null,
        });
      }
    } finally {
      reader.releaseLock();
    }
  } else {
    const buffer = await response.arrayBuffer();
    chunks.push(new Uint8Array(buffer));
    loadedBytes = buffer.byteLength;
    options.onProgress?.({
      loadedBytes,
      totalBytes: totalBytes ?? loadedBytes,
      fraction: 1,
    });
  }

  if (options.signal?.aborted) throw new DOMException('City loading cancelled', 'AbortError');
  const all = new Uint8Array(loadedBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    all.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  options.onProgress?.({ loadedBytes, totalBytes, fraction: 1 });
  if (options.expectedByteLength !== undefined && all.byteLength !== options.expectedByteLength)
    throw new Error(
      `ATP1: bundle size ${all.byteLength} differs from expected ${options.expectedByteLength}`,
    );
  if (options.expectedSha256) {
    const digest = await sha256Hex(all);
    if (digest !== options.expectedSha256) throw new Error('ATP1: whole-bundle SHA-256 mismatch');
  }
  return openAtp1(all, { verifyHashes: options.verifyHashes ?? true });
}

export function contentTypeForSection(path: string): string {
  if (path.endsWith('.json')) return 'application/json';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}
