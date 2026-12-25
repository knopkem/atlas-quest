/** Curated architectural model specifications for hamburg-hafencity. Authored in metres, Y-up. */
import { C } from './common.mjs';

const BASE_W = 112; // Kaispeicher brick length along local X
const BASE_D = 85; // Kaispeicher brick depth along local Z
const BASE_H = 34; // Brick warehouse height, topped by the public Plaza terrace
const GLASS_X = 54; // Half-length of the glass superstructure
const LOFT_Y = 34.6; // Top of the projecting Plaza terrace slab

/**
 * Wave-roof height profile (absolute Y in metres) along local x in [-54, 54].
 * Main western crest ~109.5 m, sweeping concave saddle ~81.5 m, secondary eastern crest ~103 m.
 */
const WAVE_ANCHORS = [
  [-54, 91.0],
  [-47, 102.8],
  [-34, 109.2],
  [-21, 101.0],
  [-5, 86.2],
  [9, 81.6],
  [23, 90.5],
  [35, 102.6],
  [45, 101.2],
  [54, 92.4],
];

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function roofHeight(x) {
  const a = WAVE_ANCHORS;
  if (x <= a[0][0]) return a[0][1];
  if (x >= a[a.length - 1][0]) return a[a.length - 1][1];
  for (let i = 0; i < a.length - 1; i++) {
    const [x0, h0] = a[i];
    const [x1, h1] = a[i + 1];
    if (x >= x0 && x <= x1) {
      return h0 + (h1 - h0) * smoothstep((x - x0) / (x1 - x0));
    }
  }
  return 90;
}

/** Half-depth of the glass body at fractional height t (0 = loft base, 1 = wave roof). */
function glassHalfDepth(x, t) {
  // Plan narrows very slightly toward the pointed wave ends; facade swells then tapers/flares.
  const plan = 36.2 + 2.1 * Math.cos((x / GLASS_X) * Math.PI * 0.62);
  const swell = 2.6 * Math.sin(t * Math.PI) + 1.8 * t * t;
  // Saddle roofs sweep wider, crests slightly tighter — gives the billowing sail cross-section.
  const crestFactor = ((109.5 - roofHeight(x)) / 28) * 2.4 * t * t;
  return plan + swell + crestFactor;
}

/** Cross-section ring [yBottom, yMid, yTop] half-depths at station x. */
function sectionAt(x) {
  const yTop = roofHeight(x);
  const yMid = LOFT_Y + (yTop - LOFT_Y) * 0.52;
  return {
    yTop,
    yMid,
    zB: glassHalfDepth(x, 0),
    zM: glassHalfDepth(x, 0.52),
    zT: glassHalfDepth(x, 1),
  };
}

/** Emit one faceted curved-glass segment between adjacent cross-sections (shared vertices, no end caps). */
function glassSegment(b, x0, x1, s0, s1, glassColor, roofColor) {
  const b0 = [x0, LOFT_Y, s0.zB],
    b1 = [x1, LOFT_Y, s1.zB];
  const m0f = [x0, s0.yMid, s0.zM],
    m1f = [x1, s1.yMid, s1.zM];
  const t0f = [x0, s0.yTop, s0.zT],
    t1f = [x1, s1.yTop, s1.zT];
  const b3 = [x0, LOFT_Y, -s0.zB],
    b2 = [x1, LOFT_Y, -s1.zB];
  const m3 = [x0, s0.yMid, -s0.zM],
    m2 = [x1, s1.yMid, -s1.zM];
  const t3 = [x0, s0.yTop, -s0.zT],
    t2 = [x1, s1.yTop, -s1.zT];

  // +z (harbour) facade in two curved facets, -z facade mirrored, winding outward.
  b.quad(b0, b1, m1f, m0f, glassColor);
  b.quad(m0f, m1f, t1f, t0f, glassColor);
  b.quad(b2, b3, m3, m2, glassColor);
  b.quad(m2, m3, t3, t2, glassColor);

  // Sloped roof facet between the two crest lines (light silver-blue roof skin).
  b.quad(t0f, t1f, t2, t3, roofColor);
}

/** End-cap gable of glass loft at station x (side = +1 for +x outward, -1 for -x outward). */
function glassEndCap(b, x, s, side, color) {
  const p = [
    [x, LOFT_Y, s.zB],
    [x, s.yMid, s.zM],
    [x, s.yTop, s.zT],
    [x, s.yTop, -s.zT],
    [x, s.yMid, -s.zM],
    [x, LOFT_Y, -s.zB],
  ];
  if (side > 0) {
    b.tri(p[0], p[5], p[2], color);
    b.tri(p[0], p[2], p[1], color);
    b.tri(p[5], p[3], p[2], color);
    b.tri(p[5], p[4], p[3], color);
  } else {
    b.tri(p[0], p[2], p[5], color);
    b.tri(p[0], p[1], p[2], color);
    b.tri(p[5], p[2], p[3], color);
    b.tri(p[5], p[3], p[4], color);
  }
  const xOut = x + side * 0.18;
  for (let y = LOFT_Y + 5; y < s.yTop - 3; y += 6) {
    const halfZ = y < s.yMid ? s.zM : s.zB * 0.8;
    b.beam([xOut, y, -halfZ], [xOut, y, halfZ], 0.38, C.glassLight);
  }
  for (let z = -24; z <= 24; z += 8) {
    b.beam([xOut, LOFT_Y, z], [xOut, LOFT_Y + (s.yTop - LOFT_Y) * 0.55, z * 0.65], 0.35, C.glassLight);
  }
}

/** Small recessed-framed brick warehouse window on wall plane at distance `extent` along outward normal. */
function brickWindow(b, x, y, z, rotY, w, h, extent) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, 0, extent - 0.06, () => b.box(w + 0.5, h + 0.45, 0.22, C.brickDark));
      b.translate(0, 0.2, extent, () => b.box(w, h, 0.32, C.glassDark));
      b.translate(0, -0.18, extent + 0.04, () => b.box(w + 0.55, 0.24, 0.42, C.sandstoneDark));
    }),
  );
}

function buildBrickBase(b) {
  // Dark brick ground plinth and main red-brick Kaispeicher A mass.
  b.box(BASE_W + 0.8, 1.6, BASE_D + 0.8, C.brickDark);
  b.translate(0, 1.6, 0, () => b.box(BASE_W, BASE_H - 1.6, BASE_D, C.brick));

  // Brick string courses and corner piers articulating the massive warehouse blocks.
  for (const y of [8.2, 14.0, 19.8, 25.6, 31.2]) {
    b.translate(0, y, 0, () => {
      for (const sz of [-1, 1])
        b.translate(0, 0, (sz * BASE_D) / 2, () => b.box(BASE_W + 0.25, 0.42, 0.36, C.brickDark));
      for (const sx of [-1, 1])
        b.translate((sx * BASE_W) / 2, 0, 0, () => b.box(0.36, 0.42, BASE_D + 0.25, C.brickDark));
    });
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.translate((sx * BASE_W) / 2, 1.6, (sz * BASE_D) / 2, () =>
        b.box(2.2, BASE_H - 1.6, 2.2, C.brickDark),
      );
    }

  // Repetitive small Kaispeicher windows in six regular tiers on all four facades.
  const tiers = [
    { y: 2.8, h: 2.7 },
    { y: 9.6, h: 2.7 },
    { y: 15.4, h: 2.7 },
    { y: 21.2, h: 2.7 },
    { y: 26.8, h: 2.6 },
  ];
  for (const t of tiers) {
    for (let i = 0; i < 24; i++) {
      const x = (i - 11.5) * 4.35;
      brickWindow(b, x, t.y, 0, 0, 2.05, t.h, BASE_D / 2);
      brickWindow(b, x, t.y, 0, Math.PI, 2.05, t.h, BASE_D / 2);
    }
    for (let i = 0; i < 17; i++) {
      const z = (i - 8) * 4.35;
      brickWindow(b, 0, t.y, z, Math.PI / 2, 2.05, t.h, BASE_W / 2);
      brickWindow(b, 0, t.y, z, -Math.PI / 2, 2.05, t.h, BASE_W / 2);
    }
  }

  // Ground-level warehouse portals (large dark recessed loading bays with stone lintels).
  for (const zSide of [-1, 1]) {
    for (const px of [-22, 0, 22]) {
      b.translate(px, 1.6, (zSide * BASE_D) / 2, () => {
        b.translate(0, 0, zSide * 0.05, () => b.box(5.4, 4.8, 0.4, C.brickDark));
        b.translate(0, 0.2, zSide * 0.12, () => b.box(4.4, 4.1, 0.45, C.dark));
        b.translate(0, 4.85, zSide * 0.1, () => b.box(6.2, 0.55, 0.55, C.sandstoneDark));
      });
    }
  }

  // Light stone/concrete cornice and the Plaza terrace floor overhanging the brick walls.
  b.translate(0, BASE_H - 1.0, 0, () => b.box(BASE_W + 1.4, 1.0, BASE_D + 1.4, C.stoneLight));
  b.translate(0, BASE_H, 0, () => b.box(BASE_W + 2.2, LOFT_Y - BASE_H, BASE_D + 2.2, C.greyLight));

  // Open-air Plaza walkway parapet / glass balustrade ring along the outer terrace rim.
  const pw = BASE_W + 1.4,
    pd = BASE_D + 1.4;
  const railH = 1.3,
    railT = 0.32;
  for (const sz of [-1, 1]) b.translate(0, LOFT_Y, (sz * pd) / 2, () => b.box(pw, railH, railT, C.paleBlue));
  for (const sx of [-1, 1]) b.translate((sx * pw) / 2, LOFT_Y, 0, () => b.box(railT, railH, pd, C.paleBlue));
}

function buildGlassSuperstructure(b) {
  const N = 52;
  const xs = [];
  for (let i = 0; i <= N; i++) xs.push(-GLASS_X + (2 * GLASS_X * i) / N);
  const sections = xs.map(sectionAt);

  // Curved dark-glass body lofted along the double-crested wave roof.
  for (let i = 0; i < N; i++) {
    const glassColor = i % 4 === 0 ? C.glass : C.glassDark;
    const roofColor = i % 4 === 0 ? C.glass : C.glassDark;
    glassSegment(b, xs[i], xs[i + 1], sections[i], sections[i + 1], glassColor, roofColor);
  }
  glassEndCap(b, xs[0], sections[0], -1, C.glass);
  glassEndCap(b, xs[N], sections[N], 1, C.glass);

  // Crisp white/silver wave rim beams along both long roof edges — signature Elphi silhouette line.
  for (let i = 0; i < N; i++) {
    const x0 = xs[i],
      x1 = xs[i + 1],
      s0 = sections[i],
      s1 = sections[i + 1];
    for (const sz of [-1, 1]) {
      b.beam([x0, s0.yTop, sz * s0.zT], [x1, s1.yTop, sz * s1.zT], 1.45, C.white);
    }
  }
  // White crest fascia along the two end gables (sloping up from base to roof rim).
  for (const endIdx of [0, N]) {
    const s = sections[endIdx];
    const x = xs[endIdx];
    for (const sz of [-1, 1]) {
      b.beam([x, LOFT_Y, sz * s.zB], [x, s.yTop, sz * s.zT], 1.1, C.stoneLight);
    }
  }

  // Horizontal glazed spandrel bands and vertical fins on the long facades, following the slope.
  const bandHeights = [];
  for (let y = LOFT_Y + 4.2; y < 106; y += 4.2) bandHeights.push(y);
  for (let i = 0; i < N; i++) {
    const x0 = xs[i] + 0.12,
      x1 = xs[i + 1] - 0.12;
    for (const y of bandHeights) {
      // Interpolate half-depth on the two curved facade facets; skip above local roof line.
      const hAt = (x) => roofHeight(x);
      if (y >= hAt(x0) - 0.8 || y >= hAt(x1) - 0.8) continue;
      const halfD = (x) => {
        const s = sectionAt(x);
        const ym = s.yMid;
        if (y <= ym) return s.zB + (s.zM - s.zB) * ((y - LOFT_Y) / (ym - LOFT_Y));
        return s.zM + (s.zT - s.zM) * ((y - ym) / (s.yTop - ym));
      };
      const z0 = halfD(x0) + 0.1,
        z1 = halfD(x1) + 0.1;
      b.quad([x0, y, z0], [x1, y, z1], [x1, y + 0.42, z1], [x0, y + 0.42, z0], C.glassLight);
      b.quad([x1, y, -z1], [x0, y, -z0], [x0, y + 0.42, -z0], [x1, y + 0.42, -z1], C.glassLight);
    }
  }

  // Vertical silver-blue mullion fins spaced rhythmically across the glass curtain wall.
  for (let k = -7; k <= 7; k++) {
    const x = k * 7.0;
    const s = sectionAt(x);
    for (let seg = 0; seg < 8; seg++) {
      const ya = LOFT_Y + ((s.yTop - LOFT_Y - 0.6) * seg) / 8;
      const yb = LOFT_Y + ((s.yTop - LOFT_Y - 0.6) * (seg + 1)) / 8;
      const zAt = (y) => glassHalfDepth(x, (y - LOFT_Y) / (s.yTop - LOFT_Y)) + 0.16;
      for (const sz of [-1, 1]) {
        b.beam([x, ya, sz * zAt(ya)], [x, yb, sz * zAt(yb)], 0.42, C.glassLight);
      }
    }
  }

  // Projecting curved-bay window accents along the lower-mid glass facade (Elphi "scooped" bays).
  for (let k = -6; k <= 6; k++) {
    const x = k * 7.6 + 3.2;
    if (roofHeight(x) < 84) continue;
    const t = 0.3;
    const y = LOFT_Y + (roofHeight(x) - LOFT_Y) * t;
    const z = glassHalfDepth(x, t) + 0.45;
    for (const sz of [-1, 1]) {
      b.translate(x, y, sz * z, () => {
        b.box(4.6, 5.4, 0.9, C.glass);
        b.translate(0, 5.4, 0, () => b.box(4.9, 0.38, 1.15, C.paleBlue));
        b.translate(0, -0.38, 0, () => b.box(4.9, 0.38, 1.15, C.paleBlue));
      });
    }
  }
}

export default [
  {
    id: 'elbe-philharmonie',
    cityId: 'hamburg-hafencity',
    legacy: false,
    position: [2.85, -2.74],
    yaw: -0.1198,
    camYaw: 0.6302,
    frontYaw: 0.6302,
    scaleNote:
      'Elbphilharmonie (Herzog & de Meuron, 2017): 112 × 85 m red-brick Kaispeicher A base (~34 m) with six tiers of small windows, open-air Plaza terrace at ~35 m, and dark curved-glass wave superstructure rising to a ~110 m crest over an ~82 m saddle.',
    references: [
      {
        title: 'Elbphilharmonie — Kaispeicher A brick base, glass wave roof, 110 m peak, Herzog & de Meuron',
        url: 'https://en.wikipedia.org/wiki/Elbphilharmonie',
      },
    ],
    build(b, spec) {
      void spec;
      buildBrickBase(b);
      buildGlassSuperstructure(b);
    },
  },
];
