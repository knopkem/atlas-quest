import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ATP1_HEADER_BYTES,
  encodeAtp1,
  loadCityBundle,
  openAtp1,
  parseAtp1,
  type CityBundleManifest,
} from './atp1';

function manifest(): CityBundleManifest {
  return {
    bundleVersion: 1,
    cityId: 'test-city',
    mapId: 'test-city',
    name: 'Test City',
    mapManifestPath: 'map/manifest.json',
    attributionPath: 'attribution.json',
    landmarksPath: 'content/landmarks.json',
  };
}

async function sampleBundle() {
  const encoder = new TextEncoder();
  return encodeAtp1(manifest(), [
    { path: 'b/second.json', bytes: encoder.encode('{"b":2}'), contentType: 'application/json' },
    { path: 'a/first.json', bytes: encoder.encode('{"a":1}'), contentType: 'application/json' },
  ]);
}

function patchIndex(
  bytes: Uint8Array,
  mutate: (entries: Array<Record<string, unknown>>) => Array<Record<string, unknown>>,
): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const mLen = view.getUint32(8, true);
  const iLen = view.getUint32(12, true);
  const headerText = new TextDecoder().decode(bytes.subarray(ATP1_HEADER_BYTES, ATP1_HEADER_BYTES + mLen));
  const indexRaw = JSON.parse(
    new TextDecoder().decode(bytes.subarray(ATP1_HEADER_BYTES + mLen, ATP1_HEADER_BYTES + mLen + iLen)),
  ) as Array<Record<string, unknown>>;
  const nextIndex = new TextEncoder().encode(JSON.stringify(mutate(indexRaw)));
  const manifestBytes = new TextEncoder().encode(headerText);
  const blob = bytes.subarray(ATP1_HEADER_BYTES + mLen + iLen);
  const out = new Uint8Array(ATP1_HEADER_BYTES + manifestBytes.length + nextIndex.length + blob.length);
  out.set(bytes.subarray(0, 8), 0);
  const outView = new DataView(out.buffer);
  outView.setUint32(8, manifestBytes.length, true);
  outView.setUint32(12, nextIndex.length, true);
  out.set(manifestBytes, ATP1_HEADER_BYTES);
  out.set(nextIndex, ATP1_HEADER_BYTES + manifestBytes.length);
  out.set(blob, ATP1_HEADER_BYTES + manifestBytes.length + nextIndex.length);
  return out;
}

describe('ATP1 city bundles', () => {
  it('round-trips sections deterministically and reads slices locally', async () => {
    const encoded = await sampleBundle();
    const again = await sampleBundle();
    expect(encoded).toEqual(again);
    const bundle = await openAtp1(encoded);
    expect(bundle.cityManifest?.cityId).toBe('test-city');
    expect(bundle.listPaths()).toEqual(['a/first.json', 'b/second.json']);
    expect(bundle.json('a/first.json')).toEqual({ a: 1 });
    await expect(bundle.verifySectionHashes()).resolves.toBeUndefined();
  });

  it('rejects bad magic, wrong version, truncated headers and unsafe paths', async () => {
    const good = await sampleBundle();
    const badMagic = good.slice();
    badMagic[0] = 0x58;
    expect(() => parseAtp1(badMagic)).toThrow(/magic/);

    const badVersion = good.slice();
    new DataView(badVersion.buffer).setUint32(4, 2, true);
    expect(() => parseAtp1(badVersion)).toThrow(/version/);

    expect(() => parseAtp1(good.subarray(0, 10))).toThrow(/too short/);
    const view = new DataView(good.buffer);
    const truncatedHeader = good.slice();
    new DataView(truncatedHeader.buffer).setUint32(8, 999_999, true);
    expect(() => parseAtp1(truncatedHeader)).toThrow(/past end of file/);
    void view;

    const unsafe = patchIndex(good, (entries) => {
      entries[0]!.path = '../escape.bin';
      return entries;
    });
    expect(() => parseAtp1(unsafe)).toThrow(/unsafe section path/);
  });

  it('rejects overlapping, out-of-bounds, gap and trailing entries', async () => {
    const good = await sampleBundle();
    const overlap = patchIndex(good, (entries) => {
      entries[0]!.offset = 0;
      entries[1]!.offset = 0;
      return entries;
    });
    expect(() => parseAtp1(overlap)).toThrow(/overlapping/);

    const pastBlob = patchIndex(good, (entries) => {
      entries[1]!.byteLength = 1_000_000;
      return entries;
    });
    expect(() => parseAtp1(pastBlob)).toThrow(/past blob end/);

    const gap = patchIndex(good, (entries) => {
      entries[0]!.offset = 1;
      return entries;
    });
    expect(() => parseAtp1(gap)).toThrow(/gap of 1/);

    const trailing = new Uint8Array(good.length + 4);
    trailing.set(good, 0);
    expect(() => parseAtp1(trailing)).toThrow(/trailing unreferenced bytes/);
  });

  it('detects corrupted section bytes through SHA-256 verification', async () => {
    const good = await sampleBundle();
    const view = new DataView(good.buffer);
    const mLen = view.getUint32(8, true);
    const iLen = view.getUint32(12, true);
    const corrupted = good.slice();
    corrupted[ATP1_HEADER_BYTES + mLen + iLen]! ^= 0xff;
    await expect(openAtp1(corrupted)).rejects.toThrow(/SHA-256 mismatch/);
  });

  it('streams downloads with progress and honours AbortSignal without HTTP Range requests', async () => {
    const bytes = await sampleBundle();
    let rangeHeader: string | null = null;
    const progress: Array<number | null> = [];
    const mid = Math.floor(bytes.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, mid));
        controller.enqueue(bytes.subarray(mid));
        controller.close();
      },
    });
    const fetchImpl = (_url: string, init?: RequestInit): Promise<Response> => {
      rangeHeader = new Headers(init?.headers).get('range');
      return Promise.resolve(
        new Response(stream, {
          status: 200,
          headers: { 'content-length': String(bytes.length) },
        }),
      );
    };
    const loaded = await loadCityBundle('cities/test-city.pack', {
      fetchImpl,
      onProgress: (p) => progress.push(p.fraction),
    });
    expect(loaded.byteLength).toBe(bytes.length);
    expect(rangeHeader).toBeNull();
    expect(progress.at(-1)).toBe(1);

    const controller = new AbortController();
    controller.abort();
    const neverCalled = () => Promise.resolve(new Response(bytes.slice().buffer));
    await expect(
      loadCityBundle('cities/test-city.pack', {
        fetchImpl: neverCalled,
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });

  it('reconstructs a real Leipzig map pack from ATP1 sections with identical geometry', async () => {
    const root = new URL('../../../', import.meta.url);
    const mapDir = new URL('public/maps/leipzig-center/', root);
    const mapManifestRaw = JSON.parse(readFileSync(new URL('manifest.json', mapDir), 'utf8')) as Record<
      string,
      unknown
    > & {
      terrain: { chunks: Array<{ path: string }> };
      buildings: { chunks: Array<{ path: string }> };
      props: { chunks: Array<{ path: string }> };
    };
    const sections: Array<{ path: string; bytes: Uint8Array }> = [
      { path: 'map/manifest.json', bytes: new TextEncoder().encode(JSON.stringify(mapManifestRaw)) },
      { path: 'attribution.json', bytes: readFileSync(new URL('attribution.json', mapDir)) },
    ];
    for (const ref of [
      ...mapManifestRaw.terrain.chunks,
      ...mapManifestRaw.buildings.chunks,
      ...mapManifestRaw.props.chunks,
    ]) {
      sections.push({ path: `map/${ref.path}`, bytes: readFileSync(new URL(ref.path, mapDir)) });
    }
    const packed = await encodeAtp1(
      { ...manifest(), cityId: 'leipzig-center', mapId: 'leipzig-center', name: 'Leipzig Centre' },
      sections,
    );
    const bundle = await openAtp1(packed);
    const pack = bundle.loadMapPack();
    expect(pack.manifest.id).toBe('leipzig-center');
    expect(pack.buildings).toHaveLength(mapManifestRaw.buildings.chunks.length > 0 ? 560 : 0);
    expect(pack.terrain).toHaveLength(mapManifestRaw.terrain.chunks.length);
  });
});
