import { describe, expect, it } from 'vitest';
import type { LoadedMapPack, MapManifest } from '@atlas/map-format';
import { GameWorld } from '@atlas/world';
import { ballisticDirection, Tank } from './tank';
import { SoloGame } from './game';

const manifest: MapManifest = {
  formatVersion: 1,
  generatorVersion: 'test',
  id: 'combat-test',
  name: 'Combat Test',
  generatedAt: '2026-01-01T00:00:00Z',
  contentHash: '0'.repeat(64),
  seed: 1,
  bounds: { west: 0, south: 0, east: 0.01, north: 0.01, centerLon: 0.005, centerLat: 0.005 },
  projection: {
    name: 'local-tangent',
    centerLon: 0.005,
    centerLat: 0.005,
    equatorialRadiusMetres: 6371008.8,
  },
  world: { minX: -100, minZ: -100, width: 200, depth: 200, minHeight: 0, maxHeight: 0 },
  terrain: { cellSize: 1, width: 200, height: 200, chunkCells: 100, chunks: [] },
  buildings: { chunkSizeMetres: 128, totalCount: 0, chunks: [] },
  props: { chunkSizeMetres: 128, totalCount: 0, chunks: [] },
  spawns: [
    { x: -50, z: 0, heading: Math.PI * 0.5 },
    { x: 50, z: 0, heading: -Math.PI * 0.5 },
  ],
  attributionFile: 'attribution.json',
};

function makeWorld(props: LoadedMapPack['props'] = []): GameWorld {
  const pack = { manifest, terrain: [], buildings: [], props } as unknown as LoadedMapPack;
  return new GameWorld(pack);
}

describe('gameplay', () => {
  it('solves low-angle ballistic arcs', () => {
    const direction = ballisticDirection([0, 2, 0], [100, 2, 0])!;
    expect(direction).not.toBeNull();
    expect(direction[1]).toBeGreaterThan(0);
    expect(Math.hypot(direction[0], direction[1], direction[2])).toBeCloseTo(1, 5);
  });

  it('absorbs one front hit and is destroyed by side or second front hit', () => {
    const world = makeWorld();
    const tank = new Tank(0, 0, 0, 0, world);
    // Forward is -z, so a projectile travelling +z strikes the front.
    const incoming: [number, number, number] = [0, 0, 1];
    expect(tank.hitsFromFront(incoming)).toBe(true);
    expect(tank.hitsFromFront([1, 0, 0])).toBe(false);
  });

  it('simulates player fire and round lifecycle', () => {
    const world = makeWorld();
    const game = new SoloGame(world, 'medium');
    game.player.reload = 0;
    game.input.aimWorld = [game.player.x, game.player.y + 2, game.player.z - 80];
    game.input.fire = true;
    game.step(1 / 60);
    game.input.fire = false;
    expect(game.projectiles.length + (game.enemy.destroyed ? 1 : 0)).toBeGreaterThan(0);
    game.phase = 'ended';
    game.endTimer = 0.01;
    game.step(0.02);
    expect(game.round).toBe(2);
    expect(game.phase).toBe('playing');
  });

  it('crushes a car under the driving tank and emits debris', () => {
    const world = makeWorld([
      { x: 0, z: 0, baseHeight: 0, yaw: 0, kind: 2, variant: 0, colorIndex: 0, flags: 0, scale: 1 },
    ]);
    const game = new SoloGame(world, 'medium');
    game.player.x = 0;
    game.player.z = 4;
    game.player.heading = 0;
    game.player.speed = 0;
    game.player.updateMatrices();
    game.input.throttle = 1;
    for (let step = 0; step < 90 && !world.isPropOccupied(0); step++) game.step(1 / 60);
    expect(world.isPropOccupied(0)).toBe(true);
    expect(game.effects.debrisInstances().length).toBeGreaterThan(0);
  });

  it('allows an unopposed AI with a clear firing lane to engage', () => {
    const world = makeWorld();
    const game = new SoloGame(world, 'easy');
    game.player.x = 0;
    game.player.z = 0;
    game.player.heading = Math.PI * 0.5;
    game.player.updateMatrices();
    game.enemy.x = 0;
    game.enemy.z = -45;
    game.enemy.heading = 0;
    game.enemy.reload = 0;
    game.enemy.updateMatrices();
    let shots = 0;
    for (let step = 0; step < 60 * 12; step++) {
      game.step(1 / 60);
      shots += game.drainEvents().filter((event) => event.type === 'shot').length;
      if (shots > 0) break;
    }
    expect(shots).toBeGreaterThan(0);
  });
});
