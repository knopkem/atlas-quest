/** Curated architectural model specifications for dresden-altstadt. Authored in metres, Y-up. */
import { C } from './common.mjs';

const DEG = Math.PI / 180;

/**
 * Arched window unit in a local wall frame: wall outer surface at z=0, outward normal +z, sill base y=0.
 * Uses a real archWall surround with its own curved opening; dark glass sits 2 cm behind the arch back plane
 * so it never z-fights with spandrels yet reads through the real arch opening.
 */
function archedWindow(b, opts) {
  const {
    w = 4.0,
    h = 10.5,
    openingW = 2.7,
    springY = 7.2,
    archRise = openingW * 0.5,
    frame = C.sandstoneLight,
    trim = C.sandstone,
    glass = C.glassDark,
    mullions = true,
    sill = true,
    segments = 10,
  } = opts;
  b.translate(0, 0, 0.45, () =>
    b.archWall(w, h, 0.9, openingW, springY, archRise, frame, {
      trimColor: trim,
      segments,
    }),
  );
  // Glass spans z∈[-0.02, 0.28]: embedded 2 cm into the wall and 12 cm behind archWall piers (z∈[0, 0.9]).
  b.translate(0, 0.02, 0.13, () => b.box(openingW - 0.02, springY + archRise - 0.06, 0.3, glass));
  if (mullions) {
    const mh = springY + archRise * 0.45;
    b.translate(0, 0.02, 0.31, () => b.box(0.13, mh, 0.08, C.sandstoneLight));
    for (const my of [springY * 0.36, springY * 0.76]) {
      b.translate(0, my, 0.31, () => b.box(openingW - 0.05, 0.13, 0.08, C.sandstoneLight));
    }
  }
  if (sill) b.translate(0, -0.34, 0.48, () => b.box(w + 0.25, 0.34, 1.05, C.sandstoneLight));
}

/** Clock disc on a wall whose outward normal is local +z (centre at local x=0, y, z). */
function clockDisc(b, y, z, radius, frame = C.gold, face = C.cream) {
  b.translate(0, y, z, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(radius * 1.18, 0.35, 24, frame, { capTop: true });
      b.translate(0, 0.3, 0, () => b.cylinder(radius, 0.25, 24, face, { capTop: true }));
    });
    b.translate(0, 0, 0.58, () => b.box(radius * 0.11, radius * 0.74, 0.1, C.dark));
    b.translate(0, -radius * 0.05, 0.59, () => b.box(radius * 0.5, radius * 0.11, 0.1, C.dark));
  });
}

/** Balustrade run along local x of given length, base at local y=0 (bottom rail, balusters, top rail). */
function balustradeRun(b, length, col = C.sandstoneLight, spacing = 1.25) {
  b.box(length, 0.28, 0.56, col);
  const n = Math.max(2, Math.floor(length / spacing));
  for (let i = 0; i <= n; i++) {
    const x = -length / 2 + (length * i) / n;
    b.translate(x, 0.28, 0, () => b.box(0.25, 1.05, 0.25, col));
  }
  b.translate(0, 1.33, 0, () => b.box(length, 0.32, 0.66, col));
}

/** Balustrade ring around four sides of a w×d rectangle, base at y; rails touch but never overlap. */
function balustradeRect(b, w, d, y, col = C.sandstoneLight, spacing = 1.25) {
  const t = 0.56;
  b.translate(0, y, 0, () => {
    for (const s of [-1, 1]) {
      b.translate(0, 0, (s * (d - t)) / 2, () => balustradeRun(b, w, col, spacing));
    }
    for (const s of [-1, 1]) {
      b.translate((s * (w - t)) / 2, 0, 0, () =>
        b.rotateY(Math.PI / 2, () => balustradeRun(b, d - 2 * t, col, spacing)),
      );
    }
  });
}

// --- Frauenkirche Dresden helpers ---

/** Smooth Catmull-Rom bell profile [r, y] from r≈24 m at y=34 m to neck r≈9.2 m at y=63 m (C1 continuous). */
const BELL_KNOTS = [
  [24.0, 34.0],
  [23.85, 37.5],
  [22.85, 42.0],
  [20.95, 46.8],
  [18.35, 51.3],
  [14.95, 55.5],
  [11.55, 59.0],
  [9.7, 61.4],
  [9.2, 63.0],
];
const BELL_PROFILE = (() => {
  const pts = [];
  const n = BELL_KNOTS.length;
  for (let seg = 0; seg < n - 1; seg++) {
    const p0 = BELL_KNOTS[Math.max(0, seg - 1)];
    const p1 = BELL_KNOTS[seg];
    const p2 = BELL_KNOTS[seg + 1];
    const p3 = BELL_KNOTS[Math.min(n - 1, seg + 2)];
    const steps = seg === n - 2 ? 6 : 6;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const interp = (k) =>
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      pts.push([interp(0), interp(1)]);
    }
  }
  pts.push(BELL_KNOTS[n - 1]);
  return pts;
})();

/** Interpolates exact radius on BELL_PROFILE at height y (used for ribs and rings). */
function bellRadius(y) {
  if (y <= BELL_PROFILE[0][1]) return BELL_PROFILE[0][0];
  for (let i = 0; i < BELL_PROFILE.length - 1; i++) {
    const [r0, y0] = BELL_PROFILE[i];
    const [r1, y1] = BELL_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const t = y1 > y0 ? (y - y0) / (y1 - y0) : 0;
      return r0 + (r1 - r0) * t;
    }
  }
  return BELL_PROFILE[BELL_PROFILE.length - 1][0];
}

// --- Zwinger Dresden helpers ---

/**
 * Two-tier arcaded gallery run in a local frame: length along local x, depth GD along local z,
 * local +z facade faces the inner courtyard, local -z faces outside. Base floor slab sits on ground slab y=0.35.
 * Every bay uses real archWall openings on both tiers and both facades (no fake strips).
 */
function zwingerGalleryRun(b, length, bays, GD = 13) {
  const sand = C.sandstone;
  const sandLight = C.sandstoneLight;
  const sandDark = C.sandstoneDark;
  const wallT = 1.5;
  const bayW = length / bays;

  // Continuous gallery floor / stylobate from y=0.35 to y=0.8 (no overlap with archWalls above it).
  b.translate(0, 0.35, 0, () => b.box(length, 0.45, GD, sandDark));

  // Ground arcade tier: base y=0.8, archWall height 8.0 -> top y=8.8.
  const groundH = 8.0;
  const groundOpen = bayW - 1.5;
  const groundSpring = 4.6;
  // Upper arcade tier: base y=10.2, archWall height 7.4 -> top y=17.6.
  const upperBase = 10.2;
  const upperH = 7.4;
  const upperOpen = bayW - 1.45;
  const upperSpring = 4.5;

  for (let i = 0; i < bays; i++) {
    const x = -length / 2 + (i + 0.5) * bayW;
    b.translate(x, 0, 0, () => {
      // Inner (courtyard-facing) arcades at local +z, outer arcades at local -z.
      b.translate(0, 0.8, GD / 2 - wallT / 2, () =>
        b.archWall(bayW, groundH, wallT, groundOpen, groundSpring, groundOpen * 0.5, sand, {
          trimColor: sandLight,
          segments: 8,
        }),
      );
      b.rotateY(Math.PI, () =>
        b.translate(0, 0.8, GD / 2 - wallT / 2, () =>
          b.archWall(bayW, groundH, wallT, groundOpen, groundSpring, groundOpen * 0.5, sand, {
            segments: 6,
          }),
        ),
      );
      b.translate(0, upperBase, GD / 2 - wallT / 2, () =>
        b.archWall(bayW, upperH, wallT, upperOpen, upperSpring, upperOpen * 0.5, sand, {
          trimColor: sandLight,
          segments: 8,
        }),
      );
      b.rotateY(Math.PI, () =>
        b.translate(0, upperBase, GD / 2 - wallT / 2, () =>
          b.archWall(bayW, upperH, wallT, upperOpen, upperSpring, upperOpen * 0.5, sand, {
            segments: 6,
          }),
        ),
      );
    });
  }

  // Pier pilasters on interior pier centres only (run ends meet corner pavilions cleanly).
  for (let i = 1; i < bays; i++) {
    const x = -length / 2 + i * bayW;
    b.translate(x, 0.8, 0, () => {
      b.translate(0, 0, GD / 2 + 0.18, () => b.box(1.15, groundH, 0.36, sandLight));
      b.translate(0, 0, -GD / 2 - 0.18, () => b.box(1.15, groundH, 0.36, sandLight));
    });
    b.translate(x, upperBase, 0, () => {
      b.translate(0, 0, GD / 2 + 0.18, () => b.box(1.15, upperH, 0.36, sandLight));
      b.translate(0, 0, -GD / 2 - 0.18, () => b.box(1.15, upperH, 0.36, sandLight));
    });
  }

  // Mid-level floor slab and projecting string-course cornice (stacked without overlap: 8.8 -> 10.2).
  b.translate(0, 8.8, 0, () => b.box(length, 0.7, GD, sand));
  b.translate(0, 9.5, 0, () => b.box(length + 0.2, 0.7, GD + 1.3, sandLight));

  // Upper entablature (17.6 -> 19.4) and recessed roof terrace deck inside balustrades.
  b.translate(0, 17.6, 0, () => b.box(length, 1.0, GD + 0.1, sand));
  b.translate(0, 18.6, 0, () => b.box(length + 0.2, 0.8, GD + 1.3, sandLight));
  b.translate(0, 19.4, 0, () => b.box(length - 0.4, 0.4, GD - 1.8, sandDark));

  // Inner and outer roof balustrades (base y=19.4, top rail at 20.73..21.05) plus Baroque statues on piers.
  for (const s of [-1, 1]) {
    b.translate(0, 19.4, s * (GD / 2 - 0.35), () => balustradeRun(b, length, sandLight, 1.3));
    const statueEvery = 4;
    for (let i = statueEvery; i < bays; i += statueEvery) {
      const x = -length / 2 + i * bayW;
      b.translate(x, 21.05, s * (GD / 2 - 0.35), () => {
        b.box(0.95, 0.45, 0.8, sandLight);
        b.translate(0, 0.45, 0, () => b.figure(1.55, sandLight));
      });
    }
  }
}

/** Baroque Zwinger corner pavilion with two tiers of arched windows, parapet and steep dark mansard roof. */
function zwingerCornerPavilion(b) {
  const sand = C.sandstone;
  const sandLight = C.sandstoneLight;
  const sandDark = C.sandstoneDark;

  b.translate(0, 0.35, 0, () => {
    b.box(21, 0.6, 21, sandDark);
    // Core inset slightly so proud window surrounds and pilasters sit cleanly on its faces.
    b.translate(0, 0.6, 0, () => b.box(20.6, 19.0, 20.6, sand));
  });

  // Three arched window bays per face over two tiers, separated by pilasters (placed on wall exterior z>=0).
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.rotateY(rot, () => {
      const faceZ = 10.3; // half of 20.6 core width, above y=0.95 plinth top
      for (const u of [-5.5, 0, 5.5]) {
        b.translate(u, 2.1, faceZ, () =>
          archedWindow(b, {
            w: 3.9,
            h: 7.0,
            openingW: 2.5,
            springY: 5.0,
            archRise: 1.25,
            sill: false,
            segments: 8,
          }),
        );
        b.translate(u, 11.1, faceZ, () =>
          archedWindow(b, {
            w: 3.9,
            h: 7.6,
            openingW: 2.5,
            springY: 5.2,
            archRise: 1.25,
            segments: 8,
          }),
        );
      }
      for (const px of [-8.2, -2.75, 2.75, 8.2]) {
        b.translate(px, 0.95, faceZ + 0.18, () => b.box(1.1, 19.0, 0.36, sandLight));
      }
    });
  }

  // Mid string-course and main entablature (stacked at y=9.9 and 19.95).
  b.translate(0, 9.9, 0, () => b.box(21.6, 0.85, 21.6, sandLight));
  b.translate(0, 19.95, 0, () => b.box(22.2, 1.25, 22.2, sandLight));

  // Parapet balustrade around eaves and steep dark mansard roof rising from y=21.2 to ~26.8 m.
  b.translate(0, 21.2, 0, () => {
    balustradeRect(b, 21.8, 21.8, 0, sandLight, 1.35);
    b.mansardRoof(19.4, 5.6, 19.4, C.slateDark);
    // Dormers on each steep mansard face.
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        for (const dx of [-4.2, 4.2]) {
          b.translate(dx, 0.6, 8.35, () => {
            b.box(1.7, 2.4, 1.6, sandLight);
            b.translate(0, 2.4, 0, () => b.prismGable(1.7, 1.0, 1.7, C.slateDark, { axis: 'x' }));
            b.translate(0, 0.4, 0.7, () => b.box(1.05, 1.5, 0.25, C.glassDark));
          });
        }
      });
    }
    // Small rooftop cupola finial on the mansard platform.
    b.translate(0, 5.55, 0, () => {
      b.cylinder(1.55, 1.7, 8, sandLight);
      b.translate(0, 1.7, 0, () => b.cylinder(1.85, 1.7, 8, C.slateDark, { rTop: 0.15 }));
      b.translate(0, 3.4, 0, () => b.cylinder(0.3, 0.9, 8, C.gold));
    });
  });
}

export default [
  {
    id: 'frauenkirche-dresden',
    cityId: 'dresden-altstadt',
    position: [270.6, 63.27],
    yaw: -0.2832,
    camYaw: 0.1368,
    frontYaw: -0.2832,
    scaleNote:
      'Baroque sandstone Frauenkirche Dresden at real scale: stepped octagonal body with four convex pilastered facades on a ~60.8×60.8 m (~62×62 m) footprint, tall dark arched windows over two main tiers plus the tambour ring, four ornate corner Baroque spire turrets to ~56.8 m, and the broad stone-bell sandstone dome (r≈24 m at y=34 m curving to r≈9.2 m neck at y=63 m) with 12 stone ribs, colonnaded lantern, dark cupola cap and gilded cross reaching 91 m (real height 91 m).',
    references: [
      {
        title: 'Frauenkirche Dresden — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Frauenkirche_Dresden',
      },
    ],
    build(b) {
      const sand = C.sandstone;
      const sandLight = C.sandstoneLight;
      const sandDark = C.sandstoneDark;

      // Stepped octagonal ground plinth (base sits exactly on ground y=0).
      for (const [r, y0, h, col] of [
        [32.2, 0, 0.5, sandDark],
        [31.3, 0.5, 0.6, sand],
        [30.2, 1.1, 1.3, sandLight],
      ]) {
        b.translate(0, y0, 0, () => b.rotateY(Math.PI / 8, () => b.cylinder(r, h, 8, col, { capTop: true })));
      }

      // Octagonal core: flat faces on cardinal and diagonal axes, apothem ≈ 24.39 m.
      const coreR = 26.4;
      const apothem = coreR * Math.cos(Math.PI / 8);
      b.translate(0, 2.4, 0, () =>
        b.rotateY(Math.PI / 8, () => b.cylinder(coreR, 26.2, 8, sand, { capTop: false })),
      );
      for (const [r, y0, h] of [
        [27.2, 11.1, 0.85],
        [26.9, 27.7, 0.8],
        [28.2, 28.5, 0.9],
      ]) {
        b.translate(0, y0, 0, () =>
          b.rotateY(Math.PI / 8, () => b.cylinder(r, h, 8, sandLight, { capTop: true })),
        );
      }

      // Four convex curved pilastered facades on the cardinal directions.
      const bayR = 28.0;
      const bayArc = 47 * DEG;
      const bayProfile = [
        [22.5, 2.4],
        [bayR, 2.4],
        [bayR, 27.7],
        [22.5, 27.7],
      ];
      const curvedBands = [
        { rIn: 23.5, rOut: 28.65, y0: 11.1, y1: 11.95, arc: 48 },
        { rIn: 23.5, rOut: 29.0, y0: 27.3, y1: 28.15, arc: 48.5 },
        { rIn: 23.5, rOut: 29.35, y0: 28.15, y1: 29.25, arc: 49 },
      ];
      const winOffsets = [-7.2, -2.4, 2.4, 7.2];

      for (const cardRot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(cardRot, () => {
          b.lathe(bayProfile, 24, sand, { arc: bayArc, startAngle: Math.PI / 2 - bayArc / 2 });
          for (const band of curvedBands) {
            const arc = band.arc * DEG;
            b.lathe(
              [
                [band.rIn, band.y0],
                [band.rOut, band.y0],
                [band.rOut, band.y1],
                [band.rIn, band.y1],
              ],
              24,
              sandLight,
              { arc, startAngle: Math.PI / 2 - arc / 2 },
            );
          }

          // Intermediate pilasters and bold edge piers covering the curved shell ends.
          for (const u of [-4.8, 0, 4.8]) {
            const a = Math.asin(u / bayR);
            b.rotateY(a, () =>
              b.translate(0, 2.4, bayR - 0.05, () => {
                b.box(1.12, 8.7, 0.62, sandLight);
                b.translate(0, 9.75, 0, () => b.box(1.12, 15.55, 0.62, sandLight));
              }),
            );
          }
          for (const s of [-1, 1]) {
            b.rotateY(Math.asin((s * 10.15) / bayR), () =>
              b.translate(0, 2.4, 26.2, () => {
                b.box(2.15, 25.3, 4.6, sandLight);
                b.translate(0, 8.7, 2.2, () => b.box(2.4, 0.7, 0.5, sand));
                b.translate(0, 24.4, 2.2, () => b.box(2.5, 0.8, 0.55, sandLight));
              }),
            );
          }

          // Two tiers of tall dark arched windows on the curved facade.
          for (const u of winOffsets) {
            const a = Math.asin(u / bayR);
            b.rotateY(a, () => {
              b.translate(0, 3.4, bayR, () =>
                archedWindow(b, {
                  w: 3.6,
                  h: 7.0,
                  openingW: 2.35,
                  springY: 5.1,
                  archRise: 1.17,
                  sill: false,
                  segments: 8,
                }),
              );
              b.translate(0, 13.7, bayR, () =>
                archedWindow(b, {
                  w: 3.6,
                  h: 11.8,
                  openingW: 2.55,
                  springY: 8.5,
                  archRise: 1.28,
                  segments: 10,
                }),
              );
            });
          }

          // Arched windows on the recessed links between curved bay and corner towers.
          for (const side of [-1, 1]) {
            b.translate(side * 14.3, 0, apothem, () => {
              b.translate(0, 3.6, 0, () =>
                archedWindow(b, {
                  w: 3.1,
                  h: 6.6,
                  openingW: 2.0,
                  springY: 4.8,
                  archRise: 1.0,
                  sill: false,
                  segments: 8,
                }),
              );
              b.translate(0, 13.8, 0, () =>
                archedWindow(b, {
                  w: 3.1,
                  h: 11.4,
                  openingW: 2.1,
                  springY: 8.2,
                  archRise: 1.05,
                  segments: 8,
                }),
              );
            });
          }

          // Baroque clock gable above the cornice, framing the dome base like the reference facade.
          b.translate(0, 29.4, 25.7, () => {
            b.box(12.8, 4.2, 2.8, sand);
            b.translate(0, 4.2, 0, () => b.pediment(12.6, 3.2, 3.2, sand, { trimColor: sandLight }));
            clockDisc(b, 1.6, 1.4, 1.35, C.gold, C.cream);
            for (const sx of [-5.4, 5.4]) {
              b.translate(sx, 4.2, 0, () => b.cylinder(0.55, 2.6, 8, sandLight, { rTop: 0.12 }));
            }
          });
        });
      }

      // Four corner Baroque tower/spire elements at (±22.6, ±22.6).
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 22.6, 0, sz * 22.6, () => {
            const bodyW = 11.2;
            b.box(bodyW, 26.4, bodyW, sand);
            b.translate(0, 1.1, 0, () => b.box(11.7, 1.3, 11.7, sandDark));
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(rot, () => {
                for (const px of [-4.6, 4.6]) {
                  b.translate(px, 2.4, bodyW / 2, () => b.box(0.95, 25.3, 0.45, sandLight));
                }
                b.translate(0, 3.5, bodyW / 2, () =>
                  archedWindow(b, {
                    w: 3.3,
                    h: 6.7,
                    openingW: 2.0,
                    springY: 4.8,
                    archRise: 1.0,
                    sill: false,
                    segments: 8,
                  }),
                );
                b.translate(0, 13.8, bodyW / 2, () =>
                  archedWindow(b, {
                    w: 3.3,
                    h: 11.4,
                    openingW: 2.1,
                    springY: 8.2,
                    archRise: 1.05,
                    segments: 8,
                  }),
                );
              });
            }

            // Corbelled two-step corner cornice (reaches ±30.4 m on X and Z -> ~61 m ≈ 62×62 m footprint).
            b.translate(0, 27.2, 0, () => b.box(12.8, 1.5, 12.8, sand));
            b.translate(0, 28.7, 0, () => b.box(15.6, 1.5, 15.6, sandLight));
            b.translate(0, 30.2, 0, () => b.parapet(15.0, 15.0, 1.25, 0.5, sandLight));

            // Octagonal clock/bell stage, curved lantern shoulder, dark pointed spire and cross to ~56.8 m.
            b.translate(0, 30.2, 0, () => {
              b.cylinder(5.8, 8.2, 8, sand);
              for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                b.rotateY(rot, () => {
                  clockDisc(b, 4.9, 5.25, 1.25, C.gold, C.cream);
                  b.translate(0, 0.9, 5.25, () =>
                    b.archWall(2.6, 2.5, 0.4, 1.4, 1.5, 0.6, sandLight, { segments: 6 }),
                  );
                });
              }
              b.translate(0, 8.2, 0, () => b.cylinder(7.2, 1.0, 8, sandLight));
              b.translate(0, 9.2, 0, () => {
                b.lathe(
                  [
                    [6.0, 0],
                    [5.7, 1.6],
                    [4.9, 3.4],
                    [4.2, 4.8],
                  ],
                  8,
                  sand,
                );
                // Eight small Baroque corner pinnacles standing on the octagonal cornice ring.
                for (let k = 0; k < 8; k++) {
                  const a = (k * Math.PI) / 4 + Math.PI / 8;
                  b.rotateY(a, () =>
                    b.translate(0, 0, 6.25, () => {
                      b.box(0.75, 0.5, 0.75, sandLight);
                      b.translate(0, 0.5, 0, () => b.cylinder(0.38, 2.1, 8, sandLight, { rTop: 0.22 }));
                      b.translate(0, 2.6, 0, () => b.cylinder(0.32, 1.1, 8, sandLight, { rTop: 0.05 }));
                    }),
                  );
                }
              });
              b.translate(0, 14.0, 0, () => {
                b.cylinder(4.2, 10.6, 8, C.slateDark, { rTop: 0.12 });
                b.translate(0, 10.6, 0, () => {
                  b.cylinder(0.48, 0.85, 10, C.gold);
                  b.translate(0, 0.8, 0, () => b.cross(1.9, C.gold));
                });
              });
            });
          });
        }
      }

      // Sealed roof terrace ring around the drum and circular tambour drum (y=29.55 -> 34).
      b.lathe(
        [
          [22.5, 28.8],
          [28.6, 28.8],
          [28.6, 29.55],
          [22.5, 29.55],
        ],
        32,
        sand,
      );
      b.lathe(
        [
          [21.5, 29.55],
          [23.95, 29.55],
          [23.95, 33.35],
          [21.5, 33.35],
        ],
        32,
        sand,
      );
      b.translate(0, 29.55, 0, () => b.cylinder(24.65, 0.7, 32, sandLight));
      b.translate(0, 33.3, 0, () => b.cylinder(24.75, 0.7, 32, sandLight));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        b.rotateY(a, () =>
          b.translate(0, 30.45, 23.9, () =>
            archedWindow(b, {
              w: 2.5,
              h: 2.75,
              openingW: 1.55,
              springY: 1.8,
              archRise: 0.77,
              mullions: false,
              sill: false,
              segments: 6,
            }),
          ),
        );
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        b.rotateY(a, () =>
          b.translate(0, 29.55, 26.3, () => {
            b.box(0.75, 0.35, 0.75, sandLight);
            b.translate(0, 0.35, 0, () => b.cylinder(0.42, 1.25, 8, sandLight, { rTop: 0.22 }));
          }),
        );
      }

      // Broad stone-bell dome: smooth flared lathe from r=24 m at y=34 to narrow neck r=9.2 m at y=63.
      b.lathe(BELL_PROFILE, 48, sand, { capTop: true });

      // Stepped stone collar rings at the bell base and upper neck.
      for (const [y0, y1] of [
        [34.1, 34.85],
        [61.4, 62.0],
      ]) {
        const r0 = bellRadius(y0) + 0.35;
        const r1 = bellRadius(y1) + 0.35;
        b.lathe(
          [
            [r0 - 0.6, y0],
            [r0, y0],
            [r1, y1],
            [r1 - 0.6, y1],
          ],
          48,
          sandLight,
        );
      }

      // 12 converging stone ribs in sandstoneLight following the exact bell curve.
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
        b.rotateY(a, () => {
          const steps = 16;
          for (let s = 0; s < steps; s++) {
            const y0 = 34.6 + (62.7 - 34.6) * (s / steps);
            const y1 = 34.6 + (62.7 - 34.6) * ((s + 1) / steps);
            const r0 = bellRadius(y0) + 0.16;
            const r1 = bellRadius(y1) + 0.16;
            b.beam([0, y0, r0], [0, y1, r1], 0.62, sandLight);
          }
        });
      }

      // Eight Baroque dormer lucarnes on the lower dome slope.
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const yBase = 41.2;
        const rBase = bellRadius(yBase) - 0.7;
        b.rotateY(a, () =>
          b.translate(0, yBase, rBase, () => {
            b.box(2.8, 3.6, 2.2, sand);
            b.translate(0, 3.6, 0, () => b.pediment(2.8, 1.4, 2.3, sand, { trimColor: sandLight }));
            b.translate(0, 0.55, 1.0, () => b.box(1.35, 2.2, 0.3, C.glassDark));
          }),
        );
      }

      // Neck collar and lantern deck (y=62.8 -> 64.15), with annular balustrade ring.
      b.translate(0, 62.8, 0, () => b.cylinder(9.85, 1.3, 32, sandLight));
      b.lathe(
        [
          [6.0, 64.1],
          [9.85, 64.1],
          [9.85, 64.2],
          [6.0, 64.2],
        ],
        32,
        sandLight,
      );
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        b.rotateY(a, () => b.translate(0, 64.2, 9.35, () => b.box(0.26, 1.05, 0.26, sandLight)));
      }
      b.lathe(
        [
          [8.95, 65.25],
          [9.75, 65.25],
          [9.75, 65.62],
          [8.95, 65.62],
        ],
        32,
        sandLight,
      );

      // Colonnaded lantern: 16 columns on y=64.2..74.4 around a recessed dark core, entablature to 76.8.
      b.translate(0, 64.2, 0, () => {
        b.cylinder(5.2, 10.2, 16, C.sandstoneDark);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          b.rotateY(a, () => {
            b.translate(0, 0, 7.55, () => b.column(0.44, 10.2, sandLight));
          });
          b.rotateY(a + Math.PI / 16, () =>
            b.translate(0, 2.1, 5.15, () => b.box(1.45, 5.6, 0.25, C.glassDark)),
          );
        }
      });
      b.translate(0, 74.4, 0, () => {
        b.cylinder(8.45, 1.2, 16, sandLight);
        b.translate(0, 1.2, 0, () => b.cylinder(9.0, 1.2, 32, sandLight));
      });

      // Dark bell-shaped cupola cap (y=76.8 -> 86.2) and gilded orb + cross to 91.0 m.
      b.translate(0, 76.8, 0, () =>
        b.lathe(
          [
            [8.55, 0],
            [8.3, 1.1],
            [7.45, 2.6],
            [6.1, 4.3],
            [4.4, 6.0],
            [2.6, 7.4],
            [1.35, 8.6],
            [1.05, 9.4],
          ],
          32,
          C.slateDark,
          { capTop: true },
        ),
      );
      b.translate(0, 86.2, 0, () => {
        b.cylinder(1.2, 0.65, 12, sandLight);
        b.translate(0, 0.65, 0, () => {
          b.cylinder(0.55, 0.6, 10, C.gold);
          b.translate(0, 0.6, 0, () => b.cylinder(0.9, 1.0, 12, C.gold, { rTop: 0.65 }));
        });
      });
      b.translate(0, 87.9, 0, () => b.cross(3.1, C.gold));
    },
  },
  {
    id: 'zwinger-dresden',
    cityId: 'dresden-altstadt',
    position: [-295.8, -39.4],
    yaw: -0.985,
    camYaw: 1.78,
    frontYaw: 2.1566,
    scaleNote:
      'Baroque Zwinger palace courtyard centred on its inner court (~144×136 m outer footprint; ~109×98 m open court). Two-tier arcaded galleries on four sides use real repeating archWall openings, entablatures and statue-topped balustrades (gallery parapet ~21 m, balustrade statues ~23 m); four corner pavilions (~21 m cornice, steep dark mansard roofs to ~26.8 m and cupolas to ~30.5 m) plus the prominent Kronentor on local +z with a pass-through gate arch, dark bulbous crown with gilded ribs and gold cross finial to ~42.6 m. Open courtyard with four green lawn parterres and three octagonal fountain basins on terracotta gravel.',
    references: [
      {
        title: 'Zwinger (Dresden) — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Zwinger_(Dresden)',
      },
    ],
    build(b) {
      const sand = C.sandstone;
      const sandLight = C.sandstoneLight;
      const sandDark = C.sandstoneDark;
      const gravel = '#c3957a';
      const lawn = '#567f3e';
      const hedge = '#3b602d';
      const water = C.copperBlue;

      // Warm terracotta-gravel courtyard ground slab starting exactly at ground y=0 (top y=0.35).
      // Outer corners reach x≈±72.5 and z∈[-67.0, 69.0]; origin (0,0,0) is the courtyard centre.
      b.translate(0, 0, 1.0, () => b.box(145.0, 0.35, 136.0, gravel));

      // Four perimeter two-tier arcaded gallery runs, fitted strictly between the corner pavilions:
      // North run: z centreline -55.5 (band -62..-49), x∈[-50.5, 50.5] -> 20 bays of 5.05 m.
      b.translate(0, 0, -55.5, () => zwingerGalleryRun(b, 101, 20));
      // East & West runs: x centreline ±61.0, z∈[-45, 45] -> 18 bays of 5.0 m.
      b.translate(61.0, 0, 0, () => b.rotateY(-Math.PI / 2, () => zwingerGalleryRun(b, 90, 18)));
      b.translate(-61.0, 0, 0, () => b.rotateY(Math.PI / 2, () => zwingerGalleryRun(b, 90, 18)));
      // South runs flanking Kronentor (x∈[-12,12]): two 38.5 m segments of 7 bays of 5.5 m.
      b.translate(31.25, 0, 55.5, () => b.rotateY(Math.PI, () => zwingerGalleryRun(b, 38.5, 7)));
      b.translate(-31.25, 0, 55.5, () => b.rotateY(Math.PI, () => zwingerGalleryRun(b, 38.5, 7)));

      // Four corner pavilions (21×21 m footprints touching the gallery ends without overlap).
      for (const [cx, cz] of [
        [61, -55.5],
        [-61, -55.5],
        [61, 55.5],
        [-61, 55.5],
      ]) {
        b.translate(cx, 0, cz, () => zwingerCornerPavilion(b));
      }

      // Kronentor (Crown Gate) pavilion centred at local (0, 55.5), footprint 24 (x) × 25 (z).
      b.translate(0, 0, 55.5, () => {
        const hBase = 0.35;
        b.translate(0, hBase, 0, () => b.box(24, 0.6, 25, sandDark));
        const wallT = 2.4;
        const wallH = 19.5;
        // Hollow pass-through gate: front/back gate arch walls span full 24 m width at z=±11.3 (outer ±12.5),
        // side walls fit between them (span local z∈[-10.1, +10.1]) at x=±10.8. Zero overlapping wall boxes.
        for (const sz of [-1, 1]) {
          b.translate(0, hBase + 0.6, sz * 11.3, () => {
            b.rotateY(sz < 0 ? Math.PI : 0, () =>
              b.archWall(24, wallH, wallT, 8.6, 10.5, 4.3, sand, {
                trimColor: sandLight,
                segments: 12,
              }),
            );
          });
        }
        for (const sx of [-1, 1]) {
          b.translate(sx * 10.8, hBase + 0.6, 0, () =>
            b.rotateY(sx * (Math.PI / 2), () =>
              b.archWall(20.2, wallH, wallT, 6.5, 8.5, 3.25, sand, {
                trimColor: sandLight,
                segments: 10,
              }),
            ),
          );
        }
        // Baroque pilaster clusters and niches flanking the tall gate arches on inner and outer facades.
        for (const s of [-1, 1]) {
          b.translate(0, 0, s * 12.5, () => {
            b.rotateY(s < 0 ? Math.PI : 0, () => {
              for (const px of [-9.8, -6.4, 6.4, 9.8]) {
                b.translate(px, 0.95, 0.2, () => b.box(1.15, 19.5, 0.4, sandLight));
              }
            });
          });
        }

        // Gate vault ceiling and bold entablature (y=20.45 -> 23.25).
        b.translate(0, 20.45, 0, () => b.box(24, 1.0, 25, sand));
        b.translate(0, 21.45, 0, () => b.box(24.6, 0.9, 25.6, sandLight));
        b.translate(0, 22.35, 0, () => b.box(25.8, 0.9, 26.8, sandLight));

        // Sculptured roof balustrade and corner urn/obelisk finials on the roof terrace (y=23.25).
        b.translate(0, 23.25, 0, () => {
          balustradeRect(b, 24.8, 25.8, 0, sandLight, 1.3);
          for (const ox of [-10.3, 10.3]) {
            for (const oz of [-10.3, 10.3]) {
              b.translate(ox, 0, oz, () => {
                b.box(1.5, 0.7, 1.5, sandLight);
                b.translate(0, 0.7, 0, () => b.cylinder(0.85, 1.5, 8, sandLight, { rTop: 0.4 }));
                b.translate(0, 2.2, 0, () => b.cylinder(0.4, 2.2, 8, sandLight, { rTop: 0.06 }));
              });
            }
          }
        });

        // Octagonal drum carrying the royal-crown bulbous cupola (y=23.25 -> 28.85).
        b.translate(0, 23.25, 0, () => {
          b.cylinder(8.0, 1.75, 8, sandLight);
          b.translate(0, 1.75, 0, () => b.cylinder(7.4, 3.0, 8, sand));
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            b.rotateY(a, () => {
              b.translate(0, 2.35, 6.75, () => {
                b.box(1.7, 1.9, 0.35, C.glassDark);
                b.translate(0, 0, -0.2, () => b.box(2.3, 0.35, 0.5, sandLight));
              });
            });
          }
          b.translate(0, 4.75, 0, () => b.cylinder(8.2, 0.85, 16, sandLight));
        });

        // Tall dark bulbous/onion crown profile (y=28.85 -> 38.9) with 8 gilded ribs.
        const crownProfile = [
          [7.8, 0.0],
          [8.35, 0.9],
          [8.75, 2.0],
          [8.7, 3.2],
          [8.15, 4.6],
          [7.15, 5.9],
          [5.75, 7.1],
          [4.15, 8.2],
          [2.65, 9.15],
          [1.5, 9.8],
          [0.55, 10.05],
        ];
        // Densify crown profile via linear midpoints for a smoother silhouette.
        const smoothCrown = [];
        for (let i = 0; i < crownProfile.length - 1; i++) {
          const [r0, y0] = crownProfile[i];
          const [r1, y1] = crownProfile[i + 1];
          for (let s = 0; s < 3; s++) {
            const t = s / 3;
            smoothCrown.push([r0 + (r1 - r0) * t, y0 + (y1 - y0) * t]);
          }
        }
        smoothCrown.push(crownProfile[crownProfile.length - 1]);
        b.translate(0, 28.85, 0, () => {
          b.lathe(smoothCrown, 28, C.slateDark, { capTop: true });
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            b.rotateY(a, () => {
              for (let s = 0; s < crownProfile.length - 1; s++) {
                const [r0, y0] = crownProfile[s];
                const [r1, y1] = crownProfile[s + 1];
                b.beam([0, y0, r0 + 0.05], [0, y1, r1 + 0.05], 0.3, C.goldDark);
              }
            });
          }
        });

        // Gilded crown coronet, orb and cross finial reaching y=42.6 m.
        b.translate(0, 38.85, 0, () => {
          b.cylinder(1.45, 1.0, 12, C.gold);
          b.translate(0, 1.0, 0, () => {
            b.cylinder(0.95, 0.75, 12, C.gold, { rTop: 0.75 });
            b.translate(0, 0.75, 0, () => b.cross(2.5, C.gold));
          });
        });
      });

      // Four green lawn parterres with darker clipped hedge borders (non-overlapping boxes), on top of gravel.
      // Quadrant extents: x∈[10.5, 48.5] (38 m), z∈[10.5, 38.5] (28 m) mirrored on all four quadrants.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 29.5, 0.35, sz * 24.5, () => {
            b.box(38, 0.22, 28, lawn);
            b.translate(0, 0.22, 0, () => {
              // Hedge border frames sitting cleanly on top of the lawn panel.
              for (const s of [-1, 1]) {
                b.translate(0, 0, s * 13.3, () => b.box(37.2, 0.75, 0.65, hedge));
                b.translate(s * 18.3, 0, 0, () => b.box(0.6, 0.75, 26.0, hedge));
              }
            });
          });
        }
      }

      // Fountain basins: one grand central octagonal/round basin plus two smaller axial basins on the cross path.
      const fountain = (x, z, rOut) => {
        b.translate(x, 0.35, z, () => {
          // Stone basin rim via closed lathe profile (hollow inside, real wall thickness).
          b.lathe(
            [
              [rOut - 1.1, 0],
              [rOut, 0],
              [rOut, 1.05],
              [rOut - 0.35, 1.25],
              [rOut - 1.1, 1.25],
            ],
            24,
            sandLight,
          );
          // Water surface disc (capTop closes the visible water plane).
          b.translate(0, 0.05, 0, () => b.cylinder(rOut - 1.05, 0.8, 24, water));
          // Central fountain pedestal and tiered bowls.
          b.cylinder(rOut * 0.16, 1.3, 12, sand);
          b.translate(0, 1.3, 0, () => {
            b.cylinder(rOut * 0.42, 0.55, 16, sandLight, { rTop: rOut * 0.48 });
            b.translate(0, 0.55, 0, () => {
              b.cylinder(rOut * 0.12, 1.4, 10, sand);
              b.translate(0, 1.4, 0, () =>
                b.cylinder(rOut * 0.25, 0.45, 14, sandLight, { rTop: rOut * 0.29 }),
              );
            });
          });
          // Slender pale water jets (central vertical plume and ring of small jets).
          b.translate(0, 3.1, 0, () => b.cylinder(0.34, 4.6, 8, '#e6f3f5', { rTop: 0.09 }));
          for (let j = 0; j < 6; j++) {
            const a = (j / 6) * Math.PI * 2;
            b.rotateY(a, () =>
              b.translate(0, 1.05, rOut - 1.65, () => b.cylinder(0.14, 3.2, 6, '#e6f3f5', { rTop: 0.05 })),
            );
          }
        });
      };
      fountain(0, 0, 10.0);
      fountain(-25.5, 0, 5.0);
      fountain(25.5, 0, 5.0);
    },
  },
];
