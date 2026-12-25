import { SpatialHash, type Vec3 } from '@atlas/core';
import type { LoadedMapPack, PropRecord } from '@atlas/map-format';
import { Building } from './building';
import { GroundKind, Terrain } from './terrain';
import { suppressOverlappingBuildings, type LandmarkFootprint } from './landmarks';

/**
 * Static non-combat city world: terrain heightfield, OSM building envelopes, static props and
 * explicit landmark footprints. No damage, voxels, craters, wrecks or AI state exist here.
 */
export class CityWorld {
  readonly terrain: Terrain;
  readonly buildings: Building[] = [];
  readonly byId = new Map<number, Building>();
  readonly spatial = new SpatialHash<Building>(16);
  readonly props: PropRecord[];
  readonly manifest: LoadedMapPack['manifest'];
  readonly dirtyBuildings = new Set<number>();

  constructor(pack: LoadedMapPack, landmarkFootprints: readonly LandmarkFootprint[] = []) {
    this.manifest = pack.manifest;
    this.terrain = new Terrain(pack.manifest, pack.terrain);
    this.props = pack.props;
    const kept = suppressOverlappingBuildings(pack.buildings, landmarkFootprints);
    for (const record of kept) {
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

  solidAt(x: number, y: number, z: number): boolean {
    return this.buildingAt(x, y, z) !== null;
  }

  /** Static ray/segment visibility check against terrain and building envelopes. */
  lineOfSight(a: Vec3, b: Vec3, step = 1): boolean {
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const steps = Math.max(1, Math.ceil(distance / step));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      const z = a[2] + (b[2] - a[2]) * t;
      if (y < this.terrain.height(x, z) || this.solidAt(x, y, z)) return false;
    }
    return true;
  }

  isWater(x: number, z: number): boolean {
    return this.terrain.kind(x, z) === GroundKind.Water;
  }

  get worldBounds(): { minX: number; maxX: number; minZ: number; maxZ: number } {
    return {
      minX: this.terrain.minX,
      maxX: this.terrain.minX + this.terrain.width * this.terrain.cellSize,
      minZ: this.terrain.minZ,
      maxZ: this.terrain.minZ + this.terrain.rows * this.terrain.cellSize,
    };
  }
}
