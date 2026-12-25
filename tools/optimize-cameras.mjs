#!/usr/bin/env node
/**
 * Offline quiz-camera optimisation using the real WebGL scene and static city collision:
 * for every quiz-ready landmark, tests candidate orbit yaw angles (and a wider zoom fallback when
 * needed), scoring each candidate by fraction of landmark mesh vertices visible in frame without
 * generic foreground occlusion, with a soft preference for the landmark's authored front view.
 * Writes reviewed results to content/camera-presets.json.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './static-server.mjs';

const root = resolve(process.cwd());
const manifest = JSON.parse(readFileSync(join(root, 'content', 'models', 'compiled-manifest.json'), 'utf8'));
const cityFlag = process.argv.indexOf('--city');
const onlyCities =
  cityFlag >= 0 && process.argv[cityFlag + 1]
    ? new Set(process.argv[cityFlag + 1].split(',').map((id) => id.trim()))
    : null;

function wrapAngle(a) {
  const t = (a + Math.PI) % (Math.PI * 2);
  return (t < 0 ? t + Math.PI * 2 : t) - Math.PI;
}

async function main() {
  const server = await startStaticServer({
    root: join(root, 'dist'),
    mount: '/nested/atlas/',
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
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 820 },
      deviceScaleFactor: 1,
    });
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.startsWith(server.baseUrl) || url.startsWith('data:') || url.startsWith('blob:'))
        await route.continue();
      else await route.abort('internetdisconnected');
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    await page.goto(`${server.baseUrl}?contactSheet=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__atlasContactSheet), null, { timeout: 30_000 });

    const allCities = await page.evaluate(() => window.__atlasContactSheet.cities);
    const cities = onlyCities ? allCities.filter((city) => onlyCities.has(city.id)) : allCities;
    const presetsPath = join(root, 'content', 'camera-presets.json');
    const out = onlyCities && existsSync(presetsPath) ? JSON.parse(readFileSync(presetsPath, 'utf8')) : {};

    for (const city of cities) {
      await page.evaluate((id) => window.__atlasContactSheet.loadCity(id), city.id);
      const cityLandmarks = Object.entries(manifest).filter(([id, v]) => {
        // Filter to this city via the public index loaded in page.
        void id;
        return Boolean(v);
      });
      void cityLandmarks;
      const idsInCity = await page.evaluate(
        (cid) =>
          window.__atlasSession.content.landmarks
            .filter((l) => l.cityId === cid && l.status === 'quiz-ready')
            .map((l) => l.id),
        city.id,
      );

      for (const id of idsInCity) {
        const meta = manifest[id];
        const preferred =
          meta?.frontYaw ??
          (await page.evaluate((lid) => window.__atlasSession.landmarks.get(lid).quizCamera.yaw, id));
        const baseZoom = await page.evaluate(
          (lid) => window.__atlasSession.landmarks.get(lid).quizCamera.zoomIndex,
          id,
        );
        // Candidate angles: dense around preferred front view, plus coarser coverage everywhere else.
        const angles = [];
        for (let k = -12; k <= 12; k++) angles.push(preferred + k * (Math.PI / 12));
        for (let deg = 0; deg < 360; deg += 45) angles.push((deg * Math.PI) / 180);

        const runCandidates = async (zoomIndex) => {
          const results = [];
          for (const yaw of angles) {
            const r = await page.evaluate(
              ([lid, y, z]) => window.__atlasContactSheet.evaluateQuizYaw(lid, y, z),
              [id, yaw, zoomIndex],
            );
            results.push(r);
          }
          return results;
        };

        let bestSet = await runCandidates(baseZoom);
        const scoreOf = (r) =>
          r.visibleInFrameFraction * 0.58 +
          r.inFrameFraction * 0.42 -
          0.08 * (Math.abs(wrapAngle(r.yaw - preferred)) / Math.PI);
        bestSet.sort((a, b) => scoreOf(b) - scoreOf(a));
        let best = bestSet[0];

        // If framing cuts off the landmark, also try one zoom step wider and keep the stronger result.
        if (best.inFrameFraction < 0.72) {
          const wider = await runCandidates(Math.max(-2, baseZoom - 1));
          wider.sort((a, b) => scoreOf(b) - scoreOf(a));
          if (scoreOf(wider[0]) > scoreOf(best)) {
            best = wider[0];
          }
        }

        out[id] = {
          yaw: Number((best.yaw % (Math.PI * 2)).toFixed(4)),
          zoomIndex: best.zoomIndex,
          inFrameFraction: Number(best.inFrameFraction.toFixed(3)),
          visibleInFrameFraction: Number(best.visibleInFrameFraction.toFixed(3)),
          score: Number(scoreOf(best).toFixed(4)),
        };
        console.log(
          `${id.padEnd(34)} yaw=${out[id].yaw.toFixed(3)} z=${out[id].zoomIndex} inFrame=${out[id].inFrameFraction} visible=${out[id].visibleInFrameFraction}`,
        );
      }
    }

    writeFileSync(join(root, 'content', 'camera-presets.json'), `${JSON.stringify(out, null, 2)}\n`);
    console.log(`Wrote optimised camera presets for ${Object.keys(out).length} landmarks.`);
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
