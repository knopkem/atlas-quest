import type { Vec3 } from '@atlas/core';
import { decodeLmr1, type Atp1Bundle, type CityContent, type LandmarkContent } from '@atlas/map-format';
import {
  computeMinimapLayout,
  computeVisibleLabels,
  isPointInMinimap,
  minimapPointToWorld,
  OrbitCameraController,
  pickLabelAtPoint,
  pickLandmarkAtRay,
  worldToMinimapPoint,
  type CameraBounds,
  type LandmarkLabelItem,
  type LandmarkPickTarget,
  type MinimapLayout,
  type ProjectedLabel,
} from '@atlas/exploration';
import { AtlasRenderer, type RenderFrame } from '@atlas/renderer';
import { CityWorld, landmarkWorldBounds, type LandmarkFootprint } from '@atlas/world';
import { buildMinimapCanvas } from './minimap';

export interface CityViewOptions {
  reducedMotion: boolean;
  labelsEnabled: boolean;
  localNamesEnabled: boolean;
  minimapEnabled: boolean;
  onLandmarkPicked: (landmarkId: string) => void;
}

export interface ContactViewMetrics {
  cornersInViewportFraction: number;
  unobstructedSampleFraction: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  drawCalls: number;
  glError: number;
}

/**
 * Owns one city's GPU renderer, static geometry, landmark meshes and orbit/explorer camera.
 * Dispose releases every WebGL resource and input listener deterministically before switching cities.
 */
export class CityView {
  readonly city: CityContent;
  readonly bundle: Atp1Bundle;
  readonly world: CityWorld;
  readonly renderer: AtlasRenderer;
  readonly landmarks: LandmarkContent[];
  readonly pickTargets: LandmarkPickTarget[] = [];
  private readonly overlay: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly options: CityViewOptions;
  private readonly minimapCanvas: HTMLCanvasElement;
  private camera: OrbitCameraController;
  private cameraMode: 'quiz' | 'explorer' | 'preview' = 'preview';
  private readonly keys = new Set<string>();
  private readonly pointers = new Map<number, { x: number; y: number; button: number }>();
  private lastPinchDistance: number | null = null;
  private minimapDragging = false;
  private minimapPointerId: number | null = null;
  private downPosition: { x: number; y: number; time: number } | null = null;
  private multiTouchUsed = false;
  private raf = 0;
  private lastFrame = performance.now();
  private elapsed = 0;
  private disposed = false;
  private currentLabels: ProjectedLabel[] = [];
  private selectedLandmarkId: string | null = null;
  private readonly labelItems: LandmarkLabelItem[];
  private readonly footprints: LandmarkFootprint[];
  private readonly landmarkSampleVertices = new Map<string, Vec3[]>();
  private lastMeasuredFps = 60;
  private lastErrorText = '';
  /** Per-rendered-frame hook (camera yaw in radians, dt seconds) for quiz reference-photo crossfade. */
  onFrame?: (cameraYaw: number, dt: number) => void;

  constructor(
    bundle: Atp1Bundle,
    city: CityContent,
    cityLandmarks: LandmarkContent[],
    canvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    options: CityViewOptions,
  ) {
    this.bundle = bundle;
    this.city = city;
    this.landmarks = cityLandmarks.filter((lm) => lm.status !== 'disabled' && lm.status !== 'candidate');
    this.options = options;
    this.overlay = overlay;
    const ctx = overlay.getContext('2d');
    if (!ctx) throw new Error('2D canvas context is required for labels and minimap');
    this.ctx = ctx;

    this.footprints = [];
    for (const lm of this.landmarks) {
      if (!lm.model) continue;
      this.footprints.push({
        position: [lm.position.x, lm.position.y, lm.position.z],
        yaw: lm.model.yaw ?? 0,
        localMin: lm.model.bounds.min,
        localMax: lm.model.bounds.max,
        clearanceRadius: lm.suppressionRadius ?? 0,
      });
    }
    const pack = bundle.loadMapPack();
    this.world = new CityWorld(pack, this.footprints);
    this.minimapCanvas = buildMinimapCanvas(this.world);
    this.renderer = new AtlasRenderer(this.world, canvas, () => {
      this.lastErrorText = 'WebGL context lost';
    });

    this.labelItems = [];
    for (const lm of this.landmarks) {
      let pickMin: Vec3;
      let pickMax: Vec3;
      if (lm.model) {
        const lmr = decodeLmr1(bundle.section(lm.model.section));
        const samples: Vec3[] = [];
        const stride = Math.max(1, Math.floor(lmr.vertices.length / 12 / 350));
        const cos = Math.cos(lm.model.yaw ?? 0);
        const sin = Math.sin(lm.model.yaw ?? 0);
        for (let v = 0; v < lmr.vertices.length / 12; v += stride) {
          const lx = lmr.vertices[v * 12]!;
          const ly = lmr.vertices[v * 12 + 1]!;
          const lz = lmr.vertices[v * 12 + 2]!;
          samples.push([
            lm.position.x + lx * cos + lz * sin,
            lm.position.y + ly,
            lm.position.z - lx * sin + lz * cos,
          ]);
        }
        this.landmarkSampleVertices.set(lm.id, samples);
        this.renderer.registerLandmarkMesh(
          lm.id,
          lmr,
          [lm.position.x, lm.position.y, lm.position.z],
          lm.model.yaw ?? 0,
        );
        const wb = landmarkWorldBounds(
          [lm.position.x, lm.position.y, lm.position.z],
          lm.model.yaw ?? 0,
          lm.model.bounds.min,
          lm.model.bounds.max,
        );
        pickMin = wb.min;
        pickMax = wb.max;
      } else {
        // Exploration-only landmarks without custom meshes still have a pickable volume around their anchor.
        pickMin = [lm.position.x - 16, lm.position.y, lm.position.z - 16];
        pickMax = [lm.position.x + 16, lm.position.y + 26, lm.position.z + 16];
      }
      this.pickTargets.push({ id: lm.id, min: pickMin, max: pickMax });
      this.labelItems.push({
        id: lm.id,
        name: lm.name,
        localName: lm.localName,
        importance: lm.importance,
        anchor: [lm.labelAnchor.x, lm.labelAnchor.y, lm.labelAnchor.z],
      });
    }

    const wb = city.worldBounds;
    const bounds: CameraBounds = {
      minX: wb.minX + 15,
      maxX: wb.maxX - 15,
      minZ: wb.minZ + 15,
      maxZ: wb.maxZ - 15,
      minY: 0,
      maxY: 200,
      minZoomIndex: 0,
      maxZoomIndex: 5,
    };
    this.camera = new OrbitCameraController('quiz', bounds, {
      reducedMotion: options.reducedMotion,
      pitch: (42 * Math.PI) / 180,
      orbitSeconds: 60,
    });
    this.cameraMode = 'preview';
    this.camera.setPreset(
      {
        target: [(wb.minX + wb.maxX) * 0.5, 12, (wb.minZ + wb.maxZ) * 0.5],
        yaw: 0.65,
        zoomIndex: 0,
      },
      { animate: false },
    );
    this.camera.setAutoOrbit(true);

    this.bindInputs();
  }

  setQuizPreset(preset: LandmarkContent['quizCamera'], opts: { autoOrbit?: boolean } = {}): void {
    if (!preset) return;
    this.renderer.debugViewMode = 'normal';
    this.renderer.debugLandmarkId = null;
    this.cameraMode = 'quiz';
    const wb = this.city.worldBounds;
    this.camera = new OrbitCameraController(
      'quiz',
      {
        minX: wb.minX + 15,
        maxX: wb.maxX - 15,
        minZ: wb.minZ + 15,
        maxZ: wb.maxZ - 15,
        minY: 0,
        maxY: 200,
        minZoomIndex: 0,
        maxZoomIndex: 5,
      },
      {
        reducedMotion: this.options.reducedMotion,
        orbitSeconds: preset.orbitSeconds,
        maxPanRadius: 75,
      },
    );
    this.camera.setPreset(preset, {
      animate: false,
      minZoomIndex: preset.minZoomIndex,
      maxZoomIndex: preset.maxZoomIndex,
    });
    this.camera.setAutoOrbit(opts.autoOrbit ?? true);
    this.camera.setUserInteracting(false);
  }

  setExplorerPreset(
    preset: { target: [number, number, number]; yaw: number; zoomIndex: number },
    animate = false,
  ): void {
    this.renderer.debugViewMode = 'normal';
    this.renderer.debugLandmarkId = null;
    if (this.cameraMode !== 'explorer') {
      const wb = this.city.worldBounds;
      this.cameraMode = 'explorer';
      this.camera = new OrbitCameraController(
        'explorer',
        {
          minX: wb.minX + 15,
          maxX: wb.maxX - 15,
          minZ: wb.minZ + 15,
          maxZ: wb.maxZ - 15,
          minY: 2,
          maxY: 160,
          minZoomIndex: -3,
          maxZoomIndex: 5,
        },
        { reducedMotion: this.options.reducedMotion, pitch: (40 * Math.PI) / 180 },
      );
    }
    if (animate) this.camera.focusPreset(preset);
    else
      this.camera.setPreset(preset, {
        animate: false,
        minZoomIndex: -3,
        maxZoomIndex: 5,
      });
  }

  setPreviewOverview(): void {
    this.cameraMode = 'preview';
    this.camera.setAutoOrbit(true);
    this.camera.setReducedMotion(this.options.reducedMotion);
  }

  setReducedMotion(value: boolean): void {
    this.options.reducedMotion = value;
    this.camera.setReducedMotion(value);
    this.camera.setAutoOrbit(!value && (this.cameraMode === 'quiz' || this.cameraMode === 'preview'));
  }

  setLabelsOptions(opts: { labels?: boolean; localNames?: boolean; minimap?: boolean }): void {
    if (opts.labels !== undefined) this.options.labelsEnabled = opts.labels;
    if (opts.localNames !== undefined) this.options.localNamesEnabled = opts.localNames;
    if (opts.minimap !== undefined) this.options.minimapEnabled = opts.minimap;
  }

  get labelsVisible(): boolean {
    return this.mode === 'explorer' && this.options.labelsEnabled;
  }

  get mode(): 'quiz' | 'explorer' | 'preview' {
    return this.cameraMode;
  }

  setSelectedLandmark(id: string | null): void {
    this.selectedLandmarkId = id;
  }

  resetExplorerView(): void {
    this.camera.resetView();
  }

  /** Jumps directly to a custom orthographic camera (used by model audit tooling). */
  renderCustomCamera(opts: {
    target: [number, number, number];
    yaw: number;
    pitchDeg: number;
    zoomIndex: number;
    viewMode?: 'normal' | 'terrain-and-landmarks' | 'single-landmark';
    landmarkId?: string;
  }): void {
    this.setReducedMotion(true);
    this.setExplorerPreset({ target: opts.target, yaw: opts.yaw, zoomIndex: 0 }, false);
    this.renderer.debugViewMode = opts.viewMode ?? 'normal';
    this.renderer.debugLandmarkId = opts.landmarkId ?? null;
    this.camera.setBounds({
      minX: -1_000_000,
      maxX: 1_000_000,
      minZ: -1_000_000,
      maxZ: 1_000_000,
      minY: -100,
      maxY: 1000,
      minZoomIndex: -5,
      maxZoomIndex: 8,
    });
    this.camera.setPreset(
      { target: opts.target, yaw: opts.yaw, zoomIndex: opts.zoomIndex },
      { animate: false, minZoomIndex: -5, maxZoomIndex: 8 },
    );
    const currentPitchDeg = (this.camera.getRenderState().cameraPitch * 180) / Math.PI;
    this.camera.orbitBy(0, ((opts.pitchDeg - currentPitchDeg) * Math.PI) / 180);
    this.renderer.prewarmMeshes(120);
    this.renderFrames(6, 0.05);
  }

  /** Counts generic buildings whose footprint overlaps a world-space rectangle (overlap diagnostics). */
  countBuildingsInRect(minX: number, maxX: number, minZ: number, maxZ: number): number {
    let count = 0;
    for (const b of this.world.buildings) {
      if (b.originX + b.boundingRadius < minX || b.originX - b.boundingRadius > maxX) continue;
      if (b.originZ + b.boundingRadius < minZ || b.originZ - b.boundingRadius > maxZ) continue;
      count++;
    }
    return count;
  }

  /** Replaces one registered landmark mesh from preview LMR bytes and updates its local bounds. */
  installPreviewLandmarkMesh(landmarkId: string, lmrBytes: Uint8Array): void {
    const mesh = decodeLmr1(lmrBytes);
    const lm = this.landmarks.find((l) => l.id === landmarkId);
    if (!lm || !lm.model) throw new Error(`No landmark model ${landmarkId} in city view`);
    const yaw = lm.model.yaw ?? 0;
    this.renderer.registerLandmarkMesh(landmarkId, mesh, [lm.position.x, lm.position.y, lm.position.z], yaw);
    lm.model.bounds = {
      min: [...mesh.bounds.min] as [number, number, number],
      max: [...mesh.bounds.max] as [number, number, number],
    };
  }

  /** Raw OSM building envelopes around a landmark expressed in the landmark's local model coordinates. */
  osmContextForLandmark(landmarkId: string): unknown {
    const lm = this.landmarks.find((l) => l.id === landmarkId);
    if (!lm) return null;
    const yaw = lm.model?.yaw ?? 0;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const pos = lm.position;
    const pack = this.bundle.loadMapPack();
    const nearby: Array<{
      localMinX: number;
      localMaxX: number;
      localMinZ: number;
      localMaxZ: number;
      height: number;
      style: number;
    }> = [];
    for (const r of pack.buildings) {
      const dx = r.originX - pos.x,
        dz = r.originZ - pos.z;
      if (Math.hypot(dx, dz) > 190) continue;
      // Corners of oriented building footprint in world space.
      const corners: Array<[number, number]> = [];
      for (const u of [-r.nx / 2, r.nx / 2])
        for (const v of [-r.nz / 2, r.nz / 2]) {
          const wx = r.originX + u * r.cos + v * r.sin;
          const wz = r.originZ - u * r.sin + v * r.cos;
          corners.push([wx - pos.x, wz - pos.z]);
        }
      // Model local transform: lx = dx*c - dz*s, lz = dx*s + dz*c.
      const lxs = corners.map(([x, z]) => x * c - z * s);
      const lzs = corners.map(([x, z]) => x * s + z * c);
      let height = 0;
      for (let i = 0; i < r.heights.length; i++) {
        if (r.heights[i]! > height) height = r.heights[i]!;
      }
      nearby.push({
        localMinX: Number(Math.min(...lxs).toFixed(1)),
        localMaxX: Number(Math.max(...lxs).toFixed(1)),
        localMinZ: Number(Math.min(...lzs).toFixed(1)),
        localMaxZ: Number(Math.max(...lzs).toFixed(1)),
        height: Number(height.toFixed(1)),
        style: r.style,
      });
    }
    nearby.sort(
      (a, b) =>
        Math.hypot(Number(a.localMinX + a.localMaxX), Number(a.localMinZ + a.localMaxZ)) -
        Math.hypot(Number(b.localMinX + b.localMaxX), Number(b.localMinZ + b.localMaxZ)),
    );
    const groundAt = (lx: number, lz: number): number =>
      Number(this.world.terrain.height(pos.x + lx * c + lz * s, pos.z - lx * s + lz * c).toFixed(2));
    return {
      id: lm.id,
      position: pos,
      yaw,
      modelBounds: lm.model?.bounds ?? null,
      terrainHeightsInLocalCorners: {
        minMin: groundAt(-20, -20),
        maxMin: groundAt(20, -20),
        minMax: groundAt(-20, 20),
        maxMax: groundAt(20, 20),
      },
      nearbyOsmLocalBoxes: nearby.slice(0, 30),
    };
  }

  /** Smoothly pans the camera target so a world point projects at the given CSS pixel position. */
  centerWorldPointAtScreen(point: Vec3, targetScreenX: number, targetScreenY: number): void {
    // Sync projection with the latest camera target and any UI-driven framing offset before measuring.
    this.stepAndRender(0);
    const st = this.camera.getRenderState();
    const mpp = this.renderer.getViewHeight() / Math.max(1, this.viewportSize().height);
    const [px, py] = this.renderer.project(point);
    const dx = targetScreenX - px;
    const dy = targetScreenY - py;
    const yaw = st.cameraYaw;
    const rx = Math.cos(yaw),
      rz = -Math.sin(yaw);
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    const a = -dx * mpp;
    const b = (dy * mpp) / Math.max(0.3, Math.sin(st.cameraPitch));
    const nx = st.cameraTarget[0] + a * rx + b * fx;
    const nz = st.cameraTarget[2] + a * rz + b * fz;
    this.camera.focusPreset({
      target: [nx, st.cameraTarget[1], nz],
      yaw: st.cameraYaw,
      zoomIndex: st.zoomIndex,
    });
  }

  private buildInputFrame(dt: number): {
    moveForward?: number;
    moveRight?: number;
    raise?: number;
    lower?: number;
    orbitYaw?: number;
    zoomDelta?: number;
  } {
    const k = (code: string): number => (this.keys.has(code) ? 1 : 0);
    if (this.cameraMode === 'explorer') {
      return {
        moveForward: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'),
        moveRight: k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'),
        raise: k('Space') + k('PageUp'),
        lower: k('ControlLeft') + k('ControlRight') + k('Control') + k('PageDown'),
        orbitYaw: (k('KeyQ') - k('KeyE')) * 1.2 * dt,
      };
    }
    if (this.cameraMode === 'quiz') {
      return {
        moveForward: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'),
        moveRight: k('KeyD') - k('KeyA'),
        orbitYaw: (k('ArrowLeft') + k('KeyQ') - k('ArrowRight') - k('KeyE')) * 1.25 * dt,
        zoomDelta: (k('Equal') + k('NumpadAdd') - k('Minus') - k('NumpadSubtract')) * 2.2 * dt,
      };
    }
    return {};
  }

  start(): void {
    this.lastFrame = performance.now();
    const loop = (now: number): void => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      if (dt > 0.0005) this.lastMeasuredFps = this.lastMeasuredFps * 0.95 + (1 / dt) * 0.05;
      this.stepAndRender(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stepAndRender(dt: number): void {
    if (this.disposed) return;
    this.elapsed += dt;
    const cam = this.camera.update(dt, this.buildInputFrame(dt));
    const focus = this.framingFocus();
    const frame: RenderFrame = {
      cameraTarget: cam.cameraTarget,
      cameraYaw: cam.cameraYaw,
      cameraPitch: (cam.cameraPitch * 180) / Math.PI,
      zoomIndex: cam.zoomIndex,
      focusScreenX: focus.x,
      focusScreenY: focus.y,
      time: this.elapsed,
      weather: { rain: 0, snow: 0, wet: 0, night: 0 },
    };
    this.renderer.render(frame);
    this.drawOverlay(cam.cameraTarget);
    this.onFrame?.(cam.cameraYaw, dt);
  }

  /** Synchronously renders a number of steps (used by automated tests and contact sheets). */
  renderFrames(count: number, dt = 0.05): void {
    for (let i = 0; i < count; i++) {
      this.renderer.prewarmMeshes(4);
      this.stepAndRender(dt);
    }
    this.renderer.gl.finish();
  }

  /** Places the camera target in the unobstructed area on small portrait and landscape viewports. */
  private framingFocus(): { x: number; y: number } {
    const width = this.renderer.canvas.clientWidth || window.innerWidth;
    const height = this.renderer.canvas.clientHeight || window.innerHeight;
    if (this.cameraMode === 'preview' || (width > 760 && height > 560)) return { x: 0.5, y: 0.5 };

    if (this.cameraMode === 'quiz') {
      const topBar = document.querySelector<HTMLElement>('.top-bar');
      const panel = document.querySelector<HTMLElement>('.quiz-panel');
      const top = Math.max(12, (topBar?.getBoundingClientRect().bottom ?? 56) + 10);
      const bottom = Math.min(height, (panel?.getBoundingClientRect().top ?? height) - 10);
      if (bottom - top >= 80) {
        return { x: 0.5, y: Math.min(0.85, Math.max(0.12, ((top + bottom) * 0.5) / height)) };
      }
    }

    if (this.cameraMode === 'explorer') {
      const card = document.getElementById('fact-card');
      if (card && !card.hidden) {
        const rect = card.getBoundingClientRect();
        const bottomSheet = rect.width > width * 0.65 && rect.top > height * 0.2;
        if (bottomSheet) {
          return { x: 0.5, y: Math.min(0.8, Math.max(0.12, (rect.top * 0.45) / height)) };
        }
      }
    }

    return { x: 0.5, y: 0.5 };
  }

  private viewportSize(): { width: number; height: number } {
    return {
      width: this.renderer.canvas.clientWidth || window.innerWidth,
      height: this.renderer.canvas.clientHeight || window.innerHeight,
    };
  }

  private minimapLayout(): MinimapLayout {
    const { width, height } = this.viewportSize();
    return computeMinimapLayout(width, height, this.city.worldBounds);
  }

  private minimapInteractable(): boolean {
    if (!this.options.minimapEnabled || this.cameraMode !== 'explorer') return false;
    const card = document.getElementById('fact-card');
    if (!card || card.hidden) return true;
    const cardRect = card.getBoundingClientRect();
    const layout = this.minimapLayout();
    return (
      cardRect.right < layout.x ||
      cardRect.left > layout.x + layout.size ||
      cardRect.bottom < layout.y ||
      cardRect.top > layout.y + layout.size
    );
  }

  private drawOverlay(cameraTarget: Vec3): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = this.viewportSize();
    const targetW = Math.round(width * ratio);
    const targetH = Math.round(height * ratio);
    if (this.overlay.width !== targetW || this.overlay.height !== targetH) {
      this.overlay.width = targetW;
      this.overlay.height = targetH;
    }
    const ctx = this.ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.currentLabels = [];

    if (this.cameraMode === 'explorer') {
      if (this.options.labelsEnabled) {
        const labels = computeVisibleLabels(this.labelItems, (p) => this.renderer.project(p), {
          viewportWidth: width,
          viewportHeight: height,
          cameraTarget,
          localNames: this.options.localNamesEnabled,
          maxLabels: 36,
          margin: 16,
        });
        this.currentLabels = labels;
        const byId = new Map(this.landmarks.map((l) => [l.id, l]));
        ctx.font = '600 13px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const label of labels) {
          const lm = byId.get(label.id);
          const isSelected = label.id === this.selectedLandmarkId;
          const left = label.x - label.width / 2;
          const top = label.y - label.height;
          ctx.fillStyle = isSelected ? 'rgba(35, 30, 16, 0.95)' : 'rgba(13, 12, 18, 0.88)';
          ctx.strokeStyle = isSelected ? '#ffd35a' : lm?.status === 'quiz-ready' ? '#dcd9cc' : '#7c7a7c';
          ctx.lineWidth = isSelected ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.roundRect(left, top, label.width, label.height, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f7f4ea';
          ctx.fillText(label.text, label.x + 5, top + label.height / 2 + 0.5, label.width - 18);
          // Non-colour-only status marker: filled diamond for quiz-ready, hollow dot for exploration-only.
          ctx.beginPath();
          if (lm?.status === 'quiz-ready') {
            ctx.moveTo(left + 10, top + label.height / 2 - 4);
            ctx.lineTo(left + 14, top + label.height / 2);
            ctx.lineTo(left + 10, top + label.height / 2 + 4);
            ctx.lineTo(left + 6, top + label.height / 2);
            ctx.closePath();
            ctx.fillStyle = '#ffd35a';
            ctx.fill();
          } else {
            ctx.arc(left + 10, top + label.height / 2, 3.5, 0, Math.PI * 2);
            ctx.strokeStyle = '#dcd9cc';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
          // Small pointer line from label to anchor point.
          ctx.strokeStyle = 'rgba(247, 244, 234, 0.65)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(label.x, label.y);
          ctx.lineTo(label.x, label.y + 7);
          ctx.stroke();
        }
      }

      if (this.minimapInteractable()) this.drawMinimap(ctx, width, height, cameraTarget);
    }
  }

  private drawMinimap(ctx: CanvasRenderingContext2D, width: number, height: number, target: Vec3): void {
    const layout = computeMinimapLayout(width, height, this.city.worldBounds);
    const { x: mx, y: my, size } = layout;
    ctx.fillStyle = 'rgba(13, 12, 18, 0.92)';
    ctx.fillRect(mx - 4, my - 4, size + 8, size + 8);
    ctx.strokeStyle = this.minimapDragging ? '#ffd35a' : '#dcd9cc';
    ctx.lineWidth = this.minimapDragging ? 2.5 : 1.5;
    ctx.strokeRect(mx - 4, my - 4, size + 8, size + 8);
    ctx.drawImage(this.minimapCanvas, mx, my, size, size);

    // Visible ground footprint quad so player sees which area the camera covers.
    const corners: Array<[number, number]> = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    const footprint: Array<[number, number]> = [];
    for (const [sx, sy] of corners) {
      const ray = this.renderer.rayFromScreen(sx, sy);
      if (Math.abs(ray.direction[1]) < 1e-4) continue;
      const t = (target[1] - ray.origin[1]) / ray.direction[1];
      if (t <= 0 || t > 20_000) continue;
      footprint.push(
        worldToMinimapPoint(
          layout,
          ray.origin[0] + ray.direction[0] * t,
          ray.origin[2] + ray.direction[2] * t,
        ),
      );
    }
    if (footprint.length === 4) {
      ctx.beginPath();
      ctx.moveTo(footprint[0]![0], footprint[0]![1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(footprint[i]![0], footprint[i]![1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(247, 244, 234, 0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(247, 244, 234, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    for (const lm of this.landmarks) {
      const [px, py] = worldToMinimapPoint(layout, lm.position.x, lm.position.z);
      ctx.beginPath();
      ctx.arc(px, py, lm.id === this.selectedLandmarkId ? 4.5 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = lm.status === 'quiz-ready' ? '#ffd35a' : '#a4bccb';
      ctx.fill();
      ctx.strokeStyle = '#0d0c12';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const [cx, cy] = worldToMinimapPoint(layout, target[0], target[2]);
    ctx.strokeStyle = '#0d0c12';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy);
    ctx.lineTo(cx + 7, cy);
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
    ctx.strokeStyle = '#f7f4ea';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy);
    ctx.lineTo(cx + 7, cy);
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();

    // North indicator (world -z is north, mapped to top of minimap).
    ctx.fillStyle = '#0d0c12';
    ctx.fillRect(mx + 3, my + 3, 19, 18);
    ctx.fillStyle = '#f7f4ea';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', mx + 12.5, my + 12.5);

    // Discoverability caption above the minimap.
    ctx.font = '600 11px system-ui, -apple-system, Segoe UI, sans-serif';
    const hint =
      window.matchMedia?.('(pointer: coarse)').matches === true
        ? 'Tap or drag to move'
        : 'Click or drag to move';
    const hintW = ctx.measureText(hint).width + 12;
    ctx.fillStyle = 'rgba(13, 12, 18, 0.88)';
    ctx.fillRect(mx + size - hintW, my - 22, hintW, 19);
    ctx.fillStyle = '#f7f4ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, mx + size - hintW / 2, my - 12.5);
  }

  private jumpToMinimapPoint(clientX: number, clientY: number, layout: MinimapLayout): void {
    const pt = minimapPointToWorld(layout, clientX, clientY, true);
    const st = this.camera.getRenderState();
    this.camera.focusPreset({
      target: [pt.x, st.cameraTarget[1], pt.z],
      yaw: st.cameraYaw,
      zoomIndex: st.zoomIndex,
    });
  }

  private isInteractiveCanvasTarget(target: EventTarget | null): boolean {
    return target === this.renderer.canvas;
  }

  private bindInputs(): void {
    const canvas = this.renderer.canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointerdown', this.onMinimapPointerDown, true);
    window.addEventListener('pointermove', this.onMinimapPointerMove);
    window.addEventListener('pointerup', this.onMinimapPointerUp, true);
    window.addEventListener('pointercancel', this.onMinimapPointerUp, true);
  }

  private onMinimapPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (this.cameraMode !== 'explorer' || !this.options.minimapEnabled) return;
    if (!this.minimapInteractable()) return;
    const layout = this.minimapLayout();
    if (!isPointInMinimap(layout, event.clientX, event.clientY)) return;
    event.preventDefault();
    event.stopPropagation();
    this.minimapDragging = true;
    this.minimapPointerId = event.pointerId;
    this.pointers.clear();
    this.downPosition = null;
    this.renderer.canvas.style.cursor = 'grabbing';
    this.camera.setUserInteracting(true);
    this.jumpToMinimapPoint(event.clientX, event.clientY, layout);
  };

  private onMinimapPointerMove = (event: PointerEvent): void => {
    if (this.minimapDragging && event.pointerId === this.minimapPointerId) {
      event.preventDefault();
      if (!this.minimapInteractable()) return;
      const layout = this.minimapLayout();
      this.jumpToMinimapPoint(event.clientX, event.clientY, layout);
      return;
    }
    if (!this.minimapDragging && event.target === this.renderer.canvas) {
      if (this.cameraMode === 'explorer' && this.options.minimapEnabled) {
        const layout = this.minimapLayout();
        const over = this.minimapInteractable() && isPointInMinimap(layout, event.clientX, event.clientY);
        this.renderer.canvas.style.cursor = over ? 'grab' : '';
      } else if (this.renderer.canvas.style.cursor) {
        this.renderer.canvas.style.cursor = '';
      }
    }
  };

  private onMinimapPointerUp = (event: PointerEvent): void => {
    if (!this.minimapDragging) return;
    if (event.pointerId !== this.minimapPointerId && event.type !== 'pointercancel') return;
    this.minimapDragging = false;
    this.minimapPointerId = null;
    this.renderer.canvas.style.cursor = '';
    this.camera.setUserInteracting(false);
    event.stopPropagation();
  };

  private onContextMenu = (event: Event): void => event.preventDefault();

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName;
    const isControl = tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (isControl && (event.code === 'Space' || event.code.startsWith('Arrow'))) return;
    if (this.cameraMode === 'quiz' || this.cameraMode === 'explorer') {
      if (
        /^(KeyW|KeyA|KeyS|KeyD|KeyQ|KeyE|Space|Arrow|Equal|Minus|NumpadAdd|NumpadSubtract|PageUp|PageDown|Control)/.test(
          event.code,
        )
      ) {
        if (event.code !== 'Space' || !isControl) event.preventDefault();
        this.keys.add(event.code);
        if (event.key === 'Control') this.keys.add('Control');
      }
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (event.key === 'Control') this.keys.delete('Control');
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.pointers.clear();
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.isInteractiveCanvasTarget(event.target)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, button: event.button });
    try {
      this.renderer.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional in synthetic test environments.
    }
    this.camera.setUserInteracting(true);
    if (this.pointers.size === 1) {
      this.downPosition = { x: event.clientX, y: event.clientY, time: performance.now() };
      this.multiTouchUsed = false;
    } else if (this.pointers.size >= 2) {
      this.multiTouchUsed = true;
      this.lastPinchDistance = this.pinchDistance();
    }
  };

  private pinchDistance(): number | null {
    const pts = [...this.pointers.values()];
    if (pts.length < 2) return null;
    return Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
  }

  private onPointerMove = (event: PointerEvent): void => {
    const prev = this.pointers.get(event.pointerId);
    if (!prev) return;
    const dx = event.clientX - prev.x;
    const dy = event.clientY - prev.y;
    prev.x = event.clientX;
    prev.y = event.clientY;

    const viewportHeight = this.viewportSize().height;
    if (this.pointers.size >= 2) {
      const dist = this.pinchDistance();
      if (this.lastPinchDistance !== null && dist !== null)
        this.camera.zoomBy((dist - this.lastPinchDistance) * 0.012);
      this.lastPinchDistance = dist;
      this.camera.panByScreen(dx * 0.5, dy * 0.5, viewportHeight, this.renderer.getViewHeight());
      return;
    }

    const isPan = prev.button === 2 || prev.button === 1 || event.shiftKey;
    if (isPan) {
      this.camera.panByScreen(dx, dy, viewportHeight, this.renderer.getViewHeight());
    } else if (this.cameraMode === 'explorer') {
      // Natural turntable direction: dragging content right turns the landmark's visible face rightward.
      this.camera.orbitBy(-dx * 0.006, dy * 0.003);
    } else {
      this.camera.orbitBy(-dx * 0.006, 0);
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size === 0) this.camera.setUserInteracting(false);
    if (this.pointers.size < 2) this.lastPinchDistance = null;

    const moved = this.downPosition
      ? Math.hypot(event.clientX - this.downPosition.x, event.clientY - this.downPosition.y)
      : Infinity;
    const elapsed = this.downPosition ? performance.now() - this.downPosition.time : Infinity;
    const isClick =
      this.cameraMode === 'explorer' &&
      event.button === 0 &&
      !this.multiTouchUsed &&
      moved < 8 &&
      elapsed < 700 &&
      this.isInteractiveCanvasTarget(event.target);
    this.downPosition = null;
    if (!isClick) return;

    const rect = this.renderer.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const labelHit = this.options.labelsEnabled ? pickLabelAtPoint(this.currentLabels, x, y, 44) : null;
    if (labelHit) {
      this.options.onLandmarkPicked(labelHit);
      return;
    }
    const ray = this.renderer.rayFromScreen(x, y);
    const landmarkHit = pickLandmarkAtRay(ray, this.pickTargets);
    if (landmarkHit) this.options.onLandmarkPicked(landmarkHit);
  };

  private onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.camera.zoomBy(event.deltaY < 0 ? 0.35 : -0.35);
  };

  /** Offline camera framing and line-of-sight occlusion check for contact-sheet validation. */
  measureLandmarkView(landmark: LandmarkContent): ContactViewMetrics {
    const lm = landmark;
    const min = lm.model
      ? landmarkWorldBounds(
          [lm.position.x, lm.position.y, lm.position.z],
          lm.model.yaw ?? 0,
          lm.model.bounds.min,
          lm.model.bounds.max,
        )
      : {
          min: [lm.position.x - 10, lm.position.y, lm.position.z - 10] as Vec3,
          max: [lm.position.x + 10, lm.position.y + 25, lm.position.z + 10] as Vec3,
        };
    const corners: Vec3[] = [];
    for (const x of [min.min[0], min.max[0]])
      for (const y of [min.min[1], min.max[1]])
        for (const z of [min.min[2], min.max[2]]) corners.push([x, y, z]);
    const projected = corners.map((c) => this.renderer.project(c));
    const xs = projected.map((p) => p[0]);
    const ys = projected.map((p) => p[1]);
    const w = this.renderer.canvas.clientWidth || window.innerWidth;
    const h = this.renderer.canvas.clientHeight || window.innerHeight;
    const insideCount = projected.filter((p) => p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h).length;

    // Eye position consistent with renderer's orthographic camera placement (CAMERA_DISTANCE = 2000 m).
    const st = this.camera.getRenderState();
    const eye: Vec3 = [
      st.cameraTarget[0] + Math.sin(st.cameraYaw) * Math.cos(st.cameraPitch) * 2000,
      st.cameraTarget[1] + Math.sin(st.cameraPitch) * 2000,
      st.cameraTarget[2] + Math.cos(st.cameraYaw) * Math.cos(st.cameraPitch) * 2000,
    ];
    let sampleCount = 0;
    let clearCount = 0;
    // Sample points along the landmark's central core and upper silhouette.
    const cx = (min.min[0] + min.max[0]) * 0.5;
    const cz = (min.min[2] + min.max[2]) * 0.5;
    const heightSpan = min.max[1] - min.min[1];
    const samples: Vec3[] = [
      [cx, min.min[1] + heightSpan * 0.95, cz],
      [cx, min.min[1] + heightSpan * 0.65, cz],
      [min.min[0] + (min.max[0] - min.min[0]) * 0.2, min.min[1] + heightSpan * 0.6, cz],
      [min.max[0] - (min.max[0] - min.min[0]) * 0.2, min.min[1] + heightSpan * 0.6, cz],
      [cx, min.min[1] + heightSpan * 0.8, min.min[2] + (min.max[2] - min.min[2]) * 0.25],
      [cx, min.min[1] + heightSpan * 0.8, min.max[2] - (min.max[2] - min.min[2]) * 0.25],
    ];
    for (const s of samples) {
      sampleCount++;
      if (this.world.lineOfSight(eye, s, 1.2)) clearCount++;
    }
    return {
      cornersInViewportFraction: insideCount / corners.length,
      unobstructedSampleFraction: sampleCount ? clearCount / sampleCount : 1,
      minX: Math.round(Math.min(...xs)),
      maxX: Math.round(Math.max(...xs)),
      minY: Math.round(Math.min(...ys)),
      maxY: Math.round(Math.max(...ys)),
      drawCalls: this.renderer.stats.drawCalls,
      glError: this.renderer.gl.getError(),
    };
  }

  /** Evaluates a candidate quiz yaw for a landmark by projecting and line-of-sight testing its mesh vertices. */
  evaluateQuizYaw(landmark: LandmarkContent, yaw: number, zoomIndex?: number) {
    const q = landmark.quizCamera;
    if (!q) throw new Error(`Landmark ${landmark.id} has no quiz camera`);
    this.setReducedMotion(true);
    this.setQuizPreset(
      {
        ...q,
        yaw,
        ...(zoomIndex !== undefined ? { zoomIndex } : {}),
      },
      { autoOrbit: false },
    );
    this.setLabelsOptions({ labels: false });
    this.renderer.prewarmMeshes(30);
    this.stepAndRender(0.01);
    this.renderer.gl.finish();

    const st = this.camera.getRenderState();
    const eye: Vec3 = [
      st.cameraTarget[0] + Math.sin(st.cameraYaw) * Math.cos(st.cameraPitch) * 2000,
      st.cameraTarget[1] + Math.sin(st.cameraPitch) * 2000,
      st.cameraTarget[2] + Math.cos(st.cameraYaw) * Math.cos(st.cameraPitch) * 2000,
    ];
    const w = this.renderer.canvas.clientWidth || window.innerWidth;
    const h = this.renderer.canvas.clientHeight || window.innerHeight;
    const samples = this.landmarkSampleVertices.get(landmark.id) ?? [];
    let inFrame = 0;
    let visibleInFrame = 0;
    for (const p of samples) {
      const [px, py] = this.renderer.project(p);
      if (px >= 24 && px <= w - 24 && py >= 18 && py <= h - 18) {
        inFrame++;
        if (this.world.lineOfSight(eye, p, 2.6)) visibleInFrame++;
      }
    }
    const total = Math.max(1, samples.length);
    return {
      yaw,
      zoomIndex: st.zoomIndex,
      inFrameFraction: inFrame / total,
      visibleInFrameFraction: visibleInFrame / total,
      visibleFractionOfTotal: visibleInFrame / total,
      drawCalls: this.renderer.stats.drawCalls,
      glError: this.renderer.gl.getError(),
    };
  }

  get snapshotInfo() {
    return {
      cityId: this.city.id,
      mode: this.mode,
      labelsVisible: this.labelsVisible,
      visibleLabels: this.currentLabels.map((l) => l.id),
      visibleLabelTexts: this.currentLabels.map((l) => l.text),
      cameraYaw: this.camera.getRenderState().cameraYaw,
      drawCalls: this.renderer.stats.drawCalls,
      gpuMeshCount: this.renderer.gpuMeshCount,
      registeredLandmarks: this.renderer.registeredLandmarkCount,
      fps: Math.round(this.lastMeasuredFps),
      cameraTarget: this.camera.getRenderState().cameraTarget,
      zoomIndex: this.camera.getRenderState().zoomIndex,
      error: this.lastErrorText,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    const canvas = this.renderer.canvas;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointerdown', this.onMinimapPointerDown, true);
    window.removeEventListener('pointermove', this.onMinimapPointerMove);
    window.removeEventListener('pointerup', this.onMinimapPointerUp, true);
    window.removeEventListener('pointercancel', this.onMinimapPointerUp, true);
    this.renderer.canvas.style.cursor = '';
    this.renderer.clearLandmarkMeshes();
    this.renderer.dispose();
    this.keys.clear();
    this.pointers.clear();
  }
}
