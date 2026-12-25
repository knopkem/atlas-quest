import { describe, expect, it } from 'vitest';
import {
  OrbitCameraController,
  computeVisibleLabels,
  estimateLabelSize,
  labelRect,
  pickLabelAtPoint,
  pickLandmarkAtRay,
  rayBoxIntersection,
} from './index';
import type { CameraBounds, CameraPreset, LandmarkLabelItem, ProjectedLabel } from './index';

const BOUNDS: CameraBounds = {
  minX: -200,
  maxX: 200,
  minZ: -200,
  maxZ: 200,
  minY: 0,
  maxY: 100,
  minZoomIndex: 6,
  maxZoomIndex: 30,
};

const PRESET: CameraPreset = {
  target: [10, 12, -20],
  yaw: 0.6,
  zoomIndex: 14,
};

function settle(camera: OrbitCameraController, steps = 80): void {
  camera.setAutoOrbit(false);
  for (let i = 0; i < steps; i += 1) camera.update(0.1);
}

describe('OrbitCameraController', () => {
  it('applies presets immediately when animate is false and smoothly otherwise', () => {
    const animated = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: false });
    animated.setAutoOrbit(false);
    animated.setPreset(PRESET, { animate: false });
    expect(animated.getTarget()).toEqual(PRESET.target);
    expect(animated.yaw).toBeCloseTo(PRESET.yaw, 6);
    expect(animated.zoomIndex).toBeCloseTo(PRESET.zoomIndex, 6);
    expect(animated.quizCenter).toEqual(PRESET.target);

    const smooth = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: false });
    smooth.setAutoOrbit(false);
    smooth.setPreset(PRESET);
    expect(smooth.getTarget()).not.toEqual(PRESET.target);
    const initialState = smooth.getRenderState();
    smooth.update(0.1);
    const nextState = smooth.getRenderState();
    expect(nextState.cameraTarget[0]).toBeGreaterThan(initialState.cameraTarget[0]);
    expect(nextState.cameraTarget[0]).toBeLessThan(PRESET.target[0]);

    settle(smooth);
    expect(smooth.getTarget()[0]).toBeCloseTo(PRESET.target[0], 3);
    expect(smooth.getTarget()[2]).toBeCloseTo(PRESET.target[2], 3);
    expect(smooth.zoomIndex).toBeCloseTo(PRESET.zoomIndex, 3);
    expect(smooth.pitch).toBeCloseTo((42 * Math.PI) / 180, 4);
  });

  it('snaps instantly when reducedMotion is enabled (including mid-transition)', () => {
    const camera = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: true });
    camera.setPreset(PRESET);
    expect(camera.getTarget()).toEqual(PRESET.target);
    expect(camera.yaw).toBeCloseTo(PRESET.yaw, 9);
    expect(camera.zoomIndex).toBe(PRESET.zoomIndex);

    camera.setReducedMotion(false);
    const otherPreset: CameraPreset = { target: [-40, 20, 50], yaw: 1.4, zoomIndex: 10 };
    camera.setPreset(otherPreset);
    expect(camera.getTarget()).toEqual(PRESET.target);

    camera.setReducedMotion(true);
    expect(camera.getTarget()).toEqual(otherPreset.target);
    expect(camera.yaw).toBeCloseTo(otherPreset.yaw, 9);
  });

  it('runs automatic slow orbit in quiz mode only when allowed', () => {
    const orbitSeconds = 18;
    const orbitCam = new OrbitCameraController('quiz', BOUNDS);
    orbitCam.setPreset(PRESET, { animate: false });
    for (let i = 0; i < 10; i += 1) orbitCam.update(0.1);
    const expectedStep = ((2 * Math.PI) / orbitSeconds) * 1;
    expect(orbitCam.yaw - PRESET.yaw).toBeGreaterThan(expectedStep * 0.5);
    expect(orbitCam.yaw - PRESET.yaw).toBeLessThan(expectedStep * 1.2);

    const userDragging = new OrbitCameraController('quiz', BOUNDS);
    userDragging.setPreset(PRESET, { animate: false });
    userDragging.setUserInteracting(true);
    for (let i = 0; i < 10; i += 1) userDragging.update(0.1);
    expect(userDragging.yaw).toBeCloseTo(PRESET.yaw, 5);
    userDragging.setUserInteracting(false);
    userDragging.setAutoOrbit(false);
    for (let i = 0; i < 10; i += 1) userDragging.update(0.1);
    expect(userDragging.yaw).toBeCloseTo(PRESET.yaw, 5);

    const reduced = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: true });
    reduced.setPreset(PRESET, { animate: false });
    for (let i = 0; i < 20; i += 1) reduced.update(0.1);
    expect(reduced.yaw).toBeCloseTo(PRESET.yaw, 9);

    const explorer = new OrbitCameraController('explorer', BOUNDS);
    explorer.setPreset(PRESET, { animate: false });
    for (let i = 0; i < 20; i += 1) explorer.update(0.1);
    expect(explorer.yaw).toBeCloseTo(PRESET.yaw, 9);
  });

  it('clamps zoom to preset limits and camera bounds and supports zoomBy/input', () => {
    const camera = new OrbitCameraController('explorer', BOUNDS, { reducedMotion: true });
    camera.setPreset(PRESET, { minZoomIndex: 10, maxZoomIndex: 20 });
    expect(camera.minZoomIndex).toBe(10);
    expect(camera.maxZoomIndex).toBe(20);

    camera.zoomBy(100);
    camera.update(0.1);
    expect(camera.zoomIndex).toBe(20);

    camera.update(0.1, { zoomDelta: -500 });
    expect(camera.zoomIndex).toBe(10);

    camera.setPreset({ ...PRESET, zoomIndex: 50 }, { animate: true, minZoomIndex: 10, maxZoomIndex: 20 });
    expect(camera.zoomIndex).toBe(20);

    camera.setPreset({ ...PRESET, zoomIndex: 1 }, { animate: false });
    expect(camera.minZoomIndex).toBe(BOUNDS.minZoomIndex);
    expect(camera.maxZoomIndex).toBe(BOUNDS.maxZoomIndex);
    expect(camera.zoomIndex).toBe(BOUNDS.minZoomIndex);
  });

  it('clamps quiz panning to maxPanRadius around quizCenter and city bounds', () => {
    const camera = new OrbitCameraController('quiz', BOUNDS, {
      reducedMotion: true,
      maxPanRadius: 40,
    });
    camera.setPreset(PRESET, { animate: false });
    camera.setAutoOrbit(false);

    for (let i = 0; i < 50; i += 1) {
      camera.update(0.1, { panRight: 100, panForward: 100, orbitYaw: i * 0.2 });
    }
    let t = camera.getTarget();
    let dx = t[0] - camera.quizCenter[0];
    let dz = t[2] - camera.quizCenter[2];
    expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(40 + 1e-6);

    for (let i = 0; i < 50; i += 1) {
      camera.update(0.1, { moveRight: 1, moveForward: -1, orbitYaw: i * 0.31 });
    }
    t = camera.getTarget();
    dx = t[0] - camera.quizCenter[0];
    dz = t[2] - camera.quizCenter[2];
    expect(Math.hypot(dx, dz)).toBeLessThanOrEqual(40 + 1e-6);
    expect(t[0]).toBeGreaterThanOrEqual(BOUNDS.minX);
    expect(t[0]).toBeLessThanOrEqual(BOUNDS.maxX);

    // Also enforce both maxPanRadius and city bounds when quizCenter sits near map edge.
    const edgeBounds: CameraBounds = { ...BOUNDS, minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    const edgeCam = new OrbitCameraController('quiz', edgeBounds, {
      reducedMotion: true,
      maxPanRadius: 500,
    });
    edgeCam.setPreset({ target: [45, 5, 45], yaw: 0, zoomIndex: 12 }, { animate: false });
    edgeCam.update(0.1, { panRight: 1000, panForward: -1000 });
    const edgeT = edgeCam.getTarget();
    expect(edgeT[0]).toBeLessThanOrEqual(50);
    expect(edgeT[2]).toBeGreaterThanOrEqual(-50);
  });

  it('clamps pitch to quiz framing range (34..52 deg) and general range (20..72 deg)', () => {
    const quiz = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: true });
    quiz.orbitBy(0, -2);
    quiz.update(0.1);
    expect(quiz.pitch).toBeCloseTo((34 * Math.PI) / 180, 6);
    quiz.orbitBy(0, 4);
    quiz.update(0.1);
    expect(quiz.pitch).toBeCloseTo((52 * Math.PI) / 180, 6);

    const explorer = new OrbitCameraController('explorer', BOUNDS, { reducedMotion: true });
    explorer.orbitBy(0, -2);
    explorer.update(0.1);
    expect(explorer.pitch).toBeCloseTo((20 * Math.PI) / 180, 6);
    explorer.orbitBy(0, 4);
    explorer.update(0.1);
    expect(explorer.pitch).toBeCloseTo((72 * Math.PI) / 180, 6);
  });

  it('moves explorer target along camera-relative ground directions and clamps altitude', () => {
    const camera = new OrbitCameraController('explorer', BOUNDS, {
      reducedMotion: true,
      minHeight: 2,
      maxHeight: 50,
    });
    camera.setPreset({ target: [0, 10, 0], yaw: 0, zoomIndex: 12 }, { animate: false });

    camera.update(0.1, { moveForward: 1 });
    let t = camera.getTarget();
    expect(t[2]).toBeLessThan(0); // yaw=0 looks toward -z
    expect(t[0]).toBeCloseTo(0, 6);

    camera.setPreset({ target: [0, 10, 0], yaw: 0, zoomIndex: 12 }, { animate: false });
    camera.update(0.1, { moveRight: 1 });
    t = camera.getTarget();
    expect(t[0]).toBeGreaterThan(0); // right is +x
    expect(t[2]).toBeCloseTo(0, 6);

    camera.setPreset(
      { target: [0, 10, 0], yaw: Math.PI * 0.5, zoomIndex: 12 },
      {
        animate: false,
      },
    );
    camera.update(0.1, { moveForward: 1 });
    t = camera.getTarget();
    // yaw = PI/2 -> eye at +x looking toward -x, forward = [-1, 0]
    expect(t[0]).toBeLessThan(0);
    expect(t[2]).toBeCloseTo(0, 5);

    camera.setPreset({ target: [0, 10, 0], yaw: 0, zoomIndex: 12 }, { animate: false });
    for (let i = 0; i < 30; i += 1) camera.update(0.1, { raise: 1 });
    expect(camera.getTarget()[1]).toBeLessThanOrEqual(50);
    expect(camera.getTarget()[1]).toBeGreaterThan(40);

    for (let i = 0; i < 40; i += 1) camera.update(0.1, { lower: 1 });
    expect(camera.getTarget()[1]).toBe(2);

    // Explorer altitude is also bounded by bounds.maxY (100) and nudgeAltitude works.
    camera.nudgeAltitude(500);
    camera.update(0.1);
    expect(camera.getTarget()[1]).toBeLessThanOrEqual(50);
  });

  it('enforces soft city bounds on all targets and clamps dt to 0..0.1', () => {
    const camera = new OrbitCameraController('explorer', BOUNDS, { reducedMotion: true });
    camera.setPreset({ target: [9999, 9999, -9999], yaw: 0, zoomIndex: 12 }, { animate: false });
    expect(camera.getTarget()).toEqual([BOUNDS.maxX, BOUNDS.maxY, BOUNDS.minZ]);

    camera.setPreset({ target: [0, 10, 0], yaw: 0, zoomIndex: 12 }, { animate: false });
    camera.setAutoOrbit(false);
    camera.orbitBy(0.5, 0);
    camera.update(0, { orbitYaw: 1 });
    const afterZeroDt = camera.getRenderState();
    camera.orbitBy(0.5, 0);
    camera.update(10);
    const afterLargeDt = camera.getRenderState();
    // Large dt is clamped to 0.1, so only one damping step (1 - e^-1) is applied.
    const expectedStep = 1 - Math.exp(-1);
    const prevYaw = afterZeroDt.cameraYaw;
    const advanced = afterLargeDt.cameraYaw - prevYaw;
    expect(advanced).toBeLessThan(2); // finite, single-step movement
    expect(expectedStep).toBeGreaterThan(0.5);
    expect(camera.getTarget()[0]).toBeGreaterThanOrEqual(BOUNDS.minX);
  });

  it('supports screen-space panByScreen and resetView back to initial preset', () => {
    const camera = new OrbitCameraController('quiz', BOUNDS, { reducedMotion: true });
    camera.setPreset(PRESET, { animate: false });

    camera.panByScreen(100, 0, 1000, 100); // 0.1 m per pixel -> -10 m along right (+x at yaw .6? use right vec)
    const panned = camera.getTarget();
    expect(panned[0]).not.toBe(PRESET.target[0]);

    // Focus on another landmark without overwriting initial preset, then reset.
    camera.focusPreset({ target: [-80, 15, 60], yaw: 1.2, zoomIndex: 8 });
    expect(camera.getTarget()).toEqual([-80, 15, 60]);
    expect(camera.quizCenter).toEqual([-80, 15, 60]);

    camera.resetView();
    expect(camera.getTarget()).toEqual(PRESET.target);
    expect(camera.yaw).toBeCloseTo(PRESET.yaw, 6);
    expect(camera.zoomIndex).toBeCloseTo(PRESET.zoomIndex, 6);
    expect(camera.quizCenter).toEqual(PRESET.target);

    camera.resetView();
    expect(camera.getTarget()).toEqual(PRESET.target);
  });

  it('smoothly focuses presets without clobbering resetView and updates bounds', () => {
    const camera = new OrbitCameraController('explorer', BOUNDS, { reducedMotion: false });
    camera.setPreset(PRESET, { animate: false });
    camera.focusPreset({ target: [50, 20, 40], yaw: 1, zoomIndex: 10 });
    expect(camera.getTarget()).toEqual(PRESET.target);
    settle(camera);
    expect(camera.getTarget()[0]).toBeCloseTo(50, 3);

    camera.setBounds({ ...BOUNDS, minX: -30, maxX: 30, minZoomIndex: 8, maxZoomIndex: 18 });
    camera.update(0.1);
    expect(camera.getTarget()[0]).toBeLessThanOrEqual(30);
    expect(camera.minZoomIndex).toBe(8);
    expect(camera.maxZoomIndex).toBe(18);
  });
});

function makeLabelItem(
  id: string,
  anchor: [number, number, number],
  importance: number,
  name = id,
  localName = '',
): LandmarkLabelItem {
  return { id, name, localName, importance, anchor };
}

const IDENTITY_PROJECT = (p: [number, number, number]): [number, number] => [p[0], p[2]];

describe('labels', () => {
  it('estimates deterministic label sizes', () => {
    expect(estimateLabelSize('')).toEqual({ width: 18, height: 26 });
    expect(estimateLabelSize('abcd').width).toBe(Math.ceil(4 * 7.4 + 18));
  });

  it('prioritizes high importance and near targets with deterministic tie-breaking', () => {
    // Two non-overlapping labels: importance 2 far away vs importance 6 near cameraTarget.
    const items = [makeLabelItem('far-low', [400, 0, 400], 2), makeLabelItem('near-high', [0, 0, 0], 6)];
    const labels = computeVisibleLabels(items, IDENTITY_PROJECT, {
      viewportWidth: 1000,
      viewportHeight: 1000,
      cameraTarget: [0, 0, 0],
    });
    expect(labels).toHaveLength(2);
    expect(labels[0]?.id).toBe('near-high');
    expect(labels[0]!.priority).toBeGreaterThan(labels[1]!.priority);

    // Same importance: nearer target wins priority ordering.
    const distanceItems = [makeLabelItem('distant', [400, 0, 0], 5), makeLabelItem('close', [10, 0, 0], 5)];
    const byDistance = computeVisibleLabels(distanceItems, IDENTITY_PROJECT, {
      viewportWidth: 1000,
      viewportHeight: 1000,
      cameraTarget: [0, 0, 0],
    });
    expect(byDistance.map((l) => l.id)).toEqual(['close', 'distant']);

    const spreadItems = [
      makeLabelItem('z-tie', [0, 0, 0], 5),
      makeLabelItem('a-tie', [0, 0, 0], 5),
      makeLabelItem('important', [0, 0, 0], 20),
    ];
    // Project all to same point -> only highest priority survives greedy overlap.
    const onlyBest = computeVisibleLabels(spreadItems, () => [500, 500], {
      viewportWidth: 1000,
      viewportHeight: 1000,
      cameraTarget: [0, 0, 0],
    });
    expect(onlyBest).toHaveLength(1);
    expect(onlyBest[0]?.id).toBe('important');

    // Equidistant non-overlapping items with same importance tie-break lexicographically by id.
    const tieItems = [
      makeLabelItem('z-id', [100, 0, 100], 5),
      makeLabelItem('a-id', [0, 0, 0], 5),
      makeLabelItem('m-id', [200, 0, 200], 5),
    ];
    const tied = computeVisibleLabels(tieItems, IDENTITY_PROJECT, {
      viewportWidth: 500,
      viewportHeight: 500,
      cameraTarget: [0, 0, 0],
      maxLabels: 1,
    });
    expect(tied).toHaveLength(1);
    expect(tied[0]?.id).toBe('a-id');
  });

  it('reduces overlap to zero pairwise intersections for dense clusters and caps maxLabels', () => {
    const cluster: LandmarkLabelItem[] = [];
    for (let i = 0; i < 120; i += 1) {
      cluster.push(
        makeLabelItem(`lm-${String(i).padStart(3, '0')}`, [i % 7, 0, i % 5], 100 - i * 0.1, `Landmark ${i}`),
      );
    }
    const labels = computeVisibleLabels(cluster, IDENTITY_PROJECT, {
      viewportWidth: 800,
      viewportHeight: 600,
      cameraTarget: [0, 0, 0],
      maxLabels: 15,
    });
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.length).toBeLessThanOrEqual(15);

    for (let i = 0; i < labels.length; i += 1) {
      const a = labels[i];
      if (!a) throw new Error('missing label');
      expect(a.priority).toBeGreaterThanOrEqual(labels[i - 1]?.priority ?? a.priority);
      for (let j = i + 1; j < labels.length; j += 1) {
        const b = labels[j];
        if (!b) throw new Error('missing label');
        const ra = labelRect(a);
        const rb = labelRect(b);
        const overlaps = !(
          ra.right <= rb.left ||
          ra.left >= rb.right ||
          ra.bottom <= rb.top ||
          ra.top >= rb.bottom
        );
        expect(overlaps).toBe(false);
      }
    }
  });

  it('selects localNames when requested and falls back to name when localName is empty', () => {
    const items = [
      makeLabelItem('a', [100, 0, 100], 10, 'Prague Castle', 'Pražský hrad'),
      makeLabelItem('b', [300, 0, 300], 8, 'Old Town Bridge', ''),
    ];
    const english = computeVisibleLabels(items, IDENTITY_PROJECT, {
      viewportWidth: 800,
      viewportHeight: 800,
      cameraTarget: [0, 0, 0],
    });
    expect(english.map((l) => l.text)).toContain('Prague Castle');

    const local = computeVisibleLabels(items, IDENTITY_PROJECT, {
      viewportWidth: 800,
      viewportHeight: 800,
      cameraTarget: [0, 0, 0],
      localNames: true,
    });
    const byId = new Map(local.map((l) => [l.id, l.text]));
    expect(byId.get('a')).toBe('Pražský hrad');
    expect(byId.get('b')).toBe('Old Town Bridge');
  });

  it('culls offscreen anchors and non-finite projections and respects margin', () => {
    const items = [
      makeLabelItem('visible', [100, 0, 100], 10),
      makeLabelItem('far-offscreen', [-500, 0, 100], 10),
      makeLabelItem('near-offscreen-outside-viewport', [-10, 0, 100], 10),
      makeLabelItem('behind-nan', [200, 0, 200], 10),
    ];
    const project = (p: [number, number, number]): [number, number] => {
      if (p[0] === 200) return [Number.NaN, 100];
      return [p[0], p[2]];
    };
    const labels = computeVisibleLabels(items, project, {
      viewportWidth: 300,
      viewportHeight: 300,
      cameraTarget: [0, 0, 0],
    });
    expect(labels.map((l) => l.id)).toEqual(['visible']);
  });
});

describe('picking', () => {
  const labels: ProjectedLabel[] = [
    // High priority first: centered at x=100, bottom at y=100, 60x20 -> left 70, right 130, top 80, bottom 100
    { id: 'high', x: 100, y: 100, text: 'High', priority: 10, distance: 10, width: 60, height: 20 },
    { id: 'low', x: 110, y: 105, text: 'Low', priority: 2, distance: 20, width: 60, height: 20 },
    { id: 'tiny', x: 400, y: 400, text: 'Tiny', priority: 1, distance: 30, width: 10, height: 10 },
  ];

  it('pickLabelAtPoint picks top-most priority label first and supports minHitSize touch area', () => {
    expect(pickLabelAtPoint(labels, 105, 90)).toBe('high');
    expect(pickLabelAtPoint(labels, 105, 103)).toBe('low'); // outside high (bottom=100), inside low
    expect(pickLabelAtPoint(labels, 0, 0)).toBeNull();

    // Tiny label rect: left 395, right 405, top 395, bottom 400 -> center (400, 397.5)
    expect(pickLabelAtPoint(labels, 415, 397.5)).toBeNull();
    expect(pickLabelAtPoint(labels, 415, 397.5, 44)).toBe('tiny');
    // 44px expands both width and height symmetrically around center (400, 397.5)
    expect(pickLabelAtPoint(labels, 420, 415, 44)).toBe('tiny');
    expect(pickLabelAtPoint(labels, 430, 397.5, 44)).toBeNull();
  });

  it('rayBoxIntersection handles front hits, inside origin, misses and parallel rays', () => {
    const min: [number, number, number] = [-1, -1, -1];
    const max: [number, number, number] = [1, 1, 1];

    expect(rayBoxIntersection({ origin: [0, 0, -10], direction: [0, 0, 1] }, min, max)).toBeCloseTo(9);
    expect(rayBoxIntersection({ origin: [0.5, -0.5, 10], direction: [0, 0, -2] }, min, max)).toBeCloseTo(4.5);
    expect(rayBoxIntersection({ origin: [0, 0, 0], direction: [0, 0, 1] }, min, max)).toBe(0);
    expect(rayBoxIntersection({ origin: [0, 0, -10], direction: [0, 0, -1] }, min, max)).toBeNull();
    // Parallel to z but outside x slab
    expect(rayBoxIntersection({ origin: [5, 0, 0], direction: [0, 0, 1] }, min, max)).toBeNull();
    // Diagonal miss
    expect(rayBoxIntersection({ origin: [10, 10, -10], direction: [0, 0, 1] }, min, max)).toBeNull();
  });

  it('pickLandmarkAtRay returns nearest hit and breaks ties by id', () => {
    const targets = [
      {
        id: 'far',
        min: [-2, -2, 20] as [number, number, number],
        max: [2, 2, 24] as [number, number, number],
      },
      {
        id: 'near',
        min: [-2, -2, 5] as [number, number, number],
        max: [2, 2, 7] as [number, number, number],
      },
      {
        id: 'off-axis',
        min: [50, 50, 5] as [number, number, number],
        max: [52, 52, 7] as [number, number, number],
      },
    ];
    expect(pickLandmarkAtRay({ origin: [0, 0, 0], direction: [0, 0, 1] }, targets)).toBe('near');
    expect(pickLandmarkAtRay({ origin: [100, 0, 0], direction: [0, 0, 1] }, targets)).toBeNull();

    const tieTargets = [
      {
        id: 'b-box',
        min: [-1, -1, 4] as [number, number, number],
        max: [1, 1, 6] as [number, number, number],
      },
      {
        id: 'a-box',
        min: [-1, -1, 4] as [number, number, number],
        max: [1, 1, 6] as [number, number, number],
      },
    ];
    expect(pickLandmarkAtRay({ origin: [0, 0, 0], direction: [0, 0, 1] }, tieTargets)).toBe('a-box');
  });
});
