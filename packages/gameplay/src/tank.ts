import {
  approachAngle,
  clamp,
  identity4,
  multiply4,
  normalize3,
  rotationX4,
  rotationY4,
  transformDirection4,
  transformPoint4,
  translation4,
  wrapAngle,
  type Mat4,
  type Vec3,
} from '@atlas/core';
import { GroundKind, type GameWorld } from '@atlas/world';

export const TANK = {
  speed: 9,
  turnRate: 1.25,
  turretSpeed: 1.2,
  gunSpeed: 0.68,
  reloadTime: 4,
  muzzleVelocity: 330,
  gravity: 9.81,
} as const;

export function ballisticDirection(start: Vec3, target: Vec3): Vec3 | null {
  const dx = target[0] - start[0];
  const dy = target[1] - start[1];
  const dz = target[2] - start[2];
  const horizontal = Math.hypot(dx, dz);
  const velocity = TANK.muzzleVelocity;
  const discriminant =
    velocity ** 4 - TANK.gravity * (TANK.gravity * horizontal * horizontal + 2 * dy * velocity * velocity);
  if (horizontal < 0.5 || discriminant < 0) return null;
  const angle = Math.atan((velocity * velocity - Math.sqrt(discriminant)) / (TANK.gravity * horizontal));
  return [(dx / horizontal) * Math.cos(angle), Math.sin(angle), (dz / horizontal) * Math.cos(angle)];
}

const PERIMETER: Array<[number, number]> = [
  [-1.95, -3.5],
  [0, -3.6],
  [1.95, -3.5],
  [-2, -1.2],
  [2, -1.2],
  [-2, 1.2],
  [2, 1.2],
  [-1.95, 3.5],
  [0, 3.6],
  [1.95, 3.5],
];

export class Tank {
  readonly team: number;
  x: number;
  z: number;
  y = 0;
  heading: number;
  turretAngle = 0;
  gunElevation = 0;
  speed = 0;
  reload = 1.5;
  armourDamaged = false;
  destroyed = false;
  smokeCharges = 2;
  recoil = 0;
  aimPoint: Vec3;
  aimDispersion = 0.0022;
  enemyLastKnown: [number, number] | null = null;
  hullMatrix: Mat4 = identity4();
  turretMatrix: Mat4 = identity4();
  gunMatrix: Mat4 = identity4();

  constructor(
    team: number,
    x: number,
    z: number,
    heading: number,
    private readonly world: GameWorld,
  ) {
    this.team = team;
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.aimPoint = [x - Math.sin(heading) * 60, this.y + 1, z - Math.cos(heading) * 60];
    for (let index = 0; index < 20; index++) this.updateMatrices();
  }

  get forward(): [number, number] {
    return [-Math.sin(this.heading), -Math.cos(this.heading)];
  }

  get turretWorldAngle(): number {
    return wrapAngle(this.heading + this.turretAngle);
  }

  get pivot(): Vec3 {
    return [this.turretMatrix[12]!, this.turretMatrix[13]!, this.turretMatrix[14]!];
  }

  get muzzle(): Vec3 {
    return transformPoint4(this.gunMatrix, [0, 0, -5.05]);
  }

  get direction(): Vec3 {
    return normalize3(transformDirection4(this.gunMatrix, [0, 0, -1]));
  }

  updateMatrices(): void {
    const fx = -Math.sin(this.heading),
      fz = -Math.cos(this.heading);
    const h = this.world.terrain;
    const front = h.height(this.x + fx * 2.6, this.z + fz * 2.6);
    const back = h.height(this.x - fx * 2.6, this.z - fz * 2.6);
    this.y = Math.max((front + back) * 0.5, h.height(this.x, this.z) - 0.15);
    // Hull uses a stable orthonormal basis; terrain pitch is absorbed by turret elevation.
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    this.hullMatrix = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, this.x, this.y, this.z, 1]);
    this.turretMatrix = multiply4(
      multiply4(this.hullMatrix, translation4(0, 1.6, 0.15)),
      rotationY4(this.turretAngle),
    );
    this.gunMatrix = multiply4(
      multiply4(this.turretMatrix, translation4(0, 0.82, -0.65)),
      multiply4(rotationX4(this.gunElevation), translation4(0, 0, this.recoil)),
    );
  }

  aimAt(target: Vec3, dt: number): number {
    this.aimPoint = target;
    const direction =
      ballisticDirection(this.pivot, target) ??
      normalize3([target[0] - this.pivot[0], target[1] - this.pivot[1], target[2] - this.pivot[2]]);
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    const localX = direction[0] * c - direction[2] * s;
    const localZ = direction[0] * s + direction[2] * c;
    const desiredTurret = Math.atan2(-localX, -localZ);
    const desiredGun = clamp(Math.asin(clamp(direction[1], -1, 1)), -0.14, 0.35);
    this.turretAngle = approachAngle(this.turretAngle, desiredTurret, TANK.turretSpeed * dt);
    this.gunElevation = clamp(
      this.gunElevation + clamp(desiredGun - this.gunElevation, -TANK.gunSpeed * dt, TANK.gunSpeed * dt),
      -0.14,
      0.35,
    );
    return Math.abs(wrapAngle(desiredTurret - this.turretAngle)) + Math.abs(desiredGun - this.gunElevation);
  }

  isBlockedAt(x: number, z: number, heading: number): boolean {
    return this.overlapDirection(x, z, heading) !== null;
  }

  private overlapDirection(x: number, z: number, heading: number): [number, number] | null {
    const c = Math.cos(heading),
      s = Math.sin(heading);
    let pushX = 0,
      pushZ = 0,
      blocked = false;
    for (const [a, b] of PERIMETER) {
      const dx = a * c + b * s;
      const dz = -a * s + b * c;
      const px = x + dx,
        pz = z + dz;
      const ground = Math.max(this.y, this.world.terrain.height(px, pz));
      if (
        Math.abs(px) > 500 ||
        Math.abs(pz) > 500 ||
        this.world.terrain.kind(px, pz) === GroundKind.Water ||
        this.world.solidAt(px, ground + 0.9, pz) ||
        this.world.solidAt(px, ground + 1.9, pz)
      ) {
        blocked = true;
        pushX -= dx;
        pushZ -= dz;
      }
    }
    if (!blocked) return null;
    const length = Math.hypot(pushX, pushZ) || 1;
    return [pushX / length, pushZ / length];
  }

  drive(turnInput: number, throttleInput: number, dt: number): void {
    if (this.destroyed) {
      this.speed = 0;
      this.updateMatrices();
      return;
    }
    if (turnInput !== 0) {
      const candidate = wrapAngle(
        this.heading + turnInput * TANK.turnRate * (throttleInput >= 0 ? 1 : -1) * dt,
      );
      if (!this.overlapDirection(this.x, this.z, candidate)) this.heading = candidate;
      else {
        const escape = this.overlapDirection(this.x, this.z, candidate);
        if (escape) {
          const nx = this.x + escape[0] * dt * 3,
            nz = this.z + escape[1] * dt * 3;
          if (!this.overlapDirection(nx, nz, this.heading)) {
            this.x = nx;
            this.z = nz;
            if (!this.overlapDirection(nx, nz, candidate)) this.heading = candidate;
          }
        }
      }
    }
    let targetSpeed =
      throttleInput * TANK.speed * (throttleInput > 0 ? 1.4 : 0.72) * (this.armourDamaged ? 0.72 : 1);
    const [fx, fz] = this.forward;
    if (Math.abs(targetSpeed) > 0.1) {
      const sign = Math.sign(targetSpeed);
      const rise =
        this.world.terrain.height(this.x + fx * sign * 3.5, this.z + fz * sign * 3.5) -
        this.world.terrain.height(this.x + fx * sign, this.z + fz * sign);
      if (rise > 2.2) targetSpeed = 0;
      else targetSpeed *= clamp(1 - rise * 0.25, 0.4, 1.1);
    }
    const delta = dt * (Math.abs(targetSpeed) > Math.abs(this.speed) ? 6 : 13);
    this.speed += clamp(targetSpeed - this.speed, -delta, delta);
    const escape = this.overlapDirection(this.x, this.z, this.heading);
    if (escape) {
      this.x += escape[0] * dt * 3;
      this.z += escape[1] * dt * 3;
    }
    if (Math.abs(this.speed) > 0.01) {
      let moved = false;
      for (const angle of [0, 0.45, -0.45, 0.95, -0.95]) {
        const c = Math.cos(angle),
          s = Math.sin(angle);
        const dx = (fx * c - fz * s) * this.speed * dt;
        const dz = (fx * s + fz * c) * this.speed * dt;
        if (escape || !this.overlapDirection(this.x + dx, this.z + dz, this.heading)) {
          this.x += dx;
          this.z += dz;
          moved = true;
          if (angle !== 0) this.speed *= 1 - dt * 3;
          break;
        }
      }
      if (!moved) this.speed = 0;
    }
    this.recoil = Math.max(0, this.recoil - dt * 1.4);
    this.updateMatrices();
  }

  tickTimers(dt: number): void {
    if (!this.destroyed) this.reload = Math.max(0, this.reload - dt);
  }

  canHit(point: Vec3): boolean {
    if (Math.abs(point[0] - this.x) + Math.abs(point[2] - this.z) > 8) return false;
    const dx = point[0] - this.x,
      dz = point[2] - this.z;
    const c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    const localX = dx * c - dz * s;
    const localZ = dx * s + dz * c;
    const localY = point[1] - this.y;
    return (
      (Math.abs(localX) < 1.85 && localY > 0 && localY < 1.6 && Math.abs(localZ) < 3.45) ||
      (Math.abs(localX) < 1.45 && localY >= 1.6 && localY < 2.65 && Math.abs(localZ - 0.1) < 1.9)
    );
  }

  hitsFromFront(direction: Vec3): boolean {
    const [fx, fz] = this.forward;
    return (
      -(direction[0] * fx + direction[2] * fz) / (Math.hypot(direction[0], direction[2]) || 1) > 0.55 &&
      direction[1] > -0.5
    );
  }
}
