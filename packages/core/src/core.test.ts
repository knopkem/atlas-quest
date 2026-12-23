import { describe, expect, it } from 'vitest';
import { SeededRandom } from './rng';
import { MinHeap, multiply4, identity4, basis4, transformPoint4 } from './index';

describe('core', () => {
  it('produces a deterministic random stream', () => {
    const a = new SeededRandom(42);
    const b = new SeededRandom(42);
    expect(Array.from({ length: 100 }, () => a.next())).toEqual(Array.from({ length: 100 }, () => b.next()));
  });

  it('multiplies matrices in column-major order', () => {
    const m = multiply4(identity4(), basis4([1, 0, 0], [0, 1, 0], [0, 0, 1], [3, 4, 5]));
    expect(transformPoint4(m, [1, 2, 3])).toEqual([4, 6, 8]);
  });

  it('orders heap items by key', () => {
    const heap = new MinHeap<number>();
    for (const value of [8, 1, 5, 2, 9, 3]) heap.push(value, value);
    const out: number[] = [];
    while (heap.size) out.push(heap.pop()!);
    expect(out).toEqual([1, 2, 3, 5, 8, 9]);
  });
});
