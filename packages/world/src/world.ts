import { SpatialHash, SeededRandom, type Vec3 } from '@atlas/core';
import { PropKind, type LoadedMapPack, type PropRecord } from '@atlas/map-format';
import { Building, EFFECT, Material } from './building';
import { NavigationGrid } from './navigation';
import { GroundKind, Terrain } from './terrain';

export interface DamageResult {
  building: Building;
  removedVoxels: number;
  collapsedVoxels: number;
  collapsedAll: boolean;
  shatteredGlass: number;
  rubblePiles: number;
  debris: Array<{ position: Vec3; material: number; size: number }>;
}

export interface ExplosionEvent {
  kind: 'ground' | 'building' | 'tank';
  position: Vec3;
  damage: DamageResult | null;
}

export class GameWorld {
  readonly terrain: Terrain;
  readonly buildings: Building[] = [];
  readonly byId = new Map<number, Building>();
  readonly spatial = new SpatialHash<Building>(16);
  readonly props: PropRecord[];
  readonly navigation: NavigationGrid;
  readonly manifest: LoadedMapPack['manifest'];
  readonly dirtyBuildings = new Set<number>();
  private readonly propOccupied: Uint8Array;
  private readonly propTilt: Float32Array;
  private readonly propTargetTilt: Float32Array;
  private readonly propFallDirectionX: Float32Array;
  private readonly propFallDirectionZ: Float32Array;
  private readonly fallingProps = new Set<number>();

  constructor(pack: LoadedMapPack) {
    this.manifest = pack.manifest;
    this.terrain = new Terrain(pack.manifest, pack.terrain);
    this.props = pack.props;
    for (const record of pack.buildings) {
      const building = new Building(record);
      this.buildings.push(building);
      this.byId.set(building.id, building);
      const extent = building.boundingRadius;
      for (let x = building.originX - extent; x <= building.originX + extent; x += 12) {
        for (let z = building.originZ - extent; z <= building.originZ + extent; z += 12) {
          this.spatial.insert(x, z, building);
        }
      }
    }
    this.navigation = new NavigationGrid(
      this.terrain.width * this.terrain.cellSize,
      this.terrain.rows * this.terrain.cellSize,
      (x, z) =>
        this.solidAt(x, this.terrain.height(x, z) + 1.2, z) || this.terrain.kind(x, z) === GroundKind.Water,
      (x, z) =>
        [GroundKind.Asphalt, GroundKind.Plaza, GroundKind.Parking, GroundKind.Cobble].includes(
          this.terrain.kind(x, z) as 1,
        ),
    );
    this.propOccupied = new Uint8Array(this.props.length);
    this.propTilt = new Float32Array(this.props.length);
    this.propTargetTilt = new Float32Array(this.props.length);
    this.propFallDirectionX = new Float32Array(this.props.length);
    this.propFallDirectionZ = new Float32Array(this.props.length);
  }

  candidates(x: number, z: number, radius = 0): Building[] {
    return this.spatial.query(x, z, radius + 20);
  }

  buildingAt(x: number, y: number, z: number): Building | null {
    for (const building of this.candidates(x, z)) {
      if (building.solidWorld(x, y, z)) return building;
    }
    return null;
  }

  buildingIndexAt(x: number, y: number, z: number): number {
    return this.buildingAt(x, y, z)?.id ?? -1;
  }

  solidAt(x: number, y: number, z: number): boolean {
    return this.buildingAt(x, y, z) !== null;
  }

  lineOfSight(a: Vec3, b: Vec3, step = 0.8): boolean {
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.ceil(distance / step);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const z = a[2] + (b[2] - a[2]) * t;
      if (y < this.terrain.rawHeight(x, z) || this.solidAt(x, y, z)) return false;
    }
    return true;
  }

  updateNavigationAround(x: number, z: number, radius = 32): void {
    const nav = this.navigation;
    const x0 = Math.max(0, Math.floor((x - radius + nav.half) / nav.cellSize));
    const x1 = Math.min(nav.size - 1, Math.ceil((x + radius + nav.half) / nav.cellSize));
    const z0 = Math.max(0, Math.floor((z - radius + nav.half) / nav.cellSize));
    const z1 = Math.min(nav.size - 1, Math.ceil((z + radius + nav.half) / nav.cellSize));
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        const [wx, wz] = nav.world(gx, gz);
        const index = gz * nav.size + gx;
        if (gx < 3 || gz < 3 || gx >= nav.size - 3 || gz >= nav.size - 3) nav.blocked[index] = 1;
        else
          nav.blocked[index] =
            this.solidAt(wx, this.terrain.height(wx, wz) + 1.2, wz) ||
            this.terrain.kind(wx, wz) === GroundKind.Water
              ? 1
              : 0;
      }
    }
  }

  damageBuilding(building: Building, position: Vec3, direction: Vec3, seed: number): DamageResult {
    const random = new SeededRandom(seed);
    const voxels = building.ensureVoxels();
    const grid = building.nx * building.nz;
    const radius = random.range(3.0, 3.8);
    const penetration = building.skeleton ? 2.2 : 0.9;
    const [u, v] = building.toLocal(
      position[0] + direction[0] * penetration,
      position[2] + direction[2] * penetration,
    );
    const height = position[1] - building.baseY + direction[1] * penetration;
    const windowSize = Math.ceil(radius * (building.skeleton ? 3.3 : 1.5) + 0.5);
    const removedPositions: Array<[number, number, number]> = [];
    let removedMass = 0;
    let shatteredGlass = 0;
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -1,
      maxY = -1,
      maxZ = -1;
    const mark = (x: number, y: number, z: number): void => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    };
    const remove = (x: number, y: number, z: number, countMass: boolean): void => {
      const cell = z * building.nx + x;
      const index = y * grid + cell;
      if (building.voxels![index] === Material.Air) return;
      const material = building.voxels![index]!;
      if (countMass && y === 1 && material !== Material.Room && material !== Material.Glass)
        building.currentSupport--;
      building.voxels![index] = Material.Air;
      removedPositions.push([x, y, z]);
      mark(x, y, z);
    };

    for (
      let y = Math.max(0, Math.floor(height) - windowSize);
      y <= Math.min(building.maxHeight - 1, Math.floor(height) + windowSize);
      y++
    ) {
      for (
        let z = Math.max(0, Math.floor(v) - windowSize);
        z <= Math.min(building.nz - 1, Math.floor(v) + windowSize);
        z++
      ) {
        for (
          let x = Math.max(0, Math.floor(u) - windowSize);
          x <= Math.min(building.nx - 1, Math.floor(u) + windowSize);
          x++
        ) {
          const material = voxels[y * grid + z * building.nx + x]!;
          if (material === Material.Air) continue;
          const distance = Math.hypot(x + 0.5 - u, y + 0.5 - height, z + 0.5 - v);
          if (distance > radius * (EFFECT[material] ?? 1) * random.range(0.8, 1.12)) continue;
          if (material === Material.Glass) shatteredGlass++;
          else if (material !== Material.Room) removedMass++;
          remove(x, y, z, true);
        }
      }
    }

    const result: DamageResult = {
      building,
      removedVoxels: removedPositions.length,
      collapsedVoxels: 0,
      collapsedAll: false,
      shatteredGlass,
      rubblePiles: 0,
      debris: [],
    };
    building.meshDirty = true;
    building.voxelVersion++;
    this.dirtyBuildings.add(building.id);
    if (removedPositions.length === 0) return result;

    building.removedMass += removedMass;
    const collapseAll =
      !building.collapsed &&
      (building.currentSupport < building.initialSupport * 0.55 ||
        building.removedMass > building.initialMass * 0.42);
    result.collapsedAll = collapseAll;
    if (collapseAll) building.collapsed = true;
    const region = collapseAll
      ? [0, 0, building.nx, building.nz]
      : [
          Math.max(0, minX - 12),
          Math.max(0, minZ - 12),
          Math.min(building.nx, maxX + 13),
          Math.min(building.nz, maxZ + 13),
        ];
    const falling = this.findUnsupported(
      building,
      region[0]!,
      region[1]!,
      region[2]!,
      region[3]!,
      collapseAll,
    );
    result.collapsedVoxels = falling.length;
    for (const index of falling) {
      const x = index % building.nx;
      const z = Math.floor((index % grid) / building.nx);
      const y = Math.floor(index / grid);
      remove(x, y, z, true);
    }

    // Open rooms connected to the newly exposed hole.
    const stack = [...removedPositions];
    while (stack.length > 0) {
      const [x, y, z] = stack.pop()!;
      for (const [dx, dy, dz] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ]) {
        const nx = x + dx!,
          ny = y + dy!,
          nz = z + dz!;
        if (!building.containsLocal(nx, nz) || ny < 0 || ny >= building.maxHeight) continue;
        const index = ny * grid + nz * building.nx + nx;
        if (building.voxels![index] === Material.Room) {
          building.voxels![index] = Material.Air;
          stack.push([nx, ny, nz]);
        }
      }
    }

    const pileMass = new Map<number, number>();
    for (const [x, , z] of removedPositions) {
      const weight = 0.18;
      const offsetX = random.range(-0.5, 0.5);
      const offsetZ = random.range(-0.5, 0.5);
      const [wx, wz] = [
        building.toWorld(x + 0.5 + offsetX, z + 0.5 + offsetZ)[0],
        building.toWorld(x + 0.5 + offsetX, z + 0.5 + offsetZ)[2],
      ];
      const key =
        Math.floor((wx - this.terrain.minX) / this.terrain.cellSize) +
        Math.floor((wz - this.terrain.minZ) / this.terrain.cellSize) * this.terrain.width;
      pileMass.set(key, Math.min(1.2, (pileMass.get(key) ?? 0) + weight));
    }
    let rubbleCount = 0;
    for (const [cellKey, mass] of pileMass) {
      if (rubbleCount >= 1500) break;
      const gx = cellKey % this.terrain.width;
      const gz = Math.floor(cellKey / this.terrain.width);
      const wx = this.terrain.minX + (gx + 0.5) * this.terrain.cellSize;
      const wz = this.terrain.minZ + (gz + 0.5) * this.terrain.cellSize;
      this.terrain.addRubble(wx, wz, Math.max(0.8, this.terrain.cellSize * 1.2), mass * 0.35);
      rubbleCount++;
    }
    result.rubblePiles = rubbleCount;

    const stride = Math.max(1, Math.floor(removedPositions.length / 80));
    for (let index = 0; index < removedPositions.length; index += stride) {
      const [x, y, z] = removedPositions[index]!;
      const world = building.toWorld(x + 0.5, z + 0.5, y + 0.5);
      result.debris.push({ position: world, material: Material.Wall, size: random.range(0.3, 0.8) });
    }
    this.updateNavigationAround(position[0], position[2]);
    return result;
  }

  private findUnsupported(
    building: Building,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    all: boolean,
  ): number[] {
    const voxels = building.voxels!;
    const nx = building.nx;
    const grid = nx * building.nz;
    const span = building.skeleton ? 5 : 4;
    const falling: number[] = [];
    let last = new Uint8Array(grid).fill(99);
    let next = new Uint8Array(grid);
    const isSolid = (material: number): boolean => material !== Material.Air && material !== Material.Room;
    for (let y = 0; y < building.maxHeight; y++) {
      next.fill(99);
      const queues: number[][] = Array.from({ length: span + 3 }, () => []);
      const present: number[] = [];
      for (let z = az; z < bz; z++) {
        for (let x = ax; x < bx; x++) {
          const cell = z * nx + x;
          const material = voxels[y * grid + cell]!;
          if (!isSolid(material)) continue;
          present.push(cell);
          const boundary =
            !all &&
            ((x === ax && x > 0) ||
              (x === bx - 1 && x < nx - 1) ||
              (z === az && z > 0) ||
              (z === bz - 1 && z < building.nz - 1));
          const below = y > 0 ? voxels[(y - 1) * grid + cell]! : Material.Air;
          const cost =
            all && y > 0
              ? 99
              : boundary || y === 0
                ? 0
                : material !== Material.Glass && below === Material.Glass
                  ? 99
                  : last[cell]!;
          if (cost <= span) {
            next[cell] = cost;
            queues[cost]!.push(cell);
          }
        }
      }
      for (let cost = 0; cost < span; cost++) {
        for (const cell of queues[cost]!) {
          if (next[cell] !== cost) continue;
          const x = cell % nx;
          const z = Math.floor(cell / nx);
          const glass = voxels[y * grid + cell] === Material.Glass;
          for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const cx = x + dx!;
            const cz = z + dz!;
            if (cx < ax || cz < az || cx >= bx || cz >= bz) continue;
            const neighbour = cz * nx + cx;
            const material = voxels[y * grid + neighbour]!;
            if (!isSolid(material) || (glass && material !== Material.Glass)) continue;
            const then = cost + (material === Material.Wall || material === Material.Interior ? 2 : 1);
            if (next[neighbour]! > then) {
              next[neighbour] = then;
              queues[then]!.push(neighbour);
            }
          }
        }
      }
      for (const cell of present) if (next[cell]! > span) falling.push(y * grid + cell);
      [last, next] = [next, last];
    }
    return falling;
  }

  explode(position: Vec3, direction: Vec3, seed: number, forceTerrain = false): ExplosionEvent {
    if (!forceTerrain) {
      const building = this.buildingAt(position[0], position[1], position[2]);
      if (building)
        return {
          kind: 'building',
          position,
          damage: this.damageBuilding(building, position, direction, seed),
        };
    }
    const random = new SeededRandom(seed);
    this.terrain.crater(position[0], position[2], random.range(1.3, 1.8), random.range(0.6, 0.9), random);
    this.updateNavigationAround(position[0], position[2], 12);
    return { kind: 'ground', position, damage: null };
  }

  /** Damage previously untouched props in a radius and return their stable indices. */
  flattenProps(
    x: number,
    z: number,
    radius: number,
    result: number[],
    directionX = 0,
    directionZ = 0,
    radial = false,
  ): void {
    result.length = 0;
    for (let index = 0; index < this.props.length; index++) {
      const prop = this.props[index]!;
      const crushable = prop.kind === PropKind.Car || prop.kind === PropKind.Bench;
      if ((crushable && this.propOccupied[index]) || (!crushable && this.propTargetTilt[index]! > 0))
        continue;
      const dx = prop.x - x;
      const dz = prop.z - z;
      if (Math.hypot(dx, dz) > radius) continue;
      if (crushable) {
        this.propOccupied[index] = 1;
      } else {
        let fallX = radial || Math.hypot(directionX, directionZ) < 0.001 ? dx : directionX;
        let fallZ = radial || Math.hypot(directionX, directionZ) < 0.001 ? dz : directionZ;
        const length = Math.hypot(fallX, fallZ) || 1;
        fallX /= length;
        fallZ /= length;
        this.propTargetTilt[index] = 1.5;
        this.propFallDirectionX[index] = fallX;
        this.propFallDirectionZ[index] = fallZ;
        this.fallingProps.add(index);
      }
      result.push(index);
    }
  }

  updateProps(dt: number): void {
    for (const index of this.fallingProps) {
      const tilt = Math.min(
        this.propTargetTilt[index]!,
        this.propTilt[index]! + dt * (0.35 + this.propTilt[index]! * 2.6),
      );
      this.propTilt[index] = tilt;
      if (tilt >= this.propTargetTilt[index]!) this.fallingProps.delete(index);
    }
  }

  isPropOccupied(index: number): boolean {
    return this.propOccupied[index] === 1;
  }

  propTiltAt(index: number): number {
    return this.propTilt[index]!;
  }

  propFallDirectionXAt(index: number): number {
    return this.propFallDirectionX[index]!;
  }

  propFallDirectionZAt(index: number): number {
    return this.propFallDirectionZ[index]!;
  }

  reset(): void {
    this.terrain.reset();
    this.dirtyBuildings.clear();
    for (const building of this.buildings) {
      const dirty = building.voxels !== null;
      building.reset();
      if (dirty) this.dirtyBuildings.add(building.id);
    }
    this.propOccupied.fill(0);
    this.propTilt.fill(0);
    this.propTargetTilt.fill(0);
    this.propFallDirectionX.fill(0);
    this.propFallDirectionZ.fill(0);
    this.fallingProps.clear();
  }
}
