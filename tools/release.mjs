#!/usr/bin/env node
/**
 * Builds (or reuses) dist/, creates release/atlas-quest.zip with relative paths and only production files,
 * validates itch limits/CRCs/path hygiene and cross-checks the archive with Python's stdlib zipfile.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { collectReleaseEntries, encodeZip, validateZipArchive } from './release-lib.mjs';

const root = resolve(process.cwd());
const args = process.argv.slice(2);

if (!args.includes('--no-build')) {
  execFileSync('pnpm', ['build'], { cwd: root, stdio: 'inherit' });
}

const entries = collectReleaseEntries(join(root, 'dist'));
const zip = encodeZip(entries);
const releaseDir = join(root, 'release');
mkdirSync(releaseDir, { recursive: true });
const zipPath = join(releaseDir, 'atlas-quest.zip');
writeFileSync(zipPath, zip);

const report = validateZipArchive(readFileSync(zipPath));
// Cross-check with an independent stdlib implementation (also catches host extractor issues).
execFileSync('python3', ['-m', 'zipfile', '-t', zipPath], { stdio: 'pipe' });

// Extract a clean copy for nested-path browser verification.
const extractedDir = join(root, '.cache', 'release-extracted');
rmSync(extractedDir, { recursive: true, force: true });
mkdirSync(extractedDir, { recursive: true });
execFileSync('python3', ['-m', 'zipfile', '-e', zipPath, extractedDir], { stdio: 'pipe' });

const sha256 = createHash('sha256').update(zip).digest('hex');
const fullReport = {
  zipPath: 'release/atlas-quest.zip',
  sha256,
  fileCount: report.fileCount,
  totalUncompressedBytes: report.totalUncompressedBytes,
  totalUncompressedMB: Number((report.totalUncompressedBytes / 1048576).toFixed(2)),
  zipBytes: report.totalZipBytes,
  zipMB: Number((report.totalZipBytes / 1048576).toFixed(2)),
  largestFileBytes: report.largestFileBytes,
  largestFileMB: Number((report.largestFileBytes / 1048576).toFixed(2)),
  limits: {
    maxFiles: 1000,
    maxTotalBytes: 500 * 1024 * 1024,
    maxFileBytes: 200 * 1024 * 1024,
  },
  pythonZipfileTest: 'passed',
  extractedPathForTesting: '.cache/release-extracted',
  files: report.files,
};
writeFileSync(join(releaseDir, 'release-report.json'), `${JSON.stringify(fullReport, null, 2)}\n`);
console.log(
  `Release ZIP OK: ${report.fileCount} files, ${fullReport.totalUncompressedMB} MB extracted, ${fullReport.zipMB} MB zipped, largest file ${fullReport.largestFileMB} MB -> release/atlas-quest.zip`,
);
