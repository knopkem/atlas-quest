export type PhotoBlendPhase = 'idle' | 'fade-in' | 'resolve' | 'fade-out';

export interface PhotoBlendTiming {
  /** Diorama-only delay before the first photo blends in after round start. */
  initialIdleSeconds: number;
  /** Diorama-only interval between photo blends. */
  idleSeconds: number;
  /** Crossfade duration from 3D diorama to reference photograph. */
  fadeInSeconds: number;
  /** Hold duration at full photo clarity. */
  resolveSeconds: number;
  /** Crossfade duration back to the 3D diorama. */
  fadeOutSeconds: number;
  /** Accumulated user rotation in idle after which a photo blend starts early. */
  rotationTriggerRadians: number;
}

export const DEFAULT_PHOTO_BLEND_TIMING: PhotoBlendTiming = {
  initialIdleSeconds: 2.5,
  idleSeconds: 4.0,
  fadeInSeconds: 1.0,
  resolveSeconds: 3.0,
  fadeOutSeconds: 1.0,
  rotationTriggerRadians: 1.1,
};

export interface PhotoBlendState {
  phase: PhotoBlendPhase;
  /** Opacity 0..1 of the reference photo overlay. */
  opacity: number;
  /** Phase progress 0..1; for `resolve`, 1 means start of hold and 0 means about to fade out. */
  progress: number;
  /** Remaining seconds in current phase. */
  remainingSeconds: number;
}

function smoothstep(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Deterministic timer state machine for blending reference photos over the rotating 3D quiz view.
 * Advances through idle -> fade-in -> resolve (3 s hold) -> fade-out, starting early when the player
 * rotates the view by a meaningful amount during idle. Pure logic with no DOM or timer dependencies.
 */
export class PhotoBlendCycle {
  private readonly timing: PhotoBlendTiming;
  private reducedMotion: boolean;
  private phase: PhotoBlendPhase = 'idle';
  private phaseElapsed = 0;
  private idleTarget: number;
  private accumulatedYaw = 0;

  constructor(timing?: Partial<PhotoBlendTiming>, reducedMotion = false) {
    this.timing = { ...DEFAULT_PHOTO_BLEND_TIMING, ...timing };
    this.reducedMotion = reducedMotion;
    this.idleTarget = this.timing.initialIdleSeconds;
  }

  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
  }

  reset(): void {
    this.phase = 'idle';
    this.phaseElapsed = 0;
    this.accumulatedYaw = 0;
    this.idleTarget = this.timing.initialIdleSeconds;
  }

  /** Skips straight into the fade-in phase (manual "show photo" action). */
  showNow(): void {
    this.phase = 'fade-in';
    this.phaseElapsed = 0;
    this.accumulatedYaw = 0;
  }

  private durationOf(phase: PhotoBlendPhase): number {
    if (phase === 'idle') return this.idleTarget;
    if (this.reducedMotion && (phase === 'fade-in' || phase === 'fade-out')) return 0;
    if (phase === 'fade-in') return this.timing.fadeInSeconds;
    if (phase === 'resolve') return this.timing.resolveSeconds;
    return this.timing.fadeOutSeconds;
  }

  private advancePhase(): void {
    if (this.phase === 'idle') {
      this.phase = 'fade-in';
    } else if (this.phase === 'fade-in') {
      this.phase = 'resolve';
    } else if (this.phase === 'resolve') {
      this.phase = 'fade-out';
    } else {
      this.phase = 'idle';
      this.idleTarget = this.timing.idleSeconds;
    }
    this.phaseElapsed = 0;
    this.accumulatedYaw = 0;
  }

  step(dtSeconds: number, yawDeltaRadians = 0): PhotoBlendState {
    const total = Math.max(0, Number.isFinite(dtSeconds) ? dtSeconds : 0);
    const cappedTotal = Math.min(total, 3600);
    let remaining = cappedTotal;
    while (remaining > 1e-9) {
      const chunk = Math.min(remaining, 0.05);
      remaining -= chunk;
      const yawChunk = total > 0 ? yawDeltaRadians * (chunk / cappedTotal) : 0;
      if (this.phase === 'idle') {
        this.accumulatedYaw += yawChunk;
        if (this.phaseElapsed >= 1.0 && Math.abs(this.accumulatedYaw) >= this.timing.rotationTriggerRadians) {
          this.advancePhase();
        }
      }
      this.phaseElapsed += chunk;
      let guard = 0;
      while (guard++ < 8 && this.phaseElapsed >= this.durationOf(this.phase) - 1e-9) {
        this.advancePhase();
      }
    }
    return this.getSnapshot();
  }

  getSnapshot(): PhotoBlendState {
    const dur = this.durationOf(this.phase);
    const t = dur > 0 ? Math.max(0, Math.min(1, this.phaseElapsed / dur)) : 1;
    let opacity = 0;
    let progress = t;
    if (this.phase === 'fade-in') opacity = this.reducedMotion ? 1 : smoothstep(t);
    else if (this.phase === 'resolve') {
      opacity = 1;
      progress = 1 - t;
    } else if (this.phase === 'fade-out') opacity = this.reducedMotion ? 0 : 1 - smoothstep(t);
    return { phase: this.phase, opacity, progress, remainingSeconds: Math.max(0, dur - this.phaseElapsed) };
  }
}
