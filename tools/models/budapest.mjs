/** Curated architectural model specifications for budapest-danube-centre. Authored in metres, Y-up. */
import { C, clock4, rose } from './common.mjs';

const CITY_ID = 'budapest-danube-centre';

/** Draw geometry on a wall face (`side` of a box with half-extent `extent`), outward normal +z. */
function onWall(b, side, extent, u, y, fn) {
  if (side === 'front') b.translate(u, y, extent, fn);
  else if (side === 'back') b.translate(-u, y, -extent, () => b.rotateY(Math.PI, fn));
  else if (side === 'right') b.translate(extent, y, -u, () => b.rotateY(Math.PI / 2, fn));
  else b.translate(-extent, y, u, () => b.rotateY(-Math.PI / 2, fn));
}

/** Pointed Gothic lancet on local +z plane at z=0 (base y=0). */
function gothicLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark) {
  const headH = w * 0.62;
  const bodyH = h - headH;
  b.box(w, bodyH, 0.18, glass);
  b.translate(0, bodyH, 0, () => b.prismGable(0.18, headH, w, glass, { axis: 'z' }));
  b.translate(0, 0, 0.08, () =>
    b.archWall(w + 1.1, h + 0.65, 0.28, w, bodyH, headH, frame, {
      shape: 'pointed',
      segments: 5,
    }),
  );
  b.translate(0, 0.25, 0.17, () => b.box(0.18, bodyH - 0.3, 0.12, frame));
}

function gothicWin(b, side, extent, u, y, w, h, frame = C.stoneLight) {
  onWall(b, side, extent, u, y, () => gothicLocal(b, w, h, frame));
}

/** Neoclassical / Baroque framed window on local +z plane. */
function classicLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark) {
  b.translate(0, -0.22, 0.04, () => b.box(w + 0.56, h + 0.44, 0.22, frame));
  b.translate(0, 0, 0.14, () => b.box(w, h, 0.16, glass));
  b.translate(0, -0.45, 0.15, () => b.box(w + 0.9, 0.3, 0.42, frame));
  b.translate(0, h + 0.25, 0.14, () => b.box(w + 0.85, 0.32, 0.36, frame));
  b.translate(0, 0.15, 0.23, () => b.box(0.14, h - 0.3, 0.08, frame));
}

function classicWin(b, side, extent, u, y, w, h, frame = C.stoneLight, glass = C.glassDark) {
  onWall(b, side, extent, u, y, () => classicLocal(b, w, h, frame, glass));
}

/** Small Gothic / Romanesque pinnacle: polygonal base drum and steep pointed cap. */
function pinnacle(b, x, y, z, r, h, bodyCol = C.stoneLight, roofCol = C.terracotta) {
  b.translate(x, y, z, () => {
    const shaftH = h * 0.3;
    b.cylinder(r * 0.86, shaftH, 8, bodyCol);
    b.translate(0, shaftH, 0, () => {
      b.cylinder(r, h - shaftH, 8, roofCol, { rTop: 0.05 });
    });
  });
}

/** Lathe dome profile with radial ribs following exact profile chords. */
function profileDome(b, profile, segments, col, ribCol, ribCount = segments) {
  b.lathe(profile, segments, col, { capBottom: true });
  const start = profile[0][1];
  for (let k = 0; k < ribCount; k++) {
    const a = (k / ribCount) * Math.PI * 2;
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      if (y1 - y0 < 0.01 && r1 - r0 < 0.01) continue;
      b.beam(
        [(r0 + 0.16) * Math.cos(a), start + y0 + 0.05, (r0 + 0.16) * Math.sin(a)],
        [(r1 + 0.16) * Math.cos(a), start + y1 + 0.05, (r1 + 0.16) * Math.sin(a)],
        0.34,
        ribCol,
      );
    }
  }
}

/** Windows arranged radially on a drum of radius r centred on current X/Z. */
function radialWindows(b, r, y, w, h, count, pointed = false, frame = C.stoneLight) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    b.rotateY(a, () =>
      b.translate(0, y, r - 0.04, () => {
        if (pointed) gothicLocal(b, w, h, frame);
        else classicLocal(b, w, h, frame);
      }),
    );
  }
}

/** Quad on an exact gable roof slope (axis along x, eaves at ±halfD). */
function slopeTileQuad(b, baseY, halfD, rise, side, x0, x1, zA, zB, col) {
  const yAt = (z) => baseY + rise * (1 - z / halfD) + 0.08;
  const p00 = [x0, yAt(zA), side * zA];
  const p10 = [x1, yAt(zA), side * zA];
  const p11 = [x1, yAt(zB), side * zB];
  const p01 = [x0, yAt(zB), side * zB];
  const ux = p10[0] - p00[0],
    uz = p10[2] - p00[2];
  const vx = p11[0] - p10[0],
    vz = p11[2] - p10[2];
  const ny = uz * vx - ux * vz;
  if (ny >= 0) b.quad(p00, p10, p11, p01, col);
  else b.quad(p01, p11, p10, p00, col);
}

function patternedGothicRoof(b, cx, baseY, len, halfD, rise) {
  const cols = 14,
    rows = 8;
  const palette = [C.terracotta, C.tileRed, C.ochreLight, C.cream, C.goldDark, C.patina];
  for (const side of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const zA = (halfD * r) / rows,
        zB = (halfD * (r + 1)) / rows;
      for (let c = 0; c < cols; c++) {
        const x0 = cx - len / 2 + (len * c) / cols;
        const x1 = cx - len / 2 + (len * (c + 1)) / cols;
        // Diagonal chevron-like colour stepping characteristic of Matthias Church's Zsolnay roof.
        const col = palette[(c + r * 2 + (c % 3 === 0 ? 2 : 0)) % palette.length];
        slopeTileQuad(b, baseY, halfD, rise, side, x0, x1, zA, zB, col);
      }
    }
  }
}

function buildParliament(b) {
  // Position is Wikidata P625 (near dome west of building axis); shift geometry to OSM footprint.
  // With yaw 1.46 local +x runs NNE along the 268 m facade and local -z faces the Danube.
  b.translate(17.2, 0, 3.5, () => {
    // River terrace and stepped plinth, ground at y=0.
    b.translate(0, 0, -36.5, () => b.box(266, 1.0, 5, C.stoneLight));
    b.translate(0, 1.0, -35.5, () => b.box(268, 1.0, 5, C.stoneLight));
    b.box(270, 3, 70, C.stoneLight);
    b.translate(0, 2.2, 0, () => b.box(271, 0.8, 71.5, C.sandstoneLight));

    // Long symmetrical Neo-Gothic wings.
    b.translate(0, 3, 0, () => {
      b.box(258, 27, 62, C.cream);
      for (const y of [9.8, 20.2]) b.translate(0, y, 0, () => b.box(259.2, 0.65, 63.2, C.sandstoneLight));
      b.translate(0, 26.8, 0, () => b.box(260, 1.2, 64, C.stoneLight));
    });

    // Repeated pointed windows in three tiers on river and courtyard facades.
    const bayStep = 6.5;
    for (let x = -123.5; x <= 123.6; x += bayStep) {
      if (Math.abs(x) < 23) continue;
      for (const side of ['front', 'back']) {
        gothicWin(b, side, 31, x, 5.2, 2.7, 6.2, C.sandstoneLight);
        gothicWin(b, side, 31, x, 13.2, 2.9, 7.8, C.sandstoneLight);
        gothicWin(b, side, 31, x, 23.0, 1.9, 3.8, C.sandstoneLight);
      }
      // Buttress piers with stone pinnacles between bays.
      for (const s of [-1, 1]) {
        b.translate(x + bayStep / 2, 3, s * 31.6, () => {
          b.box(1.15, 27, 1.5, C.sandstoneLight);
          b.translate(0, 27, 0, () => b.cylinder(0.65, 4.2, 6, C.stoneLight, { rTop: 0.06 }));
        });
      }
    }

    // End elevations: Gothic windows and corner buttresses.
    for (const xEnd of [-129, 129]) {
      for (let z = -24; z <= 24; z += 6) {
        const side = xEnd < 0 ? 'left' : 'right';
        gothicWin(b, side, Math.abs(xEnd), z, 6, 2.8, 8);
        gothicWin(b, side, Math.abs(xEnd), z, 16, 2.8, 9);
      }
    }

    // Steep red tiled wing roofs and ridge cresting pinnacles.
    for (const [cx, w] of [
      [-103, 50],
      [-49.5, 53],
      [49.5, 53],
      [103, 50],
    ]) {
      b.translate(cx, 30, 0, () => {
        b.hipRoof(w, 11, 59, C.terracotta);
        for (let x = -w / 2 + 5; x <= w / 2 - 5; x += 5.5)
          pinnacle(b, x, 10.8, 0, 0.42, 3.2, C.stoneLight, C.tileRed);
      });
    }

    // Flanking assembly hall pavilions (Commons and Lords chambers).
    for (const s of [-1, 1]) {
      const hx = s * 48;
      b.translate(hx, 3, 0, () => {
        b.box(24, 31.5, 66, C.cream);
        b.translate(0, 30.5, 0, () => b.box(25.5, 1.0, 67.5, C.stoneLight));
        b.translate(0, 31.5, 0, () => b.hipRoof(25.5, 13, 67, C.terracotta));
      });
      for (const z of [-31.5, 31.5]) {
        for (const ox of [-10, 10]) pinnacle(b, hx + ox, 34, z, 1.1, 7.5, C.sandstoneLight, C.terracotta);
      }
    }

    // Projecting end pavilions with spire-crowned corner towers.
    for (const s of [-1, 1]) {
      const ex = s * 125.5;
      b.translate(ex, 3, 0, () => {
        b.box(13, 32, 68, C.cream);
        b.translate(0, 31.2, 0, () => b.box(14.2, 1.2, 69.2, C.stoneLight));
        b.translate(0, 32.4, 0, () => b.hipRoof(14.5, 10, 69, C.terracotta));
      });
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const tx = ex + sx * 5.2,
            tz = sz * 29.5;
          b.translate(tx, 3, tz, () => {
            b.box(6.8, 35, 6.8, C.cream);
            b.translate(0, 34, 0, () => b.box(7.8, 1.2, 7.8, C.stoneLight));
          });
          pinnacle(b, tx, 38.2, tz, 4.3, 23.5, C.cream, C.terracotta);
        }
    }

    // Central entrance block (local -z = Danube river facade).
    b.translate(0, 3, 0, () => {
      b.box(42, 36, 68, C.cream);
      for (const y of [11, 22]) b.translate(0, y, 0, () => b.box(43, 0.8, 69, C.sandstoneLight));
      b.translate(0, 35, 0, () => b.box(44, 1.4, 70, C.stoneLight));
    });
    // River-front arched portico, stairs and gable pediment facing local -z.
    b.translate(0, 0, -34, () =>
      b.rotateY(Math.PI, () => {
        b.translate(0, 0, 2.5, () => b.box(30, 2.2, 7, C.stoneLight));
        b.translate(0, 3, 1.5, () => b.box(26, 18, 3, C.cream));
        b.translate(0, 3, 3.1, () =>
          b.archWall(22, 18, 0.9, 9.5, 9, 5.5, C.sandstoneLight, {
            shape: 'pointed',
            segments: 8,
            trimColor: C.cream,
          }),
        );
        b.translate(0, 3.2, 2.5, () => b.box(9.4, 12, 0.4, C.glassDark));
        for (const x of [-11.5, 11.5]) {
          b.translate(x, 3, 2.6, () => b.box(3.2, 29, 3.2, C.cream));
          pinnacle(b, x, 32, 2.6, 2.2, 12, C.sandstoneLight, C.terracotta);
        }
        b.translate(0, 22, 1.8, () => b.box(25, 2.0, 4.2, C.stoneLight));
        b.translate(0, 24, 1.6, () => b.pediment(25, 11, 4.5, C.cream, { trimColor: C.sandstoneLight }));
        rose(b, 3.95, 14.5, 3.4, C.sandstoneLight, C.glassDark);
      }),
    );
    // Courtyard (+z) entrance gable.
    b.translate(0, 39, 34, () => {
      b.pediment(34, 9, 4, C.cream, { trimColor: C.sandstoneLight });
      rose(b, 2.2, -8, 3.4, C.sandstoneLight, C.glassDark);
    });

    // Central block corner turrets.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const tx = sx * 19,
          tz = sz * 31;
        pinnacle(b, tx, 35, tz, 3.0, 24, C.cream, C.terracotta);
      }

    // Central dome: octagonal transition, tall windowed drum, ribbed cupola and lantern to ~96 m.
    b.translate(0, 39, 0, () => {
      b.cylinder(22.2, 8.5, 16, C.cream);
      b.translate(0, 8.2, 0, () => b.cylinder(23.0, 1.6, 24, C.stoneLight));
      b.translate(0, 9.8, 0, () => {
        b.cylinder(19.5, 13.2, 24, C.cream);
        radialWindows(b, 19.5, 2.0, 2.5, 8.6, 24, true, C.sandstoneLight);
        for (let i = 0; i < 24; i++) {
          const a = ((i + 0.5) / 24) * Math.PI * 2;
          b.translate(Math.cos(a) * 19.6, 0, Math.sin(a) * 19.6, () =>
            b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => b.box(0.9, 13.4, 1.1, C.stoneLight)),
          );
        }
      });
      b.translate(0, 23.0, 0, () => b.cylinder(21.4, 1.5, 28, C.stoneLight));
      // Small corner spires ringing the drum.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        pinnacle(b, Math.cos(a) * 21.5, 22.5, Math.sin(a) * 21.5, 1.4, 11, C.cream, C.terracotta);
      }
      b.translate(0, 24.5, 0, () => {
        profileDome(
          b,
          [
            [20.4, 0],
            [20.1, 3.2],
            [18.0, 8.0],
            [13.8, 13.2],
            [8.4, 17.6],
            [3.6, 20.4],
          ],
          32,
          C.terracotta,
          C.tileRed,
          24,
        );
        b.translate(0, 20.4, 0, () => {
          b.cylinder(3.9, 5.4, 12, C.stoneLight);
          radialWindows(b, 3.9, 0.8, 0.9, 3.2, 8, false, C.sandstoneLight);
          b.translate(0, 5.4, 0, () => {
            b.cylinder(3.5, 4.3, 12, C.terracotta, { rTop: 0.22 });
            b.translate(0, 4.3, 0, () => b.cross(2.4, C.gold));
          });
        });
      });
    });
  });
}

function buildBudaCastle(b) {
  // Baroque Royal Palace on a compact terraced Castle Hill base; local -z faces the Danube.
  // Lower battered hill terrace from ground y=0.
  b.box(264, 3, 86, C.sandstoneDark);
  b.translate(0, 3, 0, () => b.box(258, 3, 80, C.sandstone));
  b.translate(0, 6, 0, () => b.box(250, 5.5, 70, C.sandstoneDark));
  b.translate(0, 11.5, 0, () => b.box(252, 0.8, 72, C.stoneLight));
  // Upper terrace parapets and Danube-facing balustrade.
  b.translate(0, 12.3, -34.6, () => {
    b.box(248, 1.2, 0.9, C.stoneLight);
    for (let x = -120; x <= 120; x += 4) b.translate(x, 0, 0, () => b.box(0.8, 1.5, 1.1, C.cream));
    b.translate(0, 1.4, 0, () => b.box(248, 0.4, 1.2, C.stoneLight));
  });
  // Central ceremonial stairs down the hill terrace toward the Danube (local -z).
  for (let i = 0; i < 8; i++)
    b.translate(0, i * 1.45, -43.2 + i * 1.05, () => b.box(26 - i * 0.5, 1.45, 2.2, C.sandstoneLight));

  const baseY = 12.3;
  b.translate(0, baseY, 0, () => {
    // Baroque wings flanking the central dome block.
    for (const s of [-1, 1]) {
      const wingLen = 88,
        cx = s * 65;
      b.translate(cx, 0, 0, () => {
        b.box(wingLen, 22, 34, C.ochrePale);
        b.translate(0, 6.8, 0, () => b.box(wingLen + 0.4, 0.5, 34.6, C.stoneLight));
        b.translate(0, 13.6, 0, () => b.box(wingLen + 0.4, 0.5, 34.6, C.stoneLight));
        b.translate(0, 21, 0, () => b.box(wingLen + 1.2, 1.1, 35.4, C.stoneLight));
        b.translate(0, 22.1, 0, () => b.mansardRoof(wingLen + 0.6, 7.6, 34.6, C.slateDark));
      });
      // Window tiers and pilasters on Danube and courtyard facades.
      for (let x = cx - 38.5; x <= cx + 38.6; x += 7) {
        for (const side of ['front', 'back']) {
          classicWin(b, side, 17, x, 2.8, 2.4, 4.4, C.stoneLight, C.glassDark);
          classicWin(b, side, 17, x, 9.2, 2.4, 4.8, C.stoneLight, C.glassDark);
          classicWin(b, side, 17, x, 16.2, 2.2, 3.8, C.stoneLight, C.glassDark);
        }
        b.translate(x + 3.5, 1, -17.15, () => b.box(0.85, 20, 0.55, C.stoneLight));
        b.translate(x + 3.5, 1, 17.15, () => b.box(0.85, 20, 0.55, C.stoneLight));
      }

      // Projecting Baroque end pavilions with pediments and tall mansard crowns.
      const ex = s * 111.5;
      b.translate(ex, 0, 0, () => {
        b.box(24, 24.5, 42, C.ochrePale);
        b.translate(0, 23.2, 0, () => b.box(25.4, 1.3, 43.4, C.stoneLight));
        b.translate(0, 24.5, 0, () => b.mansardRoof(24.6, 9, 42.6, C.slateDark));
        b.translate(0, 25, 0, () => {
          b.cylinder(2.2, 2.2, 10, C.cream);
          b.translate(0, 2.2, 0, () => b.dome(2.3, 2.4, 12, C.patina));
        });
        for (const side of ['front', 'back']) {
          for (const ox of [-6.2, 0, 6.2]) {
            classicWin(b, side, 21, ox, 3.2, 2.6, 4.6, C.stoneLight, C.glassDark);
            classicWin(b, side, 21, ox, 10.2, 2.6, 5.0, C.stoneLight, C.glassDark);
            classicWin(b, side, 21, ox, 17.4, 2.4, 4.0, C.stoneLight, C.glassDark);
          }
        }
        b.translate(0, 25.7, -21.3, () => b.pediment(19, 5.5, 2.4, C.ochrePale));
      });

      // Courtyard lateral wings forming the cour d'honneur (local +z).
      b.translate(s * 63, 0, 26, () => {
        b.box(66, 19, 12, C.cream);
        b.translate(0, 18.5, 0, () => b.box(67, 0.8, 13, C.stoneLight));
        b.translate(0, 19.3, 0, () => b.hipRoof(67, 5.5, 12.5, C.slateDark));
        for (let x = -28; x <= 28; x += 7)
          classicWin(b, 'front', 6, x, 6, 2.2, 4.6, C.stoneLight, C.glassDark);
      });
    }

    // Central Baroque corps de logis and dome block.
    b.box(42, 26, 46, C.ochrePale);
    b.translate(0, 8, 0, () => b.box(43, 0.8, 47, C.stoneLight));
    b.translate(0, 18, 0, () => b.box(43, 0.8, 47, C.stoneLight));
    b.translate(0, 25, 0, () => b.box(44.5, 1.3, 48.5, C.stoneLight));
    for (const side of ['front', 'back']) {
      for (const ox of [-14, -7, 7, 14]) {
        classicWin(b, side, 23, ox, 3.4, 2.8, 5.0, C.stoneLight, C.glassDark);
        classicWin(b, side, 23, ox, 11.0, 2.8, 5.4, C.stoneLight, C.glassDark);
        classicWin(b, side, 23, ox, 19.2, 2.5, 4.2, C.stoneLight, C.glassDark);
      }
    }
    // Central balcony and portal on Danube side.
    b.translate(0, 0, -23.2, () =>
      b.rotateY(Math.PI, () => {
        b.archWall(16, 13, 1.0, 6.5, 7, 3.6, C.stoneLight, { segments: 10 });
        b.translate(0, 0.2, -0.2, () => b.box(6.4, 10, 0.3, C.glassDark));
        b.translate(0, 12.5, 1.5, () => b.box(13, 0.8, 3.2, C.stoneLight));
      }),
    );

    // Green Baroque dome on an arched drum (dome of the Royal Palace).
    b.translate(0, 26.3, 0, () => {
      b.box(30, 3.2, 30, C.stoneLight);
      b.translate(0, 3.2, 0, () => {
        b.cylinder(13.2, 13, 24, C.cream);
        radialWindows(b, 13.2, 2.2, 2.2, 7.4, 16, false, C.stoneLight);
      });
      b.translate(0, 16.2, 0, () => b.cylinder(14.5, 1.4, 28, C.stoneLight));
      b.translate(0, 17.6, 0, () => {
        b.dome(13.4, 12.2, 28, C.patina);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          for (let j = 0; j < 6; j++) {
            const t0 = (j / 6) * (Math.PI / 2),
              t1 = ((j + 1) / 6) * (Math.PI / 2);
            b.beam(
              [13.55 * Math.cos(t0) * Math.cos(a), 12.25 * Math.sin(t0), 13.55 * Math.cos(t0) * Math.sin(a)],
              [13.55 * Math.cos(t1) * Math.cos(a), 12.25 * Math.sin(t1), 13.55 * Math.cos(t1) * Math.sin(a)],
              0.32,
              C.patinaLight,
            );
          }
        }
        b.translate(0, 12.1, 0, () => {
          b.cylinder(3.2, 4.6, 12, C.stoneLight);
          radialWindows(b, 3.2, 0.7, 0.9, 2.8, 8, false, C.patinaDark);
          b.translate(0, 4.6, 0, () => {
            b.dome(3.4, 3.2, 16, C.patina);
            b.translate(0, 3.1, 0, () => b.cross(2.5, C.gold));
          });
        });
      });
    });
  });
}

function buildFishermansBastion(b) {
  // Narrow river-facing Neo-Romanesque bastion strip. Local -z faces the Danube,
  // local +z side looks toward Matthias Church. Footprint deliberately narrow to stay clear of church.
  b.translate(0, 0, -7.5, () => b.box(122, 1.2, 23.6, C.stoneLight));
  b.translate(0, 1.2, -7.5, () => b.box(120, 5.8, 23, C.cream));

  // Arcaded retaining wall along the river front (local -z face at z ≈ -19.3).
  for (let x = -55; x <= 55.1; x += 5.5) {
    b.translate(x, 1.4, -19.05, () => {
      b.box(3.4, 3.2, 0.2, C.stoneLight);
      b.translate(0, 0, 0.14, () => b.archWall(5.1, 5.2, 0.34, 3.3, 2.9, 1.5, C.white, { segments: 8 }));
    });
  }

  // Viewing terrace deck and white balustraded river parapet.
  b.translate(0, 7, -7.5, () => b.box(120, 0.6, 22.6, C.white));
  b.translate(0, 7.6, -18.2, () => {
    b.box(120, 1.0, 1.0, C.white);
    for (let x = -58; x <= 58.1; x += 2.4) b.translate(x, 1.0, 0, () => b.box(0.55, 1.4, 0.7, C.white));
    b.translate(0, 2.3, 0, () => b.box(120.4, 0.5, 1.2, C.stoneLight));
  });
  // Rear parapet on the church side (+z).
  b.translate(0, 7.6, 3.1, () => {
    b.box(120, 2.2, 1.2, C.white);
    b.translate(0, 2.2, 0, () => b.box(120.3, 0.4, 1.4, C.stoneLight));
  });

  // Two-row arcaded gallery running along the strip.
  for (let i = 0; i < 20; i++) {
    const x = -53.2 + i * 5.6;
    for (const z of [-12.4, -7.6]) {
      b.translate(x, 7.6, z, () => b.archWall(5.6, 8.6, 1.25, 3.8, 4.9, 1.95, C.white, { segments: 8 }));
    }
  }
  b.translate(0, 16.2, -10, () => {
    b.box(119, 1.1, 7.4, C.white);
    b.box(119.4, 0.45, 7.8, C.stoneLight);
  });

  // Seven main Neo-Romanesque towers with conical stone spires (symbolising seven Magyar tribes).
  const towerXs = [-53, -35.5, -18, 0, 18, 35.5, 53];
  towerXs.forEach((x, idx) => {
    const main = idx === 3;
    const r = main ? 5.0 : idx === 2 || idx === 4 ? 4.0 : 3.5;
    const z = -8.5;
    b.translate(x, 7.6, z, () => {
      // Cylindrical shaft with narrow arched windows.
      const shaftH = main ? 14 : 10.5;
      b.cylinder(r, shaftH, 16, C.white);
      b.translate(0, shaftH * 0.35, 0, () => radialWindows(b, r, 0, 1.1, 3.4, 8, false, C.stoneLight));
      b.translate(0, shaftH - 0.6, 0, () => b.cylinder(r + 0.65, 0.8, 16, C.stoneLight));
      // Open loggia ring with parapet and columns.
      const loggiaY = shaftH + 0.2,
        loggiaH = main ? 6.0 : 5.2;
      b.translate(0, loggiaY, 0, () => {
        b.cylinder(r * 0.84, loggiaH, 16, C.stoneLight);
        radialWindows(b, r * 0.9, 0.8, r * 0.42, loggiaH - 1.6, 10, false, C.white);
        b.translate(0, -0.2, 0, () => b.cylinder(r + 0.8, 0.6, 16, C.white));
        b.translate(0, loggiaH - 0.5, 0, () => {
          b.cylinder(r + 0.85, 0.7, 16, C.white);
          // Merlons around the circular parapet.
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            b.translate(Math.cos(a) * (r + 0.5), 0.7, Math.sin(a) * (r + 0.5), () =>
              b.box(0.65, 0.9, 0.65, C.white),
            );
          }
        });
      });
      // Tall steep conical roof with ribs and finial.
      const coneBase = loggiaY + loggiaH + 0.2,
        coneH = main ? 13.2 : 10.4;
      b.translate(0, coneBase, 0, () => {
        b.cylinder(r + 0.65, coneH, 16, C.white, { rTop: 0.08 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          b.beam(
            [(r + 0.7) * Math.cos(a), 0.1, (r + 0.7) * Math.sin(a)],
            [0.1 * Math.cos(a), coneH, 0.1 * Math.sin(a)],
            0.2,
            C.stoneLight,
          );
        }
        b.translate(0, coneH - 0.05, 0, () => b.cross(main ? 1.8 : 1.4, C.stoneLight));
      });
      // Corner mini-turrets clustered around the main and intermediate towers.
      if (main || idx === 2 || idx === 4) {
        const off = r + 0.35;
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            pinnacle(b, sx * off, loggiaY - 1.2, sz * off, 0.9, main ? 7.2 : 5.6, C.white, C.white);
      }
    });
  });

  // Smaller turrets punctuating the river-facing parapet between main towers.
  for (const x of [-44.2, -26.8, -9, 9, 26.8, 44.2]) pinnacle(b, x, 7.6, -15.6, 1.45, 10.8, C.white, C.white);

  // End bastion pavilions and decorative steps kept inside the narrow strip.
  for (const s of [-1, 1]) {
    b.translate(s * 57.5, 7.6, -7.5, () => {
      b.box(5.2, 5.2, 13, C.white);
      b.translate(0, 5.2, 0, () => b.pyramid(5.6, 4.4, 13.4, C.white));
    });
  }
}

function buildMatthiasChurch(b) {
  // Gothic hall oriented along local x (spec yaw 0.516 from OSM footprint).
  // Compact footprint (56 x 27 m plinth) so the neighbouring Bastion strip remains disjoint.
  b.box(56, 1.5, 27, C.stoneLight);

  // Nave and side aisles from ground plinth top.
  b.translate(0, 1.5, 0, () => {
    b.box(44, 17, 18, C.sandstoneLight); // x -22..22
    b.box(42, 12, 25, C.sandstone); // aisles x -21..21, z ±12.5
    for (const s of [-1, 1]) {
      b.translate(0, 11.6, s * 12.45, () => b.box(42, 0.7, 0.6, C.stoneLight));
      // Side aisle buttresses and Gothic lancet windows.
      for (const x of [-19, -12, -5, 2, 9, 16]) {
        b.translate(x + 3.5, 0, s * 12.65, () => {
          b.box(0.9, 13.2, 1.3, C.sandstoneLight);
          b.translate(0, 13.2, 0, () => b.cylinder(0.48, 3.4, 6, C.stoneLight, { rTop: 0.05 }));
        });
      }
      for (const x of [-19, -12, -5, 2, 9, 16])
        gothicWin(b, s > 0 ? 'front' : 'back', 12.5, x, 3.2, 2.5, 7.4, C.stoneLight);
      // Clerestory lancets above aisle roofs.
      for (const x of [-18.5, -11.5, -4.5, 2.5, 9.5, 16.5])
        gothicWin(b, s > 0 ? 'front' : 'back', 9.0, x, 13.6, 1.7, 3.9, C.stoneLight);
      // Lean-to aisle roofs below the main steep roof.
      b.translate(-0.5, 12, s * 10.8, () => b.rotateZ(0, () => b.box(42.4, 0.6, 4.4, C.tileRed)));
    }

    // Steep main roof with patterned Zsolnay tile colours.
    b.translate(-0.5, 17, 0, () => b.prismGable(45, 16.5, 18.6, C.terracotta));
    patternedGothicRoof(b, -0.5, 17, 45, 9.3, 16.5);
    b.translate(-0.5, 33.3, 0, () => b.box(45.4, 0.6, 0.7, C.tileRed));

    // Roof dormers and crossing flèche.
    for (const s of [-1, 1]) {
      for (const dx of [-13, -1, 11]) {
        const zc = s * 5.2;
        const ySurf = 17 + 16.5 * (1 - Math.abs(zc) / 9.3);
        b.translate(dx, ySurf - 1.2, zc, () => {
          b.box(3.0, 3.6, 2.6, C.sandstoneLight);
          b.translate(0, 3.6, 0, () => b.prismGable(2.8, 2.2, 3.2, C.terracotta, { axis: 'z' }));
        });
      }
    }
    b.translate(3, 33.2, 0, () => {
      b.cylinder(1.7, 3.2, 8, C.sandstoneLight);
      b.translate(0, 3.2, 0, () => b.cylinder(1.9, 10.5, 8, C.terracotta, { rTop: 0.05 }));
      b.translate(0, 13.6, 0, () => b.cross(1.8, C.gold));
    });

    // Polygonal choir / apse at local +x end (kept within x=28).
    b.translate(20.8, 0, 0, () => {
      b.scale(0.74, 1, 1.08, () => b.cylinder(9, 16, 8, C.sandstoneLight));
      b.translate(0, 16, 0, () =>
        b.scale(0.74, 1, 1.08, () => b.cylinder(9.6, 10.5, 8, C.terracotta, { rTop: 0.12 })),
      );
      for (const a of [-0.7, 0, 0.7]) {
        const ang = a * Math.PI;
        b.translate(Math.cos(ang) * 6.2, 5.2, Math.sin(ang) * 8.6, () => b.box(1.8, 7.5, 0.4, C.glassDark));
      }
    });
  });

  // West front facade (local -x) with stepped portal, rose window and gable.
  b.translate(-22.6, 1.5, 0, () => {
    b.box(2.4, 21, 22, C.sandstoneLight);
    b.translate(-1.2, 0, 0, () =>
      b.rotateY(-Math.PI / 2, () => {
        b.translate(0, 0, 0.6, () =>
          b.archWall(12, 11, 1.0, 4.8, 6, 2.4, C.stoneLight, { shape: 'pointed', segments: 8 }),
        );
        b.translate(0, 0.2, 0.3, () => b.box(4.7, 7.6, 0.3, C.glassDark));
        rose(b, 1.25, 14.5, 3.2, C.stoneLight, C.glassDark);
        b.translate(0, 21, 0, () => b.pediment(20, 9, 2.4, C.sandstoneLight));
      }),
    );
  });
  for (let i = 0; i < 4; i++)
    b.translate(-27.2 + i * 0.85, 0, 0, () => b.box(1.0, 0.4 + i * 0.3, 14, C.stoneLight));

  // Tall ornate main spire (Matthias tower) near SW end of the church, ~81 m.
  b.translate(-20.2, 1.5, 7.0, () => {
    b.box(8.8, 38.5, 8.8, C.sandstoneLight);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.translate(sx * 4.25, 0, sz * 4.25, () => {
          b.box(1.25, 40, 1.25, C.stoneLight);
          b.translate(0, 40, 0, () => b.cylinder(0.62, 5.5, 6, C.stoneLight, { rTop: 0.05 }));
        });
      }
    for (const side of ['front', 'back', 'left', 'right']) {
      gothicWin(b, side, 4.4, 0, 7, 2.3, 9, C.stoneLight);
      gothicWin(b, side, 4.4, 0, 19.5, 2.2, 8.5, C.stoneLight);
      gothicWin(b, side, 4.4, 0, 30, 2.1, 6.8, C.stoneLight);
    }
    b.translate(0, 38.5, 0, () => b.box(10.4, 1.2, 10.4, C.stoneLight));
    // Octagonal belfry lantern.
    b.translate(0, 39.7, 0, () => {
      b.cylinder(4.6, 13.8, 8, C.sandstoneLight);
      radialWindows(b, 4.55, 1.8, 1.9, 9.2, 8, true, C.stoneLight);
      b.translate(0, 13.4, 0, () => b.cylinder(5.1, 1.1, 8, C.stoneLight));
      // Openwork spire from y=54.2 to 76.7 with Gothic ribs and patterned collars.
      const coneY = 14.5,
        coneH = 22.5;
      b.translate(0, coneY, 0, () => {
        b.cylinder(4.95, coneH, 8, C.terracotta, { rTop: 0.08 });
        for (const [yy, rr] of [
          [4.5, 3.85],
          [9.5, 2.85],
          [14.5, 1.85],
        ])
          b.translate(0, yy, 0, () => b.cylinder(rr, 0.7, 8, C.tileRed));
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          b.beam(
            [5.05 * Math.cos(a), 0.1, 5.05 * Math.sin(a)],
            [0.12 * Math.cos(a), coneH, 0.12 * Math.sin(a)],
            0.28,
            C.stoneLight,
          );
        }
        b.translate(0, coneH - 0.05, 0, () => b.cross(3.2, C.gold));
      });
    });
  });

  // Shorter bell tower on the north side of the west block (~56 m).
  b.translate(-20.2, 1.5, -7.8, () => {
    b.box(7.6, 31, 7.6, C.sandstoneLight);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.translate(sx * 3.65, 0, sz * 3.65, () => b.box(1.1, 32, 1.1, C.stoneLight));
    for (const side of ['front', 'back', 'left', 'right'])
      gothicWin(b, side, 3.8, 0, 20, 2.0, 7.5, C.stoneLight);
    b.translate(0, 31, 0, () => b.box(8.8, 1.0, 8.8, C.stoneLight));
    b.translate(0, 32, 0, () => {
      b.cylinder(3.5, 8, 8, C.sandstoneLight);
      radialWindows(b, 3.45, 1.2, 1.4, 5.2, 8, true, C.stoneLight);
      b.translate(0, 8, 0, () => {
        b.cylinder(4.0, 11.5, 8, C.terracotta, { rTop: 0.08 });
        b.translate(0, 11.45, 0, () => b.cross(2.2, C.gold));
      });
    });
  });
}

function buildChainBridge(b) {
  // OSM bridge axis from stone pylon centres (-124.84, 312.87) to (69.62, 256.35): yaw 0.2835.
  // Local bridge x runs along the span; tower midpoint offset from placement position computed below.
  b.translate(11.36, 0, 1.14, () => {
    const halfLen = 190,
      towerX = 101.25,
      deckY = 10.6;

    // Roadway deck, asphalt carriageway, footways and railings (span kept inside local ±halfLen).
    b.translate(0, deckY - 1.3, 0, () => b.box(halfLen * 2, 1.3, 19.2, C.sandstoneDark));
    b.translate(0, deckY, 0, () => b.box(halfLen * 2 - 0.4, 0.14, 11.4, C.slateDark));
    for (const s of [-1, 1]) {
      b.translate(0, deckY + 0.1, s * 7.4, () => b.box(halfLen * 2 - 0.6, 0.22, 2.8, C.stoneLight));
      b.translate(0, deckY + 1.45, s * 9.25, () =>
        b.beam([-halfLen + 1, 0, 0], [halfLen - 1, 0, 0], 0.22, C.slateDark),
      );
      for (let x = -halfLen + 2; x <= halfLen - 2; x += 5)
        b.translate(x, deckY + 0.2, s * 9.25, () => b.box(0.25, 1.3, 0.25, C.slateDark));
    }

    // Approach-span roadway piers on both banks.
    for (const x of [-176, -152, -128, 128, 152, 176]) {
      b.translate(x, 0, 0, () => {
        b.box(5.4, 2.2, 23, C.sandstoneDark);
        b.translate(0, 2.2, 0, () => b.box(4.2, deckY - 3.8, 19.5, C.sandstone));
        b.translate(0, deckY - 1.6, 0, () => b.box(5.2, 0.6, 20.5, C.stoneLight));
      });
    }

    // Classical stone portal towers with twin arched openings across the roadway.
    for (const tx of [-towerX, towerX]) {
      b.translate(tx, 0, 0, () => {
        // Massive river pier and stepped cutwater plinth from ground y=0.
        b.box(21, 2.2, 27, C.sandstoneDark);
        b.translate(0, 2.2, 0, () => b.box(17, 1.5, 24.5, C.sandstone));
        // Two adjacent archWall units spanning bridge z (rotated so local x -> bridge -z).
        b.translate(0, 3.7, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            for (const ox of [-5.5, 5.5])
              b.translate(ox, 0, 0, () =>
                b.archWall(11, 29.3, 11, 7.3, 14.2, 4.8, C.sandstoneLight, {
                  segments: 12,
                  trimColor: C.stoneLight,
                }),
              );
          }),
        );
        // Pilasters and entablature above the arches.
        for (const sx of [-1, 1])
          for (const z of [-10.2, 0, 10.2])
            b.translate(sx * 5.6, 4, z, () => b.box(0.6, 27, 1.1, C.sandstone));
        b.translate(0, 33.0, 0, () => b.box(12.4, 4.2, 22.6, C.sandstone));
        b.translate(0, 37.2, 0, () => b.box(13.6, 0.9, 23.6, C.stoneLight));
        b.translate(0, 38.1, 0, () => b.box(12.6, 1.1, 22.6, C.sandstoneLight));
        b.translate(0, 39.2, 0, () => b.parapet(12.4, 22.4, 1.1, 0.6, C.stoneLight));
      });
    }

    // Stone chain anchor blocks at both bridge approaches.
    for (const s of [-1, 1])
      b.translate(s * (halfLen - 4), 0, 0, () => {
        b.box(9, deckY + 1.2, 24, C.sandstoneDark);
        b.translate(0, deckY + 1.2, 0, () => b.box(10, 0.7, 25, C.stoneLight));
      });

    // Suspension chains built from discrete eyebar beam segments + vertical hangers.
    const chainY = (x) => {
      const ax = Math.abs(x);
      if (ax <= towerX) {
        const t = ax / towerX;
        return 12.2 + (35.6 - 12.2) * t * t;
      }
      const u = (ax - towerX) / (halfLen - 3 - towerX);
      return 35.6 * (1 - u) + 11.8 * u - 1.6 * Math.sin(Math.PI * u);
    };
    for (const zs of [-10.35, 10.35]) {
      for (const strandOff of [0, -0.85]) {
        const steps = 76;
        for (let i = 0; i < steps; i++) {
          const x0 = -halfLen + 3 + ((halfLen * 2 - 6) * i) / steps;
          const x1 = -halfLen + 3 + ((halfLen * 2 - 6) * (i + 1)) / steps;
          b.beam([x0, chainY(x0) + strandOff, zs], [x1, chainY(x1) + strandOff, zs], 0.62, C.slateDark);
        }
      }
      for (let x = -halfLen + 7; x <= halfLen - 7; x += 6.2) {
        if (Math.abs(Math.abs(x) - towerX) < 7.2) continue;
        const top = chainY(x) - 0.4;
        if (top > deckY + 0.6) b.beam([x, deckY + 0.3, zs * 0.94], [x, top, zs * 0.94], 0.28, C.slateDark);
      }
    }
  });
}

function buildStStephensBasilica(b) {
  // Neoclassical basilica: local -x is the Szent István tér front facade, dome and towers at OSM offsets.
  // Main church body from front portico to rear choir.
  b.box(74, 34, 42, C.cream);
  b.translate(0, 7.5, 0, () => b.box(74.4, 0.6, 42.6, C.stoneLight));
  b.translate(0, 20, 0, () => b.box(74.4, 0.6, 42.6, C.stoneLight));
  b.translate(0, 33, 0, () => b.box(75.4, 1.2, 43.4, C.stoneLight));
  b.translate(0, 34.2, 0, () => b.hipRoof(74.4, 9.5, 42.4, C.patinaDark));

  // Transept cross-arms and rear choir / apse.
  b.translate(0, 0, 0, () => {
    b.box(24, 32, 55.6, C.cream);
    b.translate(0, 31.2, 0, () => b.box(25, 1.0, 56.4, C.stoneLight));
    b.translate(0, 32.2, 0, () => b.hipRoofZ(55.6, 8.5, 24, C.patinaDark));
  });
  b.translate(38, 0, 0, () => {
    b.box(12, 30, 34, C.cream);
    b.translate(0, 30, 0, () => b.hipRoof(12.4, 7.5, 34.4, C.patinaDark));
  });

  // Classical pilasters and window bays on side facades.
  for (let x = -28; x <= 34; x += 7.6) {
    for (const side of ['front', 'back']) {
      classicWin(b, side, 21, x, 5, 2.6, 6.2, C.stoneLight, C.glassDark);
      classicWin(b, side, 21, x, 16, 2.6, 7.2, C.stoneLight, C.glassDark);
    }
    b.translate(x + 3.8, 0.5, -21.15, () => b.box(0.95, 32, 0.5, C.stoneLight));
    b.translate(x + 3.8, 0.5, 21.15, () => b.box(0.95, 32, 0.5, C.stoneLight));
  }

  // Four small corner domed chapels around the crossing (OSM corner domes).
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.translate(sx * 22, 34, sz * 20.5, () => {
        b.cylinder(4.4, 3.6, 12, C.cream);
        b.translate(0, 3.6, 0, () => b.dome(4.5, 3.6, 16, C.patina));
        b.translate(0, 7.2, 0, () => b.cylinder(1.0, 1.8, 8, C.stoneLight));
      });
    }

  // Grand neoclassical portico on local -x with columns, entablature and pediment.
  for (let i = 0; i < 8; i++) {
    b.translate(-49.6 + i * 1.1, i * 0.22, 0, () => b.box(1.2, 0.22, 43 - i * 0.4, C.stoneLight));
  }
  for (const z of [-16.8, -11.4, -6.0, 6.0, 11.4, 16.8])
    b.translate(-46.2, 1.76, z, () =>
      b.column(1.12, 20.4, C.cream, { segments: 12, baseColor: C.stoneLight }),
    );
  b.translate(-42.5, 22.1, 0, () =>
    b.rotateY(-Math.PI / 2, () => {
      b.box(41.6, 2.6, 10.6, C.stoneLight);
      b.translate(0, 2.6, 0, () => b.pediment(41, 8.2, 10.2, C.cream, { trimColor: C.stoneLight }));
      // Tympanum sculpture relief and attic statues.
      b.translate(0, 1.5, 5.2, () => b.box(15, 3.2, 0.25, C.sandstoneLight));
    }),
  );
  for (const z of [-17, -11, -5, 5, 11, 17]) b.translate(-40, 33.6, z, () => b.figure(3.8, C.stoneLight));
  // Triple entrance portals behind colonnade on local -x wall.
  for (const z of [-10, 0, 10]) {
    onWall(b, 'left', 36.9, z, 0, () =>
      b.translate(0, 1.8, 0, () => {
        b.archWall(9.5, 14, 0.8, 5.2, 8, 2.6, C.stoneLight, { segments: 10 });
        b.translate(0, 0.1, -0.15, () => b.box(5.1, 10.4, 0.25, C.brownDark));
      }),
    );
  }

  // Twin bell towers at the front corners (local x ≈ -36, z ≈ ±24.5 per OSM).
  for (const zc of [-24.5, 24.5]) {
    b.translate(-36.2, 0, zc, () => {
      b.box(13, 44, 13, C.cream);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.translate(sx * 6.1, 0.4, sz * 6.1, () => b.box(1.5, 43, 1.5, C.stoneLight));
      for (const side of ['front', 'back', 'left', 'right']) {
        classicWin(b, side, 6.5, 0, 8, 2.8, 6.5, C.stoneLight, C.glassDark);
        classicWin(b, side, 6.5, 0, 20, 2.8, 7.2, C.stoneLight, C.glassDark);
        onWall(b, side, 6.5, 0, 30.5, () => gothicLocal(b, 2.8, 9.5, C.stoneLight, C.glassDark));
      }
      clock4(b, 37.2, 6.55, 2.3, C.goldDark, C.cream);
      b.translate(0, 44, 0, () => b.box(14.4, 1.3, 14.4, C.stoneLight));
      // Octagonal belfry stage and green copper cupola.
      b.translate(0, 45.3, 0, () => {
        b.cylinder(5.7, 13, 8, C.cream);
        radialWindows(b, 5.65, 2.2, 2.3, 8.2, 8, true, C.stoneLight);
        b.translate(0, 13, 0, () => b.cylinder(6.6, 1.1, 8, C.stoneLight));
        b.translate(0, 14.1, 0, () => {
          b.dome(5.8, 6.2, 16, C.patina);
          b.translate(0, 6.1, 0, () => b.cylinder(1.8, 3.2, 10, C.stoneLight));
          b.translate(0, 9.3, 0, () => b.cylinder(2.0, 4.4, 10, C.patinaDark, { rTop: 0.1 }));
          b.translate(0, 13.6, 0, () => b.cross(2.2, C.gold));
        });
      });
    });
  }

  // Central dome on a tall arched drum with lantern reaching ~96 m.
  b.translate(-4.35, 0, 0.36, () => {
    b.box(33, 38, 33, C.cream);
    b.translate(0, 37.2, 0, () => b.box(34, 1.2, 34, C.stoneLight));
    b.translate(0, 38.4, 0, () => {
      b.cylinder(14.6, 23.6, 28, C.cream);
      radialWindows(b, 14.6, 3.6, 2.8, 11.5, 20, true, C.stoneLight);
      for (let i = 0; i < 20; i++) {
        const a = ((i + 0.5) / 20) * Math.PI * 2;
        b.translate(Math.cos(a) * 14.7, 0, Math.sin(a) * 14.7, () =>
          b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => b.box(0.85, 19.6, 0.9, C.stoneLight)),
        );
      }
    });
    b.translate(0, 62.0, 0, () => b.cylinder(15.8, 1.5, 32, C.stoneLight));
    b.translate(0, 63.5, 0, () => {
      const profile = [];
      for (let i = 0; i <= 10; i++) {
        const t = (i / 10) * (Math.PI / 2);
        profile.push([Math.max(0.05, 14.6 * Math.cos(t)), 20.8 * Math.sin(t)]);
      }
      profileDome(b, profile, 32, C.patina, C.patinaLight, 20);
      b.translate(0, 20.8, 0, () => {
        b.cylinder(4.2, 4.8, 16, C.cream);
        radialWindows(b, 4.2, 0.8, 1.0, 2.9, 10, false, C.stoneLight);
        b.translate(0, 4.8, 0, () => {
          b.cylinder(4.5, 0.8, 16, C.stoneLight);
          b.translate(0, 0.8, 0, () => {
            b.cylinder(4.0, 3.8, 16, C.patina, { rTop: 0.25 });
            b.translate(0, 3.8, 0, () => b.cross(2.2, C.gold));
          });
        });
      });
    });
  });
}

export default [
  {
    id: 'hungarian-parliament',
    cityId: CITY_ID,
    position: [114.78, -602.29],
    yaw: 1.46,
    camYaw: 4.38,
    frontYaw: 4.6,
    scaleNote:
      'Neo-Gothic Parliament ~268 m river-facade length along OSM NNE–SSW axis (local x, Danube on local -z); symmetrical wings with pointed lancets, buttresses and ~30 spires, central dome and lantern ~96 m.',
    references: [
      {
        title: 'Hungarian Parliament Building',
        url: 'https://en.wikipedia.org/wiki/Hungarian_Parliament_Building',
      },
    ],
    build: buildParliament,
  },
  {
    id: 'buda-castle',
    cityId: CITY_ID,
    position: [-323.47, 602.29],
    yaw: -0.94,
    camYaw: 2.42,
    frontYaw: 2.2,
    scaleNote:
      'Buda Royal Palace complex ~260 m long on a terraced Castle Hill base from ground 0; central Baroque corps de logis with green dome and Baroque mansard wings; Danube facade on local -z.',
    references: [
      {
        title: 'Buda Castle',
        url: 'https://en.wikipedia.org/wiki/Buda_Castle',
      },
    ],
    build: buildBudaCastle,
  },
  {
    id: 'fishermans-bastion',
    cityId: CITY_ID,
    position: [-699.22, -77],
    yaw: -1.2081,
    camYaw: 1.79,
    frontYaw: 1.93,
    scaleNote:
      'Fisherman’s Bastion modelled as its visible river-facing Neo-Romanesque strip ~122 × 24 m (narrow depth for Matthias Church clearance), white arcaded galleries and seven conical-roof towers up to ~43 m.',
    references: [
      {
        title: "Fisherman's Bastion",
        url: 'https://en.wikipedia.org/wiki/Fisherman%27s_Bastion',
      },
    ],
    build: buildFishermansBastion,
  },
  {
    id: 'matthias-church-budapest',
    cityId: CITY_ID,
    position: [-733.04, -54.12],
    yaw: 0.516,
    camYaw: -0.78,
    frontYaw: -1.05,
    scaleNote:
      'Matthias Church Gothic hall on compact 56 × 27 m plinth with steep patterned Zsolnay-colour tile roof, tall ornate main spire ~81 m and shorter north bell tower ~55 m; OSM yaw 0.516.',
    references: [
      {
        title: 'Matthias Church',
        url: 'https://en.wikipedia.org/wiki/Matthias_Church',
      },
    ],
    build: buildMatthiasChurch,
  },
  {
    id: 'szechenyi-chain-bridge',
    cityId: CITY_ID,
    position: [-38.84, 286.69],
    yaw: 0.2835,
    camYaw: 0.55,
    frontYaw: 0.2835,
    scaleNote:
      'Széchenyi Chain Bridge full 380 m span along OSM bridge axis yaw 0.2835 between two classical twin-arch stone portal towers (~40 m), parabolic suspension chains, vertical hangers and approach piers.',
    references: [
      {
        title: 'Széchenyi Chain Bridge',
        url: 'https://en.wikipedia.org/wiki/Sz%C3%A9chenyi_Chain_Bridge',
      },
    ],
    build: buildChainBridge,
  },
  {
    id: 'st-stephens-basilica-budapest',
    cityId: CITY_ID,
    position: [750.26, 79.22],
    yaw: 0.1685,
    camYaw: -1.18,
    frontYaw: -1.4,
    scaleNote:
      'St Stephen’s Basilica neoclassical church ~95 m long with columned portico, twin bell towers ~79 m and large drum dome with lantern/cross ~96 m; facade faces local -x (Szent István tér).',
    references: [
      {
        title: "St. Stephen's Basilica",
        url: 'https://en.wikipedia.org/wiki/St._Stephen%27s_Basilica',
      },
    ],
    build: buildStStephensBasilica,
  },
];
