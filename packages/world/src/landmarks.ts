import type { BuildingRecord } from '@atlas/map-format';
import type { Vec3 } from '@atlas/core';

export interface LandmarkFootprint {
  position: Vec3;
  yaw: number;
  /** Local-space model bounds in metres. */
  localMin: [number, number, number];
  localMax: [number, number, number];
  clearanceRadius?: number;
}

interface Rect2D {
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  halfU: number;
  halfV: number;
}

function rectAxes(r: Rect2D): [[number, number], [number, number]] {
  // u axis is (ux, uz), v axis is perpendicular (-uz, ux).
  return [
    [r.ux, r.uz],
    [-r.uz, r.ux],
  ];
}

/** Separating Axis Theorem overlap test for two oriented rectangles in the XZ plane. */
export function obb2dOverlap(a: Rect2D, b: Rect2D): boolean {
  const axes = [...rectAxes(a), ...rectAxes(b)];
  for (const [ax, az] of axes) {
    const project = (r: Rect2D): [number, number] => {
      const center = r.cx * ax + r.cz * az;
      const half = Math.abs(r.halfU * (r.ux * ax + r.uz * az)) + Math.abs(r.halfV * (-r.uz * ax + r.ux * az));
      return [center - half, center + half];
    };
    const [aMin, aMax] = project(a);
    const [bMin, bMax] = project(b);
    if (aMax < bMin || bMax < aMin) return false;
  }
  return true;
}

export function landmarkWorldRect(fp: LandmarkFootprint, insetScale = 1.15): Rect2D {
  const localCenterX = (fp.localMin[0] + fp.localMax[0]) * 0.5;
  const localCenterZ = (fp.localMin[2] + fp.localMax[2]) * 0.5;
  const clearance = fp.clearanceRadius ?? 0;
  const cos = Math.cos(fp.yaw);
  const sin = Math.sin(fp.yaw);
  const cx = fp.position[0] + localCenterX * cos + localCenterZ * sin;
  const cz = fp.position[2] - localCenterX * sin + localCenterZ * cos;
  return {
    cx,
    cz,
    ux: cos,
    uz: -sin,
    halfU: (fp.localMax[0] - fp.localMin[0]) * 0.5 * insetScale + clearance,
    halfV: (fp.localMax[2] - fp.localMin[2]) * 0.5 * insetScale + clearance,
  };
}

/** True when a generic OSM building envelope overlaps the footprint of an explicit landmark model. */
export function buildingOverlapsLandmark(record: BuildingRecord, fp: LandmarkFootprint): boolean {
  const buildingRect: Rect2D = {
    cx: record.originX,
    cz: record.originZ,
    ux: record.cos,
    uz: -record.sin,
    halfU: record.nx * 0.5,
    halfV: record.nz * 0.5,
  };
  return obb2dOverlap(buildingRect, landmarkWorldRect(fp));
}

/** Filters generic building envelopes that would double-render or hide an explicit landmark model. */
export function suppressOverlappingBuildings(
  records: readonly BuildingRecord[],
  footprints: readonly LandmarkFootprint[],
): BuildingRecord[] {
  if (footprints.length === 0) return [...records];
  return records.filter((record) => !footprints.some((fp) => buildingOverlapsLandmark(record, fp)));
}

/** Computes world-space AABB for a landmark's local model bounds and placement transform. */
export function landmarkWorldBounds(
  position: Vec3,
  yaw: number,
  localMin: [number, number, number],
  localMax: [number, number, number],
): { min: Vec3; max: Vec3 } {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  let minX = Infinity,
    minZ = Infinity,
    minY = Infinity;
  let maxX = -Infinity,
    maxZ = -Infinity,
    maxY = -Infinity;
  for (const lx of [localMin[0], localMax[0]]) {
    for (const ly of [localMin[1], localMax[1]]) {
      for (const lz of [localMin[2], localMax[2]]) {
        const wx = position[0] + lx * cos + lz * sin;
        const wy = position[1] + ly;
        const wz = position[2] - lx * sin + lz * cos;
        minX = Math.min(minX, wx);
        minY = Math.min(minY, wy);
        minZ = Math.min(minZ, wz);
        maxX = Math.max(maxX, wx);
        maxY = Math.max(maxY, wy);
        maxZ = Math.max(maxZ, wz);
      }
    }
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}
