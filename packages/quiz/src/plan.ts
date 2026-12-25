import { SeededRandom } from '@atlas/core';
import type { PlannedRound, QuestionType, QuizLandmark, TourPlan } from './types';
import { shuffled } from './random-utils';

export interface TourPlanOptions {
  landmarks: readonly QuizLandmark[];
  seed: number;
  rounds?: number;
  questionTypes?: readonly QuestionType[];
  reviewLandmarkIds?: readonly string[];
  recentLandmarkIds?: readonly string[];
}

function dedupeLandmarks(landmarks: readonly QuizLandmark[]): QuizLandmark[] {
  const seen = new Set<string>();
  const result: QuizLandmark[] = [];
  for (const landmark of landmarks) {
    if (!seen.has(landmark.id)) {
      seen.add(landmark.id);
      result.push(landmark);
    }
  }
  return result;
}

function pickQuestionType(allowed: readonly QuestionType[], random: SeededRandom): QuestionType {
  const canLandmark = allowed.includes('landmark');
  const canCity = allowed.includes('city');
  if (canLandmark && canCity) {
    return random.next() < 0.65 ? 'landmark' : 'city';
  }
  if (canCity) return 'city';
  return 'landmark';
}

/** Build a deterministic Grand Tour plan from a seed, cycling without landmark repeats until pool exhaustion. */
export function createTourPlan(options: TourPlanOptions): TourPlan {
  const seed = options.seed >>> 0;
  const roundCount = Math.max(0, Math.floor(options.rounds ?? 10));
  const allowedTypes = options.questionTypes ?? ['landmark', 'city'];
  const random = new SeededRandom(seed);

  const quizReady = dedupeLandmarks(options.landmarks.filter((l) => l.status === 'quiz-ready'));
  const reviewIds = options.reviewLandmarkIds ?? [];
  let activePool: QuizLandmark[];
  if (reviewIds.length > 0) {
    const reviewSet = new Set(reviewIds);
    activePool = quizReady.filter((l) => reviewSet.has(l.id));
  } else {
    const recentSet = new Set(options.recentLandmarkIds ?? []);
    const fresh = quizReady.filter((l) => !recentSet.has(l.id));
    activePool = fresh.length > 0 ? fresh : quizReady;
  }

  if (roundCount === 0) {
    return { seed, rounds: [] };
  }
  if (activePool.length === 0) {
    throw new Error('createTourPlan: no eligible quiz-ready landmarks in the active pool');
  }

  const rounds: PlannedRound[] = [];
  let cycle: QuizLandmark[] = [];
  let lastLandmarkId: string | null = null;
  let lastCityId: string | null = null;

  for (let i = 0; i < roundCount; i++) {
    if (cycle.length === 0) {
      cycle = shuffled(activePool, random);
    }

    let candidates = cycle;
    if (lastLandmarkId !== null) {
      const otherLandmarks = candidates.filter((l) => l.id !== lastLandmarkId);
      if (otherLandmarks.length > 0) candidates = otherLandmarks;
    }
    if (lastCityId !== null) {
      const otherCities = candidates.filter((l) => l.cityId !== lastCityId);
      if (otherCities.length > 0) candidates = otherCities;
    }

    const chosen = candidates[0]!;
    cycle.splice(cycle.indexOf(chosen), 1);
    lastLandmarkId = chosen.id;
    lastCityId = chosen.cityId;

    rounds.push({
      landmarkId: chosen.id,
      cityId: chosen.cityId,
      questionType: pickQuestionType(allowedTypes, random),
    });
  }

  return { seed, rounds };
}
