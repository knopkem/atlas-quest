import { describe, expect, it } from 'vitest';
import { decodeLmr1, encodeLmr1ForTest } from './lmr1';

describe('LMR1 landmark meshes', () => {
  const sample = () =>
    encodeLmr1ForTest(
      [
        [0, 0, 0],
        [10, 0, 0],
        [0, 25, 0],
      ],
      [
        [0, 0, 1],
        [0, 0, 1],
        [0, 0, 1],
      ],
      [0, 1, 2],
      [{ r: 210, g: 190, b: 150, kind: 120 }],
    );

  it('decodes vertices, linearizes palette colours and exposes renderer-ready arrays', () => {
    const mesh = decodeLmr1(sample());
    expect(mesh.triangleCount).toBe(1);
    expect(mesh.bounds.min).toEqual([0, 0, 0]);
    expect(mesh.bounds.max).toEqual([10, 25, 0]);
    expect(mesh.vertices.length).toBe(36);
    expect(mesh.vertices[11]).toBe(120);
    expect(mesh.vertices[8]).toBeCloseTo((210 / 255) ** 2, 5);
    expect([...mesh.indices]).toEqual([0, 1, 2]);
  });

  it('rejects bad magic, version, length mismatch, non-finite positions and bad indices', () => {
    const good = sample();
    const badMagic = good.slice();
    badMagic[0] = 0;
    expect(() => decodeLmr1(badMagic)).toThrow(/magic/);

    const badVer = good.slice();
    new DataView(badVer.buffer).setUint32(4, 9, true);
    expect(() => decodeLmr1(badVer)).toThrow(/version/);

    expect(() => decodeLmr1(good.subarray(0, good.length - 4))).toThrow(/expected .* bytes/);

    const nan = good.slice();
    new DataView(nan.buffer).setFloat32(72, Number.NaN, true);
    expect(() => decodeLmr1(nan)).toThrow(/non-finite/);

    const badIndex = good.slice();
    const view = new DataView(badIndex.buffer);
    view.setUint32(badIndex.length - 4, 99, true);
    expect(() => decodeLmr1(badIndex)).toThrow(/vertexCount/);
  });
});
