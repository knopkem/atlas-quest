interface BaseEntry {
  controller: AbortController;
  evicted: boolean;
}

type InternalEntry<V> =
  (BaseEntry & { status: 'pending'; promise: Promise<V> }) | (BaseEntry & { status: 'resolved'; value: V });

export interface AsyncLruCacheOptions<V, K> {
  capacity: number;
  dispose?: (value: V, key: K) => void;
}

/**
 * Async LRU cache with in-flight deduplication and bounded capacity.
 * Map insertion order is maintained from LRU (first key) to MRU (last key).
 */
export class AsyncLruCache<K, V> {
  private readonly capacity: number;
  private readonly disposeCallback: ((value: V, key: K) => void) | undefined;
  private readonly entries = new Map<K, InternalEntry<V>>();

  constructor(options: AsyncLruCacheOptions<V, K>) {
    if (!Number.isFinite(options.capacity) || options.capacity < 1) {
      throw new RangeError('AsyncLruCache capacity must be >= 1');
    }
    this.capacity = Math.floor(options.capacity);
    this.disposeCallback = options.dispose;
  }

  get size(): number {
    return this.entries.size;
  }

  get resolvedCount(): number {
    let count = 0;
    for (const entry of this.entries.values()) {
      if (entry.status === 'resolved') count += 1;
    }
    return count;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  keys(): K[] {
    return Array.from(this.entries.keys());
  }

  peek(key: K): V | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.status !== 'resolved') return undefined;
    this.touch(key, entry);
    return entry.value;
  }

  get(key: K, loader: (signal: AbortSignal) => Promise<V>): Promise<V> {
    const existing = this.entries.get(key);
    if (existing) {
      this.touch(key, existing);
      return existing.status === 'resolved' ? Promise.resolve(existing.value) : existing.promise;
    }

    const controller = new AbortController();
    let loaded: Promise<V>;
    try {
      loaded = Promise.resolve(loader(controller.signal));
    } catch (error) {
      loaded = Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
    const promise = loaded.then(
      (value) => {
        if (entry.evicted || this.entries.get(key) !== entry) {
          this.disposeValue(value, key);
        } else {
          const resolved: InternalEntry<V> = {
            status: 'resolved',
            value,
            controller: entry.controller,
            evicted: false,
          };
          this.entries.set(key, resolved);
        }
        return value;
      },
      (error: unknown) => {
        if (this.entries.get(key) === entry) {
          this.entries.delete(key);
        }
        throw error;
      },
    );

    const entry: InternalEntry<V> = { status: 'pending', controller, evicted: false, promise };
    this.entries.set(key, entry);

    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.invalidate(oldest.value);
    }

    return promise;
  }

  invalidate(key: K): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    entry.evicted = true;
    if (entry.status === 'pending') {
      entry.controller.abort();
    } else {
      this.disposeValue(entry.value, key);
    }
    return true;
  }

  clear(): void {
    for (const key of Array.from(this.entries.keys())) {
      this.invalidate(key);
    }
  }

  private touch(key: K, entry: InternalEntry<V>): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
  }

  private disposeValue(value: V, key: K): void {
    if (!this.disposeCallback) return;
    try {
      this.disposeCallback(value, key);
    } catch {
      // Disposal callbacks should never break cache bookkeeping.
    }
  }
}
