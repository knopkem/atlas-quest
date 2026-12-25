import { C } from './common.mjs';

export function zwingerLite(b) {
  const lawn = '#59753d';
  // Solid raised courtyard terrace above surrounding ground; green lawn inside an open courtyard.
  b.box(122, 3.2, 108, lawn);
  const archRow = (count, spacing, h, depth, openW, spring, rise, z, color) => {
    for (let i = 0; i < count; i++) {
      b.translate((i - (count - 1) / 2) * spacing, 0, z, () =>
        b.archWall(spacing + 0.15, h, depth, openW, spring, rise, color),
      );
    }
  };
  for (const [x, z, rot] of [
    [0, -62, 0],
    [0, 62, Math.PI],
    [-66, 0, -Math.PI / 2],
    [66, 0, Math.PI / 2],
  ]) {
    b.translate(x, 0, z, () =>
      b.rotateY(rot, () => {
        b.box(128, 17, 5, C.sandstone);
        archRow(11, 11, 15, 6, 6, 7, 3, 3.2, C.sandstoneLight);
        b.translate(0, 17, 0, () => b.box(130, 2, 8, C.cream));
        for (let x2 = -58; x2 <= 58; x2 += 8)
          b.translate(x2, 19, 0, () => b.box(1.2, 1.6, 1.2, C.sandstoneLight));
      }),
    );
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.translate(sx * 64, 0, sz * 60, () => {
        b.box(20, 23, 20, C.sandstoneLight);
        b.translate(0, 23, 0, () => b.hipRoof(22, 9, 22, C.slateDark));
        for (const y of [6, 14]) {
          for (const x of [-5, 0, 5]) b.translate(x, y, 10.2, () => b.box(2, 5, 0.3, C.glassDark));
        }
      });
    }
  }
  // Crown Gate pavilion and dark bulbous crown with gold finial.
  b.translate(0, 0, 66, () => {
    b.box(24, 20, 20, C.sandstoneLight);
    b.translate(0, 6, 10.2, () => b.archWall(12, 14, 1.2, 6, 9, 4, C.cream));
    b.translate(0, 20, 0, () => {
      b.box(26, 2, 22, C.cream);
      b.translate(0, 2, 0, () =>
        b.lathe(
          [
            [10, 0],
            [11, 3],
            [8, 7],
            [4, 11],
            [1.5, 13],
          ],
          16,
          C.slateDark,
        ),
      );
      b.translate(0, 15, 0, () => b.cross(3, C.gold));
    });
  });
  // Fountain basin on lawn.
  b.translate(0, 3.2, 4, () => {
    b.cylinder(10, 1.4, 24, C.sandstoneLight);
    b.translate(0, 1.4, 0, () => b.cylinder(8, 0.5, 24, C.copperBlue));
  });
}
