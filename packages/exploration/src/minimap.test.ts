import { describe, expect, it } from 'vitest';
import { computeMinimapLayout, isPointInMinimap, minimapPointToWorld, worldToMinimapPoint } from './index';

const bounds = { minX: -500, maxX: 500, minZ: -300, maxZ: 300 };

describe('minimap coordinate mapping', () => {
  it('places the minimap at bottom-right and roundtrips world coordinates', () => {
    const layout = computeMinimapLayout(1200, 800, bounds);
    expect(layout.size).toBe(160);
    expect(layout.x).toBe(1200 - 160 - 16);
    expect(layout.y).toBe(800 - 160 - 16);

    const [px, py] = worldToMinimapPoint(layout, 100, -60);
    const world = minimapPointToWorld(layout, px, py);
    expect(world.x).toBeCloseTo(100, 6);
    expect(world.z).toBeCloseTo(-60, 6);
  });

  it('detects hit points and clamps drag positions to the map edges', () => {
    const layout = computeMinimapLayout(1200, 800, bounds);
    expect(isPointInMinimap(layout, layout.x + 1, layout.y + 1)).toBe(true);
    expect(isPointInMinimap(layout, layout.x - 1, layout.y)).toBe(false);

    const outside = minimapPointToWorld(layout, layout.x + layout.size * 1.5, layout.y - 50);
    expect(outside).toEqual({ x: bounds.maxX, z: bounds.minZ });
  });
});
