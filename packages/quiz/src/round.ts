import type { SeededRandom } from '@atlas/core';
import type {
  AnswerOutcome,
  Choice,
  ChoiceCount,
  HintResult,
  OutcomeKind,
  PlannedRound,
  QuizLandmark,
  RoundResult,
} from './types';
import { buildChoices } from './choices';
import { buildDescriptionHints } from './hints';
import { computePoints } from './scoring';
import { shuffled } from './random-utils';

const CATEGORY_NAMES: Record<string, string> = {
  'city-gate': 'City gate',
  church: 'Church',
  cathedral: 'Cathedral',
  basilica: 'Basilica',
  chapel: 'Chapel',
  monastery: 'Monastery',
  abbey: 'Abbey',
  synagogue: 'Synagogue',
  mosque: 'Mosque',
  palace: 'Palace',
  castle: 'Castle',
  fortress: 'Fortress',
  bridge: 'Bridge',
  tower: 'Tower',
  'clock-tower': 'Clock tower',
  watchtower: 'Watchtower',
  museum: 'Museum',
  monument: 'Monument',
  memorial: 'Memorial',
  statue: 'Statue',
  fountain: 'Fountain',
  square: 'Square',
  'market-square': 'Market square',
  park: 'Park',
  garden: 'Garden',
  'opera-house': 'Opera house',
  theater: 'Theater',
  theatre: 'Theatre',
  'town-hall': 'Town hall',
  parliament: 'Parliament',
  'triumphal-arch': 'Triumphal arch',
  arch: 'Arch',
  'railway-station': 'Railway station',
  station: 'Station',
  stadium: 'Stadium',
  lighthouse: 'Lighthouse',
  windmill: 'Windmill',
  observatory: 'Observatory',
  university: 'University',
  library: 'Library',
  harbor: 'Harbor',
  harbour: 'Harbour',
  gate: 'Gate',
  amphitheatre: 'Amphitheatre',
  temple: 'Temple',
  ruins: 'Ancient ruins',
  'concert-hall': 'Concert hall',
};

const COUNTRY_NAMES: Record<string, string> = {
  AT: 'Austria',
  BE: 'Belgium',
  CH: 'Switzerland',
  CZ: 'Czechia',
  DE: 'Germany',
  DK: 'Denmark',
  ES: 'Spain',
  FI: 'Finland',
  FR: 'France',
  GB: 'United Kingdom',
  GR: 'Greece',
  HU: 'Hungary',
  IE: 'Ireland',
  IT: 'Italy',
  NL: 'Netherlands',
  NO: 'Norway',
  PL: 'Poland',
  PT: 'Portugal',
  SE: 'Sweden',
  VA: 'Vatican City',
};

/** Human-readable category label (e.g. `city-gate` -> `City gate`). */
export function formatCategory(category: string): string {
  const known = CATEGORY_NAMES[category];
  if (known) return known;
  const spaced = category.replace(/-/g, ' ').trim();
  return spaced.length > 0 ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : category;
}

/** Human-readable country name for common European country codes, falling back to the code itself. */
export function countryName(code: string): string {
  return COUNTRY_NAMES[code.toUpperCase()] ?? code;
}

/** Stateful controller for a single quiz round, managing attempts, hints, eliminations, and scoring. */
export class RoundController {
  readonly planned: PlannedRound;
  readonly target: QuizLandmark;
  readonly choices: Choice[];
  readonly correctChoiceId: string;

  private readonly random: SeededRandom;
  private currentAttempts = 0;
  private currentHintsUsed = 0;
  private currentPhase: 'answering' | 'finished' = 'answering';
  private currentEliminated: string[] = [];
  private currentResult: RoundResult | null = null;
  private currentHintStage = 0;
  private cachedDescriptionHints: { detail: string; specific: string } | null = null;

  constructor(
    landmarks: readonly QuizLandmark[],
    planned: PlannedRound,
    choiceCount: ChoiceCount,
    random: SeededRandom,
  ) {
    const target = landmarks.find((l) => l.id === planned.landmarkId);
    if (!target) {
      throw new Error(`RoundController: landmark "${planned.landmarkId}" not found`);
    }
    this.planned = planned;
    this.target = target;
    this.random = random;
    this.correctChoiceId = planned.questionType === 'landmark' ? target.id : target.cityId;
    this.choices = buildChoices(landmarks, target, planned.questionType, choiceCount, random);
  }

  get attempts(): number {
    return this.currentAttempts;
  }

  get hintsUsed(): number {
    return this.currentHintsUsed;
  }

  get phase(): 'answering' | 'finished' {
    return this.currentPhase;
  }

  get eliminatedChoiceIds(): readonly string[] {
    return this.currentEliminated;
  }

  get result(): RoundResult | null {
    return this.currentResult;
  }

  get hintStage(): number {
    return this.currentHintStage;
  }

  /** Consume the next hint (description detail -> specific description clue -> eliminate up to two wrong choices). */
  useHint(): HintResult | null {
    if (this.currentPhase === 'finished' || this.currentHintsUsed >= 3) {
      return null;
    }

    const stage = this.currentHintStage;
    this.currentHintsUsed += 1;
    this.currentHintStage = stage + 1;

    if (stage === 0 || stage === 1) {
      if (!this.cachedDescriptionHints) {
        this.cachedDescriptionHints = buildDescriptionHints(this.target);
      }
      return stage === 0
        ? { kind: 'description', text: this.cachedDescriptionHints.detail }
        : { kind: 'feature', text: this.cachedDescriptionHints.specific };
    }

    const pool = this.choices
      .filter((c) => c.id !== this.correctChoiceId && !this.currentEliminated.includes(c.id))
      .map((c) => c.id);
    const toEliminate = shuffled(pool, this.random).slice(0, 2);
    this.currentEliminated = [...this.currentEliminated, ...toEliminate];
    const countWord = toEliminate.length === 2 ? 'Two' : toEliminate.length === 1 ? 'One' : 'No';
    return {
      kind: 'eliminate',
      text:
        toEliminate.length > 0
          ? `${countWord} incorrect ${toEliminate.length === 1 ? 'choice' : 'choices'} eliminated.`
          : 'No more choices to eliminate.',
      eliminatedChoiceIds: toEliminate,
    };
  }

  /**
   * Submit a choice. Eliminated choices are ignored without counting an attempt.
   * After the round finishes, further calls are idempotent and return the recorded summary unchanged.
   */
  submit(choiceId: string): AnswerOutcome {
    if (this.currentPhase === 'finished' && this.currentResult) {
      const result = this.currentResult;
      return {
        status: result.outcome === 'revealed' ? 'revealed' : 'correct',
        points: result.points,
        outcome: result.outcome,
        correctChoiceId: result.correctChoiceId,
        newlyEliminated: [],
      };
    }

    if (this.currentEliminated.includes(choiceId)) {
      return {
        status: 'incorrect-retry',
        points: 0,
        outcome: null,
        correctChoiceId: this.correctChoiceId,
        newlyEliminated: [],
      };
    }

    if (choiceId === this.correctChoiceId) {
      const attemptsSoFar = this.currentAttempts + 1;
      const hintsUsed = this.currentHintsUsed;
      const points = computePoints(attemptsSoFar, hintsUsed);
      const outcome: OutcomeKind =
        this.currentAttempts === 0
          ? hintsUsed === 0
            ? 'correct-first'
            : 'correct-assisted'
          : 'correct-retry';
      this.currentPhase = 'finished';
      this.currentResult = {
        landmarkId: this.planned.landmarkId,
        questionType: this.planned.questionType,
        points,
        outcome,
        attempts: attemptsSoFar,
        hintsUsed,
        correctChoiceId: this.correctChoiceId,
        visited: true,
      };
      return {
        status: 'correct',
        points,
        outcome,
        correctChoiceId: this.correctChoiceId,
        newlyEliminated: [],
      };
    }

    if (this.currentAttempts === 0) {
      this.currentAttempts = 1;
      this.currentEliminated = [...this.currentEliminated, choiceId];
      return {
        status: 'incorrect-retry',
        points: 0,
        outcome: null,
        correctChoiceId: this.correctChoiceId,
        newlyEliminated: [choiceId],
      };
    }

    this.currentAttempts = 2;
    if (!this.currentEliminated.includes(choiceId)) {
      this.currentEliminated = [...this.currentEliminated, choiceId];
    }
    this.currentPhase = 'finished';
    this.currentResult = {
      landmarkId: this.planned.landmarkId,
      questionType: this.planned.questionType,
      points: 0,
      outcome: 'revealed',
      attempts: 2,
      hintsUsed: this.currentHintsUsed,
      correctChoiceId: this.correctChoiceId,
      visited: false,
    };
    return {
      status: 'revealed',
      points: 0,
      outcome: 'revealed',
      correctChoiceId: this.correctChoiceId,
      newlyEliminated: [choiceId],
    };
  }
}
