import { describe, expect, it, vi } from 'vitest';
import { AsyncLruCache } from './cache';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('AsyncLruCache', () => {
  it('throws when capacity < 1', () => {
    expect(() => new AsyncLruCache({ capacity: 0 })).toThrow();
    expect(() => new AsyncLruCache({ capacity: -1 })).toThrow();
  });

  it('evicts LRU resolved entries and disposes them once', async () => {
    const disposed: string[] = [];
    const cache = new AsyncLruCache<string, string>({
      capacity: 2,
      dispose: (value, key) => disposed.push(`${key}:${value}`),
    });
    await cache.get('a', () => Promise.resolve('A'));
    await cache.get('b', () => Promise.resolve('B'));
    expect(cache.keys()).toEqual(['a', 'b']);
    expect(cache.resolvedCount).toBe(2);

    await cache.get('c', () => Promise.resolve('C'));
    expect(cache.size).toBe(2);
    expect(cache.has('a')).toBe(false);
    expect(cache.keys()).toEqual(['b', 'c']);
    expect(disposed).toEqual(['a:A']);
    expect(cache.invalidate('missing')).toBe(false);
  });

  it('touches recency via get and peek to protect MRU entries', async () => {
    const cache = new AsyncLruCache<string, number>({ capacity: 2 });
    await cache.get('a', () => Promise.resolve(1));
    await cache.get('b', () => Promise.resolve(2));

    expect(cache.peek('a')).toBe(1);
    await cache.get('c', () => Promise.resolve(3));
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);

    await cache.get('a', () => Promise.resolve(99));
    await cache.get('d', () => Promise.resolve(4));
    expect(cache.keys()).toEqual(['a', 'd']);
    expect(cache.peek('missing')).toBeUndefined();
  });

  it('dedupes in-flight loads with identical promise and single loader call', async () => {
    const cache = new AsyncLruCache<string, string>({ capacity: 3 });
    const d = deferred<string>();
    const loader = vi.fn(() => d.promise);
    const p1 = cache.get('k', loader);
    const p2 = cache.get('k', loader);
    expect(p1).toBe(p2);
    expect(cache.size).toBe(1);
    expect(cache.resolvedCount).toBe(0);

    d.resolve('value');
    expect(await p1).toBe('value');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(cache.resolvedCount).toBe(1);
  });

  it('aborts pending entry on invalidate and disposes late resolution once without caching', async () => {
    const disposed: string[] = [];
    const cache = new AsyncLruCache<string, string>({
      capacity: 2,
      dispose: (v) => disposed.push(v),
    });
    let signal: AbortSignal | undefined;
    const d = deferred<string>();
    const p = cache.get('k', (s) => {
      signal = s;
      return d.promise;
    });

    expect(cache.invalidate('k')).toBe(true);
    expect(signal?.aborted).toBe(true);
    expect(cache.has('k')).toBe(false);

    d.resolve('late');
    await expect(p).resolves.toBe('late');
    expect(disposed).toEqual(['late']);
    expect(cache.has('k')).toBe(false);
    expect(cache.peek('k')).toBeUndefined();
  });

  it('disposes value when eviction happens while still loading', async () => {
    const disposed: string[] = [];
    const cache = new AsyncLruCache<string, string>({
      capacity: 1,
      dispose: (v, k) => disposed.push(`${k}:${v}`),
    });
    const d = deferred<string>();
    const slow = cache.get('slow', () => d.promise);
    // Inserting a second entry evicts pending 'slow'.
    await cache.get('fast', () => Promise.resolve('F'));
    d.resolve('S');
    await slow;
    expect(disposed).toEqual(['slow:S']);
    expect(cache.has('slow')).toBe(false);
    expect(cache.has('fast')).toBe(true);
  });

  it('removes failed loads so retry succeeds', async () => {
    const cache = new AsyncLruCache<string, string>({ capacity: 2 });
    let calls = 0;
    const loader = () => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('boom')) : Promise.resolve('ok');
    };
    await expect(cache.get('k', loader)).rejects.toThrow('boom');
    expect(cache.has('k')).toBe(false);
    expect(cache.size).toBe(0);
    expect(await cache.get('k', loader)).toBe('ok');
    expect(calls).toBe(2);
  });

  it('clear aborts pending and disposes resolved entries in LRU order exactly once', async () => {
    const events: string[] = [];
    const cache = new AsyncLruCache<string, string>({
      capacity: 5,
      dispose: (_v, k) => events.push(`dispose:${k}`),
    });
    let pendingSignal: AbortSignal | undefined;
    const pending = cache.get('pending', (s) => {
      pendingSignal = s;
      return new Promise<string>(() => {});
    });
    void pending.catch(() => {});
    await cache.get('r1', () => Promise.resolve('v1'));
    await cache.get('r2', () => Promise.resolve('v2'));

    cache.clear();
    expect(pendingSignal?.aborted).toBe(true);
    expect(events).toEqual(['dispose:r1', 'dispose:r2']);
    expect(cache.size).toBe(0);
    expect(cache.resolvedCount).toBe(0);
    expect(cache.invalidate('r1')).toBe(false);
  });
});
