import type { GameEvent } from '@atlas/gameplay';

export class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private engineGain: GainNode | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  enabled = true;

  constructor() {
    try {
      this.enabled = localStorage.getItem('atlas-sound') !== 'off';
    } catch {
      /* storage is optional */
    }
  }

  unlock(): void {
    if (!this.context) {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const compressor = context.createDynamicsCompressor();
      const master = context.createGain();
      master.gain.value = this.enabled ? 0.65 : 0;
      master.connect(compressor);
      compressor.connect(context.destination);
      this.context = context;
      this.master = master;
      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;

      const engine = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      engine.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 150;
      gain.gain.value = 0;
      engine.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      engine.start();
      this.engineOscillator = engine;
      this.engineGain = gain;

      const rainSource = context.createBufferSource();
      const rainFilter = context.createBiquadFilter();
      const rainGain = context.createGain();
      rainSource.buffer = buffer;
      rainSource.loop = true;
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2400;
      rainGain.gain.value = 0;
      rainSource.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSource.start();
      this.rainGain = rainGain;
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(this.enabled ? 0.65 : 0, this.context.currentTime, 0.03);
    try {
      localStorage.setItem('atlas-sound', this.enabled ? 'on' : 'off');
    } catch {
      /* optional */
    }
    return this.enabled;
  }

  update(speed: number, destroyed: boolean, rain: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.engineGain?.gain.setTargetAtTime(
      destroyed ? 0 : 0.035 + Math.min(1, Math.abs(speed) / 12) * 0.07,
      now,
      0.1,
    );
    this.engineOscillator?.frequency.setTargetAtTime(38 + Math.min(1, Math.abs(speed) / 12) * 34, now, 0.1);
    this.rainGain?.gain.setTargetAtTime(rain * 0.07, now, 0.4);
  }

  silenceEngines(): void {
    if (this.context && this.engineGain)
      this.engineGain.gain.setTargetAtTime(0, this.context.currentTime, 0.08);
  }

  playEvents(events: GameEvent[], listener: [number, number]): void {
    if (!this.context || !this.enabled) return;
    for (const event of events) {
      if (event.type === 'round') {
        this.tone(0.08, 420, 400, 0.12, 0);
        continue;
      }
      if (event.type === 'ready') continue;
      const distance = Math.hypot(event.position[0] - listener[0], event.position[2] - listener[1]);
      const volume = 1 / (1 + distance / 55);
      const delay = Math.min(1, distance / 340);
      if (event.type === 'shot') {
        this.noise(0.7, 4200, 120, volume * 0.8, delay);
        this.tone(0.4, 125, 34, volume, delay);
      } else if (event.type === 'impact') {
        this.noise(0.8, 2400, 90, volume * 0.75, delay);
        this.tone(0.32, 90, 28, volume * 0.7, delay);
      } else if (event.type === 'explosion') {
        this.noise(1.8, 3000, 60, volume, delay);
        this.tone(0.8, 85, 24, volume, delay);
      } else if (event.type === 'collapse') {
        this.noise(3.0, 700, 70, volume * 0.85, delay);
        this.tone(1.4, 50, 22, volume * 0.45, delay);
      } else if (event.type === 'glass') {
        this.noise(0.3, 8000, 2500, volume * 0.35, delay);
      } else if (event.type === 'ricochet') {
        this.tone(0.4, 1700, 650, volume * 0.35, delay);
      }
    }
  }

  private noise(
    duration: number,
    startFrequency: number,
    endFrequency: number,
    volume: number,
    delay: number,
  ): void {
    if (!this.context || !this.noiseBuffer || !this.master) return;
    const start = this.context.currentTime + delay;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(startFrequency, start);
    filter.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(Math.max(0.001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start, Math.random());
    source.stop(start + duration);
  }

  private tone(
    duration: number,
    startFrequency: number,
    endFrequency: number,
    volume: number,
    delay: number,
  ): void {
    if (!this.context || !this.master) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    gain.gain.setValueAtTime(Math.max(0.001, volume), start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }
}
