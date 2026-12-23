import type { Vec3 } from '@atlas/core';
import type { GameWorld } from '@atlas/world';

export interface ParticleInstance {
  position: Vec3;
  size: number;
  color: Vec3;
  alpha: number;
  seed: number;
  brightness: number;
  kind: number;
}

export interface DebrisInstance {
  model: 'cube';
  position: Vec3;
  scale: Vec3;
  yaw: number;
  tilt: number;
  color: Vec3;
}

interface Particle {
  position: Vec3;
  velocity: Vec3;
  age: number;
  life: number;
  startSize: number;
  endSize: number;
  gravity: number;
  drag: number;
  colors: [Vec3, Vec3, Vec3];
  seed: number;
  kind: number;
  brightness: number;
}

interface Debris {
  position: Vec3;
  velocity: Vec3;
  size: Vec3;
  color: Vec3;
  yaw: number;
  spin: number;
  tilt: number;
  resting: boolean;
  age: number;
}

interface FireSource {
  position: Vec3 | (() => Vec3);
  age: number;
  duration: number;
  scale: number;
  timer: number;
}

type PaletteName = 'flash' | 'fire' | 'smoke' | 'muzzleSmoke' | 'dust' | 'glass' | 'smokeScreen';

function linearChannel(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function hexColor(hex: string): Vec3 {
  return [0, 2, 4].map((offset) => linearChannel(parseInt(hex.slice(offset, offset + 2), 16))) as Vec3;
}

function palette(hexes: [string, string, string]): [Vec3, Vec3, Vec3] {
  return [hexColor(hexes[0]), hexColor(hexes[1]), hexColor(hexes[2])];
}

const PALETTES: Record<PaletteName, [Vec3, Vec3, Vec3]> = {
  flash: palette(['fff3b0', 'ffd35a', 'f7a83b']),
  fire: palette(['fff3b0', 'f7a83b', '9c2c22']),
  smoke: palette(['43414a', '5d5b62', '7c7a7c']),
  muzzleSmoke: palette(['bcb9b0', '9c9a96', '7c7a7c']),
  dust: palette(['bcb9b0', '9c9a96', '8d7f6a']),
  glass: palette(['f7f4ea', '9ad4cb', '5fa8b0']),
  smokeScreen: palette(['bcb9b0', '9c9a96', '7c7a7c']),
};

export class EffectsSystem {
  private readonly particles: Particle[] = [];
  private readonly debris: Debris[] = [];
  private readonly fires: FireSource[] = [];

  constructor(private readonly world: GameWorld) {}

  private emit(
    palette: PaletteName,
    position: Vec3,
    count: number,
    direction: Vec3,
    spread: number,
    speedMin: number,
    speedMax: number,
    life: number,
    sizeStart: number,
    sizeEnd: number,
    gravity: number,
    drag: number,
  ): void {
    const kind =
      palette === 'smokeScreen' || palette === 'smoke' || palette === 'muzzleSmoke'
        ? 1
        : palette === 'fire'
          ? 2
          : palette === 'flash'
            ? 3
            : 4;
    const brightness = palette === 'flash' ? 2.2 : palette === 'fire' ? 1.2 : 0;
    for (let index = 0; index < count && this.particles.length < 1800; index++) {
      const randomVector = normalizeRandom();
      const velocity: Vec3 = [
        direction[0] * (1 - spread) + randomVector[0] * spread,
        direction[1] * (1 - spread) + randomVector[1] * spread,
        direction[2] * (1 - spread) + randomVector[2] * spread,
      ];
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        position: [
          position[0] + (Math.random() - 0.5) * spread * 2,
          position[1] + (Math.random() - 0.5) * spread * 2,
          position[2] + (Math.random() - 0.5) * spread * 2,
        ],
        velocity: [velocity[0] * speed, velocity[1] * speed, velocity[2] * speed],
        age: 0,
        life: life * (0.7 + Math.random() * 0.5),
        startSize: sizeStart * (0.8 + Math.random() * 0.4),
        endSize: sizeEnd,
        gravity,
        drag,
        colors: PALETTES[palette],
        seed: Math.random() * 100,
        kind,
        brightness,
      });
    }
  }

  addFire(position: Vec3 | (() => Vec3), duration: number, scale = 1): void {
    this.fires.push({ position, age: 0, duration, scale, timer: 0 });
  }

  explosion(position: Vec3, scale = 1, earth = false): void {
    this.emit('flash', position, 7, [0, 1, 0], 0.8, 4, 16, 0.14, 1.2 * scale, 2.4 * scale, 0, 4);
    this.emit('fire', position, Math.round(9 * scale), [0, 1, 0], 0.8, 3, 9, 0.65, 0.8 * scale, 0.35, 1, 2);
    this.emit(
      'smoke',
      position,
      Math.round(9 * scale),
      [0, 1, 0],
      0.6,
      1,
      5,
      2.3,
      0.8 * scale,
      2.0 * scale,
      1.4,
      1.2,
    );
    if (earth) this.emit('dust', position, 20, [0, 1.5, 0], 0.5, 4, 10, 1.2, 0.4, 0.8, 10, 0.4);
  }

  rubble(position: Vec3, count: number, color: Vec3, speed = 5, size = 0.5): void {
    for (let index = 0; index < count && this.debris.length < 700; index++) {
      const scale = size * (0.55 + Math.random() * 0.7);
      this.debris.push({
        position: [...position],
        velocity: [
          (Math.random() - 0.5) * speed * 2,
          (0.3 + Math.random() * 1.4) * speed,
          (Math.random() - 0.5) * speed * 2,
        ],
        size: [scale, scale * (0.55 + Math.random() * 0.45), scale * (0.8 + Math.random() * 0.5)],
        color: [
          color[0] * (0.8 + Math.random() * 0.4),
          color[1] * (0.8 + Math.random() * 0.4),
          color[2] * (0.8 + Math.random() * 0.4),
        ],
        yaw: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 8,
        tilt: Math.random() * 2,
        resting: false,
        age: 0,
      });
    }
  }

  smokeWall(position: Vec3): void {
    this.emit('smokeScreen', position, 14, [0, 0.5, 0], 0.8, 0.2, 1.2, 13, 1.4, 3.0, 0.02, 1.5);
  }

  muzzle(position: Vec3, direction: Vec3): void {
    this.emit('flash', position, 7, direction, 0.3, 4, 14, 0.14, 1.0, 0.3, 0, 4);
    this.emit('muzzleSmoke', position, 11, direction, 0.45, 1, 8, 1.3, 0.6, 1.6, 0.35, 2);
  }

  update(dt: number): void {
    for (const fire of this.fires) {
      fire.age += dt;
      fire.timer -= dt;
      if (fire.timer <= 0) {
        fire.timer = 0.13;
        const position = typeof fire.position === 'function' ? fire.position() : fire.position;
        this.emit('fire', position, 1, [0, 1, 0], 0.5, 0.5, 3, 0.65, 0.6 * fire.scale, 0.25, 2, 2);
        this.emit(
          'smoke',
          [position[0], position[1] + 0.8, position[2]],
          1,
          [0, 1, 0],
          0.5,
          0.4,
          1.2,
          3.2,
          0.6 * fire.scale,
          2.0 * fire.scale,
          2,
          0.5,
        );
      }
    }
    for (let index = this.fires.length - 1; index >= 0; index--)
      if (this.fires[index]!.age >= this.fires[index]!.duration) this.fires.splice(index, 1);

    for (let index = this.particles.length - 1; index >= 0; index--) {
      const particle = this.particles[index]!;
      particle.age += dt;
      if (particle.age >= particle.life) {
        this.particles.splice(index, 1);
        continue;
      }
      const damping = Math.exp(-particle.drag * dt * 0.3);
      particle.velocity[0] *= damping;
      particle.velocity[2] *= damping;
      particle.velocity[1] += particle.gravity * dt;
      particle.position[0] += particle.velocity[0] * dt;
      particle.position[1] += particle.velocity[1] * dt;
      particle.position[2] += particle.velocity[2] * dt;
    }
    for (const item of this.debris) {
      item.age += dt;
      if (item.resting) continue;
      item.velocity[1] -= 14 * dt;
      item.position[0] += item.velocity[0] * dt;
      item.position[1] += item.velocity[1] * dt;
      item.position[2] += item.velocity[2] * dt;
      item.yaw += item.spin * dt;
      item.tilt += item.spin * 0.7 * dt;
      const floor = this.world.terrain.height(item.position[0], item.position[2]) + item.size[1] * 0.5;
      if (item.position[1] < floor && item.velocity[1] < 0) {
        item.position[1] = floor;
        item.velocity[1] *= -0.28;
        item.velocity[0] *= 0.5;
        item.velocity[2] *= 0.5;
        if (Math.abs(item.velocity[1]) < 1) item.resting = true;
      }
    }
    for (let index = this.debris.length - 1; index >= 0; index--)
      if (this.debris[index]!.age > 10) this.debris.splice(index, 1);
  }

  debrisInstances(): DebrisInstance[] {
    return this.debris.map((item) => ({
      model: 'cube',
      position: item.position,
      scale: item.size,
      yaw: item.yaw,
      tilt: item.tilt,
      color: item.color,
    }));
  }

  particleInstances(): ParticleInstance[] {
    const result: ParticleInstance[] = [];
    for (const particle of this.particles) {
      const t = Math.min(1, particle.age / particle.life);
      const color =
        t < 0.5
          ? mixColor(particle.colors[0], particle.colors[1], t * 2)
          : mixColor(particle.colors[1], particle.colors[2], (t - 0.5) * 2);
      const size = particle.startSize + (particle.endSize - particle.startSize) * Math.sqrt(t);
      const fade =
        particle.kind === 1
          ? t < 0.65
            ? Math.min(1, t * 8 + 0.35)
            : (1 - (t - 0.65) / 0.35) * 0.85
          : Math.max(0.15, 1 - t * 0.85);
      result.push({
        position: particle.position,
        size,
        color,
        alpha: fade,
        seed: particle.seed,
        brightness: particle.brightness,
        kind: particle.kind,
      });
    }
    return result;
  }

  clear(): void {
    this.particles.length = 0;
    this.debris.length = 0;
    this.fires.length = 0;
  }
}

function mixColor(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function normalizeRandom(): Vec3 {
  const x = Math.random() * 2 - 1,
    y = Math.random() * 2 - 1,
    z = Math.random() * 2 - 1;
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}
