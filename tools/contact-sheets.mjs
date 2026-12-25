#!/usr/bin/env node
/**
 * Renders quiz and explorer camera presets for every quiz-ready landmark using real WebGL2 in headless Chromium,
 * writes per-preset screenshots plus labelled city contact sheets, and records framing/occlusion metrics.
 * Runs from a nested relative base path against the production `dist/` build with external requests blocked.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './static-server.mjs';

const root = resolve(process.cwd());
const outDir = join(root, 'test-results', 'contact-sheets');
mkdirSync(outDir, { recursive: true });
mkdirSync(join(root, 'public', 'previews'), { recursive: true });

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
  const context = await browser.newContext({ viewport: { width: 1200, height: 820 }, deviceScaleFactor: 1 });
  const externalRequests = [];
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (!url.startsWith(server.baseUrl) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
      await route.abort('internetdisconnected');
      return;
    }
    await route.continue();
  });

  const page = await context.newPage();
  const sheetPage = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  try {
    await page.goto(`${server.baseUrl}?contactSheet=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__atlasContactSheet), null, { timeout: 30_000 });
    const meta = await page.evaluate(() => {
      const api = window.__atlasContactSheet;
      return { cities: api.cities, quizLandmarks: api.quizLandmarks };
    });

    const report = {
      generatedAt: new Date().toISOString(),
      baseUrlPath: '/nested/atlas/',
      landmarks: [],
      cities: {},
      externalRequests,
      errors,
    };

    for (const city of meta.cities) {
      await page.evaluate((id) => window.__atlasContactSheet.loadCity(id), city.id);
      // Overview screenshot for city preview cards.
      await page.evaluate((id) => window.__atlasContactSheet.showOverview(id), city.id);
      await page.screenshot({ path: join(root, 'public', 'previews', `${city.id}.png`) });

      const cityShots = [];
      for (const lm of meta.quizLandmarks.filter((l) => l.cityId === city.id)) {
        for (const kind of ['quiz', 'explorer']) {
          const metrics = await page.evaluate(
            ([id, k]) => window.__atlasContactSheet.showPreset(id, k),
            [lm.id, kind],
          );
          const fileName = `${lm.id}-${kind}.png`;
          await page.screenshot({ path: join(outDir, fileName) });
          if (kind === 'quiz') {
            report.landmarks.push({
              landmarkId: lm.id,
              cityId: city.id,
              name: lm.name,
              quizPresetMetrics: metrics,
              file: fileName,
            });
            cityShots.push({ label: `${lm.name} — quiz camera`, file: fileName });
          } else {
            cityShots.push({ label: `${lm.name} — explorer camera`, file: fileName });
          }
        }
      }
      report.cities[city.id] = {
        gpuMeshCountAfterCity: await page.evaluate(() => window.__atlasContactSheet.gpuMeshCount()),
      };

      // Compose a labelled contact sheet page and capture it as one image per city.
      const imagesHtml = cityShots
        .map((s) => {
          const b64 = readFileSync(join(outDir, s.file)).toString('base64');
          return `<figure><img src="data:image/png;base64,${b64}" /><figcaption>${s.label}</figcaption></figure>`;
        })
        .join('\n');
      await sheetPage.setViewportSize({ width: 1240, height: 900 });
      await sheetPage.setContent(
        `<!doctype html><html><body style="margin:0;background:#111;color:#f7f4ea;font:16px sans-serif;padding:16px">
        <h2>${city.name} — Atlas Quest landmark camera contact sheet</h2>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${imagesHtml}</div>
        <style>figure{margin:0;background:#1c1b24;border-radius:8px;padding:8px}img{width:100%;display:block}figcaption{padding:6px 2px;font-weight:600}</style>
      </body></html>`,
        { waitUntil: 'load' },
      );
      await sheetPage.screenshot({ path: join(outDir, `${city.id}-contact-sheet.png`), fullPage: true });
    }

    report.externalRequests = externalRequests;
    report.errors = errors;
    writeFileSync(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      JSON.stringify(
        {
          externalRequests: externalRequests.length,
          errors: errors.length,
          landmarks: report.landmarks.map((l) => ({
            id: l.landmarkId,
            cornersIn: Number(l.quizPresetMetrics.cornersInViewportFraction.toFixed(2)),
            clear: Number(l.quizPresetMetrics.unobstructedSampleFraction.toFixed(2)),
            glError: l.quizPresetMetrics.glError,
          })),
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
