import { clamp, SeededRandom, wrapAngle, type Vec3 } from '@atlas/core';
import { PropKind } from '@atlas/map-format';
import type { GameWorld } from '@atlas/world';
import { EffectsSystem, type ParticleInstance } from './effects';
import { Tank, TANK } from './tank';
import { WeatherSystem } from './weather';

export interface InstanceDraw {
  model: string;
  position: Vec3;
  scale: Vec3;
  yaw?: number;
  tilt?: number;
  color: Vec3;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export type GamePhase = 'playing' | 'ended';

export interface GameInput {
  throttle: number;
  turn: number;
  aimWorld: Vec3 | null;
  fire: boolean;
}

interface Projectile {
  ownerTeam: number;
  position: Vec3;
  velocity: Vec3;
  age: number;
}

interface SmokeScreen {
  x: number;
  z: number;
  expiresAt: number;
}

export type GameEvent =
  | { type: 'shot'; position: Vec3 }
  | { type: 'impact'; position: Vec3 }
  | { type: 'explosion'; position: Vec3 }
  | { type: 'collapse'; position: Vec3 }
  | { type: 'ricochet'; position: Vec3 }
  | { type: 'glass'; position: Vec3 }
  | { type: 'round'; round: number }
  | { type: 'ready' }
  | { type: 'smoke'; position: Vec3 };

const DIFFICULTIES: Record<Difficulty, { reaction: number; spread: number; label: string }> = {
  easy: { reaction: 2.6, spread: 0.016, label: 'Easy' },
  medium: { reaction: 1.5, spread: 0.009, label: 'Medium' },
  hard: { reaction: 0.8, spread: 0.004, label: 'Hard' },
};

export class SoloGame {
  readonly world: GameWorld;
  readonly weather = new WeatherSystem();
  readonly effects: EffectsSystem;
  readonly difficulty: Difficulty;
  readonly input: GameInput = { throttle: 0, turn: 0, aimWorld: null, fire: false };
  readonly events: GameEvent[] = [];
  player!: Tank;
  enemy!: Tank;
  wrecks: Tank[] = [];
  projectiles: Projectile[] = [];
  smokeScreens: SmokeScreen[] = [];
  round = 0;
  score: [number, number] = [0, 0];
  phase: GamePhase = 'playing';
  endTimer = 0;
  wonLastRound = false;
  endReason = '';
  time = 0;
  paused = false;
  shake = 0;
  private readonly flattenScratch: number[] = [];
  private aiClock = 0;
  private pathClock = 0;
  private path: Array<[number, number]> = [];
  private lastPathGoal: [number, number] = [0, 0];
  private seenDuration = 0;
  private visibilityClock = 0;
  private stuckClock = 0;
  private aiRandom = new SeededRandom(1);
  private lastAiShots = 0;

  constructor(world: GameWorld, difficulty: Difficulty = 'medium') {
    this.world = world;
    this.difficulty = difficulty;
    this.effects = new EffectsSystem(world);
    this.startRound(1, true);
  }

  startRound(roundNumber: number, freshCity = false): void {
    this.round = roundNumber;
    if (freshCity || roundNumber === 1) {
      this.world.reset();
      this.wrecks = [];
      this.effects.clear();
    } else {
      for (const tank of [this.player, this.enemy]) {
        if (tank?.destroyed) this.wrecks.push(tank);
      }
      if (this.wrecks.length > 10) this.wrecks = this.wrecks.slice(-10);
    }
    this.projectiles = [];
    this.smokeScreens = [];
    this.events.length = 0;

    const candidates = this.world.manifest.spawns;
    const worldWidth = this.world.terrain.width * this.world.terrain.cellSize;
    const worldDepth = this.world.terrain.rows * this.world.terrain.cellSize;
    const centerX = this.world.terrain.minX + worldWidth * 0.5;
    const centerZ = this.world.terrain.minZ + worldDepth * 0.5;
    const central = candidates.filter(
      (point) =>
        Math.abs(point.x - centerX) < worldWidth * 0.38 && Math.abs(point.z - centerZ) < worldDepth * 0.38,
    );
    const pool = central.length >= 2 ? central : candidates;
    let bestPair: [number, number] = [0, Math.min(1, pool.length - 1)];
    let bestScore = -Infinity;
    for (let a = 0; a < pool.length; a++) {
      for (let b = a + 1; b < pool.length; b++) {
        const distance = Math.hypot(pool[a]!.x - pool[b]!.x, pool[a]!.z - pool[b]!.z);
        if (distance < 180) continue;
        const centerPenalty =
          Math.hypot(pool[a]!.x - centerX, pool[a]!.z - centerZ) +
          Math.hypot(pool[b]!.x - centerX, pool[b]!.z - centerZ);
        const score = Math.min(distance, 520) - centerPenalty * 0.35;
        if (score > bestScore) {
          bestScore = score;
          bestPair = [a, b];
        }
      }
    }
    if (pool[bestPair[0]] && pool[bestPair[1]]) {
      const a = pool[bestPair[0]]!,
        b = pool[bestPair[1]]!;
      const seed = (this.world.manifest.seed + roundNumber * 7919) >>> 0;
      const random = new SeededRandom(seed);
      const swap = random.next() > 0.5;
      const p0 = swap ? b : a;
      const p1 = swap ? a : b;
      const heading = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
      const headingEnemy = Math.atan2(-(p0.x - p1.x), -(p0.z - p1.z));
      this.player = new Tank(0, p0.x, p0.z, heading, this.world);
      this.enemy = new Tank(1, p1.x, p1.z, headingEnemy, this.world);
    } else {
      this.player = new Tank(0, -40, 0, -Math.PI * 0.5, this.world);
      this.enemy = new Tank(1, 40, 0, Math.PI * 0.5, this.world);
    }
    this.player.heading = this.clearInitialHeading(this.player, this.player.heading);
    this.player.updateMatrices();
    this.enemy.heading = this.clearInitialHeading(this.enemy, this.enemy.heading);
    this.enemy.updateMatrices();
    this.enemy.aimDispersion = DIFFICULTIES[this.difficulty].spread;
    this.aiRandom = new SeededRandom(this.world.manifest.seed ^ (roundNumber * 12345));
    this.phase = 'playing';
    this.endTimer = 0;
    this.path = [];
    this.seenDuration = 0;
    this.events.push({ type: 'round', round: this.round });
  }

  private clearInitialHeading(tank: Tank, preferred: number): number {
    const offsets = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5, 1.8, -1.8, 2.1, -2.1, Math.PI];
    for (const offset of offsets) {
      const candidate = wrapAngle(preferred + offset);
      const forwardX = -Math.sin(candidate);
      const forwardZ = -Math.cos(candidate);
      let clear = true;
      for (const distance of [3, 6, 10]) {
        if (tank.isBlockedAt(tank.x + forwardX * distance, tank.z + forwardZ * distance, candidate)) {
          clear = false;
          break;
        }
      }
      if (clear) return candidate;
    }
    return preferred;
  }

  pause(value: boolean): void {
    this.paused = value;
  }

  toggleSmoke(): void {
    const tank = this.player;
    if (tank.smokeCharges <= 0 || tank.destroyed || this.phase !== 'playing') return;
    tank.smokeCharges--;
    const forwardX = -Math.sin(tank.turretWorldAngle),
      forwardZ = -Math.cos(tank.turretWorldAngle);
    for (const offset of [-0.65, 0, 0.65]) {
      const c = Math.cos(offset),
        s = Math.sin(offset);
      const x = tank.x + (forwardX * c - forwardZ * s) * 13;
      const z = tank.z + (forwardX * s + forwardZ * c) * 13;
      this.smokeScreens.push({ x, z, expiresAt: this.time + 13 });
      this.effects.smokeWall([x, this.world.terrain.height(x, z) + 1.5, z]);
    }
    this.events.push({ type: 'smoke', position: [tank.x, tank.y, tank.z] });
  }

  step(dt: number): void {
    this.weather.update(dt);
    if (this.paused) return;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.effects.update(dt);
    this.world.updateProps(dt);

    if (this.phase === 'ended') {
      this.endTimer -= dt;
      this.player.tickTimers(dt);
      this.enemy.tickTimers(dt);
      this.updateProjectiles(dt);
      if (this.endTimer <= 0) this.startRound(this.round + 1, false);
      return;
    }

    this.player.tickTimers(dt);
    this.enemy.tickTimers(dt);
    this.player.drive(this.input.turn, this.input.throttle, dt);
    if (this.input.aimWorld) this.player.aimAt(this.input.aimWorld, dt);
    if (this.input.fire) this.fireTank(this.player);

    this.updateAi(dt);
    for (const tank of [this.player, this.enemy]) {
      if (Math.abs(tank.speed) <= 1) continue;
      const [fx, fz] = tank.forward;
      const sign = Math.sign(tank.speed);
      const directionX = fx * sign;
      const directionZ = fz * sign;
      const rightX = Math.cos(tank.heading);
      const rightZ = -Math.sin(tank.heading);
      for (const side of [-1.35, 0, 1.35]) {
        this.damageProps(
          tank.x + directionX * 2.5 + rightX * side,
          tank.z + directionZ * 2.5 + rightZ * side,
          1.8,
          directionX,
          directionZ,
        );
      }
    }
    this.updateProjectiles(dt);

    this.smokeScreens = this.smokeScreens.filter((screen) => screen.expiresAt > this.time);
    for (const screen of this.smokeScreens) {
      if (Math.random() < dt * 5)
        this.effects.smokeWall([
          screen.x + (Math.random() - 0.5) * 4,
          this.world.terrain.height(screen.x, screen.z) + 1.5,
          screen.z,
        ]);
    }

    this.visibilityClock -= dt;
    if (this.visibilityClock <= 0) {
      this.visibilityClock = 0.2;
      this.enemyVisible = this.canSee(this.player, this.enemy);
    }
    if (Math.abs(this.player.speed) > 1 && Math.random() < dt * 7) {
      const [fx, fz] = this.player.forward;
      this.effects.rubble(
        [this.player.x - fx * 3, this.player.y + 0.2, this.player.z - fz * 3],
        1,
        [0.2, 0.17, 0.13],
        1.2,
        0.25,
      );
    }
  }

  enemyVisible = false;

  private canSee(observer: Tank, target: Tank): boolean {
    const distance = Math.hypot(target.x - observer.x, target.z - observer.z);
    if (distance > 350 * this.weather.visibilityFactor) return false;
    for (const smoke of this.smokeScreens) {
      const dx = target.x - observer.x,
        dz = target.z - observer.z;
      const t = clamp(
        ((smoke.x - observer.x) * dx + (smoke.z - observer.z) * dz) / (dx * dx + dz * dz + 0.01),
        0,
        1,
      );
      if (Math.hypot(observer.x + dx * t - smoke.x, observer.z + dz * t - smoke.z) < 5.5) return false;
    }
    return this.world.lineOfSight(
      [observer.x, observer.y + 2.5, observer.z],
      [target.x, target.y + 2.4, target.z],
    );
  }

  private fireTank(tank: Tank): void {
    if (tank.reload > 0 || tank.destroyed || this.phase !== 'playing') return;
    tank.reload = TANK.reloadTime * this.aiRandom.range(0.95, 1.1) * (tank.armourDamaged ? 1.25 : 1);
    const direction = tank.direction;
    const spread = tank.aimDispersion + Math.abs(tank.speed) * 0.0012;
    const shotDirection = [
      direction[0] + this.aiRandom.normal() * spread,
      direction[1] + this.aiRandom.normal() * spread * 0.8,
      direction[2] + this.aiRandom.normal() * spread,
    ];
    const length = Math.hypot(...shotDirection) || 1;
    const velocity = shotDirection.map((value) => (value / length) * TANK.muzzleVelocity) as Vec3;
    this.projectiles.push({ ownerTeam: tank.team, position: tank.muzzle, velocity, age: 0 });
    tank.recoil = 0.45;
    this.effects.muzzle(tank.muzzle, direction);
    if (tank === this.player) this.shake = 0.3;
    this.events.push({ type: 'shot', position: tank.muzzle });

    if (tank === this.player) {
      this.aiTargetPoint = [tank.x + this.aiRandom.range(-18, 18), 0, tank.z + this.aiRandom.range(-18, 18)];
    }
  }

  private aiTargetPoint: Vec3 | null = null;

  private updateAi(dt: number): void {
    const ai = this.enemy;
    if (ai.destroyed) return;
    const seesPlayer = this.canSee(ai, this.player);
    if (seesPlayer) {
      this.seenDuration += dt;
      this.aiTargetPoint = [this.player.x, 0, this.player.z];
    } else this.seenDuration = 0;

    if (seesPlayer && !this.player.destroyed) {
      const flight = Math.hypot(this.player.x - ai.x, this.player.z - ai.z) / TANK.muzzleVelocity;
      const target: Vec3 = [
        this.player.x - this.player.forward[0] * this.player.speed * flight,
        this.player.y + 1.4,
        this.player.z - this.player.forward[1] * this.player.speed * flight,
      ];
      const error = ai.aimAt(target, dt);
      if (
        this.seenDuration >= DIFFICULTIES[this.difficulty].reaction &&
        ai.reload <= 0 &&
        Math.abs(ai.speed) < 2.5 &&
        error < 0.025
      ) {
        this.fireTank(ai);
      }
    } else {
      const ahead: Vec3 = [ai.x + ai.forward[0] * 50, ai.y + 1.4, ai.z + ai.forward[1] * 50];
      ai.aimAt(ahead, dt);
    }

    this.aiClock -= dt;
    this.pathClock -= dt;
    if (this.aiClock <= 0) {
      this.aiClock = 0.25;
      if (
        this.player.reload > TANK.reloadTime - 0.15 &&
        this.enemy.reload > 0 &&
        this.lastAiShots !== 0 &&
        ai.armourDamaged &&
        ai.smokeCharges > 0
      ) {
        this.useAiSmoke(ai);
        this.lastAiShots = 0;
      }
      if (seesPlayer && ai.smokeCharges > 0 && ai.reload > 2.5 && this.seenDuration < 0.2)
        this.useAiSmoke(ai);
    }

    const goal: [number, number] | null = this.aiTargetPoint
      ? [this.aiTargetPoint[0], this.aiTargetPoint[2]]
      : [this.player.x, this.player.z];
    if (goal && (this.pathClock <= 0 || !this.path.length)) {
      this.pathClock = 1.6;
      if (
        Math.hypot(goal[0] - this.lastPathGoal[0], goal[1] - this.lastPathGoal[1]) > 8 ||
        !this.path.length
      ) {
        this.path = this.world.navigation.search(ai.x, ai.z, goal[0], goal[1]);
        this.lastPathGoal = goal;
      }
    }

    let turn = 0,
      throttle = 0;
    if (this.path.length > 0) {
      let bestIndex = 0,
        bestDistance = Infinity;
      for (let index = 0; index < Math.min(12, this.path.length); index++) {
        const distance = Math.hypot(this.path[index]![0] - ai.x, this.path[index]![1] - ai.z);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestIndex = index;
        }
      }
      this.path.splice(0, bestIndex);
      const next = this.path[0]!;
      if (Math.hypot(next[0] - ai.x, next[1] - ai.z) < 4) this.path.shift();
      const target = this.path[0] ?? next;
      const dx = target[0] - ai.x,
        dz = target[1] - ai.z;
      const desiredHeading = Math.atan2(-dx, -dz);
      const difference = wrapAngle(desiredHeading - ai.heading);
      turn = clamp(difference * 2.2, -1, 1);
      throttle = Math.abs(difference) < 1 ? 0.8 : 0.35;
      if (seesPlayer && Math.hypot(this.player.x - ai.x, this.player.z - ai.z) < 65) throttle *= 0.25;
    } else if (seesPlayer) {
      const desired = Math.atan2(-(this.player.x - ai.x), -(this.player.z - ai.z));
      turn = clamp(wrapAngle(desired - ai.heading) * 2, -1, 1) * 0.6;
    }

    if (seesPlayer && this.seenDuration > DIFFICULTIES[this.difficulty].reaction * 0.65) {
      throttle = ai.reload < 0.6 ? 0 : throttle * 0.2;
    }

    if (Math.abs(ai.speed) < 0.4) this.stuckClock += dt;
    else this.stuckClock = Math.max(0, this.stuckClock - dt);
    if (this.stuckClock > 0.8) {
      this.stuckClock = 0;
      throttle = -0.8;
      turn = this.aiRandom.next() > 0.5 ? 1 : -1;
      this.path = [];
    }
    ai.drive(turn, throttle, dt);
  }

  private useAiSmoke(ai: Tank): void {
    if (ai.smokeCharges <= 0) return;
    ai.smokeCharges--;
    const x = ai.x + ai.forward[0] * 11,
      z = ai.z + ai.forward[1] * 11;
    this.smokeScreens.push({ x, z, expiresAt: this.time + 13 });
    this.effects.smokeWall([x, this.world.terrain.height(x, z) + 1.5, z]);
  }

  private damageProps(
    x: number,
    z: number,
    radius: number,
    directionX = 0,
    directionZ = 0,
    radial = false,
  ): void {
    this.world.flattenProps(x, z, radius, this.flattenScratch, directionX, directionZ, radial);
    for (const index of this.flattenScratch) {
      const prop = this.world.props[index]!;
      if (prop.kind !== PropKind.Car && prop.kind !== PropKind.Bench) continue;
      const y = this.world.terrain.height(prop.x, prop.z);
      this.effects.rubble(
        [prop.x, y + 0.8, prop.z],
        5,
        prop.kind === PropKind.Car ? [0.12, 0.12, 0.13] : [0.3, 0.18, 0.08],
        3,
        0.25,
      );
      if (radial && prop.kind === PropKind.Car) this.effects.addFire([prop.x, y + 0.6, prop.z], 14, 0.7);
    }
  }

  private updateProjectiles(dt: number): void {
    for (const projectile of this.projectiles) {
      const steps = Math.max(1, Math.ceil((TANK.muzzleVelocity * dt) / 0.4));
      const stepDt = dt / steps;
      for (let step = 0; step < steps; step++) {
        projectile.velocity[1] -= TANK.gravity * stepDt;
        projectile.position[0] += projectile.velocity[0] * stepDt;
        projectile.position[1] += projectile.velocity[1] * stepDt;
        projectile.position[2] += projectile.velocity[2] * stepDt;
        projectile.age += stepDt;
        const p = projectile.position;
        const target = projectile.ownerTeam === 0 ? this.enemy : this.player;
        const hitTarget = !target.destroyed || projectile.age < 6 ? target.canHit(p) : false;
        if (hitTarget) {
          const direction = normalize(shotDirection(projectile.velocity));
          const front = target.hitsFromFront(direction);
          if (front && !target.armourDamaged) {
            target.armourDamaged = true;
            target.reload = Math.max(target.reload, 2);
            this.effects.explosion(p, 0.7);
            this.events.push({ type: 'ricochet', position: [...p] });
          } else {
            target.destroyed = true;
            target.speed = 0;
            target.turretAngle += this.aiRandom.range(-0.5, 0.5);
            target.updateMatrices();
            this.effects.explosion(p, 1.8);
            this.effects.rubble(p, 24, [0.06, 0.06, 0.06], 7, 0.45);
            this.effects.addFire(() => [target.x, target.y + 1.8, target.z], 40, 1.2);
            this.events.push({ type: 'explosion', position: [...p] });
            this.finishRound(target.team === 1);
          }
          projectile.age = 100;
          break;
        }
        const building = this.world.buildingAt(p[0], p[1], p[2]);
        if (building || p[1] <= this.world.terrain.height(p[0], p[2])) {
          const direction = normalize(shotDirection(projectile.velocity));
          if (building) {
            const result = this.world.damageBuilding(
              building,
              p,
              direction,
              Math.floor(this.aiRandom.next() * 0xffffffff),
            );
            this.effects.explosion(p, 1);
            this.events.push({ type: 'impact', position: [...p] });
            if (result.shatteredGlass > 10) {
              this.effects.rubble(p, 12, [0.2, 0.5, 0.5], 4, 0.25);
              this.events.push({ type: 'glass', position: [...p] });
            }
            this.damageProps(p[0], p[2], 3.2, 0, 0, true);
            if (result.removedVoxels > 10) {
              this.effects.rubble(p, 26, [building.color.r, building.color.g, building.color.b], 5, 0.45);
            }
            if (result.collapsedVoxels > 20 || result.collapsedAll) {
              const [x, , z] = [p[0], 0, p[2]];
              this.effects.smokeWall([x, this.world.terrain.height(x, z) + 2, z]);
              this.shake = result.collapsedAll ? 0.8 : 0.45;
              this.events.push({ type: 'collapse', position: [...p] });
            }
            for (const tank of [this.player, this.enemy]) {
              if (!tank.destroyed && Math.hypot(tank.x - p[0], tank.z - p[2]) < 4)
                this.applyTankDamage(tank, p, direction, false);
            }
          } else {
            this.world.explode(p, direction, Math.floor(this.aiRandom.next() * 0xffffffff));
            this.damageProps(p[0], p[2], 3.2, 0, 0, true);
            this.effects.explosion(p, 0.9, true);
            this.events.push({ type: 'impact', position: [...p] });
            for (const tank of [this.player, this.enemy]) {
              if (!tank.destroyed && Math.hypot(tank.x - p[0], tank.z - p[2]) < 5)
                this.applyTankDamage(tank, p, direction, false);
            }
          }
          projectile.age = 100;
          break;
        }
        if (Math.abs(p[0]) > 540 || Math.abs(p[2]) > 540) {
          projectile.age = 100;
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((projectile) => projectile.age < 6);
  }

  private applyTankDamage(tank: Tank, position: Vec3, direction: Vec3, front: boolean): void {
    if (front && !tank.armourDamaged) {
      tank.armourDamaged = true;
      this.events.push({ type: 'ricochet', position: [...position] });
      return;
    }
    tank.destroyed = true;
    tank.speed = 0;
    tank.updateMatrices();
    this.effects.explosion(position, 1.6);
    this.effects.addFire(() => [tank.x, tank.y + 1.8, tank.z], 40, 1.1);
    this.events.push({ type: 'explosion', position: [...position] });
    this.finishRound(tank.team === 1);
  }

  private finishRound(playerWon: boolean): void {
    if (this.phase !== 'playing') return;
    this.phase = 'ended';
    this.endTimer = 7;
    this.wonLastRound = playerWon;
    if (playerWon) this.score[0]++;
    else this.score[1]++;
    const reason =
      this.enemy.destroyed && this.player.destroyed
        ? 'Both tanks were destroyed'
        : playerWon
          ? 'Enemy tank destroyed'
          : 'Your tank was destroyed';
    this.endReason = reason;
  }

  modelDraws(): Array<{
    model: string;
    matrix: Float32Array;
    tint: Vec3;
    charred?: boolean;
    highlight?: number;
  }> {
    const tanks = [this.player, this.enemy, ...this.wrecks];
    const result: Array<{
      model: string;
      matrix: Float32Array;
      tint: Vec3;
      charred?: boolean;
      highlight?: number;
    }> = [];
    for (const tank of tanks) {
      if (!tank) continue;
      if (tank === this.enemy && !tank.destroyed && !this.enemyVisible) continue;
      const charred = tank.destroyed;
      const tint: Vec3 = charred
        ? [0.04, 0.04, 0.04]
        : tank.team === 0
          ? [0.52, 0.34, 0.08]
          : [0.12, 0.18, 0.24];
      const highlight = charred ? 0 : 0.07;
      result.push(
        { model: `hull${tank.team}`, matrix: tank.hullMatrix, tint, charred, highlight },
        { model: `turret${tank.team}`, matrix: tank.turretMatrix, tint, charred, highlight },
        { model: `gun${tank.team}`, matrix: tank.gunMatrix, tint, charred, highlight },
      );
    }
    return result;
  }

  instanceDraws(): InstanceDraw[] {
    const projectiles: InstanceDraw[] = this.projectiles.map((projectile) => {
      const direction = normalize(shotDirection(projectile.velocity));
      const yaw = Math.atan2(-direction[0], -direction[2]);
      return {
        model: 'cube',
        position: projectile.position,
        scale: [0.16, 0.16, 1.4],
        yaw,
        color: [1, 0.55, 0.12],
      };
    });
    return [...projectiles, ...this.effects.debrisInstances()];
  }

  particleDraws(): ParticleInstance[] {
    return this.effects.particleInstances();
  }

  drainEvents(): GameEvent[] {
    return this.events.splice(0, this.events.length);
  }
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function shotDirection(velocity: Vec3): Vec3 {
  return [velocity[0], velocity[1], velocity[2]];
}
