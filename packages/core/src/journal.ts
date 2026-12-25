export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ChoiceCountSetting = 3 | 4 | 5;
export type TextScale = 'normal' | 'large' | 'extra-large';
export type LandmarkOutcome = 'correct-first' | 'correct-assisted' | 'correct-retry' | 'revealed';

export interface GameSettings {
  choiceCount: ChoiceCountSetting;
  reducedMotion: boolean;
  soundEnabled: boolean;
  textScale: TextScale;
  labelsEnabled: boolean;
  localNamesEnabled: boolean;
  minimapEnabled: boolean;
  photoBlendEnabled: boolean;
}

export interface LandmarkProgress {
  visits: number;
  correct: number;
  bestPoints: number;
  bestOutcome: LandmarkOutcome | null;
  postcardUnlocked: boolean;
}

export interface ReviewEntry {
  landmarkId: string;
  missedCount: number;
  lastMissedAt: string;
}

export interface TourHistoryEntry {
  id: string;
  seed: number;
  completedAt: string;
  totalPoints: number;
  firstAttemptCount: number;
  rounds: number;
  landmarkIds: string[];
  dailyKey?: string | undefined;
}

export interface JournalData {
  version: number;
  contentVersion: string;
  landmarks: Record<string, LandmarkProgress>;
  reviewQueue: ReviewEntry[];
  recentErrors: string[];
  recentLandmarks: string[];
  completedTours: TourHistoryEntry[];
  dailyResults: Record<string, { score: number; tourId: string; completedAt: string }>;
  savedSession: Record<string, unknown> | null;
  settings: GameSettings;
}

export const JOURNAL_VERSION = 2;
export const JOURNAL_STORAGE_KEY = 'atlas-quest:journal';

const EPOCH_ISO = '1970-01-01T00:00:00.000Z';
const MAX_LIST = 30;
const MAX_TOURS = 50;
const OUTCOME_RANK: Record<LandmarkOutcome, number> = {
  'correct-first': 4,
  'correct-assisted': 3,
  'correct-retry': 2,
  revealed: 1,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonNegativeInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function nonNegativeNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function sanitizeOutcome(value: unknown): LandmarkOutcome | null {
  return value === 'correct-first' ||
    value === 'correct-assisted' ||
    value === 'correct-retry' ||
    value === 'revealed'
    ? value
    : null;
}

function defaultLandmarkProgress(): LandmarkProgress {
  return {
    visits: 0,
    correct: 0,
    bestPoints: 0,
    bestOutcome: null,
    postcardUnlocked: false,
  };
}

export function createDefaultSettings(reducedMotion = false): GameSettings {
  return {
    choiceCount: 4,
    reducedMotion,
    soundEnabled: true,
    textScale: 'normal',
    labelsEnabled: true,
    localNamesEnabled: false,
    minimapEnabled: true,
    photoBlendEnabled: true,
  };
}

export function createDefaultJournal(contentVersion: string, reducedMotion = false): JournalData {
  return {
    version: JOURNAL_VERSION,
    contentVersion,
    landmarks: {},
    reviewQueue: [],
    recentErrors: [],
    recentLandmarks: [],
    completedTours: [],
    dailyResults: {},
    savedSession: null,
    settings: createDefaultSettings(reducedMotion),
  };
}

function sanitizeSettings(raw: unknown, reducedMotionFallback: boolean): GameSettings {
  const defaults = createDefaultSettings(reducedMotionFallback);
  if (!isRecord(raw)) return defaults;

  const choiceCount: ChoiceCountSetting =
    raw.choiceCount === 3 || raw.choiceCount === 4 || raw.choiceCount === 5 ? raw.choiceCount : 4;
  const textScale: TextScale =
    raw.textScale === 'normal' || raw.textScale === 'large' || raw.textScale === 'extra-large'
      ? raw.textScale
      : 'normal';
  const bool = (value: unknown, fallback: boolean): boolean =>
    typeof value === 'boolean' ? value : fallback;

  return {
    choiceCount,
    reducedMotion: bool(raw.reducedMotion, defaults.reducedMotion),
    soundEnabled: bool(raw.soundEnabled, defaults.soundEnabled),
    textScale,
    labelsEnabled: bool(raw.labelsEnabled, defaults.labelsEnabled),
    localNamesEnabled: bool(raw.localNamesEnabled, defaults.localNamesEnabled),
    minimapEnabled: bool(raw.minimapEnabled, defaults.minimapEnabled),
    photoBlendEnabled: bool(raw.photoBlendEnabled, defaults.photoBlendEnabled),
  };
}

function sanitizeLandmark(value: unknown): LandmarkProgress {
  if (typeof value === 'boolean') {
    if (!value) return defaultLandmarkProgress();
    return {
      visits: 1,
      correct: 1,
      bestPoints: 0,
      bestOutcome: 'correct-first',
      postcardUnlocked: true,
    };
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const visits = nonNegativeInt(value, 0);
    return {
      visits,
      correct: visits > 0 ? 1 : 0,
      bestPoints: 0,
      bestOutcome: visits > 0 ? 'correct-first' : null,
      postcardUnlocked: visits > 0,
    };
  }
  if (!isRecord(value)) return defaultLandmarkProgress();

  const legacyUnlocked = value.unlocked === true;
  const bestPoints = nonNegativeNumber(value.bestPoints, nonNegativeNumber(value.bestScore, 0));
  const visits = nonNegativeInt(value.visits, legacyUnlocked || bestPoints > 0 ? 1 : 0);
  const correct = nonNegativeInt(value.correct, legacyUnlocked || bestPoints > 0 ? 1 : 0);
  const bestOutcome = sanitizeOutcome(value.bestOutcome) ?? (correct > 0 ? 'correct-first' : null);
  const postcardUnlocked =
    typeof value.postcardUnlocked === 'boolean' ? value.postcardUnlocked : legacyUnlocked || correct > 0;

  return { visits, correct, bestPoints, bestOutcome, postcardUnlocked };
}

function sanitizeStringList(value: unknown, cap: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.length === 0 || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= cap) break;
  }
  return out;
}

function sanitizeReviewQueue(value: unknown): ReviewEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: ReviewEntry[] = [];
  for (const item of value) {
    let entry: ReviewEntry | null = null;
    if (typeof item === 'string' && item.length > 0) {
      entry = { landmarkId: item, missedCount: 1, lastMissedAt: EPOCH_ISO };
    } else if (isRecord(item) && typeof item.landmarkId === 'string' && item.landmarkId.length > 0) {
      entry = {
        landmarkId: item.landmarkId,
        missedCount: Math.max(1, nonNegativeInt(item.missedCount, 1)),
        lastMissedAt: typeof item.lastMissedAt === 'string' ? item.lastMissedAt : EPOCH_ISO,
      };
    }
    if (!entry || seen.has(entry.landmarkId)) continue;
    seen.add(entry.landmarkId);
    out.push(entry);
  }
  return out;
}

function sanitizeTours(value: unknown): TourHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const out: TourHistoryEntry[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== 'string') continue;
    const entry: TourHistoryEntry = {
      id: item.id,
      seed: typeof item.seed === 'number' && Number.isFinite(item.seed) ? item.seed : 0,
      completedAt: typeof item.completedAt === 'string' ? item.completedAt : EPOCH_ISO,
      totalPoints: nonNegativeNumber(item.totalPoints, 0),
      firstAttemptCount: nonNegativeInt(item.firstAttemptCount, 0),
      rounds: nonNegativeInt(item.rounds, 0),
      landmarkIds: Array.isArray(item.landmarkIds)
        ? item.landmarkIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
    if (typeof item.dailyKey === 'string') entry.dailyKey = item.dailyKey;
    out.push(entry);
    if (out.length >= MAX_TOURS) break;
  }
  return out;
}

export function migrateJournal(raw: unknown, contentVersion: string, reducedMotion = false): JournalData {
  const fallback = createDefaultJournal(contentVersion, reducedMotion);
  try {
    if (!isRecord(raw)) return fallback;

    const landmarks: Record<string, LandmarkProgress> = {};
    if (isRecord(raw.landmarks)) {
      for (const [id, value] of Object.entries(raw.landmarks)) {
        if (id.length === 0) continue;
        landmarks[id] = sanitizeLandmark(value);
      }
    }

    const dailyResults: Record<string, { score: number; tourId: string; completedAt: string }> = {};
    if (isRecord(raw.dailyResults)) {
      for (const [key, value] of Object.entries(raw.dailyResults)) {
        if (
          isRecord(value) &&
          typeof value.score === 'number' &&
          Number.isFinite(value.score) &&
          typeof value.tourId === 'string' &&
          typeof value.completedAt === 'string'
        ) {
          dailyResults[key] = {
            score: value.score,
            tourId: value.tourId,
            completedAt: value.completedAt,
          };
        }
      }
    }

    return {
      version: JOURNAL_VERSION,
      contentVersion,
      landmarks,
      reviewQueue: sanitizeReviewQueue(raw.reviewQueue),
      recentErrors: sanitizeStringList(raw.recentErrors, MAX_LIST),
      recentLandmarks: sanitizeStringList(raw.recentLandmarks, MAX_LIST),
      completedTours: sanitizeTours(raw.completedTours),
      dailyResults,
      savedSession: isRecord(raw.savedSession) ? { ...raw.savedSession } : null,
      settings: sanitizeSettings(raw.settings, reducedMotion),
    };
  } catch {
    return fallback;
  }
}

export interface JournalStoreOptions {
  key?: string;
  contentVersion?: string;
  reducedMotion?: boolean;
}

export class JournalStore {
  private readonly storage: StorageLike;
  private readonly key: string;
  private readonly contentVersion: string;
  private readonly reducedMotion: boolean;
  private _data: JournalData;

  constructor(storage: StorageLike, options?: JournalStoreOptions) {
    this.storage = storage;
    this.key = options?.key ?? JOURNAL_STORAGE_KEY;
    this.contentVersion = options?.contentVersion ?? '1';
    this.reducedMotion = options?.reducedMotion ?? false;
    this._data = createDefaultJournal(this.contentVersion, this.reducedMotion);
  }

  get data(): JournalData {
    return this._data;
  }

  load(): JournalData {
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      this._data = createDefaultJournal(this.contentVersion, this.reducedMotion);
      return this._data;
    }

    if (raw === null) {
      this._data = createDefaultJournal(this.contentVersion, this.reducedMotion);
      this.save();
      return this._data;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      this._data = migrateJournal(parsed, this.contentVersion, this.reducedMotion);
    } catch {
      this._data = createDefaultJournal(this.contentVersion, this.reducedMotion);
      this.save();
    }
    return this._data;
  }

  save(): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(this._data));
    } catch {
      // Quota exceeded or storage unavailable: keep playing in memory.
    }
  }

  reset(options?: { keepSettings?: boolean }): void {
    const settings = { ...this._data.settings };
    this._data = createDefaultJournal(this.contentVersion, this.reducedMotion);
    if (options?.keepSettings) this._data.settings = settings;
    try {
      this.storage.removeItem(this.key);
    } catch {
      // Ignore removal failures; save() below attempts to overwrite.
    }
    this.save();
  }

  recordLandmarkResult(
    landmarkId: string,
    result: { points: number; outcome: LandmarkOutcome; isReview?: boolean },
    now?: Date,
  ): void {
    if (typeof landmarkId !== 'string' || landmarkId.length === 0) return;
    const entry = this._data.landmarks[landmarkId] ?? defaultLandmarkProgress();
    const points = nonNegativeNumber(result.points, 0);
    const outcome = result.outcome;

    entry.visits += 1;
    entry.bestPoints = Math.max(entry.bestPoints, points);
    if (outcome !== 'revealed') {
      entry.correct += 1;
      entry.postcardUnlocked = true;
    }
    const currentRank = entry.bestOutcome ? OUTCOME_RANK[entry.bestOutcome] : 0;
    if (OUTCOME_RANK[outcome] > currentRank) {
      entry.bestOutcome = outcome;
    }
    this._data.landmarks[landmarkId] = entry;

    this._data.recentLandmarks = [
      landmarkId,
      ...this._data.recentLandmarks.filter((id) => id !== landmarkId),
    ].slice(0, MAX_LIST);

    if (outcome === 'revealed') {
      const iso = (now ?? new Date()).toISOString();
      const existing = this._data.reviewQueue.find((e) => e.landmarkId === landmarkId);
      if (existing) {
        existing.missedCount += 1;
        existing.lastMissedAt = iso;
      } else {
        this._data.reviewQueue.push({ landmarkId, missedCount: 1, lastMissedAt: iso });
      }
      this._data.recentErrors = [
        landmarkId,
        ...this._data.recentErrors.filter((id) => id !== landmarkId),
      ].slice(0, MAX_LIST);
    } else if (outcome === 'correct-first') {
      this._data.reviewQueue = this._data.reviewQueue.filter((e) => e.landmarkId !== landmarkId);
      this._data.recentErrors = this._data.recentErrors.filter((id) => id !== landmarkId);
    }

    this.save();
  }

  touchReview(landmarkId: string, now?: Date): void {
    if (typeof landmarkId !== 'string' || landmarkId.length === 0) return;
    const existing = this._data.reviewQueue.find((e) => e.landmarkId === landmarkId);
    const iso = (now ?? new Date()).toISOString();
    if (existing) {
      existing.missedCount += 1;
      existing.lastMissedAt = iso;
    } else {
      this._data.reviewQueue.push({ landmarkId, missedCount: 1, lastMissedAt: iso });
    }
    this.save();
  }

  markPostcardUnlocked(landmarkId: string): void {
    if (typeof landmarkId !== 'string' || landmarkId.length === 0) return;
    const entry = this._data.landmarks[landmarkId] ?? defaultLandmarkProgress();
    entry.postcardUnlocked = true;
    this._data.landmarks[landmarkId] = entry;
    this.save();
  }

  setSavedSession(session: Record<string, unknown> | null): void {
    this._data.savedSession = session ? { ...session } : null;
    this.save();
  }

  updateSettings(patch: Partial<GameSettings>): void {
    this._data.settings = sanitizeSettings({ ...this._data.settings, ...patch }, this.reducedMotion);
    this.save();
  }

  recordTourCompletion(entry: TourHistoryEntry): void {
    const copy: TourHistoryEntry = { ...entry, landmarkIds: [...entry.landmarkIds] };
    this._data.completedTours = [copy, ...this._data.completedTours].slice(0, MAX_TOURS);
    if (entry.dailyKey) {
      const current = this._data.dailyResults[entry.dailyKey];
      if (!current || entry.totalPoints > current.score) {
        this._data.dailyResults[entry.dailyKey] = {
          score: entry.totalPoints,
          tourId: entry.id,
          completedAt: entry.completedAt,
        };
      }
    }
    this.save();
  }
}

export function createMemoryStorage(
  initial?: Record<string, string>,
): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(data, key) ? (data[key] ?? null) : null;
    },
    setItem(key: string, value: string): void {
      data[key] = String(value);
    },
    removeItem(key: string): void {
      delete data[key];
    },
  };
}
