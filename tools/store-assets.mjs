#!/usr/bin/env node
/**
 * Generates itch.io store page assets from the exact release ZIP contents:
 * - Gameplay screenshots with real HUD, photo blend, fact cards, Explorer, Journal and tour summary.
 * - Clean WebGL hero renders (no HUD) positioned deterministically for cover/banner composition.
 * - Cover images (1260x1000 and 630x500) and an optional wide page banner (1920x480).
 *
 * Usage: node tools/store-assets.mjs [--reuse-zip]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './static-server.mjs';
import { importTs } from './ts-module.mjs';

const root = resolve(process.cwd());
const outDir = join(root, 'store');
const shotDir = join(outDir, 'screenshots');
const rawDir = join(outDir, 'source-renders');
mkdirSync(shotDir, { recursive: true });
mkdirSync(rawDir, { recursive: true });

for (const stale of ['_compose-1260x1000.html', '_compose-630x500.html', '_compose-1920x480.html']) {
  if (existsSync(join(rawDir, stale))) rmSync(join(rawDir, stale));
}

const args = process.argv.slice(2);
if (!args.includes('--reuse-zip')) {
  execFileSync('node', ['tools/release.mjs'], { cwd: root, stdio: 'inherit' });
}

const { createTourPlan } = await importTs('packages/quiz/src/plan.ts');
const indexContent = JSON.parse(readFileSync(join(root, 'public', 'content', 'index.json'), 'utf8'));
const quizIds = indexContent.landmarks.filter((l) => l.status === 'quiz-ready').map((l) => l.id);

const server = await startStaticServer({
  root: join(root, '.cache', 'release-extracted'),
  mount: '/itch/store/',
  port: 0,
});

const browser = await chromium.launch({
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
  ],
});

const launchContext = async (width, height) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(server.baseUrl) || url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
    } else {
      await route.abort('internetdisconnected');
    }
  });
  return context;
};

const pageErrors = [];
const watchErrors = (page) => {
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') pageErrors.push(msg.text());
  });
};

async function openGamePage(context, query = '') {
  const page = await context.newPage();
  watchErrors(page);
  await page.goto(`${server.baseUrl}${query}`, { waitUntil: 'domcontentloaded' });
  return page;
}

async function waitForHome(page) {
  await page.locator('#screen-home').waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__atlasSession?.content), null, { timeout: 60_000 });
}

function findSeed(pool, landmarkId, questionType, recentLandmarkIds = []) {
  for (let seed = 1; seed < 100_000; seed++) {
    const plan = createTourPlan({ landmarks: pool, seed, rounds: 10, recentLandmarkIds });
    const r0 = plan.rounds[0];
    if (r0.landmarkId === landmarkId && (!questionType || r0.questionType === questionType)) {
      return seed;
    }
  }
  throw new Error(`No tour seed found for ${landmarkId} / ${questionType}`);
}

/** Places a landmark's projected position at exact viewport fractions using orthographic linearity. */
async function placeInView(page, landmarkId, preset, screenXFrac, screenYFrac) {
  await page.evaluate(
    ({ lmId, camPreset, fx, fy }) => {
      const app = window.__atlasSession;
      const view = app.view;
      view.setReducedMotion(true);
      const lm = app.landmarks.get(lmId);
      const pt = [lm.position.x, lm.position.y + (camPreset.target[1] - lm.position.y) * 0.6, lm.position.z];
      const W = window.innerWidth;
      const H = window.innerHeight;
      const apply = (tx, tz) => {
        view.setQuizPreset({ ...camPreset, target: [tx, camPreset.target[1], tz] }, { autoOrbit: false });
        view.setLabelsOptions({ labels: false, localNames: false, minimap: false });
        view.renderer.prewarmMeshes(100);
        view.renderFrames(4, 0.02);
      };
      const t0 = camPreset.target;
      apply(t0[0], t0[2]);
      const [x0, y0] = view.renderer.project(pt);
      apply(t0[0] + 10, t0[2]);
      const [x1, y1] = view.renderer.project(pt);
      apply(t0[0], t0[2] + 10);
      const [x2, y2] = view.renderer.project(pt);
      const a = (x1 - x0) / 10;
      const b = (x2 - x0) / 10;
      const c = (y1 - y0) / 10;
      const d = (y2 - y0) / 10;
      const det = a * d - b * c;
      const rx = fx * W - x0;
      const ry = fy * H - y0;
      const ox = (rx * d - b * ry) / det;
      const oz = (a * ry - rx * c) / det;
      apply(t0[0] + ox, t0[2] + oz);
      document.querySelectorAll('.screen, .hud-screen, .modal, #fact-card, #overlay-canvas').forEach((el) => {
        if (el.id !== 'screen-quiz') el.style.display = 'none';
      });
    },
    { lmId: landmarkId, camPreset: preset, fx: screenXFrac, fy: screenYFrac },
  );
  await page.waitForTimeout(200);
}

async function startQuizSeed(page, seed, packId = 'europe', expectedLandmarkId = null) {
  await page.evaluate(
    async ({ tourSeed, tourPackId }) => {
      const app = window.__atlasSession;
      app.selectedTourPackId = tourPackId;
      app.journal.data.recentLandmarks = [];
      app.journal.setSavedSession(null);
      await app.startNewTour({ seed: tourSeed });
    },
    { tourSeed: seed, tourPackId: packId },
  );
  await page.locator('#screen-quiz').waitFor({ state: 'visible', timeout: 90_000 });
  await page.locator('.choice-button').first().waitFor({ state: 'visible', timeout: 30_000 });
  if (expectedLandmarkId) {
    const actual = await page.evaluate(() => window.__atlasSession.activeTour.round.target.id);
    if (actual !== expectedLandmarkId) {
      throw new Error(`Tour seed ${seed} produced ${actual}, expected ${expectedLandmarkId}`);
    }
  }
}

const screenshotMeta = [];

async function capture(page, filename, caption, prep) {
  if (prep) await prep();
  await page.screenshot({ path: join(shotDir, filename) });
  screenshotMeta.push({ file: `screenshots/${filename}`, caption });
  console.log(`Saved ${filename}`);
}

try {
  // ---- Part 1: Gameplay screenshots ----
  const gameContext = await launchContext(1600, 1000);
  const page = await openGamePage(gameContext);
  await waitForHome(page);

  const summarySeed = 176;

  // Seed a realistic journal for the Journal screenshot.
  await page.evaluate((ids) => {
    const app = window.__atlasSession;
    const unlocked = ids.slice(0, 16);
    unlocked.forEach((id, i) => {
      app.journal.recordLandmarkResult(
        id,
        i % 3 === 0 ? { points: 60, outcome: 'correct-assisted' } : { points: 100, outcome: 'correct-first' },
      );
    });
    app.journal.recordLandmarkResult(ids[20], { points: 0, outcome: 'revealed' });
    app.journal.recordLandmarkResult(ids[21], { points: 0, outcome: 'revealed' });
    app.journal.recordTourCompletion({
      id: 'store-europe',
      seed: 36,
      completedAt: '2026-12-20T15:30:00.000Z',
      totalPoints: 740,
      firstAttemptCount: 7,
      rounds: 10,
      landmarkIds: unlocked.slice(0, 10),
      packId: 'europe',
    });
    app.journal.recordTourCompletion({
      id: 'store-germany',
      seed: 72,
      completedAt: '2026-12-21T18:15:00.000Z',
      totalPoints: 860,
      firstAttemptCount: 9,
      rounds: 10,
      landmarkIds: unlocked.slice(4, 14),
      packId: 'germany',
    });
    app.journal.setSavedSession(null);
    app.journal.updateSettings({ reducedMotion: true });
  }, quizIds);

  // Compute seeds against the exact Europe pool (startQuizSeed resets recentLandmarks).
  const europePool = await page.evaluate(() => window.__atlasSession.poolForTourPack('europe'));
  const parthenonSeed = findSeed(europePool, 'parthenon', 'landmark');
  const colosseumPhotoSeed = findSeed(europePool, 'colosseum', 'landmark');
  const treviSeed = findSeed(europePool, 'trevi-fountain', 'landmark');

  // 1. Grand Tour quiz on the Parthenon.
  await startQuizSeed(page, parthenonSeed, 'europe', 'parthenon');
  await capture(page, '01-grand-tour-quiz.png', 'Grand Tour quiz in Athens (Parthenon)', async () => {
    const preset = await page.evaluate(() => {
      const app = window.__atlasSession;
      return { ...app.landmarks.get('parthenon').quizCamera };
    });
    // Keep quiz HUD visible, only nudge the 3D target so the monument clears the left panel.
    await page.evaluate(
      ({ p }) => {
        const app = window.__atlasSession;
        const view = app.view;
        view.setReducedMotion(true);
        const lm = app.landmarks.get('parthenon');
        const pt = [lm.position.x, p.target[1], lm.position.z];
        const apply = (tx, tz) => {
          view.setQuizPreset({ ...p, target: [tx, p.target[1], tz] }, { autoOrbit: false });
          view.renderFrames(4, 0.02);
        };
        apply(p.target[0], p.target[2]);
        const [x0] = view.renderer.project(pt);
        apply(p.target[0] + 10, p.target[2]);
        const [x1] = view.renderer.project(pt);
        apply(p.target[0], p.target[2] + 10);
        const [x2] = view.renderer.project(pt);
        const a = (x1 - x0) / 10;
        const b = (x2 - x0) / 10;
        // Solve only x shift: place landmark horizontal center at 0.57 of width.
        const rx = 0.57 * window.innerWidth - x0;
        const ox = (a * rx) / (a * a + b * b);
        const oz = (b * rx) / (a * a + b * b);
        apply(p.target[0] + ox, p.target[2] + oz);
      },
      { p: preset },
    );
  });

  // 2. Reference photo crossfade over the Colosseum diorama.
  await startQuizSeed(page, colosseumPhotoSeed, 'europe', 'colosseum');
  await capture(
    page,
    '02-photo-blend.png',
    'Reference photograph crossfading into the 3D city diorama (Colosseum, Rome)',
    async () => {
      await page.evaluate(() => {
        const app = window.__atlasSession;
        app.journal.data.settings.photoBlendEnabled = true;
        app.updatePhotoToggleUi();
        app.photoCycle.setReducedMotion(false);
        app.photoCycle.showNow();
        let guard = 0;
        while (app.photoCycle.getSnapshot().phase !== 'resolve' && guard++ < 200) {
          app.photoCycle.step(0.05, 0);
        }
        app.view.setReducedMotion(true);
        app.updateQuizPhotoBlend(app.view.snapshotInfo.cameraYaw, 0);
        app.view.renderFrames(4, 0);
        app.updateQuizPhotoBlend(app.view.snapshotInfo.cameraYaw, 0);
      });
      await page.waitForFunction(() => {
        const el = document.getElementById('quiz-photo-overlay');
        const img = document.getElementById('quiz-photo-image');
        return el && !el.hidden && img && img.complete && img.naturalWidth > 0;
      });
    },
  );

  // 3. Correct answer fact card with new postcard badge, sources and buttons (taller viewport to fit whole card).
  await page.setViewportSize({ width: 1600, height: 1240 });
  await startQuizSeed(page, treviSeed, 'europe', 'trevi-fountain');
  await capture(
    page,
    '03-fact-card-postcard.png',
    'Landmark fact card with verified sources and unlocked postcard after a correct answer (Trevi Fountain)',
    async () => {
      const correctId = await page.evaluate(() => window.__atlasSession.activeTour.round.correctChoiceId);
      await page.locator(`.choice-button[data-choice-id="${correctId}"]`).click();
      await page.locator('#fact-card').waitFor({ state: 'visible', timeout: 15_000 });
      await page.waitForFunction(() => {
        const img = document.getElementById('fact-image');
        return !img.closest('figure').hidden && img.complete && img.naturalWidth > 0;
      });
      await page.waitForTimeout(200);
    },
  );
  await page.setViewportSize({ width: 1600, height: 1000 });

  // 4. City Explorer in London with landmark labels (Big Ben, Westminster) and clickable minimap.
  await page.evaluate(async () => {
    const app = window.__atlasSession;
    app.journal.updateSettings({
      labelsEnabled: true,
      minimapEnabled: true,
      localNamesEnabled: false,
      reducedMotion: true,
    });
    await app.startExplorer('london-westminster');
  });
  await page.locator('#screen-explorer').waitFor({ state: 'visible', timeout: 90_000 });
  await capture(
    page,
    '04-city-explorer.png',
    'City Explorer in London with Big Ben and Westminster labels and clickable minimap',
    async () => {
      await page.evaluate(() => {
        const app = window.__atlasSession;
        app.syncExplorerToggleButtons();
        const st = app.view.snapshotInfo;
        app.view.setExplorerPreset({ target: st.cameraTarget, yaw: 0.7, zoomIndex: -1 }, false);
        app.view.setLabelsOptions({ labels: true, localNames: false, minimap: true });
        app.view.renderer.prewarmMeshes(100);
        app.view.renderFrames(20, 0.03);
      });
      await page.waitForTimeout(250);
    },
  );

  // 5. City Explorer with docked fact card (Brandenburg Gate, Berlin).
  await page.evaluate(async () => {
    const app = window.__atlasSession;
    app.journal.updateSettings({ localNamesEnabled: false });
    await app.startExplorer('berlin-mitte');
  });
  await page.locator('#screen-explorer').waitFor({ state: 'visible', timeout: 90_000 });
  await page.locator('.explorer-landmark-item[data-landmark-id="brandenburg-gate"]').click();
  await capture(
    page,
    '05-explorer-fact-card.png',
    'Docked landmark fact card while exploring Berlin freely',
    async () => {
      await page.evaluate(() => {
        const app = window.__atlasSession;
        app.syncExplorerToggleButtons();
        const lm = app.landmarks.get('brandenburg-gate');
        app.view.setReducedMotion(true);
        app.view.setExplorerPreset(lm.explorerCamera, false);
        app.keepExplorerLandmarkVisible(lm, true);
        app.view.setLabelsOptions({ labels: true, minimap: true, localNames: false });
        app.view.renderer.prewarmMeshes(100);
        app.view.renderFrames(20, 0.03);
      });
      await page.waitForTimeout(250);
    },
  );

  // 6. Travel Journal populated with postcards, review list and tour history.
  await page.evaluate(() => window.__atlasSession.journal.setSavedSession(null));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForHome(page);
  await page.click('#btn-journal');
  await page.locator('#panel-journal').waitFor({ state: 'visible' });
  await capture(
    page,
    '06-travel-journal.png',
    'Travel Journal with postcards, review list and completed tour history',
    async () => {
      await page.evaluate(() => {
        const panel = document.getElementById('panel-journal');
        const headings = Array.from(panel.querySelectorAll('.list-heading'));
        const postcardsHeading = headings.find((h) => h.textContent.includes('Postcards'));
        const top =
          postcardsHeading.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
        panel.scrollTop = Math.max(0, top - 24);
      });
      await page.waitForTimeout(200);
    },
  );

  // 7. Completed Grand Tour summary screen (10 real rounds with varied outcomes).
  await page.click('#btn-journal-close');
  await page.evaluate(() => window.__atlasSession.journal.updateSettings({ reducedMotion: true }));
  await startQuizSeed(page, summarySeed);
  await capture(
    page,
    '07-grand-tour-summary.png',
    'Grand Tour summary after 10 rounds across Europe',
    async () => {
      for (let r = 0; r < 10; r++) {
        const info = await page.evaluate(() => {
          const rc = window.__atlasSession?.activeTour?.round;
          if (!rc) return null;
          return {
            correct: rc.correctChoiceId,
            wrong: rc.choices.filter((c) => c.id !== rc.correctChoiceId).map((c) => c.id),
          };
        });
        if (!info) break;
        if (r === 0) {
          await page.click('#btn-hint');
          await page.locator(`.choice-button[data-choice-id="${info.correct}"]`).click();
        } else if (r === 1) {
          await page.locator(`.choice-button[data-choice-id="${info.wrong[0]}"]`).click();
          await page.locator(`.choice-button[data-choice-id="${info.correct}"]`).click();
        } else if (r === 2) {
          await page.locator(`.choice-button[data-choice-id="${info.wrong[0]}"]`).click();
          await page.locator(`.choice-button[data-choice-id="${info.wrong[1]}"]`).click();
        } else {
          await page.locator(`.choice-button[data-choice-id="${info.correct}"]`).click();
        }
        await page.locator('#fact-card').waitFor({ state: 'visible', timeout: 15_000 });
        await page.locator('#btn-fact-continue').click();
        if (r < 9) {
          await page.locator('#screen-quiz:not([hidden]) .choice-button').first().waitFor({
            state: 'visible',
            timeout: 90_000,
          });
        }
      }
      await page.locator('#screen-summary').waitFor({ state: 'visible', timeout: 90_000 });
      await page.waitForTimeout(300);
    },
  );

  await gameContext.close();

  // ---- Part 2: Clean WebGL hero renders for cover & banner ----
  const artContext = await launchContext(1260, 1000);
  const artPage = await openGamePage(artContext);
  await artPage.locator('#world-canvas').waitFor({ state: 'visible' });
  await artPage.waitForFunction(() => Boolean(window.__atlasSession?.view), null, { timeout: 90_000 });

  const heroSpecs = [
    {
      id: 'hero-colosseum',
      city: 'rome-historic-centre',
      lm: 'colosseum',
      fx: 0.64,
      fy: 0.5,
      zoomDelta: -0.4,
    },
    {
      id: 'hero-brandenburg',
      city: 'berlin-mitte',
      lm: 'brandenburg-gate',
      fx: 0.66,
      fy: 0.5,
      zoomDelta: -0.4,
    },
    {
      id: 'hero-parthenon',
      city: 'athens-historic-centre',
      lm: 'parthenon',
      fx: 0.65,
      fy: 0.5,
      zoomDelta: -0.4,
    },
    {
      id: 'hero-neuschwanstein',
      city: 'schwangau-castles',
      lm: 'neuschwanstein-castle',
      fx: 0.64,
      fy: 0.52,
      zoomDelta: -0.2,
    },
  ];
  const heroPaths = {};
  for (const spec of heroSpecs) {
    const preset = await artPage.evaluate(async (s) => {
      const app = window.__atlasSession;
      if (!app.view || app.view.city.id !== s.city) {
        const city = app.cities.get(s.city);
        const bundle = await app.bundleCache.load(city);
        const next = app.createCityView(bundle, city, 'preview');
        const prev = app.view;
        app.view = next;
        prev?.dispose();
        next.start();
      }
      const lm = app.landmarks.get(s.lm);
      return { ...lm.quizCamera, zoomIndex: lm.quizCamera.zoomIndex + s.zoomDelta };
    }, spec);
    await placeInView(artPage, spec.lm, preset, spec.fx, spec.fy);
    await artPage.evaluate(() => {
      document.querySelectorAll('#screen-quiz').forEach((el) => {
        el.style.display = 'none';
      });
    });
    const file = join(rawDir, `${spec.id}.png`);
    await artPage.screenshot({ path: file });
    heroPaths[spec.id] = `data:image/png;base64,${readFileSync(file).toString('base64')}`;
    console.log(`Saved hero render ${spec.id}.png`);
  }
  await artContext.close();

  // ---- Part 3: Compose cover images & optional banner via HTML/CSS ----
  const composeContext = await launchContext(1260, 1000);
  const composePage = await composeContext.newPage();
  watchErrors(composePage);

  const compassSvg = (size) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="22" cy="22" r="19" stroke="#ffd35a" stroke-width="2.4"/>
      <circle cx="22" cy="22" r="14" stroke="#ffd35a" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="2 3"/>
      <path d="M28.5 15.5L24.8 24.8L15.5 28.5L19.2 19.2L28.5 15.5Z" fill="#ffd35a"/>
      <circle cx="22" cy="22" r="2.4" fill="#0d0c12"/>
    </svg>`;

  const coverHtml = (w, h, hero) => {
    const s = w / 630;
    return `<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: #0d0c12; }
      body { font-family: 'Avenir Next', 'Helvetica Neue', Inter, system-ui, sans-serif; color: #f7f4ea; position: relative; }
      .bg {
        position: absolute; inset: 0;
        background-image: url('${hero}');
        background-size: cover; background-position: center;
        filter: saturate(1.1) contrast(1.04);
      }
      .shade {
        position: absolute; inset: 0;
        background:
          linear-gradient(90deg, rgba(13,12,18,0.97) 0%, rgba(13,12,18,0.92) 30%, rgba(13,12,18,0.55) 52%, rgba(13,12,18,0.06) 80%),
          linear-gradient(0deg, rgba(13,12,18,0.88) 0%, rgba(13,12,18,0.0) 28%);
      }
      .frame {
        position: absolute; inset: ${13 * s}px;
        border: ${1.5 * s}px solid rgba(255, 211, 90, 0.34);
        border-radius: ${8 * s}px; pointer-events: none;
      }
      .content { position: absolute; left: ${40 * s}px; top: ${40 * s}px; width: ${330 * s}px; }
      .eyebrow-row { display: flex; align-items: center; gap: ${10 * s}px; }
      .eyebrow {
        font-size: ${12 * s}px; font-weight: 700; letter-spacing: ${1.8 * s}px;
        color: #ffd35a; text-transform: uppercase;
      }
      h1 {
        margin-top: ${18 * s}px;
        font-family: 'Futura', 'Avenir Next', 'Helvetica Neue', sans-serif;
        font-size: ${72 * s}px; line-height: 0.93; font-weight: 800; letter-spacing: ${-1 * s}px;
        color: #f7f4ea;
      }
      h1 .gold { display: block; color: #ffd35a; }
      .europe-pill {
        display: inline-flex; align-items: center;
        margin-top: ${20 * s}px; padding: ${6 * s}px ${14 * s}px;
        border: ${1.5 * s}px solid rgba(255,211,90,0.75); border-radius: ${999 * s}px;
        background: rgba(18,17,24,0.88); color: #ffd35a;
        font-size: ${15 * s}px; font-weight: 700; letter-spacing: ${5 * s}px;
        text-transform: uppercase;
      }
      .tagline {
        margin-top: ${20 * s}px; font-size: ${15.5 * s}px; line-height: 1.45;
        color: #ece6d6; font-weight: 500; max-width: ${280 * s}px;
      }
      .footer {
        position: absolute; left: ${40 * s}px; right: ${40 * s}px; bottom: ${30 * s}px;
        display: flex; align-items: flex-end; justify-content: space-between; gap: ${12 * s}px;
      }
      .cities {
        font-size: ${11.5 * s}px; line-height: 1.55; color: rgba(247,244,234,0.9);
        font-weight: 600; letter-spacing: ${0.3 * s}px;
      }
      .cities span { color: #ffd35a; }
      .stats {
        text-align: right; font-size: ${10.5 * s}px; font-weight: 700;
        color: #ffd35a; letter-spacing: ${0.8 * s}px; text-transform: uppercase; white-space: nowrap;
      }
    </style></head><body>
      <div class="bg"></div><div class="shade"></div><div class="frame"></div>
      <div class="content">
        <div class="eyebrow-row">${compassSvg(32 * s)}<div class="eyebrow">A 3D landmark quiz</div></div>
        <h1>ATLAS<span class="gold">QUEST</span></h1>
        <div class="europe-pill">Europe</div>
        <p class="tagline">Explore living city dioramas. Guess iconic landmarks. Collect postcards.</p>
      </div>
      <div class="footer">
        <div class="cities">Paris · Rome · Berlin · London<br>Athens · Prague · Lisbon <span>&amp; 16 more</span></div>
        <div class="stats">23 cities<br>100 landmarks</div>
      </div>
    </body></html>`;
  };

  const renderHtml = async (html, file, width, height) => {
    await composePage.setViewportSize({ width, height });
    await composePage.setContent(html, { waitUntil: 'load' });
    await composePage.evaluate(() => document.fonts.ready);
    await composePage.waitForTimeout(120);
    await composePage.screenshot({ path: file });
    console.log(`Saved ${file.replace(`${root}/`, '')}`);
  };

  await renderHtml(
    coverHtml(1260, 1000, heroPaths['hero-colosseum']),
    join(outDir, 'cover-1260x1000.png'),
    1260,
    1000,
  );
  await renderHtml(
    coverHtml(630, 500, heroPaths['hero-colosseum']),
    join(outDir, 'cover-630x500.png'),
    630,
    500,
  );

  // Wide page header banner (optional for custom itch page theme).
  const bannerHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1920px; height: 480px; overflow: hidden; background: #0d0c12; }
    body { font-family: 'Avenir Next', 'Helvetica Neue', Inter, sans-serif; color: #f7f4ea; position: relative; }
    .strips { position: absolute; inset: 0; display: grid; grid-template-columns: 1fr 1fr 1fr; }
    .strip { background-size: cover; background-position: 60% center; filter: saturate(1.1); }
    .shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(13,12,18,0.95) 0%, rgba(13,12,18,0.8) 34%, rgba(13,12,18,0.35) 70%, rgba(13,12,18,0.25) 100%); }
    .text { position: absolute; left: 72px; top: 50%; transform: translateY(-50%); }
    .kicker { color: #ffd35a; font-weight: 700; font-size: 20px; letter-spacing: 4px; text-transform: uppercase; }
    h1 { font-family: 'Futura', 'Avenir Next', sans-serif; font-size: 96px; font-weight: 800; letter-spacing: -1px; line-height: 1.05; margin: 8px 0 14px; }
    h1 span { color: #ffd35a; }
    p { font-size: 26px; color: #e6e0d0; font-weight: 500; }
  </style></head><body>
    <div class="strips">
      <div class="strip" style="background-image:url('${heroPaths['hero-neuschwanstein']}')"></div>
      <div class="strip" style="background-image:url('${heroPaths['hero-parthenon']}')"></div>
      <div class="strip" style="background-image:url('${heroPaths['hero-brandenburg']}')"></div>
    </div>
    <div class="shade"></div>
    <div class="text">
      <div class="kicker">A 3D landmark quiz across Europe</div>
      <h1>ATLAS <span>QUEST</span></h1>
      <p>23 cities · 100 modelled landmarks · Explore freely in City Explorer</p>
    </div>
  </body></html>`;
  await renderHtml(bannerHtml, join(outDir, 'banner-1920x480.png'), 1920, 480);

  await composeContext.close();

  writeFileSync(join(outDir, 'screenshots-manifest.json'), `${JSON.stringify(screenshotMeta, null, 2)}\n`);
  if (pageErrors.length > 0) {
    console.warn('Browser errors observed during capture:', pageErrors);
    process.exitCode = 1;
  } else {
    console.log('All store assets captured with zero browser/page errors.');
  }
} finally {
  await browser.close();
  await server.close();
}
