import { hash32 } from '@atlas/core';

/** Points awarded for a round based on total attempts (including the correct submission) and hints used. */
export function computePoints(attempts: number, hintsUsed: number): number {
  if (attempts <= 1) {
    return hintsUsed === 0 ? 100 : 60;
  }
  if (attempts === 2) {
    return 40;
  }
  return 0;
}

/** Parse a numeric seed string or number (unsigned 32-bit), or hash an arbitrary string seed. */
export function parseTourSeed(input: string | number): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input >>> 0 : 0;
  }
  const trimmed = input.trim();
  if (trimmed !== '') {
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric >>> 0;
    }
  }
  return hash32(input);
}

/** Deterministic daily seed and UTC calendar key (YYYY-MM-DD) for a content version. */
export function dailyTourSeed(date: Date, contentVersion: string): { seed: number; key: string } {
  const key = date.toISOString().slice(0, 10);
  return { seed: hash32(`${key}:${contentVersion}`), key };
}
