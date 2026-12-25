#!/usr/bin/env node
/**
 * Isolated model preview pipeline for authoring/reviewing landmark geometry.
 * Builds one or more city spec modules into temporary GLB/LMR files (never touches content/ or public/),
 * renders front, back and city-context views in real WebGL2 via headless Chromium, and writes a single
 * labelled contact sheet plus nearby OSM building footprints (in model-local coordinates) per city.
 *
 * Usage: node tools/model-preview.mjs --city berlin,paris   (or --all)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { previewSpecs } from './model-lib.mjs';
import { EXPANSION_CITY_MODULES, EXPANSION_CITY_SPECS } from './expansion-model-registry.mjs';

const root = process.cwd();

const CITY_MODULES = {
  'berlin-mitte': 'berlin',
  'leipzig-center': 'leipzig',
  'prague-old-town': 'prague',
  'vienna-innere-stadt': 'vienna',
  'paris-ile-louvre': 'paris',
  'amsterdam-centrum': 'amsterdam',
  'barcelona-gotic': 'barcelona',
  'copenhagen-indre-by': 'copenhagen',
  'london-westminster': 'london',
  ...EXPANSION_CITY_MODULES,
};

function interpZoom(z) {
  const levels = [4, 6, 8, 10, 12, 16];
  const i = Math.min(levels.length - 2, Math.floor(z));
  const f = z - i;
  return levels[i] * (1 - f) + levels[i + 1] * f;
}

function autoFrameFromBounds(position, yawModel, bounds, yaw, pitchDeg, margin = 1.24, aspect = 1200 / 820) {
  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cy = bounds.min[1] + (bounds.max[1] - bounds.min[1]) * 0.46;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const cos = Math.cos(yawModel),
    sin = Math.sin(yawModel);
  const tx = position.x + cx * cos + cz * sin;
  const ty = position.y + cy;
  const tz = position.z - cx * sin + cz * cos;
  const p = (pitchDeg * Math.PI) / 180;
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [-Math.sin(p) * Math.sin(yaw), Math.cos(p), -Math.sin(p) * Math.cos(yaw)];
  let uMax = 0,
    vMax = 0;
  for (const x of [bounds.min[0], bounds.max[0]])
    for (const y of [bounds.min[1], bounds.max[1]])
      for (const z of [bounds.min[2], bounds.max[2]]) {
        const wx = x * cos + z * sin,
          wy = y - cy,
          wz = -x * sin + z * cos;
        uMax = Math.max(uMax, Math.abs(wx * right[0] + wz * right[2]));
        vMax = Math.max(vMax, Math.abs(wx * up[0] + wy * up[1] + wz * up[2]));
      }
  const neededViewH = Math.max(vMax * margin, (uMax * margin) / aspect) * 2;
  const sceneH = 412;
  let bestZ = -4.8;
  for (let z = -5; z <= 8; z += 0.05) {
    const zr = Math.round(z * 100) / 100;
    const level = zr >= 0 ? interpZoom(zr) : 4 * Math.pow(0.72, -zr);
    if ((sceneH * Math.SQRT2) / level >= neededViewH) bestZ = zr;
  }
  return { target: [tx, ty, tz], yaw, pitchDeg, zoomIndex: bestZ };
}

async function main() {
  const args = process.argv.slice(2);
  let requested = [];
  if (args.includes('--all')) requested = Object.keys(CITY_MODULES);
  else {
    const i = args.indexOf('--city');
    if (i >= 0 && args[i + 1]) {
      requested = args[i + 1].split(',').map((token) => {
        const t = token.trim();
        const entry = Object.entries(CITY_MODULES).find(([id, slug]) => id === t || slug === t);
        if (!entry) throw new Error(`Unknown city '${t}'. Valid: ${Object.keys(CITY_MODULES).join(', ')}`);
        return entry[0];
      });
    }
  }
  if (requested.length === 0) throw new Error('Pass --city <id|slug>[,<id|slug>...] or --all');

  const vite = await createServer({
    configFile: resolve(root, 'apps/game/vite.config.ts'),
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;
  const baseUrl = `http://127.0.0.1:${port}/`;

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
    for (const cityId of requested) {
      const slug = CITY_MODULES[cityId];
      const mod = await import(`./models/${slug}.mjs`);
      const specs = mod.default;
      const legacy = !Array.isArray(specs[0].position);
      const specVersion =
        EXPANSION_CITY_SPECS[cityId]?.specVersion ??
        (legacy ? 'atlas-landmarks-v1.1.0' : 'atlas-m7-landmarks-v1.1.0');
      const outDir = join(root, '.cache', 'model-preview', slug);
      mkdirSync(outDir, { recursive: true });
      const built = previewSpecs(specs, legacy, specVersion, outDir);

      const context = await browser.newContext({
        viewport: { width: 1200, height: 820 },
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      const sheetPage = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });

      await page.goto(`${baseUrl}?contactSheet=1`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__atlasContactSheet), null, { timeout: 60_000 });
      await page.evaluate((id) => window.__atlasContactSheet.loadCity(id), cityId);

      const osmContext = {};
      const cards = [];
      const metrics = {};
      for (const spec of specs) {
        const b = built[spec.id];
        osmContext[spec.id] = await page.evaluate((id) => window.__atlasContactSheet.osmContext(id), spec.id);
        const pos = { x: b.position.x, y: b.position.y, z: b.position.z };
        const frontYaw =
          spec.frontYaw ?? spec.camYaw ?? spec.quizCamera?.yaw ?? spec.explorerCamera?.yaw ?? 0.7;
        const lmrUrl = `/@fs${b.lmrPath}`;
        const vf = autoFrameFromBounds(pos, b.yaw, b.localBounds, frontYaw, 34, 1.26);
        const vb = autoFrameFromBounds(pos, b.yaw, b.localBounds, frontYaw + Math.PI, 34, 1.26);
        const vc = autoFrameFromBounds(pos, b.yaw, b.localBounds, frontYaw + 0.35, 38, 2.05);
        await page.evaluate(
          ([id, v]) => window.__atlasContactSheet.showModelView(id, 'single-landmark', v),
          [spec.id, { ...vf, lmrUrl }],
        );
        const ff = `${spec.id}-front.png`;
        await page.screenshot({ path: join(outDir, ff) });
        await page.evaluate(
          ([id, v]) => window.__atlasContactSheet.showModelView(id, 'single-landmark', v),
          [spec.id, { ...vb, lmrUrl }],
        );
        const fb = `${spec.id}-back.png`;
        await page.screenshot({ path: join(outDir, fb) });
        const cm = await page.evaluate(
          ([id, v]) => window.__atlasContactSheet.showModelView(id, 'normal', v),
          [spec.id, { ...vc, lmrUrl }],
        );
        const fc = `${spec.id}-ctx.png`;
        await page.screenshot({ path: join(outDir, fc) });
        metrics[spec.id] = {
          height: b.height,
          bounds: b.localBounds,
          footprint: b.footprint,
          glError: cm?.glError,
        };
        cards.push({
          label: `${spec.id} — h=${b.height} m`,
          files: [ff, fb, fc],
          referenceData: readFileSync(join(root, 'content', 'images', `${spec.id}.webp`)).toString('base64'),
        });
      }

      const html = `<!doctype html><html><body style="margin:0;background:#111;color:#f7f4ea;font:600 15px sans-serif;padding:8px">
        <div style="font-size:20px;margin:4px 0 8px">${cityId} — cols: reference photo / isolated front / isolated back / city context</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        ${cards
          .map(
            (c) =>
              `<figure style="margin:0;background:#222;border-radius:6px;padding:4px"><img src="data:image/webp;base64,${c.referenceData}" style="width:100%;display:block;aspect-ratio:1200/820;object-fit:contain"/><figcaption>${c.label} · reference photo</figcaption></figure>` +
              c.files
                .map(
                  (f, idx) =>
                    `<figure style="margin:0;background:#222;border-radius:6px;padding:4px"><img src="data:image/png;base64,${readFileSync(join(outDir, f)).toString('base64')}" style="width:100%;display:block"/><figcaption>${c.label} · ${['front', 'back', 'context'][idx]}</figcaption></figure>`,
                )
                .join(''),
          )
          .join('')}
        </div></body></html>`;
      await sheetPage.setViewportSize({ width: 1560, height: 1000 });
      await sheetPage.setContent(html, { waitUntil: 'load' });
      const sheetPath = join(outDir, 'contact-sheet.png');
      await sheetPage.screenshot({ path: sheetPath, fullPage: true });

      writeFileSync(join(outDir, 'osm-context.json'), JSON.stringify(osmContext, null, 2));
      writeFileSync(join(outDir, 'preview-summary.json'), JSON.stringify({ metrics, errors }, null, 2));
      console.log(
        `${cityId}: sheet=${sheetPath} glErrors=${Object.values(metrics)
          .map((m) => m.glError)
          .join(',')} pageErrors=${errors.length}`,
      );
      if (errors.length) console.log(errors.slice(0, 5));
      await context.close();
    }
  } finally {
    await browser.close();
    await vite.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
