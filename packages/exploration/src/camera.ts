import { clamp, lerp, wrapAngle } from '@atlas/core';
import type { Vec3 } from '@atlas/core';

export type CameraMode = 'quiz' | 'explorer';

export interface CameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number | undefined;
  maxY?: number | undefined;
  minZoomIndex: number;
  maxZoomIndex: number;
}

export interface CameraPreset {
  target: [number, number, number];
  yaw: number;
  zoomIndex: number;
}

export interface CameraRenderState {
  cameraTarget: [number, number, number];
  cameraYaw: number;
  cameraPitch: number;
  zoomIndex: number;
}

export interface CameraInputFrame {
  moveForward?: number; // -1..1 WASD/arrows
  moveRight?: number; // -1..1 WASD/arrows
  raise?: number; // Space altitude
  lower?: number; // Ctrl altitude
  orbitYaw?: number; // radians delta this frame (mouse/touch drag)
  orbitPitch?: number; // radians delta this frame (mouse/touch drag)
  panRight?: number; // metres in ground plane
  panForward?: number; // metres in ground plane
  zoomDelta?: number; // +/- zoom steps this frame
}

export interface OrbitCameraOptions {
  reducedMotion?: boolean;
  pitch?: number;
  maxPanRadius?: number;
  minHeight?: number;
  maxHeight?: number;
  orbitSeconds?: number;
}

const DEG = Math.PI / 180;
const DEFAULT_PITCH = 42 * DEG;
const MIN_PITCH = 20 * DEG;
const MAX_PITCH = 72 * DEG;
const QUIZ_MIN_PITCH = 34 * DEG;
const QUIZ_MAX_PITCH = 52 * DEG;
const DEFAULT_ORBIT_SECONDS = 18;
const DEFAULT_QUIZ_PAN_RADIUS = 90;
const DAMPING_RATE = 10;

/**
 * Pure, framework-free orbit camera controller.
 *
 * Coordinate convention (matches `@atlas/renderer`):
 * eye offset from focus = [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)].
 * The camera looks from that offset toward the focus, so the horizontal ground
 * look direction ("forward") is [-sin(yaw), 0, -cos(yaw)] and the camera right
 * vector on the ground (forward x up) is [cos(yaw), 0, -sin(yaw)].
 * At yaw = 0 the eye sits at +z looking toward -z, so forward is -z and right is +x.
 */
export class OrbitCameraController {
  private readonly cameraMode: CameraMode;
  private boundsValue: CameraBounds;
  private reducedMotionValue: boolean;
  private readonly minHeight: number | undefined;
  private readonly maxHeight: number | undefined;
  private readonly orbitSeconds: number;
  private readonly quizPanRadiusLimit: number;

  private autoOrbitEnabled: boolean;
  private userInteracting = false;

  private minZoomIndexValue: number;
  private maxZoomIndexValue: number;

  private readonly currentTarget: Vec3;
  private readonly desiredTarget: Vec3;
  private currentYaw: number;
  private desiredYaw: number;
  private currentPitch: number;
  private desiredPitch: number;
  private currentZoomIndex: number;
  private desiredZoomIndex: number;

  private readonly quizCenterValue: Vec3;
  private initialPreset: CameraPreset;

  constructor(mode: CameraMode, bounds: CameraBounds, options?: OrbitCameraOptions) {
    this.cameraMode = mode;
    this.boundsValue = { ...bounds };
    this.reducedMotionValue = options?.reducedMotion ?? false;
    this.minHeight = options?.minHeight;
    this.maxHeight = options?.maxHeight;
    this.orbitSeconds = Math.max(1, options?.orbitSeconds ?? DEFAULT_ORBIT_SECONDS);
    this.quizPanRadiusLimit = options?.maxPanRadius ?? (mode === 'quiz' ? DEFAULT_QUIZ_PAN_RADIUS : Infinity);
    this.autoOrbitEnabled = true;

    this.minZoomIndexValue = bounds.minZoomIndex;
    this.maxZoomIndexValue = bounds.maxZoomIndex;

    this.quizCenterValue = [
      (bounds.minX + bounds.maxX) * 0.5,
      clamp(bounds.minY ?? 0, bounds.minY ?? 0, bounds.maxY ?? 200),
      (bounds.minZ + bounds.maxZ) * 0.5,
    ];
    const startTarget = this.clampTargetVector([
      (bounds.minX + bounds.maxX) * 0.5,
      clamp(this.minHeight ?? bounds.minY ?? 0, bounds.minY ?? 0, bounds.maxY ?? 200),
      (bounds.minZ + bounds.maxZ) * 0.5,
    ]);
    const startYaw = Math.PI * 0.25;
    const startPitch = this.clampPitch(options?.pitch ?? DEFAULT_PITCH);
    const startZoom = clamp(
      (bounds.minZoomIndex + bounds.maxZoomIndex) * 0.5,
      this.minZoomIndexValue,
      this.maxZoomIndexValue,
    );

    this.currentTarget = [...startTarget];
    this.desiredTarget = [...startTarget];
    this.currentYaw = startYaw;
    this.desiredYaw = startYaw;
    this.currentPitch = startPitch;
    this.desiredPitch = startPitch;
    this.currentZoomIndex = startZoom;
    this.desiredZoomIndex = startZoom;
    this.quizCenterValue[0] = startTarget[0];
    this.quizCenterValue[1] = startTarget[1];
    this.quizCenterValue[2] = startTarget[2];
    this.initialPreset = { target: [...startTarget], yaw: startYaw, zoomIndex: startZoom };
  }

  get mode(): CameraMode {
    return this.cameraMode;
  }

  get bounds(): CameraBounds {
    return { ...this.boundsValue };
  }

  get reducedMotion(): boolean {
    return this.reducedMotionValue;
  }

  get target(): Vec3 {
    return [...this.currentTarget];
  }

  getTarget(): Vec3 {
    return [...this.currentTarget];
  }

  get yaw(): number {
    return this.currentYaw;
  }

  get pitch(): number {
    return this.currentPitch;
  }

  get zoomIndex(): number {
    return this.currentZoomIndex;
  }

  get minZoomIndex(): number {
    return this.minZoomIndexValue;
  }

  get maxZoomIndex(): number {
    return this.maxZoomIndexValue;
  }

  get quizCenter(): Vec3 {
    return [...this.quizCenterValue];
  }

  get maxPanRadius(): number {
    return this.cameraMode === 'quiz' ? this.quizPanRadiusLimit : Infinity;
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotionValue = value;
    if (value) {
      this.snapToDesired();
    }
  }

  setUserInteracting(active: boolean): void {
    this.userInteracting = active;
  }

  setAutoOrbit(enabled: boolean): void {
    this.autoOrbitEnabled = enabled;
  }

  setBounds(bounds: CameraBounds): void {
    this.boundsValue = { ...bounds };
    this.minZoomIndexValue = bounds.minZoomIndex;
    this.maxZoomIndexValue = bounds.maxZoomIndex;
    this.desiredZoomIndex = clamp(this.desiredZoomIndex, this.minZoomIndexValue, this.maxZoomIndexValue);
    this.currentZoomIndex = clamp(this.currentZoomIndex, this.minZoomIndexValue, this.maxZoomIndexValue);
    this.constrainDesiredTarget();
    this.constrainCurrentTarget();
  }

  setPreset(
    preset: CameraPreset,
    options?: { animate?: boolean; minZoomIndex?: number; maxZoomIndex?: number },
  ): void {
    this.minZoomIndexValue = options?.minZoomIndex ?? this.boundsValue.minZoomIndex;
    this.maxZoomIndexValue = options?.maxZoomIndex ?? this.boundsValue.maxZoomIndex;
    if (this.maxZoomIndexValue < this.minZoomIndexValue) {
      this.maxZoomIndexValue = this.minZoomIndexValue;
    }

    this.initialPreset = { target: [...preset.target], yaw: preset.yaw, zoomIndex: preset.zoomIndex };
    if (this.cameraMode === 'quiz') {
      this.quizCenterValue[0] = preset.target[0];
      this.quizCenterValue[1] = preset.target[1];
      this.quizCenterValue[2] = preset.target[2];
    }

    this.applyPresetTargets(preset);

    if (options?.animate === false || this.reducedMotionValue) {
      this.snapToDesired();
    }
  }

  focusPreset(preset: CameraPreset): void {
    if (this.cameraMode === 'quiz') {
      this.quizCenterValue[0] = preset.target[0];
      this.quizCenterValue[1] = preset.target[1];
      this.quizCenterValue[2] = preset.target[2];
    }
    this.applyPresetTargets(preset);
    if (this.reducedMotionValue) {
      this.snapToDesired();
    }
  }

  orbitBy(dYaw: number, dPitch = 0): void {
    this.desiredYaw += dYaw;
    this.desiredPitch = this.clampPitch(this.desiredPitch + dPitch);
  }

  panByScreen(
    dxPixels: number,
    dyPixels: number,
    viewportHeightPixels: number,
    viewHeightMetres: number,
  ): void {
    const metresPerPixel = viewHeightMetres / Math.max(1, viewportHeightPixels);
    const { right, forward } = this.groundBasis();
    // "Grab map": dragging content right (+dx) moves the camera target left (-right);
    // dragging content down (+dy) pulls the map down, moving the target forward on ground.
    const mx = (-right[0] * dxPixels + forward[0] * dyPixels) * metresPerPixel;
    const mz = (-right[1] * dxPixels + forward[1] * dyPixels) * metresPerPixel;
    this.desiredTarget[0] += mx;
    this.desiredTarget[2] += mz;
    this.constrainDesiredTarget();
    if (this.reducedMotionValue) this.snapToDesired();
  }

  zoomBy(delta: number): void {
    this.desiredZoomIndex = clamp(
      this.desiredZoomIndex + delta,
      this.minZoomIndexValue,
      this.maxZoomIndexValue,
    );
  }

  nudgeAltitude(dy: number): void {
    const [minY, maxY] = this.altitudeLimits();
    this.desiredTarget[1] = clamp(this.desiredTarget[1] + dy, minY, maxY);
    this.constrainDesiredTarget();
  }

  resetView(): void {
    if (this.cameraMode === 'quiz') {
      this.quizCenterValue[0] = this.initialPreset.target[0];
      this.quizCenterValue[1] = this.initialPreset.target[1];
      this.quizCenterValue[2] = this.initialPreset.target[2];
    }
    this.applyPresetTargets(this.initialPreset);
    if (this.reducedMotionValue) {
      this.snapToDesired();
    }
  }

  update(dt: number, input?: CameraInputFrame): CameraRenderState {
    const step = clamp(dt, 0, 0.1);

    if (input) {
      if (input.orbitYaw) this.desiredYaw += input.orbitYaw;
      if (input.orbitPitch) {
        this.desiredPitch = this.clampPitch(this.desiredPitch + input.orbitPitch);
      }
      if (input.zoomDelta) this.zoomBy(input.zoomDelta);

      const { right, forward } = this.groundBasis();
      let dx = 0;
      let dz = 0;

      if (input.panRight) {
        dx += right[0] * input.panRight;
        dz += right[1] * input.panRight;
      }
      if (input.panForward) {
        dx += forward[0] * input.panForward;
        dz += forward[1] * input.panForward;
      }

      const moveRight = input.moveRight ?? 0;
      const moveForward = input.moveForward ?? 0;
      if (moveRight !== 0 || moveForward !== 0) {
        const speed = (45 * 12) / Math.max(4, this.desiredZoomIndex);
        dx += (right[0] * moveRight + forward[0] * moveForward) * speed * step;
        dz += (right[1] * moveRight + forward[1] * moveForward) * speed * step;
      }

      this.desiredTarget[0] += dx;
      this.desiredTarget[2] += dz;

      if (this.cameraMode === 'explorer') {
        const raise = (input.raise ?? 0) - (input.lower ?? 0);
        if (raise !== 0) {
          const climbSpeed = (30 * 12) / Math.max(4, this.desiredZoomIndex);
          const [minY, maxY] = this.altitudeLimits();
          this.desiredTarget[1] = clamp(this.desiredTarget[1] + raise * climbSpeed * step, minY, maxY);
        }
      }
    }

    if (
      this.cameraMode === 'quiz' &&
      this.autoOrbitEnabled &&
      !this.reducedMotionValue &&
      !this.userInteracting
    ) {
      this.desiredYaw += ((2 * Math.PI) / this.orbitSeconds) * step;
    }

    this.constrainDesiredTarget();

    const factor = this.reducedMotionValue ? 1 : 1 - Math.exp(-step * DAMPING_RATE);
    this.currentTarget[0] = lerp(this.currentTarget[0], this.desiredTarget[0], factor);
    this.currentTarget[1] = lerp(this.currentTarget[1], this.desiredTarget[1], factor);
    this.currentTarget[2] = lerp(this.currentTarget[2], this.desiredTarget[2], factor);
    this.currentYaw = wrapAngle(this.currentYaw + wrapAngle(this.desiredYaw - this.currentYaw) * factor);
    this.currentPitch = lerp(this.currentPitch, this.desiredPitch, factor);
    this.currentZoomIndex = lerp(this.currentZoomIndex, this.desiredZoomIndex, factor);
    this.constrainCurrentTarget();

    return this.getRenderState();
  }

  getRenderState(): CameraRenderState {
    return {
      cameraTarget: [...this.currentTarget],
      cameraYaw: this.currentYaw,
      cameraPitch: this.currentPitch,
      zoomIndex: this.currentZoomIndex,
    };
  }

  private applyPresetTargets(preset: CameraPreset): void {
    this.desiredTarget[0] = preset.target[0];
    this.desiredTarget[1] = preset.target[1];
    this.desiredTarget[2] = preset.target[2];
    this.desiredYaw = preset.yaw;
    this.desiredPitch = this.clampPitch(this.desiredPitch);
    this.desiredZoomIndex = clamp(preset.zoomIndex, this.minZoomIndexValue, this.maxZoomIndexValue);
    this.constrainDesiredTarget();
  }

  private snapToDesired(): void {
    this.constrainDesiredTarget();
    this.currentTarget[0] = this.desiredTarget[0];
    this.currentTarget[1] = this.desiredTarget[1];
    this.currentTarget[2] = this.desiredTarget[2];
    this.currentYaw = this.desiredYaw;
    this.currentPitch = this.desiredPitch;
    this.currentZoomIndex = this.desiredZoomIndex;
    this.constrainCurrentTarget();
  }

  private groundBasis(): { right: [number, number]; forward: [number, number] } {
    const s = Math.sin(this.currentYaw);
    const c = Math.cos(this.currentYaw);
    return { right: [c, -s], forward: [-s, -c] };
  }

  private clampPitch(pitch: number): number {
    if (this.cameraMode === 'quiz') {
      return clamp(pitch, QUIZ_MIN_PITCH, QUIZ_MAX_PITCH);
    }
    return clamp(pitch, MIN_PITCH, MAX_PITCH);
  }

  private altitudeLimits(): [number, number] {
    const minY = Math.max(this.minHeight ?? 0, this.boundsValue.minY ?? 0);
    const maxY = Math.min(this.maxHeight ?? 120, this.boundsValue.maxY ?? 120);
    return [minY, Math.max(minY, maxY)];
  }

  private clampTargetVector(v: Vec3): Vec3 {
    const b = this.boundsValue;
    const minY = b.minY ?? 0;
    const maxY = Math.max(minY, b.maxY ?? 200);
    let x = clamp(v[0], b.minX, b.maxX);
    let z = clamp(v[2], b.minZ, b.maxZ);
    const y = clamp(v[1], minY, maxY);

    if (this.cameraMode === 'quiz' && Number.isFinite(this.quizPanRadiusLimit)) {
      const dx = x - this.quizCenterValue[0];
      const dz = z - this.quizCenterValue[2];
      const dist = Math.hypot(dx, dz);
      if (dist > this.quizPanRadiusLimit && dist > 1e-9) {
        const scale = this.quizPanRadiusLimit / dist;
        x = this.quizCenterValue[0] + dx * scale;
        z = this.quizCenterValue[2] + dz * scale;
        x = clamp(x, b.minX, b.maxX);
        z = clamp(z, b.minZ, b.maxZ);
      }
    }
    return [x, y, z];
  }

  private constrainDesiredTarget(): void {
    const clamped = this.clampTargetVector(this.desiredTarget);
    this.desiredTarget[0] = clamped[0];
    this.desiredTarget[1] = clamped[1];
    this.desiredTarget[2] = clamped[2];
  }

  private constrainCurrentTarget(): void {
    const clamped = this.clampTargetVector(this.currentTarget);
    this.currentTarget[0] = clamped[0];
    this.currentTarget[1] = clamped[1];
    this.currentTarget[2] = clamped[2];
  }
}
