import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repository = fileURLToPath(new URL('..', import.meta.url));
const referenceRoot = path.resolve(repository, '..');
const arguments_ = process.argv.slice(2);
const option = (name, fallback) => {
  const index = arguments_.indexOf(name);
  return index >= 0 && arguments_[index + 1] ? arguments_[index + 1] : fallback;
};
const outputDirectory = path.resolve(repository, option('--out', 'test-results/visual-fidelity'));
const referenceUrl = option('--reference-url', process.env.REFERENCE_URL ?? 'http://127.0.0.1:8765/');
const atlasUrl = option('--atlas-url', process.env.ATLAS_URL ?? 'http://127.0.0.1:5173/?map=leipzig-center');
const baselinePath = option('--save-baseline', '');
const checkPath = option('--check', '');

// The reference-baked Leipzig pack shares the original metric coordinate frame.
const poses = [
  { id: 'market', reference: [-110, 0, -20], atlas: [-110, 0, -20], yaw: Math.PI / 4, zoom: 1 },
  { id: 'old-town-hall', reference: [-82, 4, -63], atlas: [-82, 4, -63], yaw: 0, zoom: 2 },
  { id: 'augustusplatz', reference: [180, 3, 150], atlas: [180, 3, 150], yaw: Math.PI / 4, zoom: 1 },
  { id: 'southern-props', reference: [-200, 2, 220], atlas: [-200, 2, 220], yaw: -Math.PI / 4, zoom: 2 },
  { id: 'market-motion-a', reference: [-110, 0, -20], atlas: [-110, 0, -20], yaw: Math.PI / 4, zoom: 2 },
  { id: 'market-motion-b', reference: [-98, 0, -20], atlas: [-98, 0, -20], yaw: Math.PI / 4, zoom: 2 },
  {
    id: 'player-tank',
    reference: [-122, 0, -82],
    atlas: [-122, 0, -82],
    yaw: Math.PI / 4,
    zoom: 4,
    tank: { x: -122, z: -82, heading: 0.5, turret: 0.3, gun: 0.05 },
  },
];

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const writePng = async (name, dataUrl) => {
  await writeFile(path.join(outputDirectory, `${name}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
};

async function responds(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureServer(url, kind) {
  if (await responds(url)) return null;
  const target = new URL(url);
  const child =
    kind === 'reference'
      ? spawn('python3', ['server.py', '--port', target.port || '8765'], {
          cwd: referenceRoot,
          stdio: 'ignore',
        })
      : spawn('pnpm', ['dev'], { cwd: repository, stdio: 'ignore' });
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await responds(url)) return child;
    if (child.exitCode !== null) break;
    await sleep(250);
  }
  child.kill();
  throw new Error(`Unable to start the ${kind} server at ${url}`);
}

async function analysePair(page, reference, atlas) {
  return page.evaluate(
    async ({ reference, atlas }) => {
      const load = (source) =>
        new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = reject;
          image.src = source;
        });
      const [referenceImage, atlasImage] = await Promise.all([load(reference), load(atlas)]);
      if (referenceImage.width !== atlasImage.width || referenceImage.height !== atlasImage.height) {
        throw new Error(
          `Capture dimensions differ: ${referenceImage.width}x${referenceImage.height} vs ${atlasImage.width}x${atlasImage.height}`,
        );
      }
      const width = referenceImage.width;
      const height = referenceImage.height;
      const read = (image) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height).data;
      };
      const a = read(referenceImage);
      const b = read(atlasImage);
      const count = width * height;
      const luminance = (data, index) =>
        (data[index] * 0.2126 + data[index + 1] * 0.7152 + data[index + 2] * 0.0722) / 255;
      const la = new Float64Array(count);
      const lb = new Float64Array(count);
      const diff = new Uint8ClampedArray(count * 4);
      const overlay = new Uint8ClampedArray(count * 4);
      const colorA = new Float64Array(4096);
      const colorB = new Float64Array(4096);
      const lumaA = new Float64Array(64);
      const lumaB = new Float64Array(64);
      let absolute = 0;
      let squared = 0;
      let edgesA = 0;
      let edgesB = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const pixel = y * width + x;
          const index = pixel * 4;
          la[pixel] = luminance(a, index);
          lb[pixel] = luminance(b, index);
          lumaA[Math.min(63, Math.floor(la[pixel] * 64))]++;
          lumaB[Math.min(63, Math.floor(lb[pixel] * 64))]++;
          const ca = ((a[index] >> 4) << 8) | ((a[index + 1] >> 4) << 4) | (a[index + 2] >> 4);
          const cb = ((b[index] >> 4) << 8) | ((b[index + 1] >> 4) << 4) | (b[index + 2] >> 4);
          colorA[ca]++;
          colorB[cb]++;
          for (let channel = 0; channel < 3; channel++) {
            const delta = a[index + channel] - b[index + channel];
            absolute += Math.abs(delta);
            squared += delta * delta;
            diff[index + channel] = Math.min(255, Math.abs(delta) * 3);
          }
          diff[index + 3] = 255;
          overlay[index] = a[index];
          overlay[index + 1] = b[index + 1];
          overlay[index + 2] = b[index + 2];
          overlay[index + 3] = 255;
          if (x + 1 < width) {
            if (Math.abs(la[pixel] - luminance(a, index + 4)) > 0.12) edgesA++;
            if (Math.abs(lb[pixel] - luminance(b, index + 4)) > 0.12) edgesB++;
          }
          if (y + 1 < height) {
            if (Math.abs(la[pixel] - luminance(a, index + width * 4)) > 0.12) edgesA++;
            if (Math.abs(lb[pixel] - luminance(b, index + width * 4)) > 0.12) edgesB++;
          }
        }
      }
      const distributionDistance = (first, second) => {
        let result = 0;
        for (let index = 0; index < first.length; index++)
          result += Math.abs(first[index] / count - second[index] / count);
        return result * 0.5;
      };
      const columns = 8;
      const rows = 5;
      const regions = [];
      let ssimSum = 0;
      const heat = new Uint8ClampedArray(count * 4);
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const x0 = Math.floor((column * width) / columns);
          const x1 = Math.floor(((column + 1) * width) / columns);
          const y0 = Math.floor((row * height) / rows);
          const y1 = Math.floor(((row + 1) * height) / rows);
          let n = 0;
          let sumA = 0;
          let sumB = 0;
          let sumA2 = 0;
          let sumB2 = 0;
          let sumAB = 0;
          let error = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const pixel = y * width + x;
              const index = pixel * 4;
              const va = la[pixel];
              const vb = lb[pixel];
              n++;
              sumA += va;
              sumB += vb;
              sumA2 += va * va;
              sumB2 += vb * vb;
              sumAB += va * vb;
              for (let channel = 0; channel < 3; channel++)
                error += Math.abs(a[index + channel] - b[index + channel]);
            }
          }
          const meanA = sumA / n;
          const meanB = sumB / n;
          const varianceA = Math.max(0, sumA2 / n - meanA * meanA);
          const varianceB = Math.max(0, sumB2 / n - meanB * meanB);
          const covariance = sumAB / n - meanA * meanB;
          const ssim =
            ((2 * meanA * meanB + 0.0001) * (2 * covariance + 0.0009)) /
            ((meanA * meanA + meanB * meanB + 0.0001) * (varianceA + varianceB + 0.0009));
          const mae = error / (n * 3 * 255);
          ssimSum += ssim;
          regions.push({ column, row, mae, ssim });
          const intensity = Math.min(255, Math.round(mae * 1000));
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const index = (y * width + x) * 4;
              heat[index] = intensity;
              heat[index + 1] = Math.max(0, 160 - intensity);
              heat[index + 2] = Math.max(0, 120 - intensity);
              heat[index + 3] = 255;
            }
          }
        }
      }
      const dataUrl = (data) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.putImageData(new ImageData(data, width, height), 0, 0);
        return canvas.toDataURL('image/png');
      };
      return {
        width,
        height,
        metrics: {
          mae: absolute / (count * 3 * 255),
          rmse: Math.sqrt(squared / (count * 3)) / 255,
          ssim: ssimSum / regions.length,
          paletteDistributionDistance: distributionDistance(colorA, colorB),
          luminanceDistributionDistance: distributionDistance(lumaA, lumaB),
          referenceEdgeDensity: edgesA / (count * 2),
          atlasEdgeDensity: edgesB / (count * 2),
          edgeDensityDelta: (edgesB - edgesA) / (count * 2),
        },
        regions,
        images: { diff: dataUrl(diff), overlay: dataUrl(overlay), heatmap: dataUrl(heat) },
      };
    },
    { reference, atlas },
  );
}

const children = [];
let browser;
try {
  await mkdir(outputDirectory, { recursive: true });
  const referenceServer = await ensureServer(referenceUrl, 'reference');
  if (referenceServer) children.push(referenceServer);
  const atlasServer = await ensureServer(atlasUrl, 'atlas');
  if (atlasServer) children.push(atlasServer);
  browser = await chromium.launch({
    headless: true,
    args: [
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-swiftshader',
    ],
  });
  const referencePage = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  await referencePage.goto(referenceUrl);
  if (!/Panzerduell Leipzig/.test(await referencePage.title()))
    throw new Error(`${referenceUrl} is not the original Leipzig game`);
  await referencePage.waitForFunction(() => typeof anzeige !== 'undefined' && anzeige.bereit, null, {
    timeout: 90_000,
  });
  await referencePage.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    spiel.kamera = () => {};
    spiel.takt = () => {};
    wetter.art = 0;
    wetter.nacht = 0;
    wetter.sofort();
  });

  const atlasPage = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  await atlasPage.goto(atlasUrl);
  await atlasPage.waitForFunction(() => document.querySelector('#loading-screen').hidden, null, {
    timeout: 90_000,
  });
  if (!/Atlas Duel/.test(await atlasPage.title())) throw new Error(`${atlasUrl} is not Atlas Duel`);
  await atlasPage.click('#play-button');
  await atlasPage.evaluate(() => {
    const session = window.__atlasSession;
    cancelAnimationFrame(session.raf);
    session.disposed = true;
    session.game.weather.kind = 0;
    session.game.weather.night = 0;
    session.game.weather.update(10);
  });
  const analysisPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const reports = [];
  for (const pose of poses) {
    const reference = await referencePage.evaluate((pose) => {
      if (pose.tank) {
        if (!spiel.mein) {
          spiel.starten('solo', 'mittel');
          spiel.rundeLaden(1, 123456, 0);
        }
        spiel.mein.x = pose.tank.x;
        spiel.mein.z = pose.tank.z;
        spiel.mein.y = boden.hoehe(pose.tank.x, pose.tank.z);
        spiel.mein.kurs = pose.tank.heading;
        spiel.mein.turm = pose.tank.turret;
        spiel.mein.rohr = pose.tank.gun;
        spiel.mein.tempo = 0;
        spiel.mein.stelle();
      }
      bild.blick = [...pose.reference];
      bild.drehung = bild.drehSoll = pose.yaw;
      bild.stufe = pose.zoom;
      bild.zeit = 0;
      for (let index = 0; index < 8; index++) spiel.malen(0);
      return document.querySelector('#welt').toDataURL('image/png');
    }, pose);
    const atlas = await atlasPage.evaluate((pose) => {
      const session = window.__atlasSession;
      if (pose.tank) {
        session.game.player.x = pose.tank.x;
        session.game.player.z = pose.tank.z;
        session.game.player.heading = pose.tank.heading;
        session.game.player.turretAngle = pose.tank.turret;
        session.game.player.gunElevation = pose.tank.gun;
        session.game.player.speed = 0;
        session.game.player.updateMatrices();
      }
      const frame = session.buildFrame();
      frame.cameraTarget = [...pose.atlas];
      frame.cameraYaw = pose.yaw;
      frame.zoomIndex = pose.zoom;
      frame.time = 0;
      frame.models = pose.tank ? session.game.modelDraws() : [];
      frame.particles = [];
      frame.instances = [];
      frame.bubbles = pose.tank
        ? [{ position: [session.game.player.x, session.game.player.y + 1, session.game.player.z], radius: 8 }]
        : [];
      for (let index = 0; index < 400 && session.world.terrain.dirtyChunks.size > 0; index++) {
        session.renderer.render(frame);
      }
      for (let index = 0; index < 24; index++) session.renderer.render(frame);
      return session.renderer.canvas.toDataURL('image/png');
    }, pose);
    const analysis = await analysePair(analysisPage, reference, atlas);
    await Promise.all([
      writePng(`${pose.id}-reference`, reference),
      writePng(`${pose.id}-atlas`, atlas),
      writePng(`${pose.id}-diff`, analysis.images.diff),
      writePng(`${pose.id}-overlay`, analysis.images.overlay),
      writePng(`${pose.id}-heatmap`, analysis.images.heatmap),
    ]);
    reports.push({ pose, metrics: analysis.metrics, regions: analysis.regions });
    console.log(
      `${pose.id}: MAE ${(analysis.metrics.mae * 100).toFixed(2)}%, SSIM ${analysis.metrics.ssim.toFixed(3)}, palette Δ ${(analysis.metrics.paletteDistributionDistance * 100).toFixed(2)}%`,
    );
  }
  const average = (key) => reports.reduce((sum, report) => sum + report.metrics[key], 0) / reports.length;
  const summary = {
    coordinateRegistration: { referenceToAtlas: [0, 0, 0], viewport: [1280, 800] },
    average: {
      mae: average('mae'),
      rmse: average('rmse'),
      ssim: average('ssim'),
      paletteDistributionDistance: average('paletteDistributionDistance'),
      luminanceDistributionDistance: average('luminanceDistributionDistance'),
      edgeDensityDelta: average('edgeDensityDelta'),
    },
    poses: reports,
  };
  await writeFile(path.join(outputDirectory, 'report.json'), `${JSON.stringify(summary, null, 2)}\n`);
  if (baselinePath)
    await writeFile(path.resolve(repository, baselinePath), `${JSON.stringify(summary, null, 2)}\n`);
  if (checkPath) {
    const baseline = JSON.parse(await readFile(path.resolve(repository, checkPath), 'utf8'));
    if (
      summary.average.ssim < baseline.average.ssim - 0.005 ||
      summary.average.mae > baseline.average.mae + 0.002
    ) {
      throw new Error(
        `Visual regression: SSIM ${summary.average.ssim} vs ${baseline.average.ssim}, MAE ${summary.average.mae} vs ${baseline.average.mae}`,
      );
    }
  }
  console.log(
    `Average: MAE ${(summary.average.mae * 100).toFixed(2)}%, SSIM ${summary.average.ssim.toFixed(3)}`,
  );
  console.log(`Artifacts: ${outputDirectory}`);
} finally {
  if (browser) await browser.close();
  for (const child of children) child.kill();
}
