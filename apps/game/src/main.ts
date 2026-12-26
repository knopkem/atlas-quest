import { hash32, JournalStore, SeededRandom } from '@atlas/core';
import {
  countryName,
  createTourPlan,
  dailyTourSeed,
  formatCategory,
  parseTourSeed,
  PhotoBlendCycle,
  RoundController,
  type OutcomeKind,
  type PlannedRound,
  type QuestionType,
  type QuizLandmark,
  type RoundResult,
  type TourPlan,
} from '@atlas/quiz';
import {
  CityBundleCache,
  landmarksForTourPack,
  loadCityBundle,
  parseContentIndex,
  toQuizLandmark,
  type Atp1Bundle,
  type BundleFetchProgress,
  type CityContent,
  type LandmarkContent,
  type RootContentIndex,
  type TourPackContent,
} from '@atlas/map-format';
import { CityView } from './city-view';
import { SoundEngine } from './sound';
import './style.css';

type ScreenId = 'home' | 'loading' | 'quiz' | 'explorer' | 'summary';
type ModalId = 'fact-card' | 'panel-journal' | 'panel-settings' | 'panel-about' | 'pause-panel' | null;

interface ActiveTour {
  mode: 'standard' | 'daily' | 'review';
  packId: string;
  pool: QuizLandmark[];
  seed: number;
  dailyKey?: string | undefined;
  plan: TourPlan;
  roundIndex: number;
  results: RoundResult[];
  round: RoundController | null;
  postcardsBefore: Set<string>;
}

export interface SavedTourSession {
  mode: 'standard' | 'daily' | 'review';
  packId: string;
  seed: number;
  dailyKey?: string | undefined;
  roundIndex: number;
  results: RoundResult[];
  rounds: PlannedRound[];
}

interface TourSummary {
  title: string;
  totalPoints: number;
  firstAttemptCount: number;
  rounds: number;
  newPostcardNames: string[];
  missedLandmarkIds: string[];
  lastCityId: string;
  mode: ActiveTour['mode'];
}

interface ContactSheetApi {
  cities: Array<{ id: string; name: string }>;
  quizLandmarks: Array<{ id: string; cityId: string; name: string }>;
  loadCity: (cityId: string) => Promise<void>;
  showPreset: (landmarkId: string, kind: 'quiz' | 'explorer') => Promise<unknown>;
  evaluateQuizYaw: (landmarkId: string, yaw: number, zoomIndex?: number) => Promise<unknown>;
  showOverview: (cityId: string) => Promise<void>;
  showModelView: (
    landmarkId: string,
    viewMode: 'normal' | 'terrain-and-landmarks' | 'single-landmark',
    view: {
      target: [number, number, number];
      yaw: number;
      pitchDeg: number;
      zoomIndex: number;
      lmrUrl?: string;
    },
  ) => Promise<unknown>;
  modelAuditInfo: (landmarkId: string) => unknown;
  osmContext: (landmarkId: string) => unknown;
  cacheKeys: () => string[];
  gpuMeshCount: () => number;
}

declare global {
  interface Window {
    __atlasSession?: AtlasQuestApp;
    __atlasContactSheet?: ContactSheetApi;
  }
}

const MODAL_IDS: ModalId[] = ['fact-card', 'panel-journal', 'panel-settings', 'panel-about', 'pause-panel'];

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing UI element #${id}`);
  return found as T;
}

export function normalizedBaseUri(): string {
  return document.baseURI.endsWith('/') ? document.baseURI : `${document.baseURI}/`;
}

export function assetUrl(relativePath: string): string {
  return new URL(relativePath.replace(/^\.\//, ''), normalizedBaseUri()).href;
}

function prefersReducedMotionDefault(): boolean {
  return (
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function roundSeed(seed: number, roundIndex: number): number {
  return (seed ^ Math.imul(roundIndex + 1, 0x9e3779b1)) >>> 0;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function parseSavedSession(raw: Record<string, unknown> | null): SavedTourSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const mode = raw.mode;
  if (mode !== 'standard' && mode !== 'daily' && mode !== 'review') return null;
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return null;
  if (typeof raw.roundIndex !== 'number' || !Number.isInteger(raw.roundIndex) || raw.roundIndex < 0)
    return null;
  if (!Array.isArray(raw.rounds) || raw.rounds.length === 0 || raw.rounds.length > 50) return null;
  const rounds: PlannedRound[] = [];
  for (const r of raw.rounds as unknown[]) {
    if (!r || typeof r !== 'object') return null;
    const item = r as Record<string, unknown>;
    if (typeof item.landmarkId !== 'string' || typeof item.cityId !== 'string') return null;
    if (item.questionType !== 'landmark' && item.questionType !== 'city') return null;
    rounds.push({ landmarkId: item.landmarkId, cityId: item.cityId, questionType: item.questionType });
  }
  if (raw.roundIndex >= rounds.length) return null;
  const results = Array.isArray(raw.results) ? (raw.results as RoundResult[]) : [];
  const hasLeipzigRound = rounds.some((r) => r.cityId === 'leipzig-center');
  if (mode === 'daily' && hasLeipzigRound) return null;
  let packId = typeof raw.packId === 'string' && raw.packId.length > 0 ? raw.packId : 'europe';
  if (mode === 'standard' && hasLeipzigRound) packId = 'germany';
  if (mode === 'review') packId = 'europe';
  const session: SavedTourSession = {
    mode,
    packId,
    seed: raw.seed >>> 0,
    roundIndex: raw.roundIndex,
    results,
    rounds,
  };
  if (typeof raw.dailyKey === 'string') session.dailyKey = raw.dailyKey;
  return session;
}

function isSameOriginRequest(url: string): boolean {
  try {
    return new URL(url, document.baseURI).origin === window.location.origin;
  } catch {
    return false;
  }
}

export class AtlasQuestApp {
  readonly content: RootContentIndex;
  readonly cities = new Map<string, CityContent>();
  readonly landmarks = new Map<string, LandmarkContent>();
  readonly quizLandmarks: QuizLandmark[] = [];
  selectedTourPackId = 'europe';
  readonly journal: JournalStore;
  readonly sound: SoundEngine;
  readonly bundleCache: CityBundleCache;
  readonly externalRequests: string[] = [];

  view: CityView | null = null;
  screen: ScreenId = 'home';
  activeTour: ActiveTour | null = null;
  lastSummary: TourSummary | null = null;
  lastCityId: string;

  private activeModal: ModalId = null;
  private reopenJournalAfterFact = false;
  private factContext: 'tour' | 'explorer' | 'journal' = 'tour';
  private factLandmarkId: string | null = null;
  private factObjectUrl: string | null = null;
  private photoCycle: PhotoBlendCycle | null = null;
  private photoObjectUrl: string | null = null;
  private lastPhotoYaw = 0;
  private loadController: AbortController | null = null;
  private previewController: AbortController | null = null;
  private pendingRetry: (() => void) | null = null;
  private lastWrongChoiceId: string | null = null;
  private lastHintText = '';
  private lastFactNewPostcard = false;
  private confirmResetVisible = false;
  private modalReturnFocus: HTMLElement | null = null;
  private bootedPreview = false;
  private readonly contactMode: boolean;
  private readonly cityNames = new Map<string, string>();

  constructor(content: RootContentIndex, contactMode: boolean) {
    this.content = content;
    this.contactMode = contactMode;
    const reducedDefault = prefersReducedMotionDefault();
    this.journal = new JournalStore(window.localStorage, {
      contentVersion: content.contentVersion,
      reducedMotion: reducedDefault,
    });
    this.journal.load();
    this.sound = new SoundEngine(this.journal.data.settings.soundEnabled);

    for (const city of content.cities) this.cities.set(city.id, city);
    for (const lm of content.landmarks) this.landmarks.set(lm.id, lm);
    const cityNames = this.cityNames;
    for (const c of content.cities) cityNames.set(c.id, c.name);
    for (const lm of content.landmarks) {
      if (lm.status !== 'quiz-ready') continue;
      this.quizLandmarks.push(
        toQuizLandmark(
          lm,
          cityNames.get(lm.cityId) ?? lm.cityId,
          this.cities.get(lm.cityId)?.continentId ?? 'europe',
        ),
      );
    }
    this.lastCityId = content.cities[0]?.id ?? 'prague-old-town';

    if (!content.tourPacks.some((p) => p.id === this.selectedTourPackId)) {
      this.selectedTourPackId = content.tourPacks[0]?.id ?? 'europe';
    }
    const packSelect = el<HTMLSelectElement>('tour-pack-select');
    packSelect.textContent = '';
    for (const pack of content.tourPacks) {
      const opt = document.createElement('option');
      opt.value = pack.id;
      opt.textContent = pack.name;
      packSelect.appendChild(opt);
    }
    packSelect.value = this.selectedTourPackId;

    const byUrl = new Map<string, CityContent>();
    for (const city of content.cities) byUrl.set(assetUrl(city.bundlePath), city);
    this.bundleCache = new CityBundleCache({
      capacity: 2,
      baseUrl: assetUrl(''),
      loader: (url, opts) => {
        const city = byUrl.get(url);
        return loadCityBundle(url, {
          signal: opts.signal,
          ...(opts.onProgress ? { onProgress: opts.onProgress } : {}),
          verifyHashes: true,
          ...(city?.byteLength !== undefined ? { expectedByteLength: city.byteLength } : {}),
          ...(city?.sha256 !== undefined ? { expectedSha256: city.sha256 } : {}),
        });
      },
    });
  }

  async start(): Promise<void> {
    this.applySettingsSideEffects();
    this.bindUiEvents();
    this.refreshHomeUi();
    window.__atlasSession = this;

    if (this.contactMode) {
      document.title = 'Atlas Quest — Contact sheet renderer';
      el('screen-home').hidden = true;
      window.__atlasContactSheet = this.createContactSheetApi();
      return;
    }

    // Show Home immediately while an optional skyline preview loads behind it.
    const params = new URLSearchParams(location.search);
    const requestedCity = params.get('city');
    const defaultCity =
      requestedCity && this.cities.has(requestedCity)
        ? requestedCity
        : this.cities.has('prague-old-town')
          ? 'prague-old-town'
          : this.content.cities[0]!.id;
    this.lastCityId = defaultCity;
    const autostart = params.get('autostart');
    if (autostart === 'tour') {
      const seedParam = params.get('seed');
      await this.startNewTour(seedParam ? { seed: parseTourSeed(seedParam) } : {});
    } else if (autostart === 'explorer') {
      await this.startExplorer(defaultCity, params.get('landmark') ?? undefined);
    } else {
      await this.showHome(this.lastCityId);
    }
  }

  private createContactSheetApi(): ContactSheetApi {
    return {
      cities: this.content.cities.map((c) => ({ id: c.id, name: c.name })),
      quizLandmarks: this.quizLandmarks.map((l) => ({ id: l.id, cityId: l.cityId, name: l.name })),
      loadCity: async (cityId) => {
        const city = this.cities.get(cityId);
        if (!city) throw new Error(`Unknown cityId ${cityId}`);
        const bundle = await this.bundleCache.load(city);
        const next = this.createCityView(bundle, city, 'preview');
        next.renderer.prewarmMeshes(90);
        next.renderFrames(8, 0.02);
        const prev = this.view;
        this.view = next;
        prev?.dispose();
        next.start();
      },
      showPreset: (landmarkId, kind) => {
        const lm = this.landmarks.get(landmarkId);
        if (!lm || !this.view) throw new Error(`Unknown landmark or no city loaded: ${landmarkId}`);
        this.view.setReducedMotion(true);
        if (kind === 'quiz' && lm.quizCamera) {
          this.view.setQuizPreset({ ...lm.quizCamera }, { autoOrbit: false });
          this.view.setLabelsOptions({ labels: false });
        } else {
          this.view.setExplorerPreset(lm.explorerCamera, false);
          this.view.setLabelsOptions({ labels: false });
        }
        this.view.renderer.prewarmMeshes(90);
        this.view.renderFrames(16, 0.03);
        return Promise.resolve(this.view.measureLandmarkView(lm));
      },
      showOverview: async (cityId) => {
        if (!this.view || this.view.city.id !== cityId) {
          const city = this.cities.get(cityId);
          if (!city) throw new Error(`Unknown cityId ${cityId}`);
          const bundle = await this.bundleCache.load(city);
          const next = this.createCityView(bundle, city, 'preview');
          const prev = this.view;
          this.view = next;
          prev?.dispose();
          next.start();
        }
        const wb = this.cities.get(cityId)!.worldBounds;
        this.view.setExplorerPreset(
          {
            target: [(wb.minX + wb.maxX) * 0.5, 12, (wb.minZ + wb.maxZ) * 0.5],
            yaw: 0.68,
            zoomIndex: 0,
          },
          false,
        );
        this.view.setLabelsOptions({ labels: false });
        this.view.setReducedMotion(true);
        this.view.renderer.prewarmMeshes(100);
        this.view.renderFrames(20, 0.05);
      },
      evaluateQuizYaw: (landmarkId, yaw, zoomIndex) => {
        const lm = this.landmarks.get(landmarkId);
        if (!lm || !this.view) return Promise.reject(new Error(`Unknown landmark ${landmarkId}`));
        return Promise.resolve(this.view.evaluateQuizYaw(lm, yaw, zoomIndex));
      },
      showModelView: async (landmarkId, viewMode, view) => {
        if (!this.view) throw new Error('No city loaded');
        const lm = this.view.landmarks.find((l) => l.id === landmarkId);
        if (!lm) throw new Error(`Landmark ${landmarkId} not in loaded city`);
        if (view.lmrUrl) {
          const response = await fetch(view.lmrUrl, { cache: 'no-store' });
          if (!response.ok) throw new Error(`Preview LMR fetch failed: HTTP ${response.status}`);
          this.view.installPreviewLandmarkMesh(landmarkId, new Uint8Array(await response.arrayBuffer()));
        }
        this.view.setLabelsOptions({ labels: false });
        this.view.renderCustomCamera({ ...view, viewMode, landmarkId });
        this.view.renderer.gl.finish();
        return this.view.measureLandmarkView(lm);
      },
      osmContext: (landmarkId) => this.view?.osmContextForLandmark(landmarkId) ?? null,
      modelAuditInfo: (landmarkId) => {
        if (!this.view) return null;
        const lm = this.view.landmarks.find((l) => l.id === landmarkId);
        if (!lm) return null;
        const terrainY = this.view.world.terrain.height(lm.position.x, lm.position.z);
        return {
          id: lm.id,
          cityId: lm.cityId,
          position: lm.position,
          yaw: lm.model?.yaw ?? 0,
          localBounds: lm.model?.bounds ?? null,
          terrainY,
          heightDelta: lm.position.y - terrainY,
        };
      },
      cacheKeys: () => this.bundleCache.resolvedKeys(),
      gpuMeshCount: () => this.view?.renderer.gpuMeshCount ?? 0,
    };
  }

  // ---------- DOM and modal helpers ----------

  private showScreen(id: ScreenId): void {
    this.screen = id;
    el('screen-home').hidden = id !== 'home';
    el('screen-loading').hidden = id !== 'loading';
    el('screen-quiz').hidden = id !== 'quiz';
    el('screen-explorer').hidden = id !== 'explorer';
    el('screen-summary').hidden = id !== 'summary';
  }

  private openModal(id: Exclude<ModalId, null>, focusSelector?: string): void {
    if (!this.activeModal) {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body) this.modalReturnFocus = active;
    }
    for (const mid of MODAL_IDS) {
      if (mid) el(mid).hidden = mid !== id;
    }
    this.activeModal = id;
    if (id) el('quiz-photo-overlay').hidden = true;
    el(id).hidden = false;
    const target = focusSelector
      ? el(id).querySelector<HTMLElement>(focusSelector)
      : el(id).querySelector<HTMLElement>('button:not(:disabled)');
    target?.focus();
  }

  private closeAllModals(): void {
    for (const mid of MODAL_IDS) if (mid) el(mid).hidden = true;
    el('screen-explorer').classList.remove('fact-card-open');
    this.activeModal = null;
    this.reopenJournalAfterFact = false;
    if (this.factObjectUrl) {
      URL.revokeObjectURL(this.factObjectUrl);
      this.factObjectUrl = null;
    }
    if (this.modalReturnFocus && this.modalReturnFocus.isConnected) {
      this.modalReturnFocus.focus();
    }
    this.modalReturnFocus = null;
  }

  private closeFactCard(): void {
    if (this.factObjectUrl) {
      URL.revokeObjectURL(this.factObjectUrl);
      this.factObjectUrl = null;
    }
    el('fact-card').hidden = true;
    el('screen-explorer').classList.remove('fact-card-open');
    if (this.activeModal === 'fact-card') this.activeModal = null;
    if (this.reopenJournalAfterFact) {
      this.reopenJournalAfterFact = false;
      this.openJournal();
      return;
    }
    if (this.modalReturnFocus && this.modalReturnFocus.isConnected) {
      this.modalReturnFocus.focus();
    }
  }

  private announce(text: string): void {
    el('live-region').textContent = text;
  }

  private activeDialogIds(): string[] {
    return this.activeModal ? [this.activeModal] : [];
  }

  private handleEscape(): void {
    if (this.activeModal === 'fact-card') {
      this.closeFactCard();
      return;
    }
    if (this.activeModal) {
      this.closeAllModals();
      return;
    }
    if (this.screen === 'quiz' || this.screen === 'explorer') {
      this.openModal('pause-panel');
    }
  }

  // ---------- Home and loading ----------

  private findTourPack(packId: string): TourPackContent | undefined {
    return (
      this.content.tourPacks.find((p) => p.id === packId) ??
      this.content.tourPacks.find((p) => p.id === 'europe')
    );
  }

  poolForTourPack(packId: string): QuizLandmark[] {
    const pack = this.findTourPack(packId);
    if (!pack) return this.quizLandmarks;
    return landmarksForTourPack(this.content, pack)
      .filter((lm) => lm.status === 'quiz-ready')
      .map((lm) =>
        toQuizLandmark(
          lm,
          this.cityNames.get(lm.cityId) ?? lm.cityId,
          this.cities.get(lm.cityId)?.continentId ?? 'europe',
        ),
      );
  }

  allReviewPool(): QuizLandmark[] {
    return this.content.landmarks
      .filter((lm) => lm.status === 'quiz-ready' && this.cities.get(lm.cityId)?.continentId === 'europe')
      .map((lm) =>
        toQuizLandmark(
          lm,
          this.cityNames.get(lm.cityId) ?? lm.cityId,
          this.cities.get(lm.cityId)?.continentId ?? 'europe',
        ),
      );
  }

  async showHome(previewCityId?: string): Promise<void> {
    this.closeAllModals();
    this.clearQuizPhoto();
    this.loadController?.abort();
    this.loadController = null;
    this.previewController?.abort();
    const controller = new AbortController();
    this.previewController = controller;
    this.showScreen('home');
    document.title = 'Atlas Quest: Europe';
    this.refreshHomeUi();

    const city = this.cities.get(previewCityId ?? this.lastCityId) ?? this.content.cities[0]!;
    this.lastCityId = city.id;
    try {
      if (!this.view || this.view.city.id !== city.id) {
        const bundle = await this.bundleCache.load(city, { signal: controller.signal });
        if (controller.signal.aborted || this.screen !== 'home') return;
        const nextView = this.createCityView(bundle, city, 'preview');
        nextView.renderer.prewarmMeshes(90);
        const prev = this.view;
        this.view = nextView;
        prev?.dispose();
      }
      if (controller.signal.aborted || this.screen !== 'home' || !this.view) return;
      this.view.setPreviewOverview();
      this.view.renderer.prewarmMeshes(80);
      this.view.start();
      this.bootedPreview = true;
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted) return;
      // Home remains fully usable even if the decorative skyline preview fails.
      this.announce('Skyline preview unavailable. You can still start a tour or open Explorer.');
    }
  }

  private refreshHomeUi(): void {
    const saved = parseSavedSession(this.journal.data.savedSession);
    const continueBtn = el<HTMLButtonElement>('btn-continue-tour');
    continueBtn.hidden = !saved;
    if (saved) {
      continueBtn.textContent = `Continue Tour (Round ${saved.roundIndex + 1} / ${saved.rounds.length})`;
    }
    const packSelect = el<HTMLSelectElement>('tour-pack-select');
    packSelect.value = this.selectedTourPackId;
    const daily = dailyTourSeed(new Date(), this.content.contentVersion);
    el('btn-daily-tour').textContent = `Daily Tour · ${daily.key} (UTC)`;
    const pool = this.poolForTourPack(this.selectedTourPackId);
    let postcards = 0;
    for (const ql of pool) {
      if (this.journal.data.landmarks[ql.id]?.postcardUnlocked) postcards++;
    }
    const reviewCount = this.journal.data.reviewQueue.length;
    el('home-stats').textContent =
      `${postcards} / ${pool.length} postcards unlocked · ${reviewCount} landmark(s) in review list · ` +
      `${this.journal.data.completedTours.length} tour(s) completed`;
  }

  private updateLoadingProgress(progress: BundleFetchProgress, title: string, detail: string): void {
    el('loading-title').textContent = title;
    el('loading-detail').textContent = detail;
    const fill = el('loading-fill');
    const bar = el('loading-bar-wrap');
    if (progress.fraction !== null) {
      const pct = Math.round(progress.fraction * 100);
      fill.style.width = `${Math.max(3, pct)}%`;
      bar.setAttribute('aria-valuenow', String(pct));
    } else {
      fill.style.width = '40%';
      bar.removeAttribute('aria-valuenow');
    }
  }

  private resetLoadingUi(title: string, detail: string): void {
    this.updateLoadingProgress({ loadedBytes: 0, totalBytes: null, fraction: null }, title, detail);
    el('loading-error').hidden = true;
    el('loading-error').textContent = '';
    el('btn-retry-loading').hidden = true;
    el('btn-cancel-loading').hidden = false;
  }

  private showLoadingError(error: unknown, retry: () => void): void {
    if (isAbortError(error)) return;
    const message = error instanceof Error ? error.message : String(error);
    el('loading-error').textContent = `Could not load city data: ${message}`;
    el('loading-error').hidden = false;
    el('btn-retry-loading').hidden = false;
    this.pendingRetry = retry;
    this.announce(`Loading error: ${message}`);
  }

  // ---------- Tour flow ----------

  async startNewTour(
    options: {
      seed?: number;
      mode?: 'standard' | 'daily' | 'review';
      dailyKey?: string;
      reviewIds?: string[];
    } = {},
  ): Promise<void> {
    this.previewController?.abort();
    this.loadController?.abort();
    this.closeAllModals();
    const mode = options.mode ?? (options.reviewIds ? 'review' : 'standard');
    const packId = mode === 'standard' ? this.selectedTourPackId : 'europe';
    const pool = mode === 'review' ? this.allReviewPool() : this.poolForTourPack(packId);
    const seed =
      options.seed ??
      (Date.now() ^ Math.imul(hash32(String(Math.floor(performance.now()))), 0x85ebca6b)) >>> 0;
    const reviewIds =
      options.reviewIds?.filter((id) => this.landmarks.get(id)?.status === 'quiz-ready') ?? [];
    if (mode === 'review' && reviewIds.length === 0) {
      this.openJournal();
      return;
    }
    const planOptions: Parameters<typeof createTourPlan>[0] = {
      landmarks: pool,
      seed,
      rounds: mode === 'review' ? Math.min(10, reviewIds.length) : 10,
      reviewLandmarkIds: reviewIds,
      recentLandmarkIds: mode === 'review' ? [] : this.journal.data.recentLandmarks,
    };
    if (mode === 'review') planOptions.questionTypes = ['landmark'];
    const plan = createTourPlan(planOptions);
    const postcardsBefore = new Set<string>();
    for (const [id, entry] of Object.entries(this.journal.data.landmarks)) {
      if (entry.postcardUnlocked) postcardsBefore.add(id);
    }
    this.activeTour = {
      mode,
      packId,
      pool,
      seed,
      ...(options.dailyKey ? { dailyKey: options.dailyKey } : {}),
      plan,
      roundIndex: 0,
      results: [],
      round: null,
      postcardsBefore,
    };
    this.persistTourSession(0);
    await this.enterRound(0);
  }

  private persistTourSession(roundIndexOverride?: number): void {
    const tour = this.activeTour;
    if (!tour) {
      this.journal.setSavedSession(null);
      return;
    }
    const session: SavedTourSession = {
      mode: tour.mode,
      packId: tour.packId,
      seed: tour.seed,
      ...(tour.dailyKey ? { dailyKey: tour.dailyKey } : {}),
      roundIndex: roundIndexOverride ?? tour.roundIndex,
      results: tour.results,
      rounds: tour.plan.rounds,
    };
    this.journal.setSavedSession(session as unknown as Record<string, unknown>);
  }

  continueSavedTour(): void {
    const saved = parseSavedSession(this.journal.data.savedSession);
    if (!saved) {
      if (this.journal.data.savedSession) this.journal.setSavedSession(null);
      this.refreshHomeUi();
      return;
    }
    const pool = saved.mode === 'review' ? this.allReviewPool() : this.poolForTourPack(saved.packId);
    const poolIds = new Set(pool.map((l) => l.id));
    // Validate that referenced landmarks are still quiz-ready and in the pack pool (except review).
    if (
      !saved.rounds.every(
        (r) =>
          this.landmarks.get(r.landmarkId)?.status === 'quiz-ready' &&
          (saved.mode === 'review' || poolIds.has(r.landmarkId)),
      )
    ) {
      this.journal.setSavedSession(null);
      this.refreshHomeUi();
      return;
    }
    this.previewController?.abort();
    this.closeAllModals();
    const postcardsBefore = new Set<string>();
    for (const [id, entry] of Object.entries(this.journal.data.landmarks)) {
      if (entry.postcardUnlocked) postcardsBefore.add(id);
    }
    this.activeTour = {
      mode: saved.mode,
      packId: saved.packId,
      pool,
      seed: saved.seed,
      ...(saved.dailyKey ? { dailyKey: saved.dailyKey } : {}),
      plan: { seed: saved.seed, rounds: saved.rounds },
      roundIndex: saved.roundIndex,
      results: saved.results,
      round: null,
      postcardsBefore,
    };
    void this.enterRound(saved.roundIndex);
  }

  private createCityView(
    bundle: Atp1Bundle,
    city: CityContent,
    modeHint: 'quiz' | 'explorer' | 'preview',
  ): CityView {
    const cityLandmarks = this.content.landmarks.filter((lm) => lm.cityId === city.id);
    const s = this.journal.data.settings;
    const canvas = el<HTMLCanvasElement>('world-canvas');
    const overlay = el<HTMLCanvasElement>('overlay-canvas');
    const view = new CityView(bundle, city, cityLandmarks, canvas, overlay, {
      reducedMotion: s.reducedMotion,
      labelsEnabled: modeHint === 'explorer' ? s.labelsEnabled : false,
      localNamesEnabled: s.localNamesEnabled,
      minimapEnabled: modeHint === 'explorer' ? s.minimapEnabled : false,
      onLandmarkPicked: (id) => {
        if (this.screen === 'explorer') this.onExplorerLandmarkPicked(id);
      },
    });
    view.onFrame = (yaw, dt) => this.updateQuizPhotoBlend(yaw, dt);
    return view;
  }

  private clearQuizPhoto(): void {
    if (this.photoObjectUrl) {
      URL.revokeObjectURL(this.photoObjectUrl);
      this.photoObjectUrl = null;
    }
    this.photoCycle = null;
    el('quiz-photo-overlay').hidden = true;
  }

  /** Loads the current round's pre-bundled reference WebP and resets its blend cycle. */
  private setupQuizPhotoForRound(lm: LandmarkContent): void {
    this.clearQuizPhoto();
    this.updatePhotoToggleUi();
    const image = lm.image;
    if (!image || !this.view || !this.view.bundle.has(image.section)) return;
    try {
      const bytes = this.view.bundle.section(image.section);
      this.photoObjectUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/webp' }));
      const img = el<HTMLImageElement>('quiz-photo-image');
      img.src = this.photoObjectUrl;
      // Keep alt neutral so screen readers do not reveal the quiz answer.
      img.alt = 'Reference photograph of the subject for comparison';
      el('quiz-photo-credit').textContent = `${image.author} · ${image.license}`;
      this.photoCycle = new PhotoBlendCycle(undefined, this.journal.data.settings.reducedMotion);
      this.lastPhotoYaw = this.view.snapshotInfo.cameraYaw;
    } catch {
      this.photoCycle = null;
    }
  }

  private updatePhotoToggleUi(): void {
    const on = this.journal.data.settings.photoBlendEnabled;
    const btn = el<HTMLButtonElement>('btn-quiz-photo-toggle');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Photo blend: on' : 'Photo blend: off';
  }

  private updateQuizPhotoBlend(cameraYaw: number, dt: number): void {
    const overlay = el('quiz-photo-overlay');
    let yawDelta = cameraYaw - this.lastPhotoYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.lastPhotoYaw = cameraYaw;

    if (
      !this.photoCycle ||
      !this.journal.data.settings.photoBlendEnabled ||
      this.screen !== 'quiz' ||
      !this.activeTour ||
      this.activeModal
    ) {
      if (!overlay.hidden) overlay.hidden = true;
      return;
    }

    const state = this.photoCycle.step(dt, yawDelta);
    overlay.dataset.phase = state.phase;
    if (state.opacity <= 0.004 && state.phase === 'idle') {
      overlay.hidden = true;
      return;
    }
    overlay.hidden = false;
    overlay.style.opacity = state.opacity.toFixed(3);
    el('quiz-photo-progress-bar').style.width = `${Math.round(state.progress * 100)}%`;
  }

  private async enterRound(roundIndex: number): Promise<void> {
    const tour = this.activeTour;
    if (!tour || !tour.plan.rounds[roundIndex]) return;
    tour.roundIndex = roundIndex;
    tour.round = null;
    this.lastWrongChoiceId = null;
    this.lastHintText = '';
    this.loadController?.abort();
    this.previewController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    this.closeAllModals();
    this.resetLoadingUi('Preparing your next stop…', 'Downloading and verifying city bundle');
    this.showScreen('loading');
    document.title = 'Atlas Quest — Grand Tour';

    const planned = tour.plan.rounds[roundIndex];
    const city = this.cities.get(planned.cityId)!;
    const lm = this.landmarks.get(planned.landmarkId)!;

    try {
      const bundle = await this.bundleCache.load(city, {
        signal: controller.signal,
        onProgress: (p) => {
          if (this.loadController !== controller) return;
          this.updateLoadingProgress(
            p,
            'Preparing your next stop…',
            p.fraction !== null
              ? `Downloading city data: ${formatBytes(p.loadedBytes)}${p.totalBytes ? ` / ${formatBytes(p.totalBytes)}` : ''}`
              : `Downloading city data: ${formatBytes(p.loadedBytes)}`,
          );
        },
      });
      if (controller.signal.aborted || this.loadController !== controller) return;
      this.updateLoadingProgress(
        { loadedBytes: bundle.byteLength, totalBytes: bundle.byteLength, fraction: 0.96 },
        'Preparing your next stop…',
        'Building landmark and nearby city geometry…',
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (controller.signal.aborted || this.loadController !== controller) return;

      this.installViewSync(bundle, city, lm.quizCamera!);
      if (controller.signal.aborted || this.loadController !== controller) return;

      const round = new RoundController(
        tour.pool,
        planned,
        this.journal.data.settings.choiceCount,
        new SeededRandom(roundSeed(tour.seed, roundIndex)),
      );
      tour.round = round;
      tour.roundIndex = roundIndex;
      this.lastCityId = city.id;
      this.persistTourSession(roundIndex);
      this.showScreen('quiz');
      this.renderQuizHud();
      this.setupQuizPhotoForRound(lm);
      this.announce(
        `Round ${roundIndex + 1} of ${tour.plan.rounds.length}. ${
          planned.questionType === 'landmark' ? 'Which landmark is this?' : 'Which city are you in?'
        }`,
      );
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted || this.loadController !== controller) return;
      this.showLoadingError(error, () => {
        void this.enterRound(roundIndex);
      });
    }
  }

  private installViewSync(
    bundle: Atp1Bundle,
    city: CityContent,
    quizPreset: NonNullable<LandmarkContent['quizCamera']>,
  ): void {
    const next = this.createCityView(bundle, city, 'quiz');
    next.setQuizPreset(quizPreset, { autoOrbit: !this.journal.data.settings.reducedMotion });
    next.renderer.prewarmMeshes(100);
    next.renderFrames(10, 0.03);
    const prev = this.view;
    this.view = next;
    prev?.dispose();
    next.start();
  }

  private answerCurrentChoice(choiceId: string): void {
    const tour = this.activeTour;
    if (!tour || !tour.round || this.screen !== 'quiz') return;
    const round = tour.round;
    if (round.phase !== 'answering') return;
    if (round.eliminatedChoiceIds.includes(choiceId)) return;

    const lm = round.target as unknown as LandmarkContent;
    const fullLm = this.landmarks.get(round.target.id)!;
    const hadPostcard = Boolean(this.journal.data.landmarks[fullLm.id]?.postcardUnlocked);
    const outcome = round.submit(choiceId);
    const labelOf = (id: string): string => round.choices.find((c) => c.id === id)?.label ?? id;

    if (outcome.status === 'incorrect-retry') {
      this.lastWrongChoiceId = choiceId;
      this.sound.play('wrong');
      const msg = `Not quite: "${labelOf(choiceId)}" is incorrect and has been ruled out. You have one retry — hints never block progress.`;
      const fb = el('quiz-feedback');
      fb.textContent = `✗ ${msg}`;
      fb.className = 'feedback warn';
      this.renderQuizHud();
      this.announce(msg);
      return;
    }

    const result = round.result!;
    tour.results.push(result);
    this.journal.recordLandmarkResult(result.landmarkId, {
      points: result.points,
      outcome: result.outcome,
      isReview: tour.mode === 'review',
    });
    this.lastFactNewPostcard =
      !hadPostcard && Boolean(this.journal.data.landmarks[result.landmarkId]?.postcardUnlocked);

    if (result.outcome === 'revealed') {
      this.sound.play('reveal');
      const fb = el('quiz-feedback');
      fb.textContent = `Answer revealed: ${this.landmarks.get(fullLm.id)?.name ?? fullLm.name} — added to your review list.`;
      fb.className = 'feedback warn';
    } else {
      this.sound.play(this.lastFactNewPostcard ? 'postcard' : 'correct');
      const fb = el('quiz-feedback');
      fb.textContent = `✓ Correct! +${result.points} points${this.lastFactNewPostcard ? ' · New postcard unlocked!' : ''}`;
      fb.className = 'feedback good';
    }
    void lm;
    const lastRound = tour.roundIndex + 1 >= tour.plan.rounds.length;
    if (lastRound) this.journal.setSavedSession(null);
    else this.persistTourSession(tour.roundIndex + 1);

    this.renderQuizHud();
    this.openFactCard(fullLm, {
      context: 'tour',
      outcome: { kind: result.outcome, points: result.points },
      newPostcard: this.lastFactNewPostcard,
    });
    this.preloadNextCity();
  }

  private preloadNextCity(): void {
    const tour = this.activeTour;
    if (!tour) return;
    const nextPlanned = tour.plan.rounds[tour.roundIndex + 1];
    if (!nextPlanned) return;
    const nextCity = this.cities.get(nextPlanned.cityId);
    if (nextCity) this.bundleCache.preload(nextCity);
  }

  useHint(): void {
    const round = this.activeTour?.round;
    if (!round || round.phase !== 'answering' || this.screen !== 'quiz') return;
    const hint = round.useHint();
    if (!hint) {
      this.announce('All three hints have been used. Hints never block progress.');
      return;
    }
    this.sound.play('hint');
    const lm = this.landmarks.get(round.target.id)!;
    this.lastHintText = hint.text;
    void lm;
    this.renderQuizHud();
    const note = `${hint.text} Hints affect score only: maximum first-answer score is now 60 points.`;
    this.announce(note);
  }

  private renderQuizHud(): void {
    const tour = this.activeTour;
    if (!tour || !tour.round) return;
    const round = tour.round;
    const questionType: QuestionType = round.planned.questionType;
    el('quiz-prompt').textContent =
      questionType === 'landmark' ? 'Which landmark is this?' : 'Which city are you in?';
    const modeBadge = tour.mode === 'daily' ? ' · Daily' : tour.mode === 'review' ? ' · Review' : '';
    el('quiz-round').textContent = `Round ${tour.roundIndex + 1} / ${tour.plan.rounds.length}${modeBadge}`;
    const score = tour.results.reduce((sum, r) => sum + r.points, 0);
    el('quiz-score').textContent = `Score ${score}`;

    const container = el('quiz-choices');
    container.textContent = '';
    const finished = round.phase === 'finished';
    for (let i = 0; i < round.choices.length; i++) {
      const choice = round.choices[i]!;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice-button';
      button.dataset.choiceId = choice.id;
      button.dataset.index = String(i);

      const badge = document.createElement('span');
      badge.className = 'key-badge';
      badge.textContent = String(i + 1);
      badge.setAttribute('aria-hidden', 'true');
      button.appendChild(badge);

      const text = document.createElement('span');
      text.textContent = choice.label;
      button.appendChild(text);

      const status = document.createElement('span');
      status.className = 'choice-status';
      const eliminated = round.eliminatedChoiceIds.includes(choice.id);
      if (finished) {
        button.disabled = true;
        if (choice.id === round.correctChoiceId) {
          button.classList.add('correct');
          status.textContent = '✓ Correct answer';
        } else if (choice.id === this.lastWrongChoiceId) {
          button.classList.add('incorrect');
          status.textContent = '✗ Incorrect';
        } else if (eliminated) {
          button.classList.add('eliminated');
          status.textContent = 'Eliminated';
        }
      } else if (eliminated) {
        button.disabled = true;
        if (choice.id === this.lastWrongChoiceId) {
          button.classList.add('incorrect');
          status.textContent = '✗ Incorrect — ruled out';
        } else {
          button.classList.add('eliminated');
          status.textContent = '— Eliminated';
        }
      }
      button.appendChild(status);
      if (!button.disabled) {
        button.setAttribute('aria-label', `Choice ${i + 1}: ${choice.label}`);
      }
      button.addEventListener('click', () => this.answerCurrentChoice(choice.id));
      container.appendChild(button);
    }

    const hintBtn = el<HTMLButtonElement>('btn-hint');
    hintBtn.disabled = finished || round.hintsUsed >= 3;
    const nextHintNames = ['architectural detail', 'specific clue', 'eliminate two choices'];
    hintBtn.textContent =
      round.hintsUsed >= 3
        ? 'Hints used (3/3)'
        : `Hint (${round.hintsUsed}/3): ${nextHintNames[round.hintsUsed]}`;

    const hintBox = el('hint-feedback');
    if (this.lastHintText) {
      hintBox.hidden = false;
      hintBox.textContent = `Hint: ${this.lastHintText}`;
    } else {
      hintBox.hidden = true;
    }

    el('btn-quiz-continue').hidden = !finished;
    el('btn-quiz-continue').textContent =
      tour.roundIndex + 1 >= tour.plan.rounds.length ? 'See tour summary →' : 'Continue to next stop →';
  }

  private advanceTour(): void {
    const tour = this.activeTour;
    if (!tour) {
      void this.showHome();
      return;
    }
    const next = tour.roundIndex + 1;
    if (next >= tour.plan.rounds.length) {
      this.finishTour();
      return;
    }
    tour.roundIndex = next;
    tour.round = null;
    this.persistTourSession(next);
    void this.enterRound(next);
  }

  private finishTour(): void {
    const tour = this.activeTour;
    if (!tour) return;
    this.closeAllModals();
    const totalPoints = tour.results.reduce((sum, r) => sum + r.points, 0);
    const firstAttemptCount = tour.results.filter((r) => r.outcome === 'correct-first').length;
    const newPostcardNames: string[] = [];
    for (const r of tour.results) {
      if (
        !tour.postcardsBefore.has(r.landmarkId) &&
        this.journal.data.landmarks[r.landmarkId]?.postcardUnlocked &&
        !newPostcardNames.includes(this.landmarks.get(r.landmarkId)?.name ?? r.landmarkId)
      )
        newPostcardNames.push(this.landmarks.get(r.landmarkId)?.name ?? r.landmarkId);
    }
    const id = `tour-${Date.now().toString(36)}-${tour.seed.toString(36)}`;
    this.journal.recordTourCompletion({
      id,
      seed: tour.seed,
      completedAt: new Date().toISOString(),
      totalPoints,
      firstAttemptCount,
      rounds: tour.results.length,
      landmarkIds: tour.results.map((r) => r.landmarkId),
      packId: tour.packId,
      ...(tour.dailyKey ? { dailyKey: tour.dailyKey } : {}),
    });
    this.journal.setSavedSession(null);
    const title =
      tour.mode === 'review'
        ? 'Review session complete'
        : tour.mode === 'daily'
          ? `Daily Tour complete · ${tour.dailyKey ?? ''}`
          : 'Grand Tour complete';
    this.lastSummary = {
      title,
      totalPoints,
      firstAttemptCount,
      rounds: tour.results.length,
      newPostcardNames,
      missedLandmarkIds: this.journal.data.reviewQueue.map((e) => e.landmarkId),
      lastCityId: this.lastCityId,
      mode: tour.mode,
    };
    el('summary-title').textContent = title;
    el('summary-score').textContent = `${totalPoints} points`;
    el('summary-first-attempt').textContent =
      `${firstAttemptCount} / ${tour.results.length} landmarks identified on the first attempt (unassisted).`;
    el('summary-postcards').textContent =
      newPostcardNames.length > 0
        ? `▣ New postcards: ${newPostcardNames.join(', ')}`
        : '▣ No new postcards this time — replay missed landmarks to collect theirs.';

    const route = el('summary-route');
    route.textContent = '';
    for (const r of tour.results) {
      const li = document.createElement('li');
      const lm = this.landmarks.get(r.landmarkId);
      const cityName = this.cities.get(lm?.cityId ?? '')?.name ?? '';
      const mark = r.outcome === 'correct-retry' ? '↻' : r.outcome === 'revealed' ? '◆' : '✓';
      const outcomeLabel =
        r.outcome === 'correct-first'
          ? 'First attempt'
          : r.outcome === 'correct-assisted'
            ? 'With hint'
            : r.outcome === 'correct-retry'
              ? 'Correct on retry'
              : 'Revealed (in review list)';
      li.textContent = `${mark} ${lm?.name ?? r.landmarkId}${cityName ? ` (${cityName})` : ''} — ${outcomeLabel}, ${r.points} pts`;
      route.appendChild(li);
    }
    el<HTMLButtonElement>('btn-summary-review').hidden = this.journal.data.reviewQueue.length === 0;
    this.activeTour = null;
    this.showScreen('summary');
    this.refreshHomeUi();
    if (this.view) {
      this.view.setPreviewOverview();
    }
    announceSummary(this.announce.bind(this), title, totalPoints);
  }

  // ---------- Fact cards ----------

  private openFactCard(
    lm: LandmarkContent,
    options: {
      context: 'tour' | 'explorer' | 'journal';
      outcome?: { kind: OutcomeKind; points: number };
      newPostcard?: boolean;
    },
  ): void {
    this.factContext = options.context;
    this.factLandmarkId = lm.id;
    if (this.factObjectUrl) {
      URL.revokeObjectURL(this.factObjectUrl);
      this.factObjectUrl = null;
    }
    el('fact-title').textContent = lm.name;
    el('fact-local-name').textContent = lm.localName ? `Local name: ${lm.localName}` : '';
    const city = this.cities.get(lm.cityId);
    el('fact-meta').textContent =
      `${city?.name ?? lm.cityId} · ${countryName(lm.countryCode)} · ${formatCategory(lm.category)}`;
    el('fact-summary').textContent = lm.summary;
    el('fact-fact-text').textContent = lm.fact;

    const banner = el('fact-outcome');
    if (options.outcome) {
      banner.hidden = false;
      const { kind, points } = options.outcome;
      if (kind === 'correct-first') {
        banner.className = 'outcome-banner correct';
        banner.textContent = `✓ Correct on your first attempt (no hints) — +${points} points.`;
      } else if (kind === 'correct-assisted') {
        banner.className = 'outcome-banner correct';
        banner.textContent = `✓ Correct with a hint — +${points} points.`;
      } else if (kind === 'correct-retry') {
        banner.className = 'outcome-banner correct';
        banner.textContent = `✓ Correct on your retry — +${points} points.`;
      } else {
        banner.className = 'outcome-banner revealed';
        banner.textContent = `◆ Answer revealed — 0 points. This landmark has been added to your review list (still visited!).`;
      }
    } else {
      banner.hidden = true;
    }
    el('fact-postcard-badge').hidden = !options.newPostcard;

    const figure = el('fact-figure');
    if (lm.image) {
      try {
        const bytes =
          this.view?.bundle.section(lm.image.section) ??
          this.bundleCache.peek(city?.id ?? '')?.section(lm.image.section);
        if (bytes) {
          this.factObjectUrl = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/webp' }));
          const img = el<HTMLImageElement>('fact-image');
          img.src = this.factObjectUrl;
          img.alt = lm.image.alt;
          el('fact-image-credit').textContent = `${lm.image.author} · ${lm.image.license}`;
          figure.hidden = false;
        } else figure.hidden = true;
      } catch {
        figure.hidden = true;
      }
    } else figure.hidden = true;

    const sources = el('fact-sources');
    sources.textContent = '';
    for (const s of lm.sources) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.title ? `${s.type}: ${s.title}` : `${s.type}: source page`;
      li.appendChild(a);
      const meta = document.createElement('span');
      meta.textContent = ` — ${s.license}${s.revision ? ` (revision ${s.revision})` : ''} (opened offline; link optional)`;
      li.appendChild(meta);
      sources.appendChild(li);
    }

    el('btn-fact-continue').textContent =
      options.context === 'tour'
        ? this.activeTour && this.activeTour.roundIndex + 1 >= this.activeTour.plan.rounds.length
          ? 'See tour summary →'
          : 'Continue to next stop →'
        : 'Close fact card';
    el('btn-fact-explore').hidden = options.context === 'explorer';
    const card = el('fact-card');
    const dockRight = options.context === 'explorer';
    el('screen-explorer').classList.toggle('fact-card-open', dockRight);
    card.classList.toggle('docked-right', dockRight);
    card.setAttribute('aria-modal', dockRight ? 'false' : 'true');
    this.openModal('fact-card', '#btn-fact-close');
    if (dockRight) this.keepExplorerLandmarkVisible(lm, false);
    this.announce(`${lm.name}. ${lm.localName}. ${lm.summary}`);
  }

  // ---------- City Explorer ----------

  async startExplorer(cityId?: string, focusLandmarkId?: string): Promise<void> {
    this.loadController?.abort();
    this.previewController?.abort();
    const controller = new AbortController();
    this.loadController = controller;
    const city = this.cities.get(cityId ?? this.lastCityId) ?? this.content.cities[0]!;
    this.lastCityId = city.id;
    this.closeAllModals();
    this.resetLoadingUi(`Loading ${city.name}…`, 'Downloading and verifying city bundle for City Explorer');
    this.showScreen('loading');
    document.title = `Atlas Quest — City Explorer · ${city.name}`;

    try {
      const bundle = await this.bundleCache.load(city, {
        signal: controller.signal,
        onProgress: (p) => {
          if (this.loadController !== controller) return;
          this.updateLoadingProgress(
            p,
            `Loading ${city.name}…`,
            `${formatBytes(p.loadedBytes)} loaded and verified`,
          );
        },
      });
      if (controller.signal.aborted || this.loadController !== controller) return;
      this.installViewExplorer(bundle, city, focusLandmarkId);
      if (controller.signal.aborted || this.loadController !== controller) return;
      this.showScreen('explorer');
      this.populateExplorerCityControls(city, focusLandmarkId ?? null);
      this.announce(`Exploring ${city.name}. Use labels or the landmark list to open fact cards.`);
    } catch (error) {
      if (isAbortError(error) || controller.signal.aborted || this.loadController !== controller) return;
      this.showLoadingError(error, () => {
        void this.startExplorer(city.id, focusLandmarkId);
      });
    }
  }

  private installViewExplorer(bundle: Atp1Bundle, city: CityContent, focusLandmarkId?: string): void {
    const view = this.createCityView(bundle, city, 'explorer');
    const focus = focusLandmarkId ? this.landmarks.get(focusLandmarkId) : undefined;
    if (focus) view.setExplorerPreset(focus.explorerCamera, false);
    else {
      view.setExplorerPreset(landmarkClusterOverview(city.id, this.content.landmarks), false);
    }
    if (focusLandmarkId) view.setSelectedLandmark(focusLandmarkId);
    view.renderer.prewarmMeshes(100);
    view.renderFrames(10, 0.03);
    const previous = this.view;
    this.view = view;
    previous?.dispose();
    view.start();
  }

  private populateExplorerCityControls(city: CityContent, selectedLandmarkId: string | null): void {
    const select = el<HTMLSelectElement>('explorer-city-select');
    select.textContent = '';
    for (const c of this.content.cities) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      select.appendChild(opt);
    }
    select.value = city.id;

    const list = el('explorer-landmark-list');
    list.textContent = '';
    const items = this.content.landmarks
      .filter((lm) => lm.cityId === city.id && lm.status !== 'disabled' && lm.status !== 'candidate')
      .sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
    for (const lm of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn explorer-landmark-item';
      button.dataset.landmarkId = lm.id;
      button.setAttribute('role', 'listitem');
      button.textContent = `${lm.id === selectedLandmarkId ? '★ ' : ''}${lm.name}`;
      button.addEventListener('click', () => {
        this.onExplorerLandmarkPicked(lm.id, true);
      });
      list.appendChild(button);
    }
    this.syncExplorerToggleButtons();
    el('explorer-status').textContent = focusStatusText(
      selectedLandmarkId ? this.landmarks.get(selectedLandmarkId)?.name : undefined,
      city.name,
    );
  }

  private syncExplorerToggleButtons(): void {
    const s = this.journal.data.settings;
    const b = el<HTMLButtonElement>('btn-toggle-local-names');
    b.setAttribute('aria-pressed', String(s.localNamesEnabled));
    b.textContent = `Local names: ${s.localNamesEnabled ? 'on' : 'off'}`;
  }

  private onExplorerLandmarkPicked(landmarkId: string, focusCamera = false): void {
    const lm = this.landmarks.get(landmarkId);
    if (!lm || !this.view) return;
    this.view.setSelectedLandmark(lm.id);
    if (focusCamera) {
      this.view.setExplorerPreset(lm.explorerCamera, true);
      this.view.renderFrames(8, 0.05);
    }
    el('explorer-status').textContent = focusStatusText(lm.name, this.view.city.name);
    for (const item of el('explorer-landmark-list').querySelectorAll<HTMLButtonElement>(
      '.explorer-landmark-item',
    )) {
      item.classList.toggle('selected', item.dataset.landmarkId === lm.id);
      item.textContent = `${item.dataset.landmarkId === lm.id ? '★ ' : ''}${this.landmarks.get(item.dataset.landmarkId ?? '')?.name ?? ''}`;
    }
    this.openFactCard(lm, { context: 'explorer' });
    if (focusCamera) this.keepExplorerLandmarkVisible(lm, true);
  }

  /**
   * Nudges the camera target when a selected Explorer landmark would sit behind the right-docked
   * fact card (or the left Explorer panel), placing it in the clear area between the two panels.
   */
  private keepExplorerLandmarkVisible(lm: LandmarkContent, forceCenterFreeArea: boolean): void {
    if (!this.view || this.view.mode !== 'explorer') return;
    let wx = lm.position.x;
    let wy = lm.position.y + 12;
    let wz = lm.position.z;
    if (lm.model) {
      const b = lm.model.bounds;
      const lx = (b.min[0] + b.max[0]) * 0.5;
      const ly = (b.min[1] + b.max[1]) * 0.45;
      const lz = (b.min[2] + b.max[2]) * 0.5;
      const yaw = lm.model.yaw ?? 0;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      wx = lm.position.x + lx * c + lz * s;
      wy = lm.position.y + ly;
      wz = lm.position.z - lx * s + lz * c;
    }
    const [px, py] = this.view.renderer.project([wx, wy, wz]);
    const cardRect = el('fact-card').getBoundingClientRect();
    const panel = el('screen-explorer').querySelector<HTMLElement>('.explorer-panel');
    const panelRect = panel?.getBoundingClientRect();
    const panelRight = panel && panelRect && getComputedStyle(panel).display !== 'none' ? panelRect.right : 0;
    const behindCard = px > cardRect.left - 24 && py < cardRect.bottom + 20;
    const behindPanel = px < panelRight + 20;
    if (!forceCenterFreeArea && !behindCard && !behindPanel) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const bottomSheet = cardRect.width > width * 0.65 && cardRect.top > height * 0.2;
    if (bottomSheet) {
      const freeBottom = Math.max(96, cardRect.top - 16);
      this.view.centerWorldPointAtScreen([wx, wy, wz], width * 0.5, Math.max(56, freeBottom * 0.48));
      return;
    }

    const freeLeft = Math.min(Math.max(0, panelRight + 24), width * 0.4);
    const freeRight = Math.max(freeLeft + 80, Math.min(width, cardRect.left - 24));
    const targetX = Math.min(freeRight - 16, (freeLeft + freeRight) / 2);
    const targetY = Math.max(80, height * 0.42);
    this.view.centerWorldPointAtScreen([wx, wy, wz], targetX, targetY);
  }

  // ---------- Journal and settings ----------

  openJournal(): void {
    if (this.activeModal && this.activeModal !== 'fact-card') {
      // Re-render content while switching cleanly.
    }
    let unlocked = 0;
    for (const lm of this.quizLandmarks) if (this.journal.data.landmarks[lm.id]?.postcardUnlocked) unlocked++;
    el('journal-stats').textContent =
      `${unlocked} of ${this.quizLandmarks.length} quiz-ready postcards collected · ${this.journal.data.reviewQueue.length} in review list · ` +
      `${this.journal.data.completedTours.length} completed tour(s)`;

    const reviewList = el('journal-review-list');
    reviewList.textContent = '';
    const reviewEntries = this.journal.data.reviewQueue;
    el<HTMLButtonElement>('btn-practise-review').disabled = reviewEntries.length === 0;
    if (reviewEntries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent =
        'Your review list is empty. Landmarks revealed after two misses are listed here for easy review.';
      reviewList.appendChild(empty);
    }
    for (const entry of reviewEntries) {
      const lm = this.landmarks.get(entry.landmarkId);
      if (!lm) continue;
      const row = document.createElement('div');
      row.className = 'review-item';
      row.dataset.landmarkId = lm.id;
      const info = document.createElement('div');
      info.className = 'review-item-info';
      info.textContent = `${lm.name} — ${this.cities.get(lm.cityId)?.name ?? ''} (missed ${entry.missedCount}×)`;
      row.appendChild(info);
      const factBtn = document.createElement('button');
      factBtn.type = 'button';
      factBtn.className = 'btn small';
      factBtn.textContent = 'Review fact card';
      factBtn.addEventListener('click', () => {
        this.reopenJournalAfterFact = true;
        this.openFactCard(lm, { context: 'journal' });
      });
      row.appendChild(factBtn);
      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'btn small';
      expBtn.textContent = 'Open in Explorer';
      expBtn.addEventListener('click', () => {
        void this.startExplorer(lm.cityId, lm.id);
      });
      row.appendChild(expBtn);
      reviewList.appendChild(row);
    }

    const grid = el('journal-postcards');
    grid.textContent = '';
    for (const ql of this.quizLandmarks) {
      const lm = this.landmarks.get(ql.id)!;
      const progress = this.journal.data.landmarks[lm.id];
      const card = document.createElement('div');
      card.className = `postcard${progress?.postcardUnlocked ? '' : ' locked'}`;
      const title = document.createElement('div');
      title.className = 'postcard-title';
      title.textContent = progress?.postcardUnlocked ? `▣ ${lm.name}` : '◇ Undiscovered postcard';
      card.appendChild(title);
      const sub = document.createElement('p');
      sub.className = 'muted';
      sub.textContent = progress?.postcardUnlocked
        ? `${this.cities.get(lm.cityId)?.name ?? ''} · Best ${progress.bestPoints} pts`
        : `${this.cities.get(lm.cityId)?.name ?? ''} · Identify it in a Grand Tour to unlock`;
      card.appendChild(sub);
      if (progress?.postcardUnlocked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn small';
        btn.textContent = 'Read postcard & fact';
        btn.addEventListener('click', () => {
          this.reopenJournalAfterFact = true;
          this.openFactCard(lm, { context: 'journal' });
        });
        card.appendChild(btn);
      }
      grid.appendChild(card);
    }

    const history = el('journal-history');
    history.textContent = '';
    if (this.journal.data.completedTours.length === 0) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'Complete a Grand Tour to record your route and daily-tour results here.';
      history.appendChild(p);
    } else {
      for (const t of this.journal.data.completedTours.slice(0, 10)) {
        const row = document.createElement('div');
        row.textContent = `${new Date(t.completedAt).toLocaleDateString()} · ${t.totalPoints} pts · ${t.firstAttemptCount}/${t.rounds} first attempts · seed ${t.seed}${t.dailyKey ? ` · Daily ${t.dailyKey}` : ''}`;
        history.appendChild(row);
      }
    }
    this.openModal('panel-journal');
  }

  openSettings(): void {
    this.confirmResetVisible = false;
    el('btn-confirm-reset').hidden = true;
    this.syncSettingsForm();
    this.openModal('panel-settings');
  }

  private syncSettingsForm(): void {
    const s = this.journal.data.settings;
    el<HTMLInputElement>('setting-reduced-motion').checked = s.reducedMotion;
    el<HTMLInputElement>('setting-sound').checked = s.soundEnabled;
    el<HTMLInputElement>('setting-photo-blend').checked = s.photoBlendEnabled;
    el<HTMLSelectElement>('setting-text-scale').value = s.textScale;
  }

  private applySettingsFromForm(): void {
    const textRaw = el<HTMLSelectElement>('setting-text-scale').value;
    const textScale = textRaw === 'large' || textRaw === 'extra-large' ? textRaw : 'normal';
    this.journal.updateSettings({
      choiceCount: 5,
      reducedMotion: el<HTMLInputElement>('setting-reduced-motion').checked,
      soundEnabled: el<HTMLInputElement>('setting-sound').checked,
      photoBlendEnabled: el<HTMLInputElement>('setting-photo-blend').checked,
      textScale,
    });
    this.applySettingsSideEffects();
  }

  private applySettingsSideEffects(): void {
    const s = this.journal.data.settings;
    document.documentElement.dataset.textScale = s.textScale;
    document.documentElement.dataset.reducedMotion = String(s.reducedMotion);
    this.sound.setEnabled(s.soundEnabled);
    this.view?.setReducedMotion(s.reducedMotion);
    this.photoCycle?.setReducedMotion(s.reducedMotion);
    this.updatePhotoToggleUi();
    if (!s.photoBlendEnabled) el('quiz-photo-overlay').hidden = true;
    this.view?.setLabelsOptions({
      labels: s.labelsEnabled,
      localNames: s.localNamesEnabled,
      minimap: s.minimapEnabled,
    });
    this.syncExplorerToggleButtons();
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        this.announce('Exited fullscreen.');
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        this.announce('Entered fullscreen.');
      } else {
        this.announce('Fullscreen is not supported by this browser or embed.');
      }
    } catch {
      // Embed iframes without allowfullscreen reject the request: keep playing normally.
      this.announce('Fullscreen is unavailable in this embed; continuing in windowed mode.');
    }
  }

  private startReviewFromQueue(): void {
    const ids = this.journal.data.reviewQueue.map((e) => e.landmarkId);
    void this.startNewTour({ mode: 'review', reviewIds: ids, seed: hash32(`review:${ids.join(',')}`) });
  }

  // ---------- Event wiring ----------

  private bindUiEvents(): void {
    el('tour-pack-select').addEventListener('change', () => {
      this.selectedTourPackId = el<HTMLSelectElement>('tour-pack-select').value;
      this.refreshHomeUi();
    });
    el('btn-new-tour').addEventListener('click', () => {
      this.sound.unlock();
      void this.startNewTour();
    });
    el('btn-daily-tour').addEventListener('click', () => {
      this.sound.unlock();
      const daily = dailyTourSeed(new Date(), this.content.contentVersion);
      void this.startNewTour({ seed: daily.seed, mode: 'daily', dailyKey: daily.key });
    });
    el('btn-seed-tour').addEventListener('click', () => {
      const text = el<HTMLInputElement>('tour-seed-input').value.trim();
      if (text) void this.startNewTour({ seed: parseTourSeed(text) });
      else void this.startNewTour();
    });
    el('btn-continue-tour').addEventListener('click', () => {
      this.sound.unlock();
      this.continueSavedTour();
    });
    el('btn-explorer').addEventListener('click', () => {
      this.sound.unlock();
      void this.startExplorer(this.lastCityId);
    });
    el('btn-journal').addEventListener('click', () => this.openJournal());
    el('btn-settings').addEventListener('click', () => this.openSettings());
    el('btn-about').addEventListener('click', () => this.openModal('panel-about'));

    el('btn-cancel-loading').addEventListener('click', () => {
      this.loadController?.abort();
      this.loadController = null;
      void this.showHome(this.lastCityId);
    });
    el('btn-retry-loading').addEventListener('click', () => {
      this.pendingRetry?.();
    });

    el('btn-quiz-photo-toggle').addEventListener('click', () => {
      this.journal.updateSettings({
        photoBlendEnabled: !this.journal.data.settings.photoBlendEnabled,
      });
      this.applySettingsSideEffects();
      if (this.journal.data.settings.photoBlendEnabled) this.photoCycle?.reset();
    });
    el('btn-hint').addEventListener('click', () => this.useHint());
    el('btn-quiz-continue').addEventListener('click', () => this.advanceTour());
    el('btn-pause-quiz').addEventListener('click', () => this.openModal('pause-panel'));

    el('btn-fact-close').addEventListener('click', () => this.closeFactCard());
    el('btn-fact-continue').addEventListener('click', () => {
      if (this.factContext === 'tour' && this.screen === 'quiz' && this.activeTour) {
        this.closeAllModals();
        this.advanceTour();
      } else {
        this.closeFactCard();
      }
    });
    el('btn-fact-explore').addEventListener('click', () => {
      const lm = this.factLandmarkId ? this.landmarks.get(this.factLandmarkId) : undefined;
      if (lm) void this.startExplorer(lm.cityId, lm.id);
    });

    el('btn-journal-close').addEventListener('click', () => this.closeAllModals());
    el('btn-practise-review').addEventListener('click', () => this.startReviewFromQueue());

    el('btn-settings-close').addEventListener('click', () => this.closeAllModals());
    for (const id of [
      'setting-reduced-motion',
      'setting-sound',
      'setting-photo-blend',
      'setting-text-scale',
    ]) {
      el(id).addEventListener('change', () => this.applySettingsFromForm());
    }
    el('btn-reset-progress').addEventListener('click', () => {
      this.confirmResetVisible = !this.confirmResetVisible;
      el('btn-confirm-reset').hidden = !this.confirmResetVisible;
      if (this.confirmResetVisible) el('btn-confirm-reset').focus();
    });
    el('btn-confirm-reset').addEventListener('click', () => {
      this.journal.reset();
      this.activeTour = null;
      this.confirmResetVisible = false;
      el('btn-confirm-reset').hidden = true;
      this.syncSettingsForm();
      this.applySettingsSideEffects();
      this.refreshHomeUi();
      this.announce('Local journal progress and settings have been reset.');
    });

    el('btn-about-close').addEventListener('click', () => this.closeAllModals());
    el('btn-fullscreen').addEventListener('click', () => {
      void this.toggleFullscreen();
    });
    el('btn-resume').addEventListener('click', () => this.closeAllModals());
    el('btn-pause-home').addEventListener('click', () => {
      this.closeAllModals();
      void this.showHome(this.lastCityId);
    });

    // Explorer controls.
    el('btn-explorer-home').addEventListener('click', () => {
      void this.showHome(this.lastCityId);
    });
    el('explorer-city-select').addEventListener('change', () => {
      const id = el<HTMLSelectElement>('explorer-city-select').value;
      void this.startExplorer(id);
    });
    el('btn-toggle-local-names').addEventListener('click', () => {
      this.journal.updateSettings({ localNamesEnabled: !this.journal.data.settings.localNamesEnabled });
      this.applySettingsSideEffects();
    });
    el('btn-reset-view').addEventListener('click', () => {
      this.view?.resetExplorerView();
      this.view?.setSelectedLandmark(null);
      this.announce('Explorer view reset to city overview.');
    });

    el('btn-summary-review').addEventListener('click', () => this.startReviewFromQueue());
    el('btn-summary-explorer').addEventListener('click', () => {
      void this.startExplorer(this.lastSummary?.lastCityId ?? this.lastCityId);
    });
    el('btn-summary-new').addEventListener('click', () => {
      void this.startNewTour();
    });
    el('btn-summary-home').addEventListener('click', () => {
      void this.showHome(this.lastCityId);
    });

    // Keyboard shortcuts and modal focus trapping (Escape handled centrally via CityView and window).
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.handleEscape();
        event.preventDefault();
        return;
      }
      if (event.key === 'Tab' && this.activeModal) {
        const dockedFact =
          this.activeModal === 'fact-card' && el('fact-card').classList.contains('docked-right');
        if (!dockedFact) this.trapFocus(event, el(this.activeModal));
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (this.screen !== 'quiz' || this.activeModal) return;
      if (/^[1-5]$/.test(event.key)) {
        const round = this.activeTour?.round;
        if (!round || round.phase !== 'answering') return;
        const choice = round.choices[Number(event.key) - 1];
        if (choice && !round.eliminatedChoiceIds.includes(choice.id)) {
          event.preventDefault();
          this.answerCurrentChoice(choice.id);
        }
      } else if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        this.useHint();
      }
    });

    // Click-to-play audio activation on any pointer interaction (including diorama orbit drags).
    window.addEventListener('pointerdown', () => this.sound.unlock(), { passive: true });

    // Track any attempted cross-origin runtime fetch for offline verification.
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!isSameOriginRequest(url)) this.externalRequests.push(url);
      return originalFetch(input, init);
    };
  }

  private trapFocus(event: KeyboardEvent, container: HTMLElement): void {
    const focusables = [
      ...container.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((node) => !node.hidden && node.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const current = document.activeElement;
    if (event.shiftKey && (current === first || !container.contains(current))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // ---------- Test / inspection API ----------

  snapshot() {
    const tour = this.activeTour;
    const round = tour?.round ?? null;
    return {
      screen: this.screen,
      mode: this.view?.mode ?? 'preview',
      cityId: this.view?.city.id ?? this.lastCityId,
      screenCityMatchesLoaded: true,
      activeModal: this.activeModal,
      factCardOpen: this.activeModal === 'fact-card',
      pauseOpen: this.activeModal === 'pause-panel',
      tour: tour
        ? {
            mode: tour.mode,
            seed: tour.seed,
            round: tour.roundIndex + 1,
            totalRounds: tour.plan.rounds.length,
            score: tour.results.reduce((s, r) => s + r.points, 0),
            results: tour.results.map((r) => ({ ...r })),
            currentLandmarkId: round?.target.id ?? null,
            questionType: round?.planned.questionType ?? null,
            phase: round?.phase ?? 'loading',
            hintsUsed: round?.hintsUsed ?? 0,
            eliminatedChoiceIds: round ? [...round.eliminatedChoiceIds] : [],
            choices: round ? round.choices.map((c) => ({ ...c })) : [],
          }
        : null,
      explorer: this.view
        ? {
            landmarksCount: this.view.landmarks.length,
            selectedLandmarkId: this.view.snapshotInfo.visibleLabels.includes(this.factLandmarkId ?? '')
              ? this.factLandmarkId
              : null,
            labelsVisible: this.view.labelsVisible,
          }
        : null,
      view: this.view?.snapshotInfo ?? null,
      bundleCacheKeys: this.bundleCache.resolvedKeys(),
      externalRequests: [...this.externalRequests],
      photoBlend: this.photoCycle
        ? {
            ...this.photoCycle.getSnapshot(),
            visible: !el('quiz-photo-overlay').hidden,
            enabled: this.journal.data.settings.photoBlendEnabled,
          }
        : null,
      settings: { ...this.journal.data.settings },
      journal: {
        postcardsUnlocked: Object.values(this.journal.data.landmarks).filter((p) => p.postcardUnlocked)
          .length,
        reviewIds: this.journal.data.reviewQueue.map((e) => e.landmarkId),
        completedTours: this.journal.data.completedTours.length,
        version: this.journal.data.version,
      },
      summary: this.lastSummary ? { ...this.lastSummary } : null,
    };
  }

  getActiveDialogIds(): string[] {
    return this.activeDialogIds();
  }
}

function landmarkClusterOverview(
  cityId: string,
  landmarks: readonly LandmarkContent[],
): { target: [number, number, number]; yaw: number; zoomIndex: number } {
  const inCity = landmarks.filter(
    (lm) => lm.cityId === cityId && lm.status !== 'disabled' && lm.status !== 'candidate',
  );
  if (inCity.length === 0) return { target: [0, 10, 0], yaw: 0.68, zoomIndex: -1 };
  const top = [...inCity].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id))[0]!;
  // Frame between the top landmark and its nearest neighbour so multiple labels are immediately visible.
  let nearest = inCity[0]!;
  let bestDistance = Infinity;
  for (const candidate of inCity) {
    if (candidate.id === top.id) continue;
    const distance = Math.hypot(candidate.position.x - top.position.x, candidate.position.z - top.position.z);
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = candidate;
    }
  }
  return {
    target: [
      (top.position.x + nearest.position.x) * 0.5,
      (top.position.y + nearest.position.y) * 0.5 + 12,
      (top.position.z + nearest.position.z) * 0.5,
    ],
    yaw: 0.72,
    zoomIndex: -1,
  };
}

function focusStatusText(landmarkName: string | undefined, cityName: string): string {
  return landmarkName
    ? `Selected: ${landmarkName} · ${cityName}`
    : `${cityName} · Free exploration · city boundaries enforced`;
}

function announceSummary(announce: (text: string) => void, title: string, points: number): void {
  announce(`${title}. Final score ${points} points.`);
}

async function boot(): Promise<void> {
  const showError = (error: unknown): void => {
    const panel = el('error-panel');
    panel.hidden = false;
    panel.textContent = error instanceof Error ? error.message : String(error);
    el('screen-loading').hidden = true;
  };
  try {
    const response = await fetch(assetUrl('content/index.json'), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Cannot load content index: HTTP ${response.status}`);
    const content = parseContentIndex(await response.json());
    const contactMode = new URLSearchParams(location.search).get('contactSheet') === '1';
    const app = new AtlasQuestApp(content, contactMode);
    await app.start();
  } catch (error) {
    showError(error);
  }
}

void boot();
