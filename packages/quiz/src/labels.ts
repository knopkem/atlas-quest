import type { QuizLandmark } from './types';

/** Normalize a label for comparison: strip diacritics, lowercase, trim, and collapse whitespace. */
export function normalizeChoiceLabel(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizedLabels(landmark: QuizLandmark): Set<string> {
  const values = [landmark.name, landmark.localName, ...landmark.aliases];
  const labels = new Set<string>();
  for (const value of values) {
    const normalized = normalizeChoiceLabel(value);
    if (normalized.length > 0) labels.add(normalized);
  }
  return labels;
}

/** Return true when two landmarks share a normalized name, local name, or alias. */
export function choiceLabelsCollide(landmarkA: QuizLandmark, landmarkB: QuizLandmark): boolean {
  const labelsA = normalizedLabels(landmarkA);
  for (const label of normalizedLabels(landmarkB)) {
    if (labelsA.has(label)) return true;
  }
  return false;
}
