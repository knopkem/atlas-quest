import { clamp } from '@atlas/core';

/** Screen rectangle and world-space extent of the Explorer minimap (square, top-left x/y in CSS px). */
export interface MinimapLayout {
  x: number;
  y: number;
  size: number;
  minX: number;
  minZ: number;
  spanX: number;
  spanZ: number;
}

export interface WorldBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Computes the bottom-right Explorer minimap rectangle shared by rendering and pointer input. */
export function computeMinimapLayout(
  viewportWidth: number,
  viewportHeight: number,
  bounds: WorldBounds2D,
): MinimapLayout {
  const size = Math.round(clamp(Math.min(viewportWidth, viewportHeight) * 0.2, 110, 180));
  return {
    x: viewportWidth - size - 16,
    y: viewportHeight - size - 16,
    size,
    minX: bounds.minX,
    minZ: bounds.minZ,
    spanX: bounds.maxX - bounds.minX,
    spanZ: bounds.maxZ - bounds.minZ,
  };
}

/** True when a client-space point falls within the minimap interior. */
export function isPointInMinimap(layout: MinimapLayout, clientX: number, clientY: number): boolean {
  return (
    clientX >= layout.x &&
    clientX <= layout.x + layout.size &&
    clientY >= layout.y &&
    clientY <= layout.y + layout.size
  );
}

/**
 * Maps a client-space point on the minimap to world (x, z).
 * When `clampToBounds` is true (default), positions outside the square are clamped to its edges,
 * which keeps continuous click-and-drag tracking stable even if the cursor leaves the minimap box.
 */
export function minimapPointToWorld(
  layout: MinimapLayout,
  clientX: number,
  clientY: number,
  clampToBounds = true,
): { x: number; z: number } {
  const u = (clientX - layout.x) / layout.size;
  const v = (clientY - layout.y) / layout.size;
  const cu = clampToBounds ? clamp(u, 0, 1) : u;
  const cv = clampToBounds ? clamp(v, 0, 1) : v;
  return { x: layout.minX + cu * layout.spanX, z: layout.minZ + cv * layout.spanZ };
}

/** Maps a world (x, z) coordinate to CSS pixel coordinates on the minimap. */
export function worldToMinimapPoint(layout: MinimapLayout, worldX: number, worldZ: number): [number, number] {
  return [
    layout.x + ((worldX - layout.minX) / layout.spanX) * layout.size,
    layout.y + ((worldZ - layout.minZ) / layout.spanZ) * layout.size,
  ];
}
