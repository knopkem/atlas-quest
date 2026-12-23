import type { Vec3 } from '@atlas/core';
import type { GameWorld } from '@atlas/world';
import type { InstanceDraw } from './game';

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

const PALETTES: Record<string, [Vec3, Vec3, Vec3]> = {
  flash: [
    [1, 0.85, 0.25],
    [1, 0.5, 0.1],
    [0.5, 0.1, 0.03],
  ],
  fire: [
    [1, 0.55, 0.12],
    [0.7, 0.15, 0.03],
    [0.12, 0.1, 0.1],
  ],
  smoke: [
    [0.25, 0.25, 0.27],
    [0.13, 0.13, 0.14],
    [0.06, 0.06, 0.07],
  ],
  dust: [
    [0.38, 0.34, 0.27],
    [0.25, 0.22, 0.18],
    [0.15, 0.14, 0.12],
  ],
  glass: [
    [0.35, 0.65, 0.65],
    [0.2, 0.4, 0.45],
    [0.1, 0.2, 0.24],
  ],
  smokeScreen: [
    [0.5, 0.5, 0.48],
    [0.35, 0.35, 0.34],
    [0.2, 0.2, 0.2],
  ],
};

export class EffectsSystem {
  private readonly particles: Particle[] = [];
  private readonly debris: Debris[] = [];
  private readonly fires: FireSource[] = [];

  constructor(private readonly world: GameWorld) {}

  private emit(
    palette: keyof typeof PALETTES,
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
        colors: PALETTES[palette]!,
      });
    }
  }

  addFire(position: Vec3 | (() => Vec3), duration: number, scale = 1): void {
    this.fires.push({ position, age: 0, duration, scale, timer: 0 });
  }

  explosion(position: Vec3, scale = 1, earth = false): void {
    this.emit('flash', position, 9, [0, 1, 0], 0.8, 3, 12, 0.18, 1.4 * scale, 0.5, 0, 4);
    this.emit('fire', position, Math.round(14 * scale), [0, 1, 0], 0.9, 2, 8, 0.65, 1.1 * scale, 0.4, 2, 2);
    this.emit(
      'smoke',
      position,
      Math.round(10 * scale),
      [0, 1, 0],
      0.6,
      1,
      5,
      2.8,
      1.2 * scale,
      3.5 * scale,
      1.5,
      1.2,
    );
    if (earth) this.emit('dust', position, 22, [0, 1.5, 0], 0.5, 4, 12, 1.2, 0.45, 0.3, 12, 0.2);
  }

  rubble(position: Vec3, count: number, color: Vec3, speed = 5, size = 0.5): void {
    for (let index = 0; index < count && this.debris.length < 700; index++) {
      const scale = size * (0.6 + Math.random() * 0.8);
      this.debris.push({
        position: [...position],
        velocity: [
          (Math.random() - 0.5) * speed * 2,
          (0.3 + Math.random() * 1.4) * speed,
          (Math.random() - 0.5) * speed * 2,
        ],
        size: [scale, scale * (0.6 + Math.random() * 0.5), scale],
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
    this.emit('smokeScreen', position, 24, [0, 0.4, 0], 0.8, 0.2, 1.6, 13, 3, 6, 0.03, 1.5);
  }

  muzzle(position: Vec3, direction: Vec3): void {
    this.emit('flash', position, 6, direction, 0.3, 4, 14, 0.12, 1.5, 0.4, 0, 4);
    this.emit('smoke', position, 10, direction, 0.45, 1, 5, 1.5, 0.6, 2.4, 1, 2);
  }

  update(dt: number): void {
    for (const fire of this.fires) {
      fire.age += dt;
      fire.timer -= dt;
      if (fire.timer <= 0) {
        fire.timer = 0.11;
        const position = typeof fire.position === 'function' ? fire.position() : fire.position;
        this.emit('fire', position, 1, [0, 1, 0], 0.5, 0.5, 3, 0.65, 0.8 * fire.scale, 0.3, 2, 2);
        this.emit(
          'smoke',
          [position[0], position[1] + 0.8, position[2]],
          1,
          [0, 1, 0],
          0.5,
          0.4,
          1.2,
          3.2,
          0.8 * fire.scale,
          2.5 * fire.scale,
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

  instances(): InstanceDraw[] {
    const result: InstanceDraw[] = [];
    for (const particle of this.particles) {
      const t = Math.min(1, particle.age / particle.life);
      const color =
        t < 0.5
          ? mixColor(particle.colors[0], particle.colors[1], t * 2)
          : mixColor(particle.colors[1], particle.colors[2], (t - 0.5) * 2);
      const size = particle.startSize + (particle.endSize - particle.startSize) * Math.sqrt(t);
      result.push({ model: 'cube', position: particle.position, scale: [size, size, size], color });
    }
    for (const item of this.debris) {
      result.push({
        model: 'cube',
        position: item.position,
        scale: item.size,
        yaw: item.yaw,
        tilt: item.tilt,
        color: item.color,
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
