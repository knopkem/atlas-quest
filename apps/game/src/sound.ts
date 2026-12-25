/** Small non-combat WebAudio chimes for educational feedback. Click-to-play unlocked and mutable. */
export type SoundCue = 'correct' | 'wrong' | 'reveal' | 'hint' | 'postcard' | 'click';

export class SoundEngine {
  private context: AudioContext | null = null;
  private enabledValue: boolean;

  constructor(enabled = true) {
    this.enabledValue = enabled;
  }

  get enabled(): boolean {
    return this.enabledValue;
  }

  setEnabled(value: boolean): void {
    this.enabledValue = value;
    if (value) this.unlock();
  }

  unlock(): void {
    if (!this.enabledValue) return;
    try {
      if (!this.context) {
        const AudioCtor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) this.context = new AudioCtor();
      }
      if (this.context?.state === 'suspended') void this.context.resume();
    } catch {
      // Sound is optional; never break gameplay if audio is unavailable.
    }
  }

  play(cue: SoundCue): void {
    if (!this.enabledValue) return;
    this.unlock();
    const ctx = this.context;
    if (!ctx || ctx.state !== 'running') return;
    const notes: Record<SoundCue, Array<[number, number, number]>> = {
      // [frequency Hz, start offset s, duration s]
      correct: [
        [523.25, 0, 0.14],
        [659.25, 0.11, 0.22],
      ],
      wrong: [
        [220, 0, 0.16],
        [196, 0.14, 0.2],
      ],
      reveal: [
        [329.63, 0, 0.2],
        [392.0, 0.12, 0.28],
      ],
      hint: [[587.33, 0, 0.12]],
      postcard: [
        [523.25, 0, 0.12],
        [659.25, 0.1, 0.12],
        [783.99, 0.2, 0.24],
      ],
      click: [[440, 0, 0.05]],
    };
    const now = ctx.currentTime;
    for (const [freq, offset, duration] of notes[cue]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.02);
    }
  }

  dispose(): void {
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
  }
}
