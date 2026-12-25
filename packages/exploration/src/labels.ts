export interface LandmarkLabelItem {
  id: string;
  name: string;
  localName: string;
  importance: number;
  anchor: [number, number, number];
}

/**
 * `x` is the horizontal anchor pixel coordinate (label box is centered on `x`),
 * `y` is the label bottom pixel coordinate (label sits just above the anchor point).
 */
export interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  priority: number;
  distance: number;
  width: number;
  height: number;
}

export interface ComputeLabelsOptions {
  viewportWidth: number;
  viewportHeight: number;
  cameraTarget: [number, number, number];
  localNames?: boolean;
  maxLabels?: number;
  margin?: number;
}

export function estimateLabelSize(text: string): { width: number; height: number } {
  return { width: Math.ceil(text.length * 7.4 + 18), height: 26 };
}

export function labelRect(label: ProjectedLabel): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  return {
    left: label.x - label.width * 0.5,
    top: label.y - label.height,
    right: label.x + label.width * 0.5,
    bottom: label.y,
  };
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function intersectsWithPadding(a: Rect, b: Rect, padding: number): boolean {
  return !(
    a.right <= b.left - padding ||
    a.left >= b.right + padding ||
    a.bottom <= b.top - padding ||
    a.top >= b.bottom + padding
  );
}

export function computeVisibleLabels(
  items: readonly LandmarkLabelItem[],
  project: (p: [number, number, number]) => [number, number],
  options: ComputeLabelsOptions,
): ProjectedLabel[] {
  const margin = options.margin ?? 20;
  const maxLabels = options.maxLabels ?? 40;
  const { viewportWidth, viewportHeight, cameraTarget } = options;
  const [tx, ty, tz] = cameraTarget;

  const candidates: ProjectedLabel[] = [];
  for (const item of items) {
    const [px, py] = project(item.anchor);
    if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
    if (px < -margin || px > viewportWidth + margin || py < -margin || py > viewportHeight + margin) {
      continue;
    }

    const text = options.localNames && item.localName ? item.localName : item.name;
    const { width, height } = estimateLabelSize(text);
    const distance = Math.hypot(item.anchor[0] - tx, item.anchor[1] - ty, item.anchor[2] - tz);
    const priority = item.importance / (1 + distance / 80);
    candidates.push({
      id: item.id,
      x: px,
      y: py,
      text,
      priority,
      distance,
      width,
      height,
    });
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const accepted: ProjectedLabel[] = [];
  const rects: Rect[] = [];
  for (const candidate of candidates) {
    if (accepted.length >= maxLabels) break;
    if (candidate.x < 0 || candidate.x > viewportWidth || candidate.y < 0 || candidate.y > viewportHeight) {
      continue;
    }
    const rect = labelRect(candidate);
    if (rects.some((other) => intersectsWithPadding(rect, other, 4))) continue;
    accepted.push(candidate);
    rects.push(rect);
  }

  return accepted;
}
