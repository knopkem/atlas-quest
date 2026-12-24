export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface MapBounds extends Bounds {
  centerLon: number;
  centerLat: number;
}

export interface ProjectionInfo {
  name: 'local-tangent';
  centerLon: number;
  centerLat: number;
  equatorialRadiusMetres: number;
}

export interface ChunkRef {
  x: number;
  z: number;
  path: string;
  byteLength: number;
  sha256: string;
}

export interface AssetChunkRef {
  path: string;
  byteLength: number;
  sha256: string;
  count: number;
}

export interface SpawnPoint {
  x: number;
  z: number;
  heading: number;
}

export interface MapManifest {
  formatVersion: 1;
  generatorVersion: string;
  id: string;
  name: string;
  generatedAt: string;
  contentHash: string;
  seed: number;
  bounds: MapBounds;
  projection: ProjectionInfo;
  world: {
    minX: number;
    minZ: number;
    width: number;
    depth: number;
    minHeight: number;
    maxHeight: number;
  };
  terrain: {
    cellSize: number;
    width: number;
    height: number;
    chunkCells: number;
    chunks: ChunkRef[];
  };
  buildings: {
    chunkSizeMetres: number;
    totalCount: number;
    chunks: AssetChunkRef[];
  };
  props: {
    chunkSizeMetres: number;
    totalCount: number;
    chunks: AssetChunkRef[];
  };
  spawns: SpawnPoint[];
  attributionFile: string;
  features?: {
    referenceGround?: boolean;
  };
}

export interface MapRegistryEntry {
  id: string;
  name: string;
  path: string;
  buildingCount: number;
  terrainCellCount: number;
}

export interface MapRegistry {
  formatVersion: 1;
  maps: MapRegistryEntry[];
}

function fail(message: string): never {
  throw new Error(`Invalid map manifest: ${message}`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reqObj(parent: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = parent[key];
  if (!isObject(value)) fail(`${key} must be an object`);
  return value;
}

function reqStr(parent: Record<string, unknown>, key: string, maxLength = 256): string {
  const value = parent[key];
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
    fail(`${key} must be a non-empty string of at most ${maxLength} characters`);
  }
  return value;
}

function reqNum(parent: Record<string, unknown>, key: string): number {
  const value = parent[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${key} must be finite`);
  return value;
}

function reqInt(parent: Record<string, unknown>, key: string, min: number, max: number): number {
  const value = reqNum(parent, key);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fail(`${key} must be an integer in [${min}, ${max}]`);
  }
  return value;
}

function safePath(path: string): boolean {
  return (
    !path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..') && path.endsWith('.bin')
  );
}

function validateRef(value: unknown, withCoords: boolean): void {
  if (!isObject(value)) fail('chunk reference must be an object');
  if (withCoords) {
    reqInt(value, 'x', 0, 100_000);
    reqInt(value, 'z', 0, 100_000);
  }
  if (typeof value.path !== 'string' || !safePath(value.path))
    fail(`unsafe chunk path: ${String(value.path)}`);
  reqInt(value, 'byteLength', 12, 256 * 1024 * 1024);
  const digest = value.sha256;
  if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) fail('invalid SHA-256 digest');
}

export function parseMapManifest(value: unknown): MapManifest {
  if (!isObject(value)) fail('root must be an object');
  if (value.formatVersion !== 1) fail('unsupported formatVersion');
  reqStr(value, 'generatorVersion');
  const id = reqStr(value, 'id', 64);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail('id must be lowercase kebab-case');
  reqStr(value, 'name', 120);
  reqStr(value, 'generatedAt', 40);
  if (typeof value.contentHash !== 'string' || !/^[0-9a-f]{64}$/.test(value.contentHash))
    fail('invalid contentHash');
  reqInt(value, 'seed', 0, 0xffffffff);

  const bounds = reqObj(value, 'bounds');
  const west = reqNum(bounds, 'west');
  const south = reqNum(bounds, 'south');
  const east = reqNum(bounds, 'east');
  const north = reqNum(bounds, 'north');
  if (west >= east || south >= north || east - west > 2 || north - south > 2) fail('unsupported bounds');
  reqNum(bounds, 'centerLon');
  reqNum(bounds, 'centerLat');

  const projection = reqObj(value, 'projection');
  if (projection.name !== 'local-tangent') fail('unsupported projection');

  const world = reqObj(value, 'world');
  reqNum(world, 'minX');
  reqNum(world, 'minZ');
  const width = reqNum(world, 'width');
  const depth = reqNum(world, 'depth');
  reqNum(world, 'minHeight');
  reqNum(world, 'maxHeight');
  if (width <= 0 || depth <= 0 || width > 50_000 || depth > 50_000) fail('unsupported world dimensions');

  const terrain = reqObj(value, 'terrain');
  const cellSize = reqNum(terrain, 'cellSize');
  if (![0.25, 0.5, 1, 2].includes(cellSize)) fail('unsupported terrain cellSize');
  const tw = reqInt(terrain, 'width', 1, 100_000);
  const th = reqInt(terrain, 'height', 1, 100_000);
  const tc = reqInt(terrain, 'chunkCells', 8, 256);
  if (Math.abs(tw * cellSize - width) > 0.001 || Math.abs(th * cellSize - depth) > 0.001) {
    fail('terrain dimensions disagree with world dimensions');
  }
  if (!Array.isArray(terrain.chunks)) fail('terrain.chunks must be an array');
  const expectedChunks = Math.ceil(tw / tc) * Math.ceil(th / tc);
  if (terrain.chunks.length !== expectedChunks) fail('terrain chunk count is incomplete');
  for (const chunk of terrain.chunks) validateRef(chunk, true);

  const buildings = reqObj(value, 'buildings');
  reqNum(buildings, 'chunkSizeMetres');
  const buildingTotal = reqInt(buildings, 'totalCount', 0, 5_000_000);
  if (!Array.isArray(buildings.chunks)) fail('buildings.chunks must be an array');
  let buildingSum = 0;
  for (const chunk of buildings.chunks) {
    validateRef(chunk, false);
    buildingSum += reqInt(chunk as Record<string, unknown>, 'count', 0, 1_000_000);
  }
  if (buildingSum !== buildingTotal) fail('building counts do not sum to totalCount');

  const props = reqObj(value, 'props');
  reqNum(props, 'chunkSizeMetres');
  const propTotal = reqInt(props, 'totalCount', 0, 50_000_000);
  if (!Array.isArray(props.chunks)) fail('props.chunks must be an array');
  let propSum = 0;
  for (const chunk of props.chunks) {
    validateRef(chunk, false);
    propSum += reqInt(chunk as Record<string, unknown>, 'count', 0, 2_000_000);
  }
  if (propSum !== propTotal) fail('prop counts do not sum to totalCount');

  if (!Array.isArray(value.spawns) || value.spawns.length < 2) fail('at least two spawns are required');
  for (const spawn of value.spawns) {
    if (!isObject(spawn)) fail('invalid spawn');
    reqNum(spawn, 'x');
    reqNum(spawn, 'z');
    reqNum(spawn, 'heading');
  }
  reqStr(value, 'attributionFile', 128);
  if (value.features !== undefined) {
    const features = reqObj(value, 'features');
    if (features.referenceGround !== undefined && typeof features.referenceGround !== 'boolean') {
      fail('features.referenceGround must be a boolean');
    }
  }

  return value as unknown as MapManifest;
}

export function parseMapRegistry(value: unknown): MapRegistry {
  if (!isObject(value) || value.formatVersion !== 1 || !Array.isArray(value.maps)) {
    throw new Error('Invalid map registry');
  }
  for (const entry of value.maps) {
    if (!isObject(entry)) throw new Error('Invalid map registry entry');
    reqStr(entry, 'id', 64);
    reqStr(entry, 'name', 120);
    const path = reqStr(entry, 'path', 256);
    if (!/^\/maps\/[a-z0-9-]+\/manifest\.json$/.test(path))
      throw new Error(`Invalid map manifest URL: ${path}`);
    reqInt(entry, 'buildingCount', 0, 5_000_000);
    reqInt(entry, 'terrainCellCount', 1, 100_000_000);
  }
  return value as unknown as MapRegistry;
}
