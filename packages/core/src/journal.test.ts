import { describe, expect, it } from 'vitest';
import {
  createDefaultJournal,
  createDefaultSettings,
  createMemoryStorage,
  JOURNAL_STORAGE_KEY,
  JOURNAL_VERSION,
  JournalStore,
  migrateJournal,
  type TourHistoryEntry,
} from './journal';

describe('journal', () => {
  it('creates defaults with expected settings and shape', () => {
    const settings = createDefaultSettings(true);
    expect(settings).toEqual({
      choiceCount: 5,
      reducedMotion: true,
      soundEnabled: true,
      textScale: 'normal',
      labelsEnabled: true,
      localNamesEnabled: false,
      minimapEnabled: true,
      photoBlendEnabled: true,
    });
    const journal = createDefaultJournal('2.3', false);
    expect(journal.version).toBe(JOURNAL_VERSION);
    expect(journal.version).toBe(2);
    expect(journal.contentVersion).toBe('2.3');
    expect(journal.settings.reducedMotion).toBe(false);
    expect(journal.landmarks).toEqual({});
    expect(journal.reviewQueue).toEqual([]);
    expect(journal.savedSession).toBeNull();
  });

  it('round-trips persisted state across two JournalStore instances', () => {
    const storage = createMemoryStorage();
    const a = new JournalStore(storage, { contentVersion: '9' });
    a.load();
    a.recordLandmarkResult('paris', { points: 120, outcome: 'correct-first' });
    a.setSavedSession({ round: 2, seed: 77 });
    a.updateSettings({ choiceCount: 5, textScale: 'large' });
    a.markPostcardUnlocked('london');

    const b = new JournalStore(storage, { contentVersion: '9' });
    const loaded = b.load();
    expect(storage.getItem(JOURNAL_STORAGE_KEY)).not.toBeNull();
    expect(loaded.landmarks.paris).toMatchObject({
      visits: 1,
      correct: 1,
      bestPoints: 120,
      bestOutcome: 'correct-first',
      postcardUnlocked: true,
    });
    expect(loaded.landmarks.london?.postcardUnlocked).toBe(true);
    expect(loaded.savedSession).toEqual({ round: 2, seed: 77 });
    expect(loaded.settings.choiceCount).toBe(5);
    expect(loaded.settings.textScale).toBe('large');
  });

  it('recovers from corrupt JSON without throwing and overwrites storage', () => {
    const storage = createMemoryStorage({ [JOURNAL_STORAGE_KEY]: '{not valid json' });
    const store = new JournalStore(storage, { contentVersion: '3' });
    expect(() => store.load()).not.toThrow();
    expect(store.data.version).toBe(JOURNAL_VERSION);
    expect(store.data.contentVersion).toBe('3');
    const rewritten = JSON.parse(storage.getItem(JOURNAL_STORAGE_KEY) ?? 'null') as {
      version: number;
    };
    expect(rewritten.version).toBe(2);

    // Storage failures (quota/security) also never throw.
    const throwingStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const s = new JournalStore(throwingStorage);
    expect(() => {
      s.load();
      s.save();
      s.reset();
    }).not.toThrow();
  });

  it('migrates v1 legacy landmark, reviewQueue, and partial settings shapes', () => {
    const legacy = {
      version: 1,
      landmarks: {
        boolTrue: true,
        boolFalse: false,
        numeric: 3,
        legacyObj: { unlocked: true, bestScore: 450, visits: 2 },
        v2Obj: {
          visits: 4,
          correct: 2,
          bestPoints: 200,
          bestOutcome: 'correct-retry',
          postcardUnlocked: true,
        },
      },
      reviewQueue: ['berlin', { landmarkId: 'madrid', missedCount: 3 }],
      completedTours: [
        {
          id: 't1',
          seed: 1,
          completedAt: '2025-01-01T00:00:00.000Z',
          totalPoints: 500,
          firstAttemptCount: 4,
          rounds: 5,
          landmarkIds: ['berlin'],
        },
      ],
      settings: { choiceCount: 7, textScale: 'huge', soundEnabled: false },
    };
    const migrated = migrateJournal(legacy, '5', true);
    expect(migrated.version).toBe(2);
    expect(migrated.contentVersion).toBe('5');
    expect(migrated.landmarks.boolTrue).toMatchObject({ visits: 1, correct: 1 });
    expect(migrated.landmarks.boolFalse?.visits).toBe(0);
    expect(migrated.landmarks.numeric?.visits).toBe(3);
    expect(migrated.landmarks.legacyObj).toMatchObject({
      visits: 2,
      bestPoints: 450,
      postcardUnlocked: true,
    });
    expect(migrated.landmarks.v2Obj).toMatchObject({ visits: 4, bestOutcome: 'correct-retry' });
    expect(migrated.reviewQueue.map((r) => r.landmarkId)).toEqual(['berlin', 'madrid']);
    expect(migrated.reviewQueue[1]?.missedCount).toBe(3);
    expect(migrated.completedTours).toHaveLength(1);
    expect(migrated.settings).toEqual({
      choiceCount: 5,
      reducedMotion: true,
      soundEnabled: false,
      textScale: 'normal',
      labelsEnabled: true,
      localNamesEnabled: false,
      minimapEnabled: true,
      photoBlendEnabled: true,
    });

    // Future / invalid versions never throw and cap arrays.
    const noisy = migrateJournal(
      {
        version: 99,
        recentErrors: Array.from({ length: 50 }, (_, i) => `e${i}`),
        recentLandmarks: Array.from({ length: 40 }, (_, i) => `l${i}`),
        settings: { choiceCount: 3 },
      },
      '9',
    );
    expect(noisy.recentErrors).toHaveLength(30);
    expect(noisy.recentLandmarks).toHaveLength(30);
    expect(noisy.settings.choiceCount).toBe(5);
    expect(migrateJournal(null, '1')).toEqual(createDefaultJournal('1'));
    expect(migrateJournal('bad', '1')).toEqual(createDefaultJournal('1'));
  });

  it('validates settings patches and postcard/review/recentErrors rules', () => {
    const storage = createMemoryStorage();
    const store = new JournalStore(storage);
    store.load();
    const now = new Date('2026-05-01T12:00:00.000Z');

    store.updateSettings({ choiceCount: 3, textScale: 'extra-large' });
    expect(store.data.settings.choiceCount).toBe(5);
    store.updateSettings({ choiceCount: 99 as unknown as 3 });
    expect(store.data.settings.choiceCount).toBe(5);

    // Revealed does not unlock postcard, adds reviewQueue and recentErrors.
    store.recordLandmarkResult('rome', { points: 10, outcome: 'revealed' }, now);
    expect(store.data.landmarks.rome?.postcardUnlocked).toBe(false);
    expect(store.data.landmarks.rome?.correct).toBe(0);
    expect(store.data.reviewQueue).toEqual([
      { landmarkId: 'rome', missedCount: 1, lastMissedAt: now.toISOString() },
    ]);
    expect(store.data.recentErrors).toEqual(['rome']);
    expect(store.data.recentLandmarks).toEqual(['rome']);

    // Assisted correct unlocks postcard and keeps reviewQueue (only correct-first clears it).
    store.recordLandmarkResult('rome', { points: 40, outcome: 'correct-assisted' }, now);
    expect(store.data.landmarks.rome?.postcardUnlocked).toBe(true);
    expect(store.data.landmarks.rome?.bestOutcome).toBe('correct-assisted');
    expect(store.data.reviewQueue).toHaveLength(1);

    // Reload survival of reviewQueue.
    const reloaded = new JournalStore(storage);
    reloaded.load();
    expect(reloaded.data.reviewQueue.map((e) => e.landmarkId)).toEqual(['rome']);

    // correct-first later removes from reviewQueue and recentErrors, improves bestOutcome.
    reloaded.recordLandmarkResult('rome', { points: 100, outcome: 'correct-first' }, now);
    expect(reloaded.data.reviewQueue).toEqual([]);
    expect(reloaded.data.recentErrors).toEqual([]);
    expect(reloaded.data.landmarks.rome?.bestOutcome).toBe('correct-first');
    expect(reloaded.data.landmarks.rome?.bestPoints).toBe(100);

    // recentLandmarks and recentErrors dedupe + cap 30.
    for (let i = 0; i < 40; i++) {
      reloaded.recordLandmarkResult(`lm-${i}`, { points: 0, outcome: 'revealed' }, now);
    }
    expect(reloaded.data.recentLandmarks).toHaveLength(30);
    expect(reloaded.data.recentLandmarks[0]).toBe('lm-39');
    expect(reloaded.data.recentErrors).toHaveLength(30);
  });

  it('records tour history, best dailyResults, and supports reset variants', () => {
    const storage = createMemoryStorage();
    const store = new JournalStore(storage);
    store.load();
    store.updateSettings({ choiceCount: 5 });
    store.recordLandmarkResult('prague', { points: 90, outcome: 'correct-first' });

    const tour = (id: string, score: number, dailyKey?: string): TourHistoryEntry => ({
      id,
      seed: 42,
      completedAt: '2026-05-01T12:00:00.000Z',
      totalPoints: score,
      firstAttemptCount: 3,
      rounds: 5,
      landmarkIds: ['prague'],
      ...(dailyKey ? { dailyKey } : {}),
    });
    store.recordTourCompletion(tour('t1', 300, '2026-05-01'));
    store.recordTourCompletion(tour('t2', 200, '2026-05-01'));
    store.recordTourCompletion(tour('t3', 350, '2026-05-01'));
    expect(store.data.completedTours.map((t) => t.id)).toEqual(['t3', 't2', 't1']);
    expect(store.data.dailyResults['2026-05-01']).toEqual({
      score: 350,
      tourId: 't3',
      completedAt: '2026-05-01T12:00:00.000Z',
    });

    for (let i = 0; i < 60; i++) store.recordTourCompletion(tour(`bulk-${i}`, 10));
    expect(store.data.completedTours).toHaveLength(50);

    store.reset({ keepSettings: true });
    expect(store.data.settings.choiceCount).toBe(5);
    expect(store.data.landmarks).toEqual({});
    expect(store.data.completedTours).toEqual([]);
    expect(store.data.dailyResults).toEqual({});

    store.reset();
    expect(store.data.settings.choiceCount).toBe(5);
    const fresh = new JournalStore(storage);
    fresh.load();
    expect(fresh.data.landmarks).toEqual({});
  });

  it('keeps legacy history without packId and preserves valid packId on completion and reload', () => {
    const migrated = migrateJournal(
      {
        version: 2,
        completedTours: [
          {
            id: 'legacy',
            seed: 7,
            completedAt: '2025-06-01T00:00:00.000Z',
            totalPoints: 400,
            firstAttemptCount: 4,
            rounds: 5,
            landmarkIds: ['prague'],
          },
          {
            id: 'germany-history',
            seed: 8,
            completedAt: '2025-06-02T00:00:00.000Z',
            totalPoints: 500,
            firstAttemptCount: 5,
            rounds: 5,
            landmarkIds: ['city-hochhaus-leipzig'],
            packId: 'germany',
          },
          {
            id: 'empty-pack',
            seed: 9,
            completedAt: '2025-06-03T00:00:00.000Z',
            totalPoints: 100,
            firstAttemptCount: 1,
            rounds: 1,
            landmarkIds: [],
            packId: '',
          },
        ],
      },
      '3',
    );
    expect(migrated.version).toBe(2);
    expect(JOURNAL_VERSION).toBe(2);
    expect(migrated.completedTours[0]).toBeDefined();
    expect(migrated.completedTours[0]?.packId).toBeUndefined();
    expect('packId' in migrated.completedTours[0]!).toBe(false);
    expect(migrated.completedTours[1]?.packId).toBe('germany');
    expect(migrated.completedTours[2]?.packId).toBeUndefined();

    const storage = createMemoryStorage();
    const store = new JournalStore(storage);
    store.load();
    const input: TourHistoryEntry = {
      id: 't-germany',
      seed: 42,
      completedAt: '2026-05-01T12:00:00.000Z',
      totalPoints: 420,
      firstAttemptCount: 4,
      rounds: 5,
      landmarkIds: ['city-hochhaus-leipzig'],
      packId: 'germany',
    };
    store.recordTourCompletion(input);
    input.landmarkIds.push('mutated');
    store.recordTourCompletion({
      id: 't-legacy-copy',
      seed: 43,
      completedAt: '2026-05-02T12:00:00.000Z',
      totalPoints: 100,
      firstAttemptCount: 1,
      rounds: 5,
      landmarkIds: [],
    });

    const reloaded = new JournalStore(storage);
    const data = reloaded.load();
    expect(data.version).toBe(2);
    expect(data.completedTours[1]).toMatchObject({ id: 't-germany', packId: 'germany' });
    expect(data.completedTours[1]?.landmarkIds).toEqual(['city-hochhaus-leipzig']);
    expect('packId' in data.completedTours[0]!).toBe(false);
  });
});
