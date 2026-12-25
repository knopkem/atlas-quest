import { describe, expect, it } from 'vitest';
import { encodeZip, validateZipArchive } from '../tools/release-lib.mjs';

describe('release ZIP writer and itch validator', () => {
  it('builds deterministic, relative-path zips that pass full CRC and structure validation', () => {
    const entries = [
      { path: 'index.html', data: Buffer.from('<script src="./assets/app.js"></script>') },
      { path: 'assets/app.js', data: Buffer.from('console.log("ok")') },
      { path: 'cities/demo.pack', data: Buffer.from(new Uint8Array(50_000).fill(7)) },
      { path: 'content/index.json', data: Buffer.from('{"formatVersion":1}') },
    ];
    const a = encodeZip(entries);
    const b = encodeZip([...entries].reverse());
    expect(a).toEqual(b);
    const report = validateZipArchive(a);
    expect(report.fileCount).toBe(4);
    expect(report.largestFileBytes).toBe(50_000);
  });

  it('rejects unsafe paths, backslashes, parent traversal and duplicate/case-colliding names', () => {
    for (const bad of ['/abs.js', '../up.js', 'cities/../../x', 'cities\\win.pack', 'C:/drive.js']) {
      const zip = encodeZip([
        { path: 'index.html', data: Buffer.from('ok') },
        { path: bad, data: Buffer.from('x') },
      ]);
      expect(() => validateZipArchive(zip)).toThrow(/unsafe path/);
    }

    const caseCollision = encodeZip([
      { path: 'index.html', data: Buffer.from('ok') },
      { path: 'assets/App.js', data: Buffer.from('a') },
      { path: 'assets/app.js', data: Buffer.from('b') },
    ]);
    expect(() => validateZipArchive(caseCollision)).toThrow(/case collision/);

    const dup = encodeZip([
      { path: 'index.html', data: Buffer.from('ok') },
      { path: 'a.js', data: Buffer.from('1') },
      { path: 'a.js', data: Buffer.from('2') },
    ]);
    expect(() => validateZipArchive(dup)).toThrow(/case collision|duplicate/);
  });

  it('enforces root index.html, production hygiene, file count and size budgets', () => {
    expect(() => validateZipArchive(encodeZip([{ path: 'app.js', data: Buffer.from('x') }]))).toThrow(
      /index\.html/,
    );
    expect(() =>
      validateZipArchive(
        encodeZip([
          { path: 'index.html', data: Buffer.from('x') },
          { path: 'maps/leipzig-center/manifest.json', data: Buffer.from('{}') },
        ]),
      ),
    ).toThrow(/non-production path/);
    expect(() =>
      validateZipArchive(
        encodeZip([
          { path: 'index.html', data: Buffer.from('x') },
          { path: 'assets/app.js.map', data: Buffer.from('{}') },
        ]),
      ),
    ).toThrow(/source-map/);

    const many = [{ path: 'index.html', data: Buffer.from('x') }];
    for (let i = 0; i < 1001; i++) many.push({ path: `f/${i}.txt`, data: Buffer.from('x') });
    expect(() => validateZipArchive(encodeZip(many))).toThrow(/exceeding limit 1000/);

    const heavy = encodeZip([{ path: 'index.html', data: Buffer.from(new Uint8Array(10_000)) }]);
    expect(() => validateZipArchive(heavy, { maxTotalBytes: 1000 })).toThrow(/extracted size/);
    expect(() => validateZipArchive(heavy, { maxFileBytes: 500 })).toThrow(/per-file limit/);
  });

  it('detects bit corruption through CRC or decompression checks', () => {
    const zip = encodeZip([{ path: 'index.html', data: Buffer.from('hello world hello world') }]);
    const view = Buffer.from(zip);
    // Flip a byte inside the first compressed payload (after local header + 11-byte filename).
    view[30 + 10 + 3]! ^= 0x55;
    expect(() => validateZipArchive(view)).toThrow(/mismatch|decompress/);
  });
});
