/**
 * Curated Sanssouci Palace specification for the potsdam-sanssouci pack.
 * Metre-unit, Y-up, ground datum y = 0. Placement [-14.6, -120.2], yaw 0.0682 from
 * content/expansion-placements.json (aligned with local OSM Schloss Sanssouci footprint).
 *
 * Local orientation (matches OSM in model-local space):
 * - Long axis along local X (~134 m overall including side pavilions, ~114 m main corps de logis).
 * - Landward Ehrenhof side is local -z (north); sunny long garden facade is local +z (south),
 *   with the semicircular colonnaded rotunda, curved colonnade arms and broad low garden terrace/stairs.
 */
import { C } from './common.mjs';

const WALL_YELLOW = C.ochreLight; // #d6b27c warm yellow plaster
const WALL_OCHRE = C.ochre; // #9b7146 deeper ochre plinth / relief accents
const TRIM_CREAM = C.cream; // #dcd9cc pale limestone trim
const TRIM_PALE = C.ochrePale; // #eed6a4 warm pale yellow ornament
const ROOF_GREY = C.greyLight; // #9c9a96 shallow grey roof
const PATINA = C.patina; // #438978 green-grey copper patina dome
const PATINA_DARK = C.patinaDark; // #2d5c50 dome seams / cupola shadow
const GLASS = C.glassDark;
const TERRACE_STONE = C.sandstoneLight; // #d0c2a5

/** Box tangent to an arc measured from local +z: point (cx + r sin a, cz + r cos a). */
function arcBox(b, cx, cz, rMid, a, chordLen, y0, h, radialDepth, col) {
  b.translate(cx + rMid * Math.sin(a), y0, cz + rMid * Math.cos(a), () =>
    b.rotateY(a, () => b.box(chordLen, h, radialDepth, col)),
  );
}

/** Rococo urn vase on a square pedestal (base at local y = 0). */
function urn(b, scale = 1, col = TRIM_CREAM) {
  b.box(0.95 * scale, 0.45 * scale, 0.95 * scale, col);
  b.translate(0, 0.45 * scale, 0, () => {
    b.lathe(
      [
        [0.2 * scale, 0],
        [0.28 * scale, 0.15 * scale],
        [0.48 * scale, 0.55 * scale],
        [0.42 * scale, 0.85 * scale],
        [0.24 * scale, 1.05 * scale],
        [0.34 * scale, 1.2 * scale],
        [0.06 * scale, 1.42 * scale],
      ],
      8,
      col,
      { capBottom: true, capTop: true },
    );
  });
}

/** Tall Rococo arched French window on wall plane z = 0 (outward +z), sill at local y = 0. */
function rococoWindow(b, w, h, { glass = GLASS, trim = TRIM_CREAM } = {}) {
  const archRise = w * 0.5;
  const springY = h - archRise - 0.25;
  // Glass sits inside the arch opening depth, proud of structural wall plane z = 0.
  b.translate(0, -0.05, 0.15, () => b.box(w + 0.08, h + 0.1, 0.1, glass));
  b.translate(0, 0, 0.25, () =>
    b.archWall(w + 1.05, h + 0.45, 0.4, w, springY, archRise, trim, {
      shape: 'round',
      segments: 8,
      trimColor: TRIM_PALE,
    }),
  );
  // Glazing mullions and transom bars.
  b.translate(0, 0.12, 0.235, () => {
    b.box(0.13, springY + 0.25, 0.1, trim);
    b.box(w - 0.04, 0.12, 0.1, trim);
    b.translate(0, springY * 0.55, 0, () => b.box(w - 0.04, 0.11, 0.1, trim));
    b.translate(0, springY * 0.28, 0, () => b.box(w - 0.04, 0.1, 0.1, trim));
  });
  // Sill, warm ochre relief apron and garland ornament.
  b.translate(0, -0.28, 0.3, () => b.box(w + 1.3, 0.3, 0.62, trim));
  b.translate(0, -0.85, 0.24, () => b.box(w + 0.8, 0.56, 0.3, WALL_OCHRE));
  b.translate(0, springY + archRise + 0.1, 0.48, () => b.box(0.42, 0.55, 0.18, TRIM_PALE));
  b.translate(0, h + 0.5, 0.28, () => b.box(w * 0.85, 0.28, 0.2, TRIM_PALE));
}

/** Facade pilaster strip with capital and base on local wall plane z = 0 (outward +z). */
function rocPilaster(b, width, y0, height, col = TRIM_CREAM) {
  b.translate(0, y0, 0.16, () => {
    b.box(width, height, 0.32, col);
    b.translate(0, 0, 0.05, () => b.box(width + 0.28, 0.5, 0.42, TRIM_PALE));
    b.translate(0, height - 0.55, 0.06, () => b.box(width + 0.32, 0.55, 0.46, TRIM_PALE));
  });
}

/** Facade run along local X (bays spaced across length) at zPlane facing dir (+1 = +z, -1 = -z). */
function rococoFacade(b, L, zPlane, dir, bays, { skipCenter = 0 } = {}) {
  b.translate(0, 0, zPlane, () =>
    b.rotateY(dir > 0 ? 0 : Math.PI, () => {
      const step = L / bays;
      for (let i = 0; i < bays; i++) {
        const bx = -L / 2 + (i + 0.5) * step;
        if (skipCenter > 0 && Math.abs(bx) < skipCenter) continue;
        b.translate(bx, 2.25, 0, () => rococoWindow(b, 2.15, 5.75));
        for (const s of [-1, 1]) {
          b.translate(bx + s * (step * 0.44), 0, 0, () => rocPilaster(b, 0.58, 1.45, 7.85));
        }
      }
      // Continuous ground rustication plinth band and upper cornice frieze.
      b.translate(0, 0.8, 0.12, () => b.box(L, 0.85, 0.28, WALL_OCHRE));
      b.translate(0, 1.65, 0.1, () => b.box(L, 0.24, 0.24, TRIM_CREAM));
      b.translate(0, 9.35, 0.22, () => b.box(L + 0.4, 0.42, 0.5, TRIM_CREAM));
      b.translate(0, 9.8, 0.32, () => b.box(L + 0.7, 0.5, 0.7, TRIM_PALE));
    }),
  );
}

/** Straight balustrade segment along local X of length L, base at local y = 0. */
function balustradeX(b, L, { height = 1.15, color = TRIM_CREAM, step = 0.62 } = {}) {
  b.box(L, 0.24, 0.52, color);
  b.translate(0, height - 0.24, 0, () => b.box(L, 0.24, 0.58, color));
  const n = Math.max(1, Math.floor(L / step));
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + 0.25 + ((L - 0.5) * i) / n;
    b.translate(x, 0.24, 0, () => b.box(0.2, height - 0.48, 0.2, color));
  }
}

/** End pavilion block (width 16 m along x, outer edges at ±67 m -> 134 m span) with shallow grey roof. */
function sidePavilion(b, x) {
  b.translate(x, 0, 9.5, () => {
    const w = 16.0,
      d = 21.0,
      wallTop = 10.4;
    b.box(w + 1.0, 0.8, d + 1.0, WALL_OCHRE);
    b.translate(0, 0.8, 0, () => b.box(w, wallTop - 0.8, d, WALL_YELLOW));
    for (const dir of [1, -1]) {
      rococoFacade(b, w - 0.8, dir * (d / 2), dir, 3);
    }
    for (const sx of [-1, 1]) {
      b.translate(sx * (w / 2), 0, 0, () =>
        b.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
          for (const wz of [-6.0, 0, 6.0]) {
            b.translate(wz, 2.25, 0, () => rococoWindow(b, 2.05, 5.6));
          }
          for (const wz of [-9.0, -3.0, 3.0, 9.0]) {
            b.translate(wz, 0, 0, () => rocPilaster(b, 0.62, 1.45, 7.85));
          }
          b.translate(0, 0.8, 0.12, () => b.box(d, 0.85, 0.28, WALL_OCHRE));
          b.translate(0, 9.35, 0.22, () => b.box(d + 0.3, 0.42, 0.5, TRIM_CREAM));
          b.translate(0, 9.8, 0.32, () => b.box(d + 0.5, 0.5, 0.7, TRIM_PALE));
        }),
      );
    }
    // Shallow grey hip roof (~2.5 m) and surrounding roof balustrade + corner urns (no roof clutter).
    b.translate(0, wallTop, 0, () => {
      b.box(w + 1.0, 0.35, d + 1.0, TRIM_CREAM);
      b.translate(0, 0.35, d / 2 + 0.1, () => balustradeX(b, w + 0.4, { height: 1.05 }));
      b.translate(0, 0.35, -d / 2 - 0.1, () => balustradeX(b, w + 0.4, { height: 1.05 }));
      for (const sx of [-1, 1]) {
        b.translate(sx * (w / 2 + 0.1), 0.35, 0, () => b.box(0.48, 1.05, d + 0.4, TRIM_CREAM));
        for (const sz of [-1, 1])
          b.translate(sx * (w / 2 - 0.1), 1.45, sz * (d / 2 - 0.1), () => urn(b, 0.95));
      }
      b.translate(0, 0.35, 0, () => b.hipRoof(w + 0.6, 2.5, d + 0.6, ROOF_GREY));
    });
  });
}

/** Central semicircular colonnaded rotunda and broad patina dome reaching ~18.5 m total height. */
function centralRotunda(b) {
  const cz = 14.5; // forward rotunda centre so the whole semicircular colonnade stands proud of z = 19.5 facade
  const colR = 12.7;
  const a0 = -1.13,
    a1 = 1.13;
  const nSeg = 28;
  for (let i = 0; i < nSeg; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / nSeg;
    const chord = 2 * colR * Math.sin((a1 - a0) / (2 * nSeg)) * 1.14;
    arcBox(b, 0, cz, colR, a, chord, 0, 1.45, 3.4, TERRACE_STONE);
  }

  // Semicircular central hall drum projecting from the main facade, rising through the shallow roof.
  b.translate(0, 0.8, cz, () => {
    b.cylinder(9.3, 12.8, 32, WALL_YELLOW);
    for (let i = 0; i < 9; i++) {
      const a = -0.92 + (i * 1.84) / 8;
      b.rotateY(a, () => b.translate(0, 1.6, 9.24, () => rococoWindow(b, 2.0, 5.8)));
    }
    b.translate(0, 11.2, 0, () => b.cylinder(9.65, 0.5, 32, TRIM_CREAM));
    b.translate(0, 12.2, 0, () => b.cylinder(9.85, 0.6, 32, TRIM_CREAM));
  });

  // Semicircular ring of paired Corinthian columns wrapping the hall drum.
  const nCols = 23;
  for (let i = 0; i < nCols; i++) {
    const a = a0 + ((a1 - a0) * i) / (nCols - 1);
    b.translate(colR * Math.sin(a), 1.45, cz + colR * Math.cos(a), () =>
      b.column(0.42, 7.6, TRIM_CREAM, { baseColor: TRIM_PALE, segments: 10 }),
    );
  }

  // Curved entablature ring and open curved balustrade above the columns (capitals end at y = 9.05).
  for (let i = 0; i < nSeg; i++) {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / nSeg;
    const chord = 2 * colR * Math.sin((a1 - a0) / (2 * nSeg)) * 1.16;
    arcBox(b, 0, cz, colR, a, chord, 9.05, 0.85, 2.5, TRIM_CREAM);
    arcBox(b, 0, cz, colR, a, chord, 9.9, 0.32, 2.8, TRIM_PALE);
    arcBox(b, 0, cz, colR + 0.95, a, chord * 0.96, 10.22, 0.22, 0.35, TRIM_CREAM);
    arcBox(b, 0, cz, colR + 0.95, a, chord * 0.96, 11.02, 0.2, 0.35, TRIM_CREAM);
  }
  for (let i = 0; i <= 56; i++) {
    const a = a0 + ((a1 - a0) * i) / 56;
    arcBox(b, 0, cz, colR + 0.95, a, 0.2, 10.44, 0.58, 0.2, TRIM_CREAM);
  }

  // Broad shallow patina dome on the drum + small gilt finial reaching ~18.5 m (NOT a tall blue sphere).
  b.translate(0, 13.6, cz, () => {
    b.cylinder(9.95, 0.5, 32, TRIM_CREAM); // cornice at y = 14.1
    b.translate(0, 0.5, 0, () => {
      b.dome(9.7, 2.75, 32, PATINA); // dome top at 14.1 + 2.75 = 16.85 m
      for (let r = 0; r < 16; r++) {
        const ang = (r / 16) * Math.PI * 2;
        const prof = [];
        for (let k = 0; k <= 5; k++) {
          const t = (k / 5) * (Math.PI / 2);
          prof.push([9.76 * Math.cos(t), 2.78 * Math.sin(t)]);
        }
        for (let k = 0; k < prof.length - 1; k++) {
          b.beam(
            [prof[k][0] * Math.cos(ang), prof[k][1], prof[k][0] * Math.sin(ang)],
            [prof[k + 1][0] * Math.cos(ang), prof[k + 1][1], prof[k + 1][0] * Math.sin(ang)],
            0.15,
            PATINA_DARK,
          );
        }
      }
      b.translate(0, 2.68, 0, () => {
        b.cylinder(0.72, 0.4, 12, C.goldDark);
        b.translate(0, 0.4, 0, () => {
          b.cylinder(0.52, 0.5, 10, C.gold, { rTop: 0.16 });
          b.translate(0, 0.5, 0, () => b.cylinder(0.11, 0.8, 8, C.goldDark, { rTop: 0.03 }));
        });
      });
    });
  });
}

function bezier(p0, p1, p2, t) {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

/** Curved double-row colonnade arm on the terrace linking the rotunda to the side pavilions. */
function curvedColonnadeArm(b, side) {
  const p0 = [side * 13.6, 21.2];
  const p1 = [side * 32.5, 29.5];
  const p2 = [side * 50.8, 21.0];
  const bays = 18;
  const pts = [];
  for (let i = 0; i <= bays; i++) pts.push(bezier(p0, p1, p2, i / bays));

  for (let i = 0; i < bays; i++) {
    const [xa, za] = pts[i];
    const [xb, zb] = pts[i + 1];
    const mx = (xa + xb) * 0.5,
      mz = (za + zb) * 0.5;
    const dx = xb - xa,
      dz = zb - za;
    const chord = Math.hypot(dx, dz);
    const rot = Math.atan2(-dz, dx);
    b.translate(mx, 0, mz, () =>
      b.rotateY(rot, () => {
        // Stylobate plinth grounded at y = 0 rising just above the terrace deck.
        b.box(chord + 0.35, 1.45, 4.4, TERRACE_STONE);
        // Entablature at exact column capital top y = 9.05 m.
        b.translate(0, 9.05, 0, () => {
          b.box(chord + 0.38, 0.85, 4.6, TRIM_CREAM);
          b.translate(0, 0.85, 0, () => {
            b.box(chord + 0.42, 0.32, 4.9, TRIM_PALE);
            b.translate(0, 0.32, 0, () => {
              b.box(chord + 0.3, 0.28, 4.5, ROOF_GREY);
              for (const sz of [-1, 1]) {
                b.translate(0, 0.28, sz * 2.05, () => b.box(chord + 0.3, 0.38, 0.26, TRIM_CREAM));
              }
            });
          });
        });
      }),
    );
  }

  // Paired columns at each bay boundary, standing on the stylobate at y = 1.45 m.
  for (let i = 0; i <= bays; i++) {
    const t = i / bays;
    const [px, pz] = pts[i];
    const tPrev = bezier(p0, p1, p2, Math.max(0, t - 0.01));
    const tNext = bezier(p0, p1, p2, Math.min(1, t + 0.01));
    const dx = tNext[0] - tPrev[0],
      dz = tNext[1] - tPrev[1];
    const len = Math.hypot(dx, dz) || 1;
    const ox = (-dz / len) * 1.35 * side,
      oz = (dx / len) * 1.35 * side;
    for (const s of [-1, 1]) {
      b.translate(px + ox * s, 1.45, pz + oz * s, () =>
        b.column(0.35, 7.6, TRIM_CREAM, { baseColor: TRIM_PALE, segments: 10 }),
      );
    }
  }
}

/** Broad low garden terrace and wide shallow staircase on local +z (garden front). */
function gardenTerrace(b) {
  const w = 118;
  b.translate(0, 0, 26.2, () => {
    b.box(w, 0.85, 12.4, TERRACE_STONE);
    b.translate(0, 0.85, 0, () => b.box(w - 2, 0.06, 11.2, C.ochrePale));
  });
  for (const sx of [-1, 1]) {
    b.translate(sx * 40.5, 0.85, 32.05, () => {
      balustradeX(b, 36.0, { height: 1.12, step: 0.68 });
      for (const px of [-17.6, 0, 17.6]) {
        b.translate(px, 0, 0, () => {
          b.box(1.05, 1.35, 0.95, TRIM_CREAM);
          b.translate(0, 1.35, 0, () => urn(b, 1.15));
        });
      }
    });
    b.translate(sx * 58.6, 0.85, 26.2, () =>
      b.rotateY(Math.PI / 2, () => balustradeX(b, 11.4, { height: 1.12 })),
    );
  }

  // Broad central staircase (width ~42 m) descending from terrace y=0.85 to ground y=0 in 6 shallow steps.
  const steps = 6;
  for (let s = 0; s < steps; s++) {
    const h = 0.85 * (1 - s / steps);
    b.translate(0, 0, 32.4 + s * 0.58 + 0.29, () => b.box(42 - s * 0.35, h, 0.6, TERRACE_STONE));
  }
  for (const sx of [-1, 1]) {
    b.translate(sx * 21.8, 0, 32.4, () => {
      for (let s = 0; s < 3; s++) {
        b.translate(0, 0, s * 1.18 + 0.59, () => b.box(1.3, 1.75 - s * 0.48, 1.2, TRIM_CREAM));
      }
      b.translate(0, 1.75, 0.59, () => urn(b, 1.55));
      b.translate(0, 0.78, 2.95, () => {
        b.box(1.5, 0.75, 1.5, TRIM_CREAM);
        b.translate(0, 0.75, 0, () => urn(b, 1.45));
      });
    });
  }
}

export default [
  {
    id: 'sanssouci-palace',
    cityId: 'potsdam-sanssouci',
    position: [-14.6, -120.2],
    yaw: 0.0682,
    camYaw: 0.3482,
    frontYaw: 0.3482,
    scaleNote:
      'Sanssouci Palace real single-storey Rococo proportions at metre scale: ~114 m long main corps de logis (depth ~20 m, walls 9.5 m above a 0.8 m plinth, shallow grey hip roof ~2.5 m) extended by twin double-row curved colonnade arms and side pavilions to ~134 m overall width; semicircular colonnaded rotunda on the garden front crowned by a broad shallow green patina dome reaching ~18.5 m total height; tall arched French windows and coupled pilasters in warm yellow plaster with pale stone trim; broad low 118 m garden terrace and wide shallow staircase on the south (local +z) garden front. Camera faces the long garden facade.',
    references: [
      {
        title: 'Sanssouci — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Sanssouci',
      },
    ],
    build(b) {
      // Landward (-z) Ehrenhof forecourt apron and low entrance steps (grounded y = 0).
      b.translate(0, 0, -7.2, () => {
        b.box(114, 0.55, 10.6, C.sandstoneLight);
        for (let s = 0; s < 3; s++) {
          b.translate(0, 0, -5.3 - s * 0.9, () => b.box(72 - s * 1.5, 0.42 - s * 0.14, 0.95, TERRACE_STONE));
        }
      });

      // Main long single-storey corps de logis: 114 m x 20 m spanning z = -0.5..19.5, walls y=0.8..10.3.
      const mainL = 114,
        mainD = 20,
        wallTop = 10.3;
      b.translate(0, 0, 9.5, () => {
        b.box(mainL + 1.2, 0.8, mainD + 1.2, WALL_OCHRE);
        b.translate(0, 0.8, 0, () => b.box(mainL, wallTop - 0.8, mainD, WALL_YELLOW));
      });

      // Shallow grey hip roof (~2.5 m) and eaves balustrade along main block.
      b.translate(0, wallTop, 9.5, () => {
        b.box(mainL + 1.4, 0.35, mainD + 1.4, TRIM_CREAM);
        b.translate(0, 0.35, 0, () => b.hipRoof(mainL + 0.8, 2.5, mainD + 0.6, ROOF_GREY));
        for (const sz of [-1, 1]) {
          b.translate(0, 0.35, sz * (mainD / 2 + 0.25), () => {
            balustradeX(b, mainL, { height: 1.05, step: 0.78 });
            for (let k = -9; k <= 9; k++) {
              if (Math.abs(k) <= 2) continue;
              b.translate(k * 5.6, 1.05, 0, () => {
                if (k % 2 === 0) urn(b, 0.85);
                else b.figure(1.45, TRIM_CREAM);
              });
            }
          });
        }
      });

      // Long arched-window facades with pilasters on garden (+z) and court (-z) sides (clear of pavilions at ±51).
      rococoFacade(b, 101, 19.5, 1, 22, { skipCenter: 9.0 });
      rococoFacade(b, 101, -0.5, -1, 22, { skipCenter: 9.8 });

      // Side pavilions (outer ends at x = ±67 -> ~134 m total width).
      sidePavilion(b, 59.0);
      sidePavilion(b, -59.0);

      // Curved double-row colonnade arms on the garden front + central semicircular colonnaded rotunda.
      curvedColonnadeArm(b, 1);
      curvedColonnadeArm(b, -1);
      centralRotunda(b);

      // Broad low terrace and staircase on the garden front (+z).
      gardenTerrace(b);
    },
  },
];
