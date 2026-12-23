import { describe, expect, it } from 'vitest';
import type { GameWorld } from '@atlas/world';
import { EffectsSystem } from './effects';

function fakeWorld(): GameWorld {
  return { terrain: { height: () => 0 } } as unknown as GameWorld;
}

describe('particle effects', () => {
  it('renders smoke as fading billboard particles rather than model cubes', () => {
    const effects = new EffectsSystem(fakeWorld());
    effects.smokeWall([0, 2, 0]);
    effects.update(0.1);
    const particles = effects.particleInstances();
    const debris = effects.debrisInstances();
    expect(particles.length).toBeGreaterThan(5);
    expect(
      particles.every((particle) => particle.alpha > 0 && particle.alpha <= 1 && particle.size > 0),
    ).toBe(true);
    expect(particles.every((particle) => particle.kind === 1)).toBe(true);
    expect(debris).toHaveLength(0);
  });

  it('keeps physical debris separate from fire and flash billboards', () => {
    const effects = new EffectsSystem(fakeWorld());
    effects.explosion([0, 1, 0], 1, true);
    effects.rubble([0, 1, 0], 4, [0.2, 0.2, 0.2], 4, 0.3);
    expect(effects.particleInstances().length).toBeGreaterThan(0);
    expect(effects.debrisInstances()).toHaveLength(4);
  });
});
