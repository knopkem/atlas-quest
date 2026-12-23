import { MinHeap } from '@atlas/core';

export class NavigationGrid {
  readonly size: number;
  readonly cellSize = 4;
  readonly half: number;
  readonly blocked: Uint8Array;
  readonly cost: Uint8Array;

  constructor(
    worldWidth: number,
    worldDepth: number,
    isBlocked: (x: number, z: number) => boolean,
    isRoad: (x: number, z: number) => boolean,
  ) {
    this.half = Math.max(worldWidth, worldDepth) * 0.5 + 8;
    this.size = Math.ceil((this.half * 2) / this.cellSize);
    this.blocked = new Uint8Array(this.size * this.size);
    this.cost = new Uint8Array(this.size * this.size);
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const [wx, wz] = this.world(x, z);
        const edge = x < 3 || z < 3 || x >= this.size - 3 || z >= this.size - 3;
        const blocked = edge || isBlocked(wx, wz);
        this.blocked[z * this.size + x] = blocked ? 1 : 0;
        this.cost[z * this.size + x] = isRoad(wx, wz) ? 10 : 14;
      }
    }
  }

  world(gx: number, gz: number): [number, number] {
    return [(gx + 0.5) * this.cellSize - this.half, (gz + 0.5) * this.cellSize - this.half];
  }

  grid(x: number, z: number): number {
    const gx = Math.max(0, Math.min(this.size - 1, Math.floor((x + this.half) / this.cellSize)));
    const gz = Math.max(0, Math.min(this.size - 1, Math.floor((z + this.half) / this.cellSize)));
    return gz * this.size + gx;
  }

  isBlocked(x: number, z: number): boolean {
    return this.blocked[this.grid(x, z)] === 1;
  }

  nearestFree(x: number, z: number): number {
    const start = this.grid(x, z);
    if (!this.blocked[start]) return start;
    const sx = start % this.size;
    const sz = Math.floor(start / this.size);
    for (let radius = 1; radius < 30; radius++) {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
          const gx = sx + dx;
          const gz = sz + dz;
          if (gx < 0 || gz < 0 || gx >= this.size || gz >= this.size) continue;
          const index = gz * this.size + gx;
          if (!this.blocked[index]) return index;
        }
      }
    }
    return start;
  }

  straightLine(ax: number, az: number, bx: number, bz: number): boolean {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
    for (let i = 1; i <= steps; i++) {
      if (this.isBlocked(ax + (bx - ax) * (i / steps), az + (bz - az) * (i / steps))) return false;
    }
    return true;
  }

  search(fromX: number, fromZ: number, toX: number, toZ: number): Array<[number, number]> {
    const start = this.nearestFree(fromX, fromZ);
    const goal = this.nearestFree(toX, toZ);
    const total = this.size * this.size;
    const distance = new Float32Array(total).fill(1e9);
    const previous = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const queue = new MinHeap<number>();
    const gx = goal % this.size;
    const gz = Math.floor(goal / this.size);
    const heuristic = (index: number): number => {
      const dx = Math.abs((index % this.size) - gx);
      const dz = Math.abs(Math.floor(index / this.size) - gz);
      return 10 * Math.max(dx, dz) + 4 * Math.min(dx, dz);
    };
    distance[start] = 0;
    queue.push(start, heuristic(start));
    while (queue.size > 0) {
      const current = queue.pop()!;
      if (current === goal) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const cx = current % this.size;
      const cz = Math.floor(current / this.size);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= this.size || nz >= this.size) continue;
          const next = nz * this.size + nx;
          if (
            this.blocked[next] ||
            (dx !== 0 && dz !== 0 && (this.blocked[cz * this.size + nx] || this.blocked[nz * this.size + cx]))
          )
            continue;
          const nextDistance = distance[current]! + this.cost[next]! * (dx !== 0 && dz !== 0 ? 1.414 : 1);
          if (nextDistance < distance[next]! - 0.01) {
            distance[next] = nextDistance;
            previous[next] = current;
            queue.push(next, nextDistance + heuristic(next));
          }
        }
      }
    }
    if (goal !== start && previous[goal]! < 0) return [];
    const path: Array<[number, number]> = [];
    for (let current = goal; current >= 0 && current !== start; current = previous[current]!) {
      path.push(this.world(current % this.size, Math.floor(current / this.size)));
    }
    return path.reverse();
  }
}
