/**
 * Deterministic ZIP writer and strict itch.io HTML5 release validator (no external dependencies).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function isSafeZipPath(path) {
  if (typeof path !== 'string' || !path || path.length > 260) return false;
  if (path.startsWith('/') || path.startsWith('\\') || path.includes('\\')) return false;
  if (/^[a-zA-Z]:/.test(path)) return false;
  const parts = path.split('/');
  return parts.every((p) => p !== '' && p !== '.' && p !== '..');
}

/**
 * Encodes entries into a deterministic ZIP (fixed timestamps, UTF-8 flag, deflate method).
 * Does not run policy checks — `validateZipArchive` performs all validation on encoded bytes.
 */
export function encodeZip(entries) {
  const sorted = [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  // Fixed DOS date: 2026-01-01 00:00:00.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of sorted) {
    const name = Buffer.from(entry.path, 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const method = entry.store ? 0 : 8;
    const compressed = method === 0 ? data : deflateRawSync(data, { level: 9 });
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const localBuf = Buffer.concat(localParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(sorted.length, 8);
  eocd.writeUInt16LE(sorted.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(localBuf.length, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([localBuf, centralBuf, eocd]);
}

export const ITCH_LIMITS = {
  maxFiles: 1000,
  maxTotalBytes: 500 * 1024 * 1024,
  maxFileBytes: 200 * 1024 * 1024,
  maxPathLength: 200,
};

/**
 * Validates central directory, local headers, CRC-32 and inflated sizes of every entry,
 * plus itch's file-count/size/path limits and Atlas Quest release hygiene.
 */
export function validateZipArchive(zipBytes, customLimits = {}) {
  const limits = { ...ITCH_LIMITS, ...customLimits };
  const buf = Buffer.isBuffer(zipBytes) ? zipBytes : Buffer.from(zipBytes);
  if (buf.length < 22) throw new Error('ZIP too small');
  let eocd = -1;
  const minScan = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= minScan; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 && i + 22 + buf.readUInt16LE(i + 20) === buf.length) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('ZIP end-of-central-directory record not found');
  const count = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (cdOffset + cdSize > buf.length || cdOffset + cdSize > eocd)
    throw new Error('ZIP central directory offset/size invalid');

  const errors = [];
  const files = [];
  const caseMap = new Map();
  let cursor = cdOffset;
  let totalUncompressed = 0;
  let largestFileBytes = 0;
  let hasIndexHtml = false;

  for (let i = 0; i < count; i++) {
    if (cursor + 46 > eocd || buf.readUInt32LE(cursor) !== 0x02014b50) {
      errors.push(`central directory record ${i} malformed`);
      break;
    }
    const method = buf.readUInt16LE(cursor + 10);
    const crc = buf.readUInt32LE(cursor + 16);
    const compSize = buf.readUInt32LE(cursor + 20);
    const uncompSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString('utf8', cursor + 46, cursor + 46 + nameLen);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (!isSafeZipPath(name)) errors.push(`unsafe path: ${name}`);
    if (name.length > limits.maxPathLength) errors.push(`path too long (${name.length}): ${name}`);
    const lower = name.toLowerCase();
    if (caseMap.has(lower)) errors.push(`case collision or duplicate path: ${name} vs ${caseMap.get(lower)}`);
    else caseMap.set(lower, name);

    if (name.startsWith('maps/') || name.startsWith('fixtures/') || name.includes('/src/'))
      errors.push(`non-production path in release: ${name}`);
    if (name.endsWith('.map') || name.endsWith('.ts') || name.endsWith('.tsx'))
      errors.push(`source/source-map file in release: ${name}`);
    if (name === '.DS_Store' || name.endsWith('/.DS_Store')) errors.push(`cache/OS metadata file: ${name}`);

    if (uncompSize > limits.maxFileBytes)
      errors.push(`file ${name} is ${uncompSize} bytes, exceeding per-file limit ${limits.maxFileBytes}`);
    totalUncompressed += uncompSize;
    largestFileBytes = Math.max(largestFileBytes, uncompSize);
    if (name === 'index.html') hasIndexHtml = true;

    if (method !== 0 && method !== 8) {
      errors.push(`unsupported compression method ${method} for ${name}`);
      continue;
    }
    if (localOffset + 30 > cdOffset || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      errors.push(`local header missing or overlapping central directory for ${name}`);
      continue;
    }
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const localName = buf.toString('utf8', localOffset + 30, localOffset + 30 + localNameLen);
    if (localName !== name) errors.push(`local filename differs from central directory for ${name}`);
    if (dataStart + compSize > cdOffset) {
      errors.push(`entry data overlaps central directory: ${name}`);
      continue;
    }
    try {
      const raw =
        method === 0
          ? buf.subarray(dataStart, dataStart + compSize)
          : inflateRawSync(buf.subarray(dataStart, dataStart + compSize));
      if (raw.length !== uncompSize) errors.push(`uncompressed size mismatch for ${name}`);
      if (crc32(raw) !== crc) errors.push(`CRC-32 mismatch for ${name}`);
    } catch (err) {
      errors.push(`failed to decompress ${name}: ${String(err)}`);
    }
    files.push({ path: name, byteLength: uncompSize, compressedByteLength: compSize });
  }

  if (cursor !== cdOffset + cdSize) errors.push('trailing or missing bytes in central directory');
  if (count > limits.maxFiles) errors.push(`ZIP has ${count} files, exceeding limit ${limits.maxFiles}`);
  if (totalUncompressed > limits.maxTotalBytes)
    errors.push(`extracted size ${totalUncompressed} bytes exceeds limit ${limits.maxTotalBytes}`);
  if (!hasIndexHtml) errors.push('index.html is not at the ZIP root');

  if (errors.length > 0) throw new Error(`Release ZIP validation failed:\n${errors.slice(0, 20).join('\n')}`);
  return {
    fileCount: count,
    totalUncompressedBytes: totalUncompressed,
    totalZipBytes: buf.length,
    largestFileBytes,
    files,
  };
}

function walkFiles(dir) {
  if (!statSyncOrNull(dir)?.isDirectory()) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

function statSyncOrNull(p) {
  try {
    return statSync(p);
  } catch {
    return null;
  }
}

/** Stages only production allowlisted files from dist/ into an in-memory ZIP entry list. */
export function collectReleaseEntries(distDir) {
  const entries = [];
  const indexPath = join(distDir, 'index.html');
  const html = readFileSync(indexPath, 'utf8');
  if (/\s(?:src|href)="\/(?!\/)/.test(html))
    throw new Error('index.html contains root-absolute asset URLs; Vite base must be "./"');
  entries.push({ path: 'index.html', data: Buffer.from(html, 'utf8') });

  const pushIf = (absPath, destPath, predicate) => {
    if (predicate(destPath)) entries.push({ path: destPath, data: readFileSync(absPath) });
  };
  for (const f of walkFiles(join(distDir, 'assets')))
    pushIf(f, relative(distDir, f).split('\\').join('/'), (p) => /\.(js|css)$/.test(p));
  for (const f of walkFiles(join(distDir, 'cities')))
    pushIf(f, relative(distDir, f).split('\\').join('/'), (p) => p.endsWith('.pack'));
  for (const f of walkFiles(join(distDir, 'content')))
    pushIf(f, relative(distDir, f).split('\\').join('/'), (p) => p.endsWith('.json'));
  for (const f of walkFiles(join(distDir, 'previews')))
    pushIf(f, relative(distDir, f).split('\\').join('/'), (p) => /\.(png|webp)$/.test(p));

  const attribution = [
    'Atlas Quest — offline European landmark game',
    '',
    'Map data © OpenStreetMap contributors, licensed under ODbL 1.0 (https://www.openstreetmap.org/copyright).',
    'Leipzig reference map includes adapted building, elevation, tree and aerial data © GeoSN Sachsen under dl-de/by-2-0 (https://www.geosn.sachsen.de/).',
    'Wikipedia summaries and source URLs are linked on each fact card and licensed under CC BY-SA 4.0.',
    'Wikidata metadata is licensed under CC0 1.0.',
    'Explicit low-poly landmark models authored for Atlas Quest are licensed under CC0 1.0.',
    'Game source code is licensed under the MIT licence.',
    '',
    'No external runtime requests are made; all city bundles, models, facts and images are included in this archive.',
  ].join('\n');
  entries.push({ path: 'ATTRIBUTION.txt', data: Buffer.from(`${attribution}\n`, 'utf8') });
  return entries;
}
