import { loadCityBundle, type Atp1Bundle, type BundleFetchProgress } from './atp1';

export interface BundleCacheCity {
  id: string;
  bundlePath: string;
  byteLength?: number;
  sha256?: string;
}

export type BundleLoader = (
  url: string,
  options: {
    signal: AbortSignal;
    onProgress?: (progress: BundleFetchProgress) => void;
  },
) => Promise<Atp1Bundle>;

interface CacheEntry {
  bundle?: Atp1Bundle;
  promise: Promise<Atp1Bundle>;
  controller: AbortController;
  subscribers: number;
  evicted: boolean;
  progressListeners: Set<(progress: BundleFetchProgress) => void>;
}

/**
 * LRU cache for downloaded ATP1 city bundles (default capacity 2).
 * Deduplicates in-flight downloads, aborts loads when all subscribers leave, and never holds
 * more than `capacity` resolved bundles in memory.
 */
export class CityBundleCache {
  private readonly capacity: number;
  private readonly loader: BundleLoader;
  private readonly baseUrl: string;
  private readonly entries = new Map<string, CacheEntry>();

  constructor(options: { capacity?: number; loader?: BundleLoader; baseUrl?: string } = {}) {
    this.capacity = Math.max(1, options.capacity ?? 2);
    this.loader =
      options.loader ??
      ((url, opts) =>
        loadCityBundle(url, {
          signal: opts.signal,
          ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
        }));
    this.baseUrl = options.baseUrl ?? 'http://localhost/';
  }

  get resolvedCount(): number {
    let count = 0;
    for (const entry of this.entries.values()) if (entry.bundle) count++;
    return count;
  }

  get size(): number {
    return this.entries.size;
  }

  resolvedKeys(): string[] {
    return [...this.entries.entries()].filter(([, entry]) => Boolean(entry.bundle)).map(([key]) => key);
  }

  keys(): string[] {
    return [...this.entries.keys()];
  }

  peek(cityId: string): Atp1Bundle | undefined {
    const entry = this.entries.get(cityId);
    if (!entry?.bundle) return undefined;
    this.touch(cityId, entry);
    return entry.bundle;
  }

  private touch(key: string, entry: CacheEntry): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
  }

  load(
    city: BundleCacheCity,
    options: { signal?: AbortSignal; onProgress?: (progress: BundleFetchProgress) => void } = {},
  ): Promise<Atp1Bundle> {
    const existing = this.entries.get(city.id);
    let entry: CacheEntry;
    if (existing) {
      entry = existing;
      this.touch(city.id, entry);
    } else {
      const controller = new AbortController();
      const base = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
      const url = new URL(city.bundlePath, base).href;
      const progressListeners = new Set<(progress: BundleFetchProgress) => void>();
      if (options.onProgress) progressListeners.add(options.onProgress);
      const created: { entry?: CacheEntry } = {};
      const promise = this.loader(url, {
        signal: controller.signal,
        onProgress: (progress) => {
          for (const listener of progressListeners) listener(progress);
        },
      })
        .then((bundle) => {
          const current = this.entries.get(city.id);
          if (created.entry!.evicted || current !== created.entry) {
            throw new DOMException('City loading cancelled', 'AbortError');
          }
          created.entry!.bundle = bundle;
          this.evictIfNeeded();
          return bundle;
        })
        .catch((error: unknown) => {
          if (this.entries.get(city.id) === created.entry && !created.entry!.bundle) {
            this.entries.delete(city.id);
          }
          throw error;
        });
      const progressSet = progressListeners;
      entry = {
        promise,
        controller,
        subscribers: 0,
        evicted: false,
        progressListeners: progressSet,
      };
      created.entry = entry;
      this.entries.set(city.id, entry);
    }

    if (options.onProgress) {
      if (existing) entry.progressListeners.add(options.onProgress);
      if (entry.bundle)
        options.onProgress({
          loadedBytes: entry.bundle.byteLength,
          totalBytes: entry.bundle.byteLength,
          fraction: 1,
        });
    }

    entry.subscribers++;
    return new Promise<Atp1Bundle>((resolve, reject) => {
      let finished = false;
      const cleanup = (): void => {
        if (options.onProgress) entry.progressListeners.delete(options.onProgress);
      };
      const releaseOnAbort = (): void => {
        if (finished) return;
        finished = true;
        cleanup();
        entry.subscribers = Math.max(0, entry.subscribers - 1);
        if (entry.subscribers === 0 && !entry.bundle && this.entries.get(city.id) === entry) {
          entry.evicted = true;
          entry.controller.abort();
          this.entries.delete(city.id);
        }
        reject(new DOMException('City loading cancelled', 'AbortError'));
      };
      if (options.signal?.aborted) {
        releaseOnAbort();
        return;
      }
      options.signal?.addEventListener('abort', releaseOnAbort, { once: true });
      entry.promise.then(
        (bundle) => {
          options.signal?.removeEventListener('abort', releaseOnAbort);
          if (finished) return;
          finished = true;
          cleanup();
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          resolve(bundle);
        },
        (error: unknown) => {
          options.signal?.removeEventListener('abort', releaseOnAbort);
          if (finished) return;
          finished = true;
          cleanup();
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  /** Fire-and-forget background preload for the next tour city; errors are ignored. */
  preload(city: BundleCacheCity): void {
    void this.load(city).catch(() => undefined);
  }

  private evictIfNeeded(): void {
    while (this.resolvedCount > this.capacity) {
      let oldestKey: string | null = null;
      for (const [key, entry] of this.entries) {
        if (entry.bundle) {
          oldestKey = key;
          break;
        }
      }
      if (!oldestKey) break;
      const victim = this.entries.get(oldestKey)!;
      victim.evicted = true;
      this.entries.delete(oldestKey);
    }
  }

  clear(): void {
    for (const entry of this.entries.values()) {
      entry.evicted = true;
      if (!entry.bundle) entry.controller.abort();
    }
    this.entries.clear();
  }
}
