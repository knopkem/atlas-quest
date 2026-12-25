import { describe, expect, it } from 'vitest';
import { PhotoBlendCycle } from './photo-blend';

describe('PhotoBlendCycle', () => {
  it('blends in, resolves at full opacity for 3 seconds, and fades back out', () => {
    const cycle = new PhotoBlendCycle();
    let state = cycle.step(2.5);
    expect(state.phase).toBe('fade-in');
    // Halfway through 1 s fade-in.
    state = cycle.step(0.5);
    expect(state.phase).toBe('fade-in');
    expect(state.opacity).toBeGreaterThan(0.3);
    expect(state.opacity).toBeLessThan(0.7);
    state = cycle.step(0.5);
    expect(state.phase).toBe('resolve');
    expect(state.opacity).toBe(1);

    // Hold 2.9 s: still fully resolved.
    state = cycle.step(2.9);
    expect(state.phase).toBe('resolve');
    expect(state.opacity).toBe(1);
    expect(state.remainingSeconds).toBeGreaterThan(0.05);

    // Finish hold -> fade-out.
    state = cycle.step(0.2);
    expect(state.phase).toBe('fade-out');
    state = cycle.step(1.05);
    expect(state.phase).toBe('idle');
    expect(state.opacity).toBe(0);
  });

  it('triggers an early blend after enough rotation during idle, and supports reduced motion', () => {
    const cycle = new PhotoBlendCycle();
    // Simulate 1.2 s idle plus > 1.1 rad accumulated rotation -> early fade-in.
    for (let i = 0; i < 24; i++) cycle.step(0.05, 0.05);
    expect(cycle.getSnapshot().phase).toBe('fade-in');

    const reduced = new PhotoBlendCycle(undefined, true);
    reduced.step(2.6);
    expect(reduced.getSnapshot().opacity).toBe(1);
  });
});
