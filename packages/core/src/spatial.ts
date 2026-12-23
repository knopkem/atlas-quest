export class MinHeap<T> {
  private readonly items: Array<{ key: number; value: T }> = [];

  get size(): number {
    return this.items.length;
  }

  push(value: T, key: number): void {
    const item = { key, value };
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >>> 1;
      if (this.items[parent]!.key <= key) break;
      this.items[index] = this.items[parent]!;
      index = parent;
    }
    this.items[index] = item;
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const root = this.items[0]!;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      let index = 0;
      while (true) {
        let child = index * 2 + 1;
        if (child >= this.items.length) break;
        if (child + 1 < this.items.length && this.items[child + 1]!.key < this.items[child]!.key) child++;
        if (this.items[child]!.key >= last.key) break;
        this.items[index] = this.items[child]!;
        index = child;
      }
      this.items[index] = last;
    }
    return root.value;
  }
}

export class SpatialHash<T> {
  private readonly buckets = new Map<string, T[]>();

  constructor(private readonly cellSize: number) {}

  private key(x: number, z: number): string {
    return `${Math.floor(x / this.cellSize)},${Math.floor(z / this.cellSize)}`;
  }

  insert(x: number, z: number, value: T): void {
    const key = this.key(x, z);
    const bucket = this.buckets.get(key);
    if (bucket) bucket.push(value);
    else this.buckets.set(key, [value]);
  }

  query(x: number, z: number, radius: number): T[] {
    const result = new Set<T>();
    const x0 = Math.floor((x - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize);
    const z1 = Math.floor((z + radius) / this.cellSize);
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        for (const item of this.buckets.get(`${gx},${gz}`) ?? []) result.add(item);
      }
    }
    return [...result];
  }
}

export class FixedClock {
  private accumulator = 0;
  private previousMs = 0;
  private started = false;

  constructor(private readonly stepSeconds = 1 / 60) {}

  advance(nowMs: number, maximumCatchUp = 0.25): number {
    if (!this.started) {
      this.started = true;
      this.previousMs = nowMs;
      return 0;
    }
    const delta = Math.min(maximumCatchUp, Math.max(0, (nowMs - this.previousMs) / 1000));
    this.previousMs = nowMs;
    this.accumulator += delta;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds && steps < 15) {
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    return steps;
  }

  reset(nowMs: number): void {
    this.accumulator = 0;
    this.previousMs = nowMs;
    this.started = true;
  }
}
