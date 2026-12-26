#!/usr/bin/env node
/**
 * Captures a deterministic ~8.8 s trailer from the exact release ZIP contents and encodes:
 * - store/atlas-quest-trailer.mp4 (1280x800 H.264, for YouTube / sharing)
 * - store/atlas-quest-trailer.gif (640x400 looping palette GIF, embeddable on the itch page)
 *
 * Requires ffmpeg on PATH. Usage: node tools/store-trailer.mjs [--reuse-zip]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './static-server.mjs';
import { importTs } from './ts-module.mjs';

const root = resolve(process.cwd());
const outDir = join(root, 'store');
const framesDir = join(root, '.cache', 'store-trailer-frames');
mkdirSync(outDir, { recursive: true });
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

if (!process.argv.slice(2).includes('--reuse-zip')) {
  execFileSync('node', ['tools/release.mjs'], { cwd: root, stdio: 'inherit' });
}

const { createTourPlan } = await importTs('packages/quiz/src/plan.ts');
const FPS = 15;

const server = await startStaticServer({
  root: join(root, '.cache', 'release-extracted'),
  mount: '/itch/trailer/',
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

let frameIndex = 0;
async function captureFrames(page, count, stepFn) {
  for (let i = 0; i < count; i++) {
    if (stepFn) await page.evaluate(stepFn, i);
    await page.screenshot({ path: join(framesDir, `frame-${String(frameIndex++).padStart(4, '0')}.png`) });
  }
}

function findSeed(pool, landmarkId, questionType) {
  for (let seed = 1; seed < 100_000; seed++) {
    const r0 = createTourPlan({ landmarks: pool, seed, rounds: 10, recentLandmarkIds: [] }).rounds[0];
    if (r0.landmarkId === landmarkId && (!questionType || r0.questionType === questionType)) return seed;
  }
  throw new Error(`No seed for ${landmarkId}`);
}

async function startTourSeed(page, seed) {
  await page.evaluate(async (s) => {
    const app = window.__atlasSession;
    app.selectedTourPackId = 'europe';
    app.journal.data.recentLandmarks = [];
    app.journal.setSavedSession(null);
    await app.startNewTour({ seed: s });
  }, seed);
  await page.locator('#screen-quiz').waitFor({ state: 'visible', timeout: 90_000 });
  await page.evaluate(() => {
    const view = window.__atlasSession.view;
    cancelAnimationFrame(view.raf);
  });
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(server.baseUrl) || url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
    } else {
      await route.abort('internetdisconnected');
    }
  });
  const page = await context.newPage();
  await page.goto(`${server.baseUrl}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#screen-home').waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__atlasSession?.view), null, { timeout: 60_000 });

  const pool = await page.evaluate(() => window.__atlasSession.poolForTourPack('europe'));
  const parthenonSeed = findSeed(pool, 'parthenon', 'landmark');
  const colosseumSeed = findSeed(pool, 'colosseum', 'landmark');
  const brandenburgSeed = findSeed(pool, 'brandenburg-gate', 'landmark');

  // Shot A: Parthenon quiz with gentle auto-orbit (2.0s).
  await startTourSeed(page, parthenonSeed);
  await page.evaluate(() => {
    const app = window.__atlasSession;
    app.journal.data.settings.photoBlendEnabled = false;
    app.updatePhotoToggleUi();
    app.clearQuizPhoto();
    const lm = app.landmarks.get('parthenon');
    app.view.setReducedMotion(false);
    app.view.setQuizPreset({ ...lm.quizCamera }, { autoOrbit: true });
    app.view.renderer.prewarmMeshes(100);
    app.view.renderFrames(1, 0.001);
  });
  await captureFrames(page, 30, () => {
    window.__atlasSession.view.renderFrames(1, 1 / 15);
  });

  // Shot B: Colosseum photo blend crossfade (2.6s).
  await startTourSeed(page, colosseumSeed);
  await page.evaluate(() => {
    const app = window.__atlasSession;
    app.journal.data.settings.photoBlendEnabled = true;
    app.updatePhotoToggleUi();
    app.photoCycle.setReducedMotion(false);
    app.photoCycle.showNow();
    app.view.setReducedMotion(true);
    app.view.renderFrames(2, 0.001);
  });
  await captureFrames(page, 39, () => {
    window.__atlasSession.view.renderFrames(1, 1 / 15);
  });

  // Shot C: Brandenburg Gate correct-answer fact card (1.8s hold).
  await startTourSeed(page, brandenburgSeed);
  await page.evaluate(() => {
    const app = window.__atlasSession;
    app.clearQuizPhoto();
    app.answerCurrentChoice(app.activeTour.round.correctChoiceId);
  });
  await page.locator('#fact-card').waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(() => {
    const img = document.getElementById('fact-image');
    return img.complete && img.naturalWidth > 0;
  });
  await captureFrames(page, 27, null);

  // Shot D: London City Explorer with labels and smooth manual orbit (2.4s).
  await page.evaluate(async () => {
    const app = window.__atlasSession;
    app.journal.updateSettings({ labelsEnabled: true, minimapEnabled: true, localNamesEnabled: false });
    await app.startExplorer('london-westminster');
    cancelAnimationFrame(app.view.raf);
    const st = app.view.snapshotInfo;
    app.view._trailerBase = { target: st.cameraTarget, zoomIndex: -1, baseYaw: 0.35 };
    app.view.setLabelsOptions({ labels: true, localNames: false, minimap: true });
    app.view.renderFrames(2, 0.01);
  });
  await page.locator('#screen-explorer').waitFor({ state: 'visible', timeout: 60_000 });
  await captureFrames(page, 36, (i) => {
    const view = window.__atlasSession.view;
    const b = view._trailerBase;
    view.setExplorerPreset({ target: b.target, yaw: b.baseYaw + i * 0.007, zoomIndex: b.zoomIndex }, false);
    view.setLabelsOptions({ labels: true, localNames: false, minimap: true });
    view.renderFrames(1, 1 / 60);
  });

  console.log(`Captured ${frameIndex} frames.`);

  // MP4 trailer (H.264, 30fps container).
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      join(framesDir, 'frame-%04d.png'),
      '-vf',
      'fps=30',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      join(outDir, 'atlas-quest-trailer.mp4'),
    ],
    { stdio: 'inherit' },
  );

  // Palette-optimised looping GIF at 640x400 (pixel art dithering without cross-frame flicker, ~5 MB).
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      join(outDir, 'atlas-quest-trailer.mp4'),
      '-filter_complex',
      'fps=10,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
      '-loop',
      '0',
      join(outDir, 'atlas-quest-trailer.gif'),
    ],
    { stdio: 'inherit' },
  );

  rmSync(framesDir, { recursive: true, force: true });
  console.log('Saved store/atlas-quest-trailer.mp4 and store/atlas-quest-trailer.gif');
} finally {
  await browser.close();
  await server.close();
}
