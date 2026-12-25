import { C } from './common.mjs';

function roofWing(b, w, d, h, col) {
  b.box(w, h, d, col);
  b.translate(0, h, 0, () => b.prismGable(w, h * 0.3, d, C.slateDark, { axis: 'x' }));
  const count = Math.max(2, Math.floor(w / 9));
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 9;
    for (const y of [6, 15, 24]) b.translate(x, y, d / 2 + 0.2, () => b.box(3, 6, 0.4, C.glassDark));
  }
}

function ruinWing(b, w, h) {
  const bays = 10;
  for (let i = 0; i <= bays; i++) {
    b.translate(-w / 2 + (i * w) / bays, 0, 0, () =>
      b.box(1.5, h * (0.7 + (i % 3) * 0.1), 3, C.sandstoneDark),
    );
  }
  b.translate(0, h * 0.65, 0, () => b.box(w, 2, 3, C.sandstoneDark));
}

function tower(b, x, z, r, h, cap) {
  b.translate(x, 0, z, () => {
    b.cylinder(r, h, 16, C.sandstoneDark);
    if (cap) {
      b.translate(0, h, 0, () => b.cylinder(r + 1, 2, 16, C.sandstoneLight));
      b.translate(0, h + 2, 0, () => b.cylinder(r, 17, 16, C.slateDark, { rTop: 0.2 }));
    }
  });
}

export default [
  {
    id: 'heidelberg-castle',
    cityId: 'heidelberg-old-town',
    position: [-59.8, -21.0],
    yaw: 0.1401,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      'Heidelberg Castle courtyard ensemble (~140 x 90 m) with red-sandstone Renaissance wings, roofless ruin wall, round towers and retaining terrace.',
    references: [{ title: 'Heidelberg Castle', url: 'https://en.wikipedia.org/wiki/Heidelberg_Castle' }],
    build(b) {
      b.box(140, 8, 86, C.sandstoneDark);
      for (let x = -62; x <= 62; x += 10) b.translate(x, 8, 42, () => b.box(4, 9, 3, C.sandstone));
      b.translate(-40, 8, -8, () => roofWing(b, 26, 72, 31, C.terracotta));
      b.translate(40, 8, -8, () => roofWing(b, 26, 72, 31, C.sandstoneDark));
      b.translate(0, 8, -34, () => ruinWing(b, 86, 34));
      b.translate(0, 8.2, 4, () => b.box(52, 0.4, 36, C.ochrePale));
      tower(b, -62, 28, 10, 44, true);
      tower(b, 62, 28, 10, 38, false);
    },
  },
];
