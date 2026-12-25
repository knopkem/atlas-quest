import { describe, expect, it } from 'vitest';
import { Atp1Bundle, encodeAtp1 } from './atp1';
import { CityBundleCache } from './bundle-cache';

function fakeBundle(id: string): Promise<Atp1Bundle> {
  return encodeAtp1(
    {
      bundleVersion: 1,
      cityId: id,
      mapId: id,
      name: id,
      mapManifestPath: 'm.json',
      attributionPath: 'a.json',
      landmarksPath: 'l.json',
    },
    [{ path: 'm.json', bytes: new TextEncoder().encode('{"id":"' + id + '"}') }],
  ).then((bytes) => new Atp1Bundle(bytes, { cityId: id }, [], 0));
}

describe('CityBundleCache', () => {
  it('deduplicates in-flight requests and caps resolved bundles at capacity with LRU eviction', async () => {
    const loadedUrls: string[] = [];
    const cache = new CityBundleCache({
      capacity: 2,
      baseUrl: 'http://localhost/nested/app/',
      loader: async (url) => {
        loadedUrls.push(url);
        return fakeBundle(url.split('/').pop()!);
      },
    });
    const [a1, a2] = await Promise.all([
      cache.load({ id: 'a', bundlePath: 'cities/a.pack' }),
      cache.load({ id: 'a', bundlePath: 'cities/a.pack' }),
    ]);
    expect(a1).toBe(a2);
    expect(loadedUrls).toEqual(['http://localhost/nested/app/cities/a.pack']);

    await cache.load({ id: 'b', bundlePath: 'cities/b.pack' });
    // Touch 'a' so 'b' is least-recently-used.
    cache.peek('a');
    await cache.load({ id: 'c', bundlePath: 'cities/c.pack' });
    expect(cache.resolvedCount).toBe(2);
    expect(cache.resolvedKeys()).toEqual(['a', 'c']);
    expect(cache.keys()).not.toContain('b');
  });

  it('aborts pending loads when the last subscriber cancels and reports progress', async () => {
    let observedSignal: AbortSignal | null = null;
    const fractions: Array<number | null> = [];
    const cache = new CityBundleCache({
      loader: (_url, opts) =>
        new Promise((_resolve, reject) => {
          observedSignal = opts.signal;
          opts.onProgress?.({ loadedBytes: 50, totalBytes: 100, fraction: 0.5 });
          opts.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    });
    const controller = new AbortController();
    const p = cache.load(
      { id: 'x', bundlePath: 'cities/x.pack' },
      { signal: controller.signal, onProgress: (pr) => fractions.push(pr.fraction) },
    );
    controller.abort();
    await expect(p).rejects.toThrow();
    expect(observedSignal!.aborted).toBe(true);
    expect(cache.size).toBe(0);
    expect(fractions).toContain(0.5);
  });
});
