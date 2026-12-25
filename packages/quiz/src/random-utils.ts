import type { SeededRandom } from '@atlas/core';

/** Return a new shuffled array using Fisher-Yates and the provided seeded generator. */
export function shuffled<T>(items: readonly T[], random: SeededRandom): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random.next() * (i + 1));
    const a = result[i]!;
    result[i] = result[j]!;
    result[j] = a;
  }
  return result;
}
