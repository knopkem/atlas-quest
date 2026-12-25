#!/usr/bin/env node
/**
 * Build-time downloader for real landmark reference photographs.
 * Resolves a landmark photograph (Wikipedia lead photo, falling back to Wikidata P18 when the lead
 * image is a logo/SVG), downloads a thumbnail from Wikimedia, converts it to compact WebP, and
 * records real author, licence and file-page attribution from `imageinfo` extmetadata.
 *
 * Writes committed offline inputs under content/images/<id>.webp and content/images-manifest.json,
 * and caches raw responses in .cache/wiki-images/ so subsequent runs work offline from cache.
 *
 * Usage: node tools/fetch-images.mjs [--offline]
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { loadSourceContent, repoRoot } from './content-lib.mjs';

const USER_AGENT =
  'AtlasQuestContentBuilder/0.2 (offline educational geography quiz; https://github.com/atlas-quest/build)';
const OFFLINE = process.argv.includes('--offline');
const cacheDir = join(repoRoot, '.cache', 'wiki-images');
const imagesDir = join(repoRoot, 'content', 'images');
mkdirSync(cacheDir, { recursive: true });
mkdirSync(imagesDir, { recursive: true });

let lastRequestAt = 0;
async function politeDelay(ms) {
  const wait = Math.max(0, ms - (Date.now() - lastRequestAt));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();
}

async function fetchJsonCached(url, cacheFile, { minIntervalMs = 1500, refresh = false } = {}) {
  if (!refresh && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  if (OFFLINE) throw new Error(`Offline mode: missing cached JSON ${cacheFile}`);
  for (let attempt = 0; attempt <= 3; attempt++) {
    await politeDelay(minIntervalMs);
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(25_000),
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 3) {
        const retryAfter = Number(res.headers.get('retry-after')) || 0;
        await new Promise((r) => setTimeout(r, Math.max(retryAfter * 1000, 5000 * 2 ** attempt)));
        continue;
      }
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    const data = await res.json();
    writeFileSync(cacheFile, JSON.stringify(data, null, 2));
    return data;
  }
  throw new Error(`Failed to fetch ${url}`);
}

async function fetchBinaryCached(url, cacheFile, refresh = false) {
  if (!refresh && existsSync(cacheFile)) {
    const buf = readFileSync(cacheFile);
    if (buf.length > 500) return buf;
  }
  if (OFFLINE) throw new Error(`Offline mode: missing cached image ${cacheFile}`);
  for (let attempt = 0; attempt <= 3; attempt++) {
    await politeDelay(1300);
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 3) {
        const retryAfter = Number(res.headers.get('retry-after')) || 0;
        await new Promise((r) => setTimeout(r, Math.max(retryAfter * 1000, 5000 * 2 ** attempt)));
        continue;
      }
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(cacheFile, buf);
    return buf;
  }
  throw new Error(`Failed to download image ${url}`);
}

function decodeHtmlEntities(text) {
  return String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function wikipediaInfoFromLandmark(lm) {
  const source =
    lm.sources.find((s) => /en\.wikipedia\.org\/wiki\//.test(s.url)) ??
    lm.sources.find((s) => /wikipedia\.org\/wiki\//.test(s.url));
  if (!source) throw new Error(`${lm.id}: no Wikipedia source URL found`);
  const u = new URL(source.url);
  const raw = u.pathname.split('/wiki/')[1].split('#')[0].split('?')[0];
  return { origin: u.origin, title: decodeURIComponent(raw).replace(/_/g, ' ') };
}

function looksLikeNonPhoto(fileName) {
  return /\.svg$/i.test(fileName) || /logo|map|plan|diagram|flag|coat|arms/i.test(fileName);
}

/** Landmarks whose Wikipedia lead image is a fire event or distant cityscape: prefer Wikidata P18 photo. */
const PREFER_WIKIDATA_P18 = new Set(['borsen-copenhagen', 'palau-de-la-musica']);
/** Explicit Commons file titles chosen after visual review for clearer exterior recognition. */
const FILE_OVERRIDES = { 'centre-pompidou': 'Pompidou center.jpg' };

async function resolvePhotoFile(lm, cacheFileFor) {
  const { origin, title } = wikipediaInfoFromLandmark(lm);
  if (FILE_OVERRIDES[lm.id]) return { origin, fileName: FILE_OVERRIDES[lm.id] };
  let pageFile = '';
  if (!PREFER_WIKIDATA_P18.has(lm.id)) {
    const apiUrl = `${origin}/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=800&titles=${encodeURIComponent(title)}`;
    const data = await fetchJsonCached(apiUrl, cacheFileFor(`pageimages-${lm.id}.json`));
    const pageInfo = Object.values(data.query?.pages ?? {})[0];
    pageFile = pageInfo?.pageimage ?? '';
    if (pageFile && !looksLikeNonPhoto(pageFile)) return { origin, fileName: pageFile };
  }

  // Fallback: Wikidata P18 image (curated main landmark photograph).
  const wd = lm.sources.find((s) => /wikidata\.org\/wiki\/Q\d+/.test(s.url));
  const qid = wd ? wd.url.match(/Q\d+/)[0] : null;
  if (qid) {
    const p18Url = `https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&entity=${qid}&property=P18`;
    const p18 = await fetchJsonCached(p18Url, cacheFileFor(`p18-${lm.id}.json`));
    const claim = p18.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
    if (typeof claim === 'string' && claim.length > 3) return { origin, fileName: claim };
  }
  if (pageFile && !looksLikeNonPhoto(pageFile)) return { origin, fileName: pageFile };
  throw new Error(`No photograph file found for '${title}'`);
}

async function main() {
  const { landmarks } = loadSourceContent(repoRoot);
  const onlyIndex = process.argv.indexOf('--only');
  const onlyIds =
    onlyIndex >= 0 && process.argv[onlyIndex + 1]
      ? new Set(
          process.argv[onlyIndex + 1]
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean),
        )
      : null;
  const targets = landmarks
    .filter((l) =>
      onlyIds
        ? onlyIds.has(l.id) && (l.status === 'quiz-ready' || l.status === 'needs-model')
        : l.status === 'quiz-ready',
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  console.log(
    `Fetching reference images for ${targets.length} ${onlyIds ? 'targeted' : 'quiz-ready'} landmarks...`,
  );

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const manifestPath = join(repoRoot, 'content', 'images-manifest.json');
  const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const manifest = onlyIds ? { ...previous } : {};
  const errors = [];

  try {
    for (const lm of targets) {
      try {
        const cacheFileFor = (name) => join(cacheDir, name);
        const { origin, fileName } = await resolvePhotoFile(lm, cacheFileFor);
        const fileTitle = /^(File|Image):/i.test(fileName) ? fileName : `File:${fileName}`;

        // Query imageinfo on the Wikipedia host itself so local (non-Commons) uploads also resolve.
        const infoUrl = `${origin}/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=800&titles=${encodeURIComponent(fileTitle)}`;
        const titleHash = createHash('sha1').update(fileTitle).digest('hex').slice(0, 10);
        const infoCache = cacheFileFor(`imageinfo-${lm.id}-${titleHash}.json`);
        // Re-fetch metadata if previous cache had a missing page.
        const existingInfo = existsSync(infoCache) ? JSON.parse(readFileSync(infoCache, 'utf8')) : null;
        const existingPage = existingInfo ? Object.values(existingInfo.query?.pages ?? {})[0] : null;
        const refreshInfo = !existingPage || Boolean(existingPage.missing) || !existingPage.imageinfo?.[0];
        const infoData = await fetchJsonCached(infoUrl, infoCache, { refresh: refreshInfo });
        const cPage = Object.values(infoData.query?.pages ?? {})[0];
        const info = cPage?.imageinfo?.[0];
        if (!info) throw new Error(`No imageinfo for ${fileTitle}`);
        const downloadUrl = info.thumburl ?? info.url;
        const meta = info.extmetadata ?? {};
        const author =
          decodeHtmlEntities(meta.Artist?.value ?? '').slice(0, 160) || 'Wikimedia Commons contributor';
        const license = decodeHtmlEntities(meta.LicenseShortName?.value ?? '').slice(0, 60);
        const sourceUrl = info.descriptionurl ?? downloadUrl;
        if (!license) throw new Error(`Missing license metadata for ${fileTitle}`);

        const rawCache = cacheFileFor(`raw-${lm.id}.img`);
        // Re-download raw bytes only when file name changed or cache missing.
        const metaKeyFile = cacheFileFor(`raw-source-${lm.id}.txt`);
        const prevRawSource = existsSync(metaKeyFile) ? readFileSync(metaKeyFile, 'utf8') : '';
        const refreshRaw = prevRawSource !== downloadUrl || !existsSync(rawCache);
        const rawBuf = await fetchBinaryCached(downloadUrl, rawCache, refreshRaw);
        writeFileSync(metaKeyFile, downloadUrl);

        const mime = rawBuf[0] === 0x89 ? 'image/png' : rawBuf[0] === 0x47 ? 'image/gif' : 'image/jpeg';
        const converted = await page.evaluate(
          async ({ b64, mimeType, maxW, maxH }) => {
            const img = new Image();
            img.src = `data:${mimeType};base64,${b64}`;
            await img.decode();
            const scale = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.naturalWidth * scale);
            canvas.height = Math.round(img.naturalHeight * scale);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#17161e';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/webp', 0.8);
            return {
              b64: dataUrl.split(',')[1],
              width: canvas.width,
              height: canvas.height,
            };
          },
          { b64: rawBuf.toString('base64'), mimeType: mime, maxW: 720, maxH: 900 },
        );
        const webp = Buffer.from(converted.b64, 'base64');
        if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') {
          throw new Error(`Encoded image for ${lm.id} is not WebP`);
        }
        writeFileSync(join(imagesDir, `${lm.id}.webp`), webp);

        const cityName = lm.cityId;
        const alt = `Photograph of ${lm.name} in ${cityName} showing the landmark's real architecture`;
        manifest[lm.id] = {
          file: `content/images/${lm.id}.webp`,
          section: `images/${lm.id}.webp`,
          alt,
          author,
          license,
          licenseUrl: meta.LicenseUrl?.value ?? '',
          sourceUrl,
          originalImageUrl: downloadUrl,
          imageFile: fileName,
          width: converted.width,
          height: converted.height,
          bytes: webp.length,
          sha256: createHash('sha256').update(webp).digest('hex'),
        };
        console.log(
          `  OK ${lm.id}: ${converted.width}x${converted.height} ${(webp.length / 1024).toFixed(0)} KB — ${license} / ${author.slice(0, 45)}`,
        );
      } catch (e) {
        errors.push(`${lm.id}: ${e.message}`);
        console.error(`  FAIL ${lm.id}: ${e.message}`);
      }
    }
  } finally {
    await browser.close();
  }

  // Drop obsolete per-id commons caches from the earlier prototype pass (keeps cache tidy).
  for (const lm of targets) {
    const old = join(cacheDir, `commons-${lm.id}.json`);
    if (existsSync(old)) rmSync(old);
  }

  const sorted = Object.fromEntries(
    Object.keys(manifest)
      .sort()
      .map((k) => [k, manifest[k]]),
  );
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(
    `Wrote ${Object.keys(sorted).length} images to content/images-manifest.json (${errors.length} errors).`,
  );
  if (onlyIds) {
    if (targets.some((lm) => !sorted[lm.id])) process.exitCode = 1;
  } else if (Object.keys(sorted).length !== targets.length) {
    process.exitCode = 1;
  }
  if (errors.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
