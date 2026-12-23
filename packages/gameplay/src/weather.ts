import { clamp } from '@atlas/core';

export const WEATHER_NAMES = ['Clear', 'Rain', 'Snow'] as const;
export type WeatherKind = 0 | 1 | 2;

export class WeatherSystem {
  kind: WeatherKind = 0;
  night = 0;
  readonly values = { rain: 0, snow: 0, wet: 0, night: 0 };

  update(dt: number): void {
    const target =
      this.kind === 1
        ? { rain: 1, snow: 0, wet: 1 }
        : this.kind === 2
          ? { rain: 0, snow: 1, wet: 0.4 }
          : { rain: 0, snow: 0, wet: 0 };
    const durations: Record<string, number> = { rain: 3, snow: 3, wet: 8 };
    for (const key of ['rain', 'snow', 'wet'] as const) {
      const delta = clamp(target[key] - this.values[key], -dt / durations[key]!, dt / durations[key]!);
      this.values[key] += delta;
    }
    const nightDelta = clamp(this.night - this.values.night, -dt / 4, dt / 4);
    this.values.night += nightDelta;
  }

  cycleWeather(): void {
    this.kind = ((this.kind + 1) % 3) as WeatherKind;
  }

  toggleNight(): void {
    this.night = this.night > 0.5 ? 0 : 1;
  }

  get visibilityFactor(): number {
    return (this.kind === 1 ? 0.75 : this.kind === 2 ? 0.78 : 1) * (this.night > 0.5 ? 0.55 : 1);
  }
}
