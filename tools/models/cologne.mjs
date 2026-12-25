/**
 * Curated Cologne Cathedral (Kölner Dom) specification for the cologne-centre satellite pack.
 * Metre-unit, Y-up, ground datum y = 0. Local +x runs east along the nave/choir axis toward the
 * polygonal apse; local -x is the twin-spire west facade. Model origin is the placement position
 * [-26.52, 7.72] from content/expansion-placements.json; yaw 0.0209 is the OSM footprint's
 * area-moment principal-axis angle (placing the 145 m axis and 86 m transept span squarely on OSM).
 */
import { C, discOnZ } from './common.mjs';

const STONE = C.greyMid;
const STONE_DARK = C.sandstoneDark;
const TRIM = C.greyLight;
const TRIM_BRIGHT = C.stoneLight;
const ROOF = C.slateDark;
const SPIRE = C.slateDark;
const LATTICE = C.slate;
const GLASS = C.glassDark;

/** Place geometry on a wall plane at (x, y, z) with outward normal rotated by yaw `rot` (+z at rot=0). */
function onWall(b, x, y, z, rot, fn) {
  b.translate(x, y, z, () => b.rotateY(rot, fn));
}

/** Gothic pointed lancet window on local wall plane z = 0 (outward +z), base at local y = 0. */
function lancetWindow(b, w, h, { glass = GLASS, frame = TRIM, mullions = 1, louvre = false } = {}) {
  const headH = w * 0.62;
  const rectH = Math.max(0.8, h - headH);
  // Solid backing keeps spandrel corners stone-backed and blocks any see-through (never below base y).
  b.translate(0, 0, -0.06, () => b.box(w + 0.5, h + 0.15, 0.16, frame));
  b.translate(0, 0, 0.08, () => {
    b.box(w, rectH, 0.24, glass);
    b.translate(0, rectH, 0.12, () => b.prismGable(0.24, headH, w, glass, { axis: 'z', gableColor: glass }));
  });
  for (const s of [-1, 1]) {
    b.translate(s * (w / 2 + 0.16), 0, 0.08, () => b.box(0.34, rectH + 0.1, 0.36, frame));
    b.beam([s * (w / 2 + 0.28), rectH - 0.1, 0.2], [0, h + 0.34, 0.2], 0.36, frame);
  }
  b.translate(0, 0, 0.14, () => b.box(w + 0.8, 0.32, 0.46, frame));
  if (mullions > 0) {
    for (let i = 1; i <= mullions; i++) {
      const mx = -w / 2 + (w * i) / (mullions + 1);
      b.translate(mx, 0.1, 0.16, () => b.box(0.15, rectH * 0.92, 0.16, TRIM_BRIGHT));
    }
    b.translate(0, rectH * 0.52, 0.16, () => b.box(w, 0.14, 0.16, TRIM_BRIGHT));
  }
  if (louvre) {
    for (let ly = 0.6; ly < rectH - 0.3; ly += 1.05) {
      b.translate(0, ly, 0.22, () => b.box(w * 0.92, 0.16, 0.18, frame));
    }
  }
}

/** Steep Gothic gable facing local +z with stone tympanum, slate slopes, raking cornices and crockets. */
function gableFace(b, widthX, heightY, thicknessZ, { crockets = 5, finial = true } = {}) {
  b.prismGable(thicknessZ, heightY, widthX, ROOF, { axis: 'z', gableColor: STONE });
  const zf = thicknessZ / 2 + 0.12;
  b.beam([-widthX / 2 - 0.2, 0.1, zf], [0, heightY + 0.25, zf], 0.52, TRIM);
  b.beam([widthX / 2 + 0.2, 0.1, zf], [0, heightY + 0.25, zf], 0.52, TRIM);
  for (let i = 1; i <= crockets; i++) {
    const t = i / (crockets + 1);
    for (const s of [-1, 1]) {
      const x = s * (widthX / 2) * (1 - t);
      const y = heightY * t;
      b.translate(x + s * 0.22, y, zf - 0.1, () => b.box(0.42, 0.55, 0.42, TRIM_BRIGHT));
    }
  }
  if (finial) {
    b.translate(0, heightY - 0.2, 0, () => {
      b.box(0.7, 1.6, 0.7, TRIM);
      b.cylinder(0.38, 2.4, 6, TRIM, { rTop: 0.04 });
    });
  }
}

/** Slender Gothic pinnacle on a square substructure base at (x, y, z). */
function pinnacle(b, x, y, z, w, bodyH, spireH, col = TRIM) {
  b.translate(x, y, z, () => {
    b.box(w, bodyH, w, col);
    b.translate(0, bodyH - 0.3, 0, () => b.box(w * 1.16, 0.35, w * 1.16, TRIM_BRIGHT));
    b.translate(0, bodyH, 0, () => {
      b.cylinder(w * 0.56, spireH, 8, col, { rTop: 0.04 });
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        b.translate(sx * w * 0.4, 0, sz * w * 0.4, () =>
          b.cylinder(w * 0.12, spireH * 0.28, 5, col, { rTop: 0.02 }),
        );
    });
  });
}

/**
 * Pointed portal with deep stone archivolts, recessed dark doors and crocketed hood gable.
 * Local wall plane at z = 0, outward +z; doorway centred at x = 0.
 */
function gothicPortal(b, w, openingW, springY, archRise, depth, { gableH = 6.5 } = {}) {
  const h = springY + archRise + 1.6;
  b.translate(0, 0, depth * 0.25, () =>
    b.archWall(w, h, depth, openingW, springY, archRise, TRIM, {
      shape: 'pointed',
      segments: 14,
      trimColor: TRIM_BRIGHT,
    }),
  );
  // Recessed tympanum and dark timber doors behind the arch opening.
  const frontZ = depth * 0.25 - depth * 0.42;
  b.translate(0, 0, frontZ, () => {
    b.box(openingW * 0.98, springY, 0.5, C.dark);
    b.translate(0, springY, 0.25, () =>
      b.prismGable(0.5, archRise * 0.96, openingW * 0.98, C.dark, { axis: 'z', gableColor: STONE_DARK }),
    );
    // Central door mullion/trumeau and door leaves.
    b.translate(0, 0, 0.3, () => b.box(0.42, springY, 0.36, TRIM));
  });
  // Nested outer hood archivolt beams for layered Gothic depth.
  const zOut = depth * 0.75 + 0.12;
  b.beam([-openingW / 2 - 0.65, springY - 0.1, zOut], [0, h - 0.35, zOut], 0.45, TRIM_BRIGHT);
  b.beam([openingW / 2 + 0.65, springY - 0.1, zOut], [0, h - 0.35, zOut], 0.45, TRIM_BRIGHT);
  for (const s of [-1, 1])
    b.translate(s * (openingW / 2 + 0.55), 0, zOut - 0.1, () => b.box(0.7, springY, 0.6, TRIM));
  // Crocketed portal gable above the arch.
  b.translate(0, h - 0.1, depth * 0.2, () => {
    b.box(w + 0.3, 0.55, depth * 0.85, TRIM);
    b.translate(0, 0.5, 0, () => gableFace(b, w * 0.94, gableH, depth * 0.72, { crockets: 4 }));
  });
}

/** Two-tier flying buttress spanning along local z from outer pier (zp) inward to clerestory (zc). */
function flyingButtress(b, x, side, zp, zc) {
  const tiers = [
    { y0: 26.0, y1: 35.4 },
    { y0: 31.8, y1: 42.6 },
  ];
  for (const { y0, y1 } of tiers) {
    const zOuter = side * (zp - 1.0);
    const zInner = side * (zc + 0.35);
    // Top coping bar.
    b.beam([x, y1, zInner], [x, y0, zOuter], 0.78, TRIM);
    // Curved underside (soffit) approximated by three chord segments.
    const arcPt = (t) => {
      const z = zInner + (zOuter - zInner) * t;
      const y = y1 - 2.6 + (y0 - 2.2 - (y1 - 2.6)) * t + Math.sin(t * Math.PI) * 1.15;
      return [x, y, z];
    };
    for (let s = 0; s < 3; s++) b.beam(arcPt(s / 3), arcPt((s + 1) / 3), 0.62, STONE);
    for (const t of [0.33, 0.67]) {
      const p = arcPt(t);
      const yTop = y1 + (y0 - y1) * t;
      b.beam([x, p[1], p[2]], [x, yTop - 0.2, p[2]], 0.36, TRIM);
    }
  }
}

/** Polygonal apse ring of pointed windows between outer buttress piers (wall at local z = 0, +z out). */
function apseWindowAt(b, cx, radius, angle, y, w, h, opts) {
  const wx = cx + radius * Math.cos(angle);
  const wz = radius * Math.sin(angle);
  onWall(b, wx, y, wz, Math.PI / 2 - angle, () => lancetWindow(b, w, h, opts));
}

/** Dark filigree openwork spire (Maßwerk) with inner shadow core, ribs, diamond lattice and crockets. */
function openworkSpire(b, cx, cz, baseY, topY, rBase) {
  const h = topY - baseY;
  const tiers = 9;
  const pt = (k, i) => {
    const t = i / tiers;
    const a = (k * Math.PI) / 4;
    const r = rBase * (1 - t) + 0.14 * t;
    return [cx + r * Math.cos(a), baseY + t * h, cz + r * Math.sin(a)];
  };
  b.translate(cx, baseY, cz, () => b.cylinder(rBase - 0.6, h, 8, SPIRE, { rTop: 0.1, capTop: false }));
  for (let k = 0; k < 8; k++) {
    const kNext = (k + 1) % 8;
    b.beam(pt(k, 0), pt(k, tiers), 0.54, LATTICE);
    for (let i = 0; i < tiers; i++) {
      b.beam(pt(k, i), pt(kNext, i), 0.34, LATTICE);
      // Diamond lattice cross-braces standing proud of the dark core.
      b.beam(pt(k, i), pt(kNext, i + 1), 0.23, LATTICE);
      b.beam(pt(kNext, i), pt(k, i + 1), 0.23, LATTICE);
    }
    // Crockets climbing each of the eight outer ribs.
    for (let i = 1; i < tiers; i++) {
      const t = i / tiers;
      const a = (k * Math.PI) / 4;
      const r = (rBase * (1 - t) + 0.14 * t + 0.3) * (1 - t * 0.05);
      b.translate(cx + r * Math.cos(a), baseY + t * h - 0.3, cz + r * Math.sin(a), () =>
        b.pyramid(0.68 * (1 - t * 0.6), 0.95 * (1 - t * 0.5), 0.68 * (1 - t * 0.6), LATTICE),
      );
    }
  }
  // Four spire-base lucarne gables on the cardinal faces.
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.translate(cx, baseY + 0.4, cz, () =>
      b.rotateY(rot, () =>
        b.translate(0, 0, rBase * 0.86, () => {
          b.box(2.4, 3.6, 1.6, STONE);
          b.translate(0, 3.6, 0.1, () => b.prismGable(1.8, 2.4, 2.6, ROOF, { axis: 'z', gableColor: TRIM }));
          b.translate(0, 0.6, 0.82, () => b.box(1.2, 2.4, 0.2, GLASS));
        }),
      ),
    );
  }
}

/** One of the two 157.38 m west towers centred at (cx, cz). */
function westTower(b, cx, cz) {
  b.translate(cx, 0, cz, () => {
    // Stage 1 square shaft (0–34 m) and stepped corner buttresses.
    b.box(17.6, 34, 17.6, STONE);
    b.box(18.6, 1.1, 18.6, STONE_DARK);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.translate(sx * 9.2, 0, sz * 9.2, () => {
          b.box(3.3, 34, 3.3, TRIM);
          b.translate(0, 22, 0, () => b.box(2.9, 12.4, 2.9, TRIM));
        });
      }
    // String courses and stage cornices.
    for (const y of [19.5, 33.4]) b.translate(0, y, 0, () => b.box(18.4, 0.75, 18.4, TRIM_BRIGHT));

    // Stage 2 shaft (34–57 m) with tall pointed lancets.
    b.translate(0, 34, 0, () => b.box(16.6, 23, 16.6, STONE));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.translate(sx * 8.3, 34, sz * 8.3, () => b.box(2.8, 24, 2.8, TRIM));
    b.translate(0, 56.4, 0, () => b.box(18.0, 0.85, 18.0, TRIM_BRIGHT));
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
      onWall(b, 0, 37, 8.32, rot, () => lancetWindow(b, 5.2, 17, { mullions: 2 }));

    // Stage 3 open belfry storey (57–73 m) with dark louvered arches.
    b.translate(0, 57, 0, () => b.box(15.0, 16, 15.0, STONE));
    b.translate(0, 72.4, 0, () => b.box(16.4, 0.95, 16.4, TRIM_BRIGHT));
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      onWall(b, 0, 59, 7.52, rot, () =>
        lancetWindow(b, 4.8, 12.2, { glass: C.dark, louvre: true, mullions: 1 }),
      );
      // Stage 1 & lower belfry-side windows on all four faces.
      onWall(b, 0, 20.5, 8.82, rot, () => lancetWindow(b, 3.8, 11.5, { mullions: 1 }));
    }

    // Corner turrets climbing beside the lantern to dark pointed caps at ~108 m.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.translate(sx * 7.3, 57, sz * 7.3, () => {
          b.box(2.8, 29.5, 2.8, TRIM);
          b.translate(0, 86.0 - 57, 0, () => b.box(3.2, 0.7, 3.2, TRIM_BRIGHT));
          b.translate(0, 29.5, 0, () => b.cylinder(1.78, 21, 8, ROOF, { rTop: 0.08, capTop: false }));
          b.translate(0, 50.2, 0, () => b.cylinder(0.18, 1.3, 6, TRIM, { rTop: 0.04 }));
        });

    // Octagonal transition drum (73–93 m) with cardinal lancets and four tall Wimperg gables.
    b.translate(0, 73, 0, () => b.cylinder(7.6, 20, 8, STONE, { rTop: 7.1 }));
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      onWall(b, 0, 77, 7.05, rot, () => lancetWindow(b, 3.6, 13, { glass: GLASS, mullions: 1 }));
      onWall(b, 0, 74.5, 6.95, rot, () => gableFace(b, 10.4, 23.5, 2.3, { crockets: 6 }));
    }

    // Upper octagonal lantern (92–103 m) with eight dark lancet bays and openwork parapet ring.
    b.translate(0, 92, 0, () => b.cylinder(6.45, 11, 8, STONE, { rTop: 5.85 }));
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      onWall(b, 6.05 * Math.cos(a), 93.2, 6.05 * Math.sin(a), Math.PI / 2 - a, () =>
        lancetWindow(b, 2.2, 8.2, { glass: C.dark, mullions: 0 }),
      );
    }
    b.translate(0, 102.4, 0, () => b.cylinder(6.35, 0.85, 8, TRIM_BRIGHT));

    // Signature dark openwork filigree spire and gilded cross to 157.38 m.
    openworkSpire(b, 0, 0, 103.1, 154.0, 5.85);
    b.translate(0, 153.8, 0, () => b.box(0.55, 0.6, 0.55, C.goldDark));
    b.translate(0, 157.38 - 3.4, 0, () => b.cross(3.4, C.gold));
  });
}

/** Builds the cathedral in cathedral-centred local coordinates (x along nave eastward, z south). */
function buildCathedral(b) {
  const xApsis = 49.4; // Apse circle centre (cathedral-local x).
  const xNave0 = -49.5; // East face of west towers.
  const xNave1 = -1.7; // West wall of transept/crossing.
  const xChoir1 = 14.1; // East wall of transept/crossing.
  const clerHalf = 7.6; // Clerestory half-width (z).
  const eaveY = 45.6; // Nave/choir/transept eaves height.
  const ridgeY = 61.1; // Nave/choir/transept ridge height.
  const roofH = ridgeY - eaveY;
  const crossX = 6.2; // Crossing / transept centre x.

  // --- Low ground plinths and west parvis steps (all start at ground y = 0). ---
  b.translate(-61.0, 0, 0, () => b.box(23.2, 0.85, 58.0, STONE_DARK));
  b.translate(-71.2, 0, 0, () => b.box(2.8, 0.45, 55.0, TRIM));
  // Transept plinth (kept inside ±43.13 z bounds).
  b.translate(crossX, 0, 0, () => b.box(17.4, 0.7, 85.4, STONE_DARK));

  // --- Twin 157.38 m west towers and central west facade. ---
  westTower(b, -58.3, -16.4);
  westTower(b, -58.3, 16.4);

  // Central west block between towers (front wall plane x = -68.0, width 15.4 m in z).
  b.translate(-58.85, 0, 0, () => b.box(18.3, 46.6, 15.4, STONE));
  b.translate(-67.6, 0, 0, () => b.box(1.4, 1.2, 16.6, STONE_DARK));

  // Three portals on the central block plus one portal on each tower front = five west portals.
  onWall(b, -68.0, 0, 0, -Math.PI / 2, () => gothicPortal(b, 6.6, 4.2, 8.0, 5.4, 2.4, { gableH: 6.8 }));
  for (const s of [-1, 1]) {
    onWall(b, -68.0, 0, s * 5.3, -Math.PI / 2, () =>
      gothicPortal(b, 3.7, 2.2, 5.4, 3.6, 1.9, { gableH: 4.6 }),
    );
    onWall(b, -67.1, 0, s * 16.4, -Math.PI / 2, () =>
      gothicPortal(b, 6.2, 3.2, 6.8, 4.6, 1.9, { gableH: 5.8 }),
    );
  }

  // Gallery of Kings / blind tracery arcade band across the west front at y ≈ 22.6–26 m.
  onWall(b, -68.0, 22.4, 0, -Math.PI / 2, () => {
    b.box(15.6, 0.55, 0.7, TRIM_BRIGHT);
    for (let i = -6; i <= 6; i++) {
      b.translate(i * 1.18, 0.55, 0.05, () => {
        b.box(0.78, 2.7, 0.3, C.dark);
        b.translate(0, 2.7, 0.05, () =>
          b.prismGable(0.3, 0.7, 0.78, C.dark, { axis: 'z', gableColor: C.dark }),
        );
        b.translate(0.56, 0, 0.1, () => b.box(0.22, 3.5, 0.36, TRIM));
      });
    }
    b.translate(0, 4.1, 0, () => b.box(15.6, 0.5, 0.85, TRIM_BRIGHT));
  });
  for (const s of [-1, 1]) {
    b.translate(-68.15, 22.5, s * 16.4, () => b.box(0.6, 0.7, 17.2, TRIM_BRIGHT));
    onWall(b, -68.15, 25.2, s * 16.4, -Math.PI / 2, () =>
      lancetWindow(b, 4.4, 6.2, { glass: GLASS, mullions: 1 }),
    );
  }

  // Great west rose window (diameter ~11.2 m) flanked by narrow lancets, and central Wimperg gable.
  onWall(b, -68.05, 0, 0, -Math.PI / 2, () => {
    discOnZ(b, 0.12, 38.2, 5.75, { frame: TRIM, face: GLASS, depth: 0.7, spokes: 16 });
    // Polygonal outer hood mould ring around the rose (24 stone segments).
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 1) / 24) * Math.PI * 2;
      const r = 6.2;
      b.beam(
        [Math.cos(a0) * r, 38.2 + Math.sin(a0) * r, 0.32],
        [Math.cos(a1) * r, 38.2 + Math.sin(a1) * r, 0.32],
        0.48,
        TRIM_BRIGHT,
      );
    }
  });
  for (const s of [-1, 1])
    onWall(b, -68.05, 33.5, s * 6.95, -Math.PI / 2, () => lancetWindow(b, 1.35, 8.6, { mullions: 0 }));
  onWall(b, -68.2, 45.4, 0, -Math.PI / 2, () => {
    b.box(16.4, 0.8, 1.5, TRIM_BRIGHT);
    b.translate(0, 0.8, -0.4, () => gableFace(b, 15.6, 20.0, 2.6, { crockets: 7 }));
    // Rose/oculus tracery in the gable tympanum and finial cross above the apex.
    discOnZ(b, 0.95, 54.2, 1.75, { frame: TRIM_BRIGHT, face: C.dark, depth: 0.3, spokes: 8 });
    b.translate(0, 20.6, 0, () => b.cross(3.2, C.goldDark));
  });
  // Outer facade buttress piers framing the west front (facade span ~60 m incl. buttresses).
  for (const s of [-1, 1]) {
    b.translate(-68.4, 0, s * 28.6, () => {
      b.box(2.6, 33.5, 2.5, TRIM);
      b.translate(0, 20, 0.0, () => b.box(2.2, 0.6, 2.9, TRIM_BRIGHT));
    });
    pinnacle(b, -68.4, 33.5, s * 28.6, 2.1, 4.5, 8.0);
    // Tower-front facade gable string cornices.
    b.translate(-67.35, 34.2, s * 16.4, () => b.box(0.8, 0.7, 18.2, TRIM_BRIGHT));
  }

  // --- Nave (xNave0..xNave1) and choir (xChoir1..xApsis) central vessels, high roofs and aisles. ---
  const sections = [
    { x0: xNave0, x1: xNave1, bays: 7 },
    { x0: xChoir1, x1: xApsis, bays: 5 },
  ];
  for (const sec of sections) {
    const len = sec.x1 - sec.x0;
    const xm = (sec.x0 + sec.x1) / 2;
    // Clerestory box up to eaves and steep high slate gable roof to 61.1 m.
    b.translate(xm, 0, 0, () => b.box(len, eaveY, clerHalf * 2, STONE));
    b.translate(xm, eaveY, 0, () =>
      b.prismGable(len, roofH, clerHalf * 2 + 1.0, ROOF, { axis: 'x', gableColor: STONE }),
    );
    // Ridge cap/cresting rail.
    b.translate(xm, ridgeY - 0.05, 0, () => b.box(len, 0.55, 0.55, LATTICE));

    // Aisle wings on both sides with outward-sloping lean-to roofs and cornice parapets.
    for (const side of [-1, 1]) {
      const zIn = clerHalf;
      const zOut = 20.0;
      const wAisle = zOut - zIn;
      b.translate(xm, 0, side * ((zIn + zOut) / 2), () => b.box(len, 28.5, wAisle, STONE));
      b.translate(xm, 28.1, side * 20.05, () => b.box(len, 0.6, 0.6, TRIM_BRIGHT));
      // Lean-to roof slab from (z=7.5, y=34.6) to (z=20.4, y=28.5).
      const dz = 12.9,
        dy = 6.1;
      const slopeLen = Math.hypot(dz, dy);
      const ang = Math.atan2(dy, dz);
      b.translate(xm, (34.6 + 28.5) / 2 - 0.2, side * 13.95, () =>
        b.rotateX(side * ang, () => b.box(len, 0.6, slopeLen, ROOF)),
      );

      // Buttress piers, two-tier flying buttresses, clerestory shafts and pinnacles.
      for (let i = 0; i <= sec.bays; i++) {
        const px = sec.x0 + (len * i) / sec.bays;
        // Stepped outer pier out to z ≈ ±22.8.
        b.translate(px, 0, side * 21.4, () => {
          b.box(2.3, 22.5, 3.4, TRIM);
          b.translate(0, 22.5, 0.15 * -side, () => b.box(2.1, 8.8, 2.7, TRIM));
        });
        pinnacle(b, px, 31.2, side * 21.3, 1.85, 5.2, 9.2);
        flyingButtress(b, px, side, 21.4, clerHalf);
        // Clerestory pilaster shaft and eaves pinnacle along the roof edge.
        b.translate(px, 29.0, side * (clerHalf + 0.25), () => b.box(1.25, eaveY - 29.0, 0.85, TRIM));
        pinnacle(b, px, eaveY - 0.1, side * (clerHalf + 0.2), 1.15, 2.6, 5.4);
      }

      // Aisle outer windows and tall clerestory windows per bay.
      for (let i = 0; i < sec.bays; i++) {
        const wx = sec.x0 + ((i + 0.5) * len) / sec.bays;
        onWall(b, wx, 10.5, side * zOut, side === 1 ? 0 : Math.PI, () =>
          lancetWindow(b, 2.9, 14.5, { mullions: 1 }),
        );
        onWall(b, wx, 31.0, side * clerHalf, side === 1 ? 0 : Math.PI, () =>
          lancetWindow(b, 3.3, 12.6, { mullions: 2 }),
        );
        // Lower blind arcade panel below aisle window.
        onWall(b, wx, 3.2, side * zOut, side === 1 ? 0 : Math.PI, () =>
          lancetWindow(b, 2.2, 5.4, { glass: STONE_DARK, mullions: 0 }),
        );
      }

      // Gothic roof dormers on the steep nave/choir roof slopes.
      for (let i = 0; i < sec.bays; i++) {
        const dx = sec.x0 + ((i + 0.5) * len) / sec.bays;
        b.translate(dx, 49.6, side * 5.1, () => {
          b.box(1.9, 3.0, 2.8, TRIM);
          b.translate(0, 3.0, 0, () => b.prismGable(2.8, 1.9, 2.1, ROOF, { axis: 'z', gableColor: TRIM }));
          b.translate(0, 0.5, side * 1.42, () => b.box(1.1, 1.9, 0.16, GLASS));
        });
      }
    }
  }

  // --- Transept arms along local z at crossX, outer gable facades and rose windows. ---
  b.translate(crossX, 0, 0, () => b.box(15.8, eaveY, 79.8, STONE));
  b.translate(crossX, eaveY, 0, () =>
    b.prismGable(79.8, roofH, 16.6, ROOF, { axis: 'z', gableColor: STONE }),
  );
  b.translate(crossX, ridgeY - 0.05, 0, () => b.box(0.55, 0.55, 79.8, LATTICE));

  for (const side of [-1, 1]) {
    const rot = side === 1 ? 0 : Math.PI;
    // Side walls of transept arms (facing nave/choir): tall transept clerestory & aisle lancets.
    for (const u of [-5.2, 5.2]) {
      onWall(b, crossX + u, 31.0, side * 24.0, side === 1 ? 0 : Math.PI, () =>
        lancetWindow(b, 2.6, 11.5, { mullions: 1 }),
      );
      onWall(b, crossX + u, 31.0, side * 33.0, side === 1 ? 0 : Math.PI, () =>
        lancetWindow(b, 2.6, 11.5, { mullions: 1 }),
      );
    }
    // Buttress piers and flyers along transept flanks.
    for (const dz of [22.5, 30.5, 37.5]) {
      for (const sx of [-1, 1]) {
        const px = crossX + sx * 8.5;
        b.translate(px, 0, side * dz, () => b.box(2.0, 33.0, 2.2, TRIM));
        pinnacle(b, px, 33.0, side * dz, 1.6, 4.0, 7.5);
        if (dz < 36) b.beam([px, 31.5, side * dz], [crossX + sx * 7.9, 40.5, side * dz], 0.65, TRIM);
      }
    }

    // Transept end facade: portal porch, great pointed window, gable rose and corner turret spires.
    onWall(b, crossX, 0, side * 39.9, rot, () => {
      // Porch walls and pointed entrance arch projecting forward.
      b.translate(0, 0, 1.05, () => b.box(11.4, 11.0, 2.1, STONE));
      onWall(b, 0, 0, 2.12, 0, () => gothicPortal(b, 10.2, 4.6, 6.4, 4.2, 0.8, { gableH: 4.4 }));
      lancetWindow(b, 7.4, 22.0, { mullions: 3 });
      b.translate(0, 17.0, 0.02, () => b.box(7.4, 0.1, 0.1, TRIM));
      for (const s of [-1, 1]) {
        b.translate(s * 5.75, 16.5, 0, () => lancetWindow(b, 1.7, 15.0, { mullions: 0 }));
      }
      discOnZ(b, 0.08, 53.0, 3.55, { frame: TRIM, face: GLASS, depth: 0.45, spokes: 12 });
      b.translate(0, 45.6, 0, () => {
        b.box(16.8, 0.7, 0.9, TRIM_BRIGHT);
        // Raking gable cornices and gable apex cross.
        b.beam([-8.2, 0.3, 0.25], [0, roofH, 0.25], 0.48, TRIM);
        b.beam([8.2, 0.3, 0.25], [0, roofH, 0.25], 0.48, TRIM);
        b.translate(0, roofH + 0.2, 0, () => b.cross(2.6, C.goldDark));
      });
    });

    // Outer corner turret clusters (outermost z reaches ~43.0 -> ~86 m transept span).
    for (const sx of [-1, 1]) {
      const tx = crossX + sx * 7.85;
      const tz = side * 41.3;
      b.translate(tx, 0, tz, () => {
        b.box(3.0, 47.0, 3.0, TRIM);
        b.translate(0, 47.0, 0, () => b.box(3.4, 0.8, 3.4, TRIM_BRIGHT));
      });
      b.translate(tx, 47.8, tz, () => {
        b.cylinder(1.95, 14.5, 8, TRIM, { rTop: 0.08 });
        for (const [ox, oz] of [
          [-1.2, -1.2],
          [1.2, -1.2],
          [-1.2, 1.2],
          [1.2, 1.2],
        ])
          b.translate(ox, 0, oz, () => b.cylinder(0.36, 4.2, 5, TRIM, { rTop: 0.03 }));
      });
    }
  }

  // --- Polygonal apse (chevet) centred at xApsis with radiating flying buttresses & pinnacles. ---
  const nApse = 7;
  const rAmb = 19.6;
  const rClerA = 8.4;
  b.translate(xApsis, 0, 0, () => {
    // Ambulatory outer wall (7-facet half-polygon from -pi/2 to +pi/2, bulging +x).
    b.lathe(
      [
        [rAmb, 0],
        [rAmb, 29.5],
      ],
      nApse,
      STONE,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    // Clerestory core drum up to eaves (square western half hidden inside choir walls).
    b.lathe(
      [
        [rClerA, 0],
        [rClerA, eaveY],
      ],
      nApse,
      STONE,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    // Half-conical steep apse roof to ridge height and ambulatory lean-to ring roof.
    b.lathe(
      [
        [rClerA + 0.7, eaveY],
        [0.35, ridgeY],
      ],
      nApse,
      ROOF,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    b.lathe(
      [
        [rAmb + 0.4, 28.5],
        [rClerA + 0.2, 34.6],
      ],
      nApse,
      ROOF,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    b.translate(0, ridgeY - 0.2, 0, () => b.cylinder(0.55, 2.4, 8, C.goldDark));
  });
  // Close tiny chord junctions between the straight choir aisles and the apse polygon facets.
  for (const side of [-1, 1]) {
    b.translate(xApsis + 0.5, 0, side * 18.8, () => b.box(2.8, 29.0, 3.2, STONE));
    b.translate(xApsis + 0.4, 28.0, side * 8.0, () => b.box(2.4, eaveY - 28.0, 2.2, STONE));
  }
  // Apse clerestory and ambulatory windows on each of the 7 facet normals.
  for (let i = 0; i < nApse; i++) {
    const aMid = -Math.PI / 2 + ((i + 0.5) * Math.PI) / nApse;
    apseWindowAt(b, xApsis, rAmb - 0.05, aMid, 9.5, 3.0, 15.5, { mullions: 1 });
    apseWindowAt(b, xApsis, rClerA + 0.02, aMid, 31.0, 3.0, 12.5, { mullions: 2 });
  }
  // Apse radial outer buttress piers (i = 1..6; i = 0 and 7 are the choir junction piers).
  const rPierA = 21.8;
  for (let i = 1; i < nApse; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / nApse;
    const px = xApsis + rPierA * Math.cos(a);
    const pz = rPierA * Math.sin(a);
    b.translate(px, 0, pz, () =>
      b.rotateY(Math.PI / 2 - a, () => {
        // Local +z points radially outward; local -z points toward apse centre.
        b.box(2.3, 22.5, 3.4, TRIM);
        b.translate(0, 22.5, -0.1, () => b.box(2.1, 8.8, 2.7, TRIM));
        pinnacle(b, 0, 31.2, 0, 1.85, 5.2, 9.4);
        // Two-tier flyers extending inward along local -z from pier to clerestory wall.
        const span = rPierA - rClerA;
        for (const [y0, y1] of [
          [26.0, 35.4],
          [31.8, 42.6],
        ]) {
          b.beam([0, y1, -span + 0.2], [0, y0, 0.9], 0.78, TRIM);
          b.beam([0, y1 - 2.5, -span + 0.3], [0, y0 - 2.2, 0.9], 0.6, STONE);
          b.beam([0, y1 - 2.4, -span * 0.5], [0, (y0 + y1) / 2 - 0.4, -span * 0.5], 0.34, TRIM);
        }
      }),
    );
  }
  // Choir junction piers at x = xApsis closing the radial crown on north and south.
  for (const side of [-1, 1]) {
    b.translate(xApsis, 0, side * 21.4, () => b.box(2.5, 31.2, 3.2, TRIM));
    pinnacle(b, xApsis, 31.2, side * 21.4, 1.9, 5.2, 9.4);
  }

  // --- Crossing flèche (Vierungsturm): lantern and slender dark pyramidal spire to ~105.5 m. ---
  b.translate(crossX, 0, 0, () => {
    // Crossing lantern emerges from the 61.1 m roof ridge and rises to 79 m.
    b.translate(0, 58, 0, () => b.box(7.8, 21, 7.8, STONE));
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      onWall(b, 0, 66.0, 3.92, rot, () => lancetWindow(b, 2.6, 10.5, { glass: C.dark, mullions: 1 }));
    }
    b.translate(0, 78.4, 0, () => b.box(8.6, 0.8, 8.6, TRIM_BRIGHT));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.translate(sx * 3.6, 79, sz * 3.6, () => b.cylinder(0.65, 5.2, 6, TRIM, { rTop: 0.04 }));
    b.translate(0, 79.2, 0, () => b.cylinder(4.55, 25.5, 8, ROOF, { rTop: 0.1, capTop: false }));
    // Eight ribs on the crossing spirelet.
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      b.beam(
        [4.55 * Math.cos(a), 79.2, 4.55 * Math.sin(a)],
        [0.1 * Math.cos(a), 104.7, 0.1 * Math.sin(a)],
        0.3,
        LATTICE,
      );
    }
    b.translate(0, 104.5, 0, () => b.cross(2.0, C.goldDark));
  });
}

export default [
  {
    id: 'cologne-cathedral',
    cityId: 'cologne-centre',
    position: [-26.52, 7.72],
    yaw: 0.0209,
    camYaw: -0.87,
    frontYaw: -1.55,
    scaleNote:
      'Cologne Cathedral (Kölner Dom), High Gothic in weathered grey-brown stone with charcoal openwork spires: ~145.2 m overall length (local x from west parvis to apse buttresses), ~86.5 m transept width across north/south end turrets, ~60 m west facade width. Twin west towers rise to 157.38 m with square belfry storeys, four steep Wimperg gables, corner turret spirelets and dark filigree diamond-lattice spires crowned by gilded crosses. Ornate west front has five pointed archivolt portals with crocketed gables, Gallery of Kings arcade, 11.5 m rose window and 67 m central gable. High nave/choir slate roofs reach 61.1 m over 45.6 m clerestories, with two-tier flying buttresses, pointed pinnacles, rose-window transept facades, seven-facet radiating chevet and a ~105 m crossing flèche. Local +x points east along the nave axis (yaw 0.0209 from OSM area principal axis); origin at placement [-26.52, 7.72].',
    references: [
      {
        title: 'Cologne Cathedral (Kölner Dom) — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Cologne_Cathedral',
      },
    ],
    build(b, spec) {
      void spec;
      // Cathedral footprint centre relative to placement [-26.52, 7.72] at yaw 0.0209:
      // OSM footprint local x spans [-61.43, 83.83] and z [-41.32, 44.95], centre (11.2, 1.815).
      b.translate(11.2, 0, 1.815, () => buildCathedral(b));
    },
  },
];
