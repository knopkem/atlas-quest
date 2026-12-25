import { labelRect } from './labels';
import type { ProjectedLabel } from './labels';

export interface Ray {
  origin: [number, number, number];
  direction: [number, number, number];
}

export interface LandmarkPickTarget {
  id: string;
  min: [number, number, number];
  max: [number, number, number];
}

/**
 * Nearest non-negative ray parameter `t` where `origin + t * direction` enters the box,
 * or `null` on a miss. Returns `0` when the ray origin is already inside the box.
 */
export function rayBoxIntersection(
  ray: Ray,
  min: [number, number, number],
  max: [number, number, number],
): number | null {
  let tNear = -Infinity;
  let tFar = Infinity;

  for (let axis = 0; axis < 3; axis += 1) {
    const origin = ray.origin[axis] ?? 0;
    const dir = ray.direction[axis] ?? 0;
    const lo = min[axis] ?? 0;
    const hi = max[axis] ?? 0;

    if (Math.abs(dir) < 1e-12) {
      if (origin < lo || origin > hi) return null;
      continue;
    }

    let t1 = (lo - origin) / dir;
    let t2 = (hi - origin) / dir;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tNear) tNear = t1;
    if (t2 < tFar) tFar = t2;
    if (tNear > tFar) return null;
  }

  if (tFar < 0) return null;
  return tNear >= 0 ? tNear : 0;
}

export function pickLandmarkAtRay(ray: Ray, targets: readonly LandmarkPickTarget[]): string | null {
  let bestId: string | null = null;
  let bestT = Infinity;

  for (const target of targets) {
    const t = rayBoxIntersection(ray, target.min, target.max);
    if (t === null) continue;
    if (bestId === null || t < bestT - 1e-9 || (Math.abs(t - bestT) <= 1e-9 && target.id < bestId)) {
      bestT = t;
      bestId = target.id;
    }
  }
  return bestId;
}

/**
 * Hit-test labels in priority order (first match wins; `labels` is expected in priority desc).
 * Hit rectangles match `computeVisibleLabels` (`x` center, `y` bottom) and can be expanded
 * symmetrically to at least `minHitSize` (e.g. 44px for touch targets).
 */
export function pickLabelAtPoint(
  labels: readonly ProjectedLabel[],
  x: number,
  y: number,
  minHitSize = 0,
): string | null {
  for (const label of labels) {
    const rect = labelRect(label);
    let { left, right, top, bottom } = rect;
    if (minHitSize > 0) {
      const cx = (left + right) * 0.5;
      const cy = (top + bottom) * 0.5;
      const half = minHitSize * 0.5;
      left = Math.min(left, cx - half);
      right = Math.max(right, cx + half);
      top = Math.min(top, cy - half);
      bottom = Math.max(bottom, cy + half);
    }
    if (x >= left && x <= right && y >= top && y <= bottom) {
      return label.id;
    }
  }
  return null;
}
