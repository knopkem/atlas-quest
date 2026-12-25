/** Curated architectural model specifications for copenhagen-indre-by. Authored in metres, Y-up. */
import { C, clock4, helixStairs, steppedGable, toLocal } from './common.mjs';

/** Continuous 4-strand corkscrew dragon spire: helical ropes of overlapping blocks around a patina core. */
function dragonCorkscrewSpire(b, y0, bodyH, rBase) {
  const rcBottom = rBase * 0.35,
    rcTop = 0.18;
  b.translate(0, y0, 0, () => {
    b.cylinder(rcBottom, bodyH, 16, C.patinaDark, { rTop: rcTop });
  });
  const steps = 112;
  const turns = 2.7;
  for (let strand = 0; strand < 4; strand++) {
    const phase = (strand * Math.PI) / 2;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const rc = rcBottom + (rcTop - rcBottom) * t;
      const s = Math.max(0.3, rBase * 0.25 * (1 - 0.78 * t));
      const r = rc + s * 0.75;
      const a = phase + t * turns * Math.PI * 2;
      b.rotateY(a, () => {
        // Flat-ish in Y (smaller than interleaved strand pitch) so deep spiral grooves stay open.
        b.translate(0, y0 + t * bodyH, r, () => b.box(s, Math.max(0.3, s * 0.52), s * 1.05, C.patinaLight));
      });
    }
  }
}

/** Framed window row flush on one wall plane; extent is the wall's half-width/half-depth. */
function facadeWindows(
  b,
  { count, spacing, y, winW, winH, side = 'front', extent, frame = C.sandstoneLight, glass = C.glassDark },
) {
  for (let i = 0; i < count; i++) {
    const pos = (i - (count - 1) / 2) * spacing;
    const at = (normal, dy, thick, h, w, col) => {
      if (side === 'front') b.translate(pos, y + dy, normal, () => b.box(w, h, thick, col));
      else if (side === 'back') b.translate(pos, y + dy, -normal, () => b.box(w, h, thick, col));
      else if (side === 'right') b.translate(normal, y + dy, pos, () => b.box(thick, h, w, col));
      else b.translate(-normal, y + dy, pos, () => b.box(thick, h, w, col));
    };
    at(extent - 0.04, -0.2, 0.3, winH + 0.4, winW + 0.5, frame);
    at(extent + 0.02, 0, 0.26, winH, winW, glass);
  }
}

/** Round-headed recessed window with a masonry arch, dark glazing and a slender centre mullion. */
function archedFacadeWindow(b, x, y, z, w, h, rotY = 0, frame = C.sandstoneLight, glass = C.glassDark) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, 0, 0.04, () => b.box(w, h, 0.16, glass));
      b.translate(0, -0.15, 0.18, () =>
        b.archWall(w + 0.65, h + 0.35, 0.35, w, h - w * 0.5, w * 0.5, frame, {
          shape: 'round',
          segments: 10,
          trimColor: frame,
        }),
      );
      b.translate(0, 0.1, 0.31, () => b.box(0.14, h - 0.2, 0.12, frame));
      b.translate(0, -0.3, 0.2, () => b.box(w + 0.8, 0.25, 0.48, frame));
    }),
  );
}

function bayCount(len, spacing) {
  return Math.max(1, Math.floor((len - 4) / spacing) + 1);
}

/** Framed windows on all 4 walls of a box (w along x, d along z). */
function windowsAllSides(b, w, d, opts) {
  for (const side of ['front', 'back'])
    facadeWindows(b, { ...opts, count: bayCount(w, opts.spacing), side, extent: d / 2 });
  for (const side of ['left', 'right'])
    facadeWindows(b, { ...opts, count: bayCount(d, opts.spacing), side, extent: w / 2 });
}

/** Pilaster strips strictly at midpoints between window bays on all 4 walls. */
function pilastersBetween(b, w, d, y, h, spacingX, spacingZ, color = C.sandstone, pw = 1.0) {
  const nx = bayCount(w, spacingX);
  for (let i = 0; i < nx - 1; i++) {
    const x = (i - (nx - 1) / 2) * spacingX + spacingX / 2;
    for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) b.translate(x, y, z, () => b.box(pw, h, 0.6, color));
  }
  const nz = bayCount(d, spacingZ);
  for (let i = 0; i < nz - 1; i++) {
    const z = (i - (nz - 1) / 2) * spacingZ + spacingZ / 2;
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) b.translate(x, y, z, () => b.box(0.6, h, pw, color));
  }
}

function cornerStrips(b, w, d, y, h, col = C.sandstone, s = 1.3) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.translate(sx * (w / 2 - s / 2 + 0.12), y, sz * (d / 2 - s / 2 + 0.12), () => b.box(s, h, s, col));
}

/** Meridian ribs following a hemisphere dome surface. */
function domeRibs(b, radius, height, baseY, count, col, thickness = 0.45, thetaMax = 1.3) {
  const steps = 7;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    for (let j = 0; j < steps; j++) {
      const t0 = 0.03 + (thetaMax - 0.03) * (j / steps);
      const t1 = 0.03 + (thetaMax - 0.03) * ((j + 1) / steps);
      const r0 = radius * Math.cos(t0) + 0.04,
        r1 = radius * Math.cos(t1) + 0.04;
      b.beam(
        [r0 * ca, baseY + height * Math.sin(t0), r0 * sa],
        [r1 * ca, baseY + height * Math.sin(t1), r1 * sa],
        thickness,
        col,
      );
    }
  }
}

/**
 * Dormer placed at (x, baseY, z) rotated by rotY so local +z faces downhill/outward.
 * Caller passes baseY already computed below the roof surface at the dormer front edge.
 */
function placeDormer(b, x, baseY, z, rotY, w, h, d, wallCol, roofCol, glass = C.glassDark) {
  b.translate(x, baseY, z, () =>
    b.rotateY(rotY, () => {
      b.box(w, h, d, wallCol);
      b.translate(0, h * 0.24, d / 2 - 0.04, () => b.box(w * 0.46, h * 0.5, 0.3, glass));
      b.translate(0, h, 0, () => b.pediment(w + 0.3, 1.3, d + 0.3, roofCol, { trimColor: C.stoneLight }));
    }),
  );
}

/** Open belfry gallery: 4 archWall sides with embedded corners, cornice ring and hanging bell. */
function belfryGallery(b, y0, outerSize, h, bodyCol, trimCol) {
  const depth = 2.2;
  const off = outerSize / 2 - depth / 2;
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.rotateY(rot, () =>
      b.translate(0, y0, off, () =>
        b.archWall(outerSize, h, depth, outerSize * 0.58, h * 0.42, h * 0.32, bodyCol, {
          trimColor: trimCol,
        }),
      ),
    );
  }
  // Interior crossbeam + bell supported from beam (never floating).
  b.translate(0, y0 + h - 1.4, 0, () => {
    b.box(outerSize - 3, 0.7, 0.7, C.bronzeDark);
    b.translate(0, -0.8, 0, () => b.box(0.3, 0.8, 0.3, C.bronzeDark));
    b.translate(0, -4.2, 0, () => b.cylinder(2.3, 3.4, 12, C.bronzeDark, { rTop: 1.2 }));
  });
  // Corner pinnacles rising beside the belfry top cornice.
  const p = outerSize / 2 - 1.1;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.translate(sx * p, y0, sz * p, () =>
        b.column(0.7, h + 0.6, trimCol, { segments: 8, baseColor: trimCol }),
      );
}

export default [
  {
    id: 'round-tower-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [-323.3, -362.7],
    yaw: 0,
    camYaw: 5.4,
    frontYaw: 5.4,
    scaleNote:
      'Warm-brick Round Tower (Rundetaarn) with aligned round-headed window stacks, observation platform at 34.8 m and open dark-metal balustrade to ~37.5 m, attached to Trinitatis hall.',
    references: [
      {
        title:
          'Rundetaarn / Round Tower (17th-century observatory, platform 34.8 m above ground, 7.5-turn ramp)',
        url: 'https://en.wikipedia.org/wiki/Rundetaarn',
      },
      {
        title: 'OSM Rundetårn way 1011492033 footprint (~16 m diameter)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Attached Trinitatis church hall on local +z (red brick, pitched tile roof, stepped gable).
      b.translate(0, 0, 16.5, () => {
        b.box(20, 1.0, 23.8, C.sandstoneDark);
        b.translate(0, 1.0, 0, () => {
          b.box(19, 17, 23, C.brick);
          windowsAllSides(b, 19, 23, { spacing: 4.6, y: 5.5, winW: 2.1, winH: 7.5, frame: C.sandstoneLight });
          pilastersBetween(b, 19, 23, 0.2, 16.6, 4.6, 4.6, C.brickDark, 0.9);
          b.translate(0, 17, 0, () => {
            b.box(20.2, 0.8, 24.2, C.sandstoneLight);
            b.translate(0, 0.8, 0, () =>
              b.prismGable(23.6, 7.0, 19.8, C.slateDark, { axis: 'z', gableColor: C.brick }),
            );
            // Stepped gable on outward +z gable end, backed by the prism gable triangle.
            b.translate(0, 0, 11.55, () => steppedGable(b, 18.2, 7.4, 1.5, C.brick));
            b.translate(0, 7.3, 11.55, () => b.cross(1.8, C.sandstoneLight));
            // Matching stepped gable on inner gable end (-z) above tower-side roofline is omitted
            // where tower overlaps; rear gable peak finial sits on ridge.
          });
        });
      });

      // Round Tower's warm yellow-brown brick cylinder, with vertical lesenes rather than heavy horizontal bands.
      b.cylinder(8.7, 1.2, 32, C.sandstoneDark);
      b.translate(0, 1.2, 0, () => b.cylinder(8.2, 32.3, 32, C.sandstone));
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) * Math.PI * 2) / 8;
        b.rotateY(a, () => b.translate(0, 1.2, 8.14, () => b.box(0.4, 28.0, 0.28, C.sandstoneDark)));
      }
      // Large paired round-headed windows form aligned vertical stacks around the shaft.
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        for (const wy of [3.0, 7.6, 12.2, 16.8, 21.4, 26.0])
          b.rotateY(a, () => archedFacadeWindow(b, 0, wy, 8.28, 1.75, 3.2, 0, C.sandstoneLight, C.glassDark));
      }
      // Arcaded frieze immediately below the projecting cornice.
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        b.rotateY(a, () =>
          archedFacadeWindow(
            b,
            0,
            29.6,
            8.28,
            1.25,
            2.7,
            0,
            C.sandstone,
            i % 2 === 0 ? C.glassDark : C.sandstoneDark,
          ),
        );
      }
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI * 2) / 32;
        b.rotateY(a, () => b.translate(0, 32.7, 8.65, () => b.box(0.5, 1.0, 0.8, C.slateDark)));
      }

      // Open observation platform with a thin dark lattice balustrade; no oversized dome on the reference silhouette.
      b.translate(0, 33.5, 0, () => {
        b.cylinder(9.15, 1.2, 32, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.cylinder(8.8, 0.3, 32, C.sandstone);
          b.translate(0, 0.3, 0, () => {
            b.cylinder(8.85, 0.28, 48, C.slateDark);
            for (let i = 0; i < 48; i++) {
              const a = (i * Math.PI * 2) / 48;
              const bAngle = ((i + 1) * Math.PI * 2) / 48;
              b.rotateY(a, () => b.translate(0, 0.28, 8.55, () => b.box(0.14, 1.85, 0.14, C.slateDark)));
              for (const railY of [1.15, 2.13])
                b.beam(
                  [Math.sin(a) * 8.55, railY, Math.cos(a) * 8.55],
                  [Math.sin(bAngle) * 8.55, railY, Math.cos(bAngle) * 8.55],
                  railY > 2 ? 0.18 : 0.12,
                  C.slateDark,
                );
            }
          });
        });
      });
    },
  },
  {
    id: 'borsen-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [192.8, 287.2],
    yaw: -0.3939,
    camYaw: 2.75,
    frontYaw: 2.75,
    scaleNote:
      'Dutch Renaissance bourse hall (~124×25 m) with verdigris copper roof, tall stepped-gable dormers on both slopes and historic four-dragon-tail twisted spire to 56 m above an open belfry at the centre-east tower.',
    references: [
      {
        title: 'Børsen (built 1619–1640, four-dragon-tail spire 56 m, 2024 fire noted in metadata summary)',
        url: 'https://en.wikipedia.org/wiki/B%C3%B8rsen',
      },
      { title: 'OSM Børsen way 25466204 footprint (127×21 m)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      const spireX = 22;
      // Stone plinth and long red-brick Renaissance hall (x along length).
      b.box(125, 1.4, 24.4, C.sandstoneDark);
      b.translate(0, 1.4, 0, () => {
        b.box(122, 14.1, 22, C.brick);
        // Sandstone string courses and pilasters + windows on BOTH long facades (and gable ends).
        b.translate(0, 5.4, 0, () => b.box(122.4, 0.55, 22.5, C.sandstone));
        windowsAllSides(b, 122, 22, { spacing: 5.3, y: 2.6, winW: 2.0, winH: 4.2, frame: C.sandstoneLight });
        for (let x = -50.35; x <= 55; x += 10.6)
          for (const s of [-1, 1])
            archedFacadeWindow(
              b,
              x,
              0.2,
              s * 11.0,
              2.25,
              4.1,
              s > 0 ? 0 : Math.PI,
              C.sandstoneLight,
              C.brownDark,
            );
        windowsAllSides(b, 122, 22, { spacing: 5.3, y: 8.4, winW: 2.2, winH: 4.6, frame: C.sandstoneLight });
        pilastersBetween(b, 122, 22, 0.2, 13.7, 5.3, 5.3, C.sandstone, 0.85);
        b.translate(0, 14.1, 0, () => {
          b.box(123.6, 0.9, 23.4, C.sandstoneLight);

          // Steep verdigris copper roof: ridge along x at local z = 0 (y base = 15.5, ridge = 24.0).
          b.translate(0, 0.9, 0, () => {
            const roofBase = 0;
            const roofH = 8.5;
            const roofD = 24;
            b.prismGable(123, roofH, roofD, C.patinaDark, { axis: 'x', gableColor: C.brick });

            // Dutch gable dormers on BOTH slopes (+z and -z), bases embedded into roof slope.
            for (const sideSign of [1, -1]) {
              for (let x = -55; x <= 56; x += 7.4) {
                if (Math.abs(x - spireX) < 8.5) continue;
                const dz = sideSign * 8.2;
                const d = 3.2;
                const dzOut = dz + sideSign * (d / 2 - 0.15);
                const surfY = roofBase + roofH * (1 - Math.abs(dzOut) / (roofD / 2));
                b.translate(x, surfY - 1.25, dz, () =>
                  b.rotateY(sideSign > 0 ? 0 : Math.PI, () => {
                    b.box(3.5, 4.4, 3.2, C.brick);
                    b.translate(0, 0.7, 1.58, () => b.box(1.6, 2.5, 0.25, C.glassDark));
                    for (const sx of [-1, 1])
                      b.translate(sx * 1.55, 0, 1.55, () => b.box(0.45, 4.4, 0.5, C.sandstoneLight));
                    b.translate(0, 4.4, 0, () => {
                      steppedGable(b, 4.1, 3.8, 3.35, C.brick);
                      b.translate(0, 3.7, 0, () =>
                        b.cylinder(0.25, 1.1, 6, C.sandstoneLight, { rTop: 0.04 }),
                      );
                    });
                  }),
                );
              }
            }

            // Stepped gables on both short ends (±x), embedded in the gable triangles.
            for (const s of [-1, 1]) {
              b.translate(s * 61.1, 0, 0, () =>
                b.rotateY((s * Math.PI) / 2, () => {
                  steppedGable(b, 21.4, 9.2, 1.6, C.brick);
                  b.translate(0, 9.1, 0, () => b.box(1.2, 0.7, 1.6, C.sandstoneLight));
                }),
              );
            }
          });
        });
      });

      // Spire tower: substantial square brick base rising through the roof to above the ridge,
      // then the famous corkscrew dragon spire to ~56 m.
      b.translate(spireX, 0, 0, () => {
        b.box(13, 26.8, 13, C.brick);
        windowsAllSides(b, 13, 13, { spacing: 4.4, y: 18.5, winW: 2.0, winH: 5.2, frame: C.sandstoneLight });
        cornerStrips(b, 13, 13, 0, 26.8, C.sandstone, 1.4);
        b.translate(0, 26.8, 0, () => {
          b.box(14.6, 1.2, 14.6, C.sandstoneLight);
          b.translate(0, 1.2, 0, () => {
            // Open octagonal Renaissance belfry between the brick shaft and the dragon-tail spire.
            b.cylinder(6.3, 0.5, 8, C.patinaDark);
            b.translate(0, 0.5, 0, () => {
              b.cylinder(4.7, 5.5, 8, C.glassDark);
              for (let k = 0; k < 8; k++) {
                const a = (k / 8) * Math.PI * 2;
                b.rotateY(a, () => {
                  b.translate(0, 0, 5.15, () =>
                    b.archWall(4.2, 5.5, 0.75, 2.45, 3.0, 1.55, C.sandstoneLight, {
                      trimColor: C.stoneLight,
                    }),
                  );
                  b.translate(-2.0, 0, 4.65, () =>
                    b.column(0.34, 5.5, C.sandstoneLight, { segments: 8, baseColor: C.stoneLight }),
                  );
                });
              }
              b.translate(0, 5.5, 0, () => {
                b.cylinder(6.2, 0.5, 8, C.stoneLight);
                b.translate(0, 0.5, 0, () => b.cylinder(6.35, 1.2, 8, C.patinaDark, { rTop: 5.4 }));
              });
            });
          });
          // Four dragon necks flare at the foot; the intertwined tails rise from the belfry roof to ~56 m.
          const y0 = 8.9;
          const bodyH = 16.8;
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
            const s = Math.sin(a),
              c = Math.cos(a);
            b.beam([s * 4.3, y0 + 0.4, c * 4.3], [s * 6.7, y0 + 2.4, c * 6.7], 0.85, C.patinaLight);
            b.beam([s * 6.7, y0 + 2.4, c * 6.7], [s * 7.1, y0 + 1.1, c * 7.1], 0.7, C.patinaLight);
          }
          dragonCorkscrewSpire(b, y0, bodyH, 5.5);
          b.translate(0, y0 + bodyH - 0.6, 0, () => {
            b.cylinder(0.36, 2.4, 8, C.gold, { rTop: 0.14 });
            b.translate(0, 2.15, 0, () => b.cross(1.85, C.gold));
          });
        });
      });
    },
  },
  {
    id: 'christiansborg-palace',
    cityId: 'copenhagen-indre-by',
    position: [-60, 225],
    yaw: 0.574,
    camYaw: 1.0,
    frontYaw: 1.0,
    scaleNote:
      'Stone palace courtyard wings (~88×84 m outer envelope) with dark hipped roofs, paired taller east-entrance pavilions and tall staged central palace tower to ~106 m at measured OSM tower offset.',
    references: [
      {
        title:
          'Christiansborg Palace (seat of Folketing, Prime Minister’s Office and Supreme Court on Slotsholmen)',
        url: 'https://en.wikipedia.org/wiki/Christiansborg_Palace',
      },
      {
        title: 'OSM Christiansborg tower parts near (-34.1, 208.3) (height tags 100.6–106 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      // Courtyard paving + low palace plinth ring.
      b.box(44, 0.4, 44, C.sandstoneDark);
      // 4 wings around an open central courtyard; each gets windows on all 4 (outer & inner) faces.
      const wings = [
        { x: 0, z: -32, w: 88, d: 20, roofAxis: 'x' },
        { x: 0, z: 32, w: 88, d: 20, roofAxis: 'x' },
        { x: -32, z: 0, w: 20, d: 44, roofAxis: 'z' },
        { x: 32, z: 0, w: 24, d: 44, roofAxis: 'z' },
      ];
      for (const wing of wings) {
        b.translate(wing.x, 0, wing.z, () => {
          b.box(wing.w + 1.2, 2.0, wing.d + 1.2, C.sandstoneDark);
          b.translate(0, 2.0, 0, () => {
            b.box(wing.w, 23, wing.d, C.sandstone);
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.6,
              y: 2.8,
              winW: 2.0,
              winH: 4.6,
              frame: C.sandstoneLight,
            });
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.6,
              y: 10.0,
              winW: 2.1,
              winH: 5.4,
              frame: C.sandstoneLight,
            });
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.6,
              y: 17.4,
              winW: 2.0,
              winH: 4.4,
              frame: C.sandstoneLight,
            });
            pilastersBetween(b, wing.w, wing.d, 0.2, 22.6, 5.6, 5.6, C.sandstoneDark, 1.0);
            b.translate(0, 9.0, 0, () => b.box(wing.w + 0.4, 0.5, wing.d + 0.4, C.sandstoneLight));
            b.translate(0, 16.5, 0, () => b.box(wing.w + 0.4, 0.5, wing.d + 0.4, C.sandstoneLight));
            b.translate(0, 23, 0, () => {
              b.box(wing.w + 1.8, 1.2, wing.d + 1.8, C.stoneLight);
              b.translate(0, 1.2, 0, () => {
                if (wing.roofAxis === 'x') b.hipRoof(wing.w, 6.8, wing.d, C.slateDark);
                else b.hipRoofZ(wing.w, 6.8, wing.d, C.slateDark);
              });
            });
          });
        });
      }

      // Paired pavilions on the east entrance range flank the measured central tower at (tx≈30.8, tz≈0).
      for (const pz of [-28.5, 28.5]) {
        b.translate(38.0, 0, pz, () => {
          b.box(11.8, 2.0, 28.0, C.sandstoneDark);
          b.translate(0, 2.0, 0, () => {
            b.box(10.8, 26.0, 27, C.sandstone);
            for (const [wy, wh] of [
              [2.8, 4.6],
              [10.0, 5.4],
              [18.0, 4.8],
            ])
              windowsAllSides(b, 10.8, 27, {
                spacing: 4.7,
                y: wy,
                winW: 1.9,
                winH: wh,
                frame: C.stoneLight,
              });
            cornerStrips(b, 10.8, 27, 0, 26.0, C.sandstoneDark, 1.35);
            b.translate(0, 26.0, 0, () => {
              b.box(12.2, 1.2, 28.6, C.stoneLight);
              b.translate(0, 1.2, 0, () => b.hipRoofZ(11.8, 6.5, 27.8, C.slateDark));
            });
          });
        });
      }
      archedFacadeWindow(b, 44.05, 2.0, 0, 4.6, 8.2, Math.PI / 2, C.stoneLight, C.brownDark);
      b.translate(44.25, 12.0, 0, () => {
        b.box(1.2, 1.0, 4.0, C.stoneLight);
        b.translate(0, 1.0, 0, () => b.figure(4.0, C.bronzeDark));
      });

      // Tall palace tower at measured OSM local offset (~30.8, 0) reaching ~106 m.
      const [tx, tz] = toLocal(-34.1, 208.3, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        // Lower stone/brick shaft with pilasters and tall windows on all 4 faces above palace roofs.
        b.box(16, 56, 16, C.sandstoneLight);
        cornerStrips(b, 16, 16, 0, 56, C.sandstone, 1.9);
        for (const wy of [35.5, 45.5]) {
          windowsAllSides(b, 16, 16, { spacing: 4.6, y: wy, winW: 2.2, winH: 7.0, frame: C.stoneLight });
        }
        pilastersBetween(b, 16, 16, 33.5, 21.8, 4.6, 4.6, C.stoneLight, 1.0);
        b.translate(0, 56, 0, () => {
          b.box(17.8, 1.2, 17.8, C.stoneLight);
          b.translate(0, 1.2, 0, () => {
            // Clock stage with framed clock faces on all 4 sides.
            b.box(15, 9.0, 15, C.sandstone);
            cornerStrips(b, 15, 15, 0, 9.0, C.stoneLight, 1.4);
            clock4(b, 4.5, 7.45, 3.1, C.gold, C.cream);
            b.translate(0, 9.0, 0, () => {
              b.box(17.4, 1.0, 17.4, C.stoneLight);
              b.translate(0, 1.0, 0, () => {
                // Open arched belfry gallery (top at y = 56+1.2+9+1+11.5 = 78.7).
                belfryGallery(b, 0, 16.4, 11.5, C.sandstoneLight, C.stoneLight);
                b.translate(0, 11.5, 0, () => {
                  b.box(18.0, 1.2, 18.0, C.stoneLight);
                  b.translate(0, 1.2, 0, () => {
                    // Copper lantern and pointed copper spire.
                    b.cylinder(6.2, 5.6, 8, C.patinaDark);
                    for (let i = 0; i < 8; i++) {
                      b.rotateY((i * Math.PI) / 4, () =>
                        b.translate(0, 1.4, 5.74, () => b.box(1.6, 3.0, 0.3, C.bronzeDark)),
                      );
                    }
                    b.translate(0, 5.6, 0, () => {
                      b.cylinder(6.9, 0.9, 8, C.patina);
                      b.translate(0, 0.9, 0, () => {
                        b.cylinder(6.3, 16.6, 8, C.patinaDark, { rTop: 0.18 });
                        b.translate(0, 16.5, 0, () => {
                          b.cylinder(0.6, 1.0, 8, C.gold, { rTop: 0.4 });
                          b.translate(0, 0.95, 0, () => b.cross(2.2, C.gold));
                        });
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'church-of-our-saviour-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [833.9, 577.3],
    yaw: 0.0388,
    camYaw: 0.6,
    frontYaw: 0.6,
    scaleNote:
      'Baroque red-brick church nave (~44×40 m) with dark pitched roof and 91 m brick tower; high clock faces and gold-trimmed staged octagonal spire with external spiral staircase (tower at OSM offset).',
    references: [
      {
        title: 'Church of Our Saviour, Copenhagen (famous for external spiral winding staircase)',
        url: 'https://en.wikipedia.org/wiki/Church_of_Our_Saviour,_Copenhagen',
      },
      {
        title: 'OSM tower part at (821.6, 590.7) with height tags up to 90 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      const [tx, tz] = toLocal(821.6, 590.7, spec.position[0], spec.position[1], spec.yaw);
      // Nave offset slightly away from tower (-12.8, 12.9) so tower forms one corner/end.
      b.translate(4, 0, -3, () => {
        b.box(45, 1.6, 41, C.sandstoneDark);
        b.translate(0, 1.6, 0, () => {
          b.box(43, 20.4, 39, C.brick);
          for (const side of ['front', 'back', 'left', 'right']) {
            const frontBack = side === 'front' || side === 'back';
            const count = bayCount(frontBack ? 43 : 39, 6.0);
            for (let i = 0; i < count; i++) {
              const pos = (i - (count - 1) / 2) * 6.0;
              const x = frontBack ? pos : side === 'right' ? 21.5 : -21.5;
              const z = frontBack ? (side === 'front' ? 19.5 : -19.5) : pos;
              const rot =
                side === 'front'
                  ? 0
                  : side === 'back'
                    ? Math.PI
                    : side === 'right'
                      ? Math.PI / 2
                      : -Math.PI / 2;
              archedFacadeWindow(b, x, 5.2, z, 2.4, 10.5, rot, C.sandstoneLight, C.glassDark);
            }
          }
          pilastersBetween(b, 43, 39, 0.2, 20.0, 6.0, 6.0, C.terracotta, 1.1);
          b.translate(0, 11.8, 0, () => b.box(43.4, 0.6, 39.4, C.brick));
          b.translate(0, 20.4, 0, () => {
            b.box(44.6, 1.2, 40.6, C.stoneLight);
            // Dark copper hip roof (current transform y = 21.6 above nave base, roof base local y = 1.2).
            const roofH = 9.0;
            b.translate(0, 1.2, 0, () => {
              b.hipRoof(44, roofH, 40, C.patinaDark);
              // Small copper dormers embedded on both long slopes (inside hip roof base transform).
              // hipRoofSurfaceY(44, 9, 40, x, dz) = 9*(1 - max(|dz|/20, hipTerm)); keep |x| <= 10 < rx=12.32.
              for (const s of [1, -1]) {
                for (const dx of [-9, -3, 3, 9]) {
                  const dz = s * 13.5;
                  const d = 3.0;
                  const dzOut = dz + s * (d / 2 - 0.15);
                  const surfY = roofH * (1 - Math.abs(dzOut) / 20);
                  placeDormer(
                    b,
                    dx,
                    surfY - 1.1,
                    dz,
                    s > 0 ? 0 : Math.PI,
                    3.0,
                    3.8,
                    d,
                    C.brick,
                    C.patinaDark,
                  );
                }
              }
            });
          });
        });
      });

      // Tower at measured OSM position (tx, tz) rising to ~91.8 m.
      b.translate(tx, 0, tz, () => {
        b.box(13.6, 2.0, 13.6, C.sandstoneDark);
        b.translate(0, 2.0, 0, () => {
          b.box(13, 41.0, 13, C.brick);
          // Red brick corner pilasters and stone bands.
          cornerStrips(b, 13, 13, 0, 41.0, C.brick, 1.5);
          b.translate(0, 20.5, 0, () => b.box(13.4, 0.7, 13.4, C.sandstoneLight));
          // Clock faces mid-tower and tall arched belfry louvres above on all 4 sides.
          clock4(b, 36.0, 6.45, 2.35, C.gold, C.glassDark);
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
            b.rotateY(rot, () => {
              b.beam([0, 36.0, 7.04], [0, 37.45, 7.04], 0.13, C.gold);
              b.beam([0, 36.0, 7.06], [0.9, 35.55, 7.06], 0.15, C.gold);
            });
          for (const side of ['front', 'back', 'left', 'right']) {
            facadeWindows(b, {
              count: 2,
              spacing: 4.2,
              y: 23.5,
              winW: 2.4,
              winH: 8.0,
              side,
              extent: 6.5,
              frame: C.stoneLight,
              glass: C.slateDark,
            });
            facadeWindows(b, {
              count: 1,
              spacing: 4.2,
              y: 3.5,
              winW: 2.2,
              winH: 5.5,
              side,
              extent: 6.5,
              frame: C.stoneLight,
            });
          }
          b.translate(0, 41.0, 0, () => {
            b.box(14.4, 1.4, 14.4, C.stoneLight);
            b.translate(0, 1.4, 0, () => {
              // Octagonal transition stage with louvred openings on 8 faces.
              b.cylinder(6.4, 6.2, 8, C.sandstoneLight);
              for (let i = 0; i < 8; i++) {
                b.rotateY((i * Math.PI) / 4, () =>
                  b.translate(0, 1.2, 5.9, () => b.box(1.9, 3.8, 0.3, C.slateDark)),
                );
              }
              b.translate(0, 6.2, 0, () => {
                b.cylinder(6.8, 0.9, 8, C.stoneLight);
                // Stacked ochre tambours, dark vertical panels and gold rings reproduce the staged baroque spire.
                b.translate(0, 0.9, 0, () => {
                  const stages = [
                    { r: 5.6, h: 13.0, ring: 0.6 },
                    { r: 4.3, h: 8.5, ring: 0.55 },
                    { r: 3.15, h: 7.0, ring: 0.5 },
                    { r: 2.0, h: 4.5, ring: 0.5 },
                  ];
                  let stageY = 0;
                  for (const stage of stages) {
                    b.translate(0, stageY, 0, () => {
                      b.cylinder(stage.r, stage.h, 8, C.ochreLight);
                      for (let k = 0; k < 8; k++) {
                        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
                        b.rotateY(a, () => {
                          const apothem = stage.r * Math.cos(Math.PI / 8);
                          b.translate(0, stage.h * 0.15, apothem + 0.02, () =>
                            b.box(stage.r * 0.48, stage.h * 0.72, 0.25, C.goldDark),
                          );
                          b.translate(0, stage.h * 0.2, apothem + 0.17, () =>
                            b.box(stage.r * 0.33, stage.h * 0.62, 0.18, C.slateDark),
                          );
                        });
                      }
                      b.translate(0, stage.h, 0, () => b.cylinder(stage.r + 0.3, stage.ring, 8, C.gold));
                    });
                    stageY += stage.h + stage.ring;
                  }
                  // The exterior stair wraps the staged core for most of its ascent, with a dark/gold outer rail.
                  helixStairs(b, 0.4, 32.0, 5.85, 1.5, 3.5);
                  b.translate(0, stageY, 0, () => {
                    b.cylinder(1.3, 0.9, 16, C.gold);
                    b.translate(0, 0.85, 0, () => {
                      b.dome(1.25, 1.25, 16, C.gold);
                      b.translate(0, 1.15, 0, () => {
                        b.figure(2.0, C.gold);
                        b.translate(0, 1.9, 0, () => b.cylinder(0.12, 0.9, 8, C.gold, { rTop: 0.03 }));
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'marble-church-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [539.2, -764.1],
    yaw: 1.1305,
    camYaw: 1.0,
    frontYaw: 1.0,
    scaleNote:
      'Grey-stone Baroque Marble Church (Frederik’s Church) with ~32 m ribbed copper dome span, dormers and oculi, engaged-column drum, front pedimented portico and lantern/cross apex to ~73 m.',
    references: [
      {
        title: "Frederik's Church / Marble Church (31 m dome span, inspired by St. Peter's Basilica)",
        url: 'https://en.wikipedia.org/wiki/Frederik%27s_Church',
      },
      {
        title: 'OSM dome part at (539.2, -764.1) (building part height 70–73 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Wide circular stone steps.
      b.cylinder(28, 1.0, 32, C.sandstoneDark);
      b.translate(0, 1.0, 0, () => b.cylinder(26.6, 1.0, 32, C.stoneLight));
      b.translate(0, 2.0, 0, () => b.cylinder(25.2, 1.2, 32, C.sandstoneLight));
      const podiumY = 3.2;

      b.translate(0, podiumY, 0, () => {
        // Inner rotunda wall with tall arched windows between the outer columns.
        b.cylinder(18.0, 20.0, 32, C.greyLight);
        for (let i = 0; i < 24; i++) {
          const aWin = ((i + 0.5) * Math.PI * 2) / 24;
          b.rotateY(aWin, () => {
            b.translate(0, 5.0, 17.96, () => b.box(2.7, 10.2, 0.3, C.stoneLight));
            b.translate(0, 5.3, 18.04, () => b.box(2.0, 9.5, 0.26, C.glassDark));
          });
        }
        // Engaged grey-stone columns sit close to the rotunda wall rather than forming a detached circular gallery.
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI * 2) / 24;
          b.rotateY(a, () =>
            b.translate(0, 0, 19.0, () =>
              b.column(0.78, 20.0, C.stoneLight, { segments: 12, baseColor: C.greyLight }),
            ),
          );
        }
        // Entablature ring directly on column tops (y = 17.8) and cornice.
        b.translate(0, 20.0, 0, () => {
          b.cylinder(20.8, 2.2, 32, C.stoneLight);
          b.translate(0, 2.2, 0, () => {
            b.cylinder(21.3, 0.8, 32, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              // Balustrade and statues around the lower drum cornice.
              for (let i = 0; i < 32; i++) {
                const a = (i * Math.PI * 2) / 32;
                b.rotateY(a, () => b.translate(0, 0, 19.9, () => b.box(0.28, 1.1, 0.3, C.stoneLight)));
              }
              for (let i = 0; i < 12; i++) {
                const a = (i * Math.PI * 2) / 12;
                b.rotateY(a, () => b.translate(0, 1.0, 19.7, () => b.figure(2.3, C.stoneLight)));
              }
              // Upper drum with arched drum windows and pilasters.
              b.cylinder(16.2, 16.3, 32, C.greyLight);
              for (let i = 0; i < 20; i++) {
                const a = (i * Math.PI * 2) / 20;
                b.rotateY(a, () => b.translate(0, 2.2, 16.18, () => b.box(2.2, 6.2, 0.3, C.glassDark)));
                const ap = ((i + 0.5) * Math.PI * 2) / 20;
                b.rotateY(ap, () => b.translate(0, 0.2, 16.15, () => b.box(1.1, 16.0, 0.4, C.stoneLight)));
              }
              b.translate(0, 16.3, 0, () => {
                b.cylinder(17.4, 1.2, 32, C.stoneLight);
                b.translate(0, 1.2, 0, () => {
                  // Large ribbed patina dome with small dormers and gold-framed oculi on its lower slopes.
                  b.dome(16.2, 15.5, 32, C.patinaDark, { style: 'hemisphere' });
                  domeRibs(b, 16.2, 15.5, 0, 32, C.patina, 0.26, 1.2);
                  for (let i = 0; i < 12; i++) {
                    const a = (i * Math.PI * 2) / 12;
                    b.rotateY(a, () =>
                      b.translate(0, 4.1, 15.72, () => {
                        b.box(1.45, 1.65, 0.9, C.slateDark);
                        b.translate(0, 1.65, 0, () => b.pyramid(1.75, 0.8, 1.2, C.stoneLight));
                      }),
                    );
                  }
                  for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI * 2) / 8;
                    b.rotateY(a, () =>
                      b.translate(0, 1.3, 16.15, () =>
                        b.rotateX(Math.PI / 2, () => {
                          b.cylinder(1.0, 0.32, 16, C.goldDark);
                          b.translate(0, 0.3, 0, () => b.cylinder(0.67, 0.16, 16, C.glassDark));
                        }),
                      ),
                    );
                  }
                  // Lantern colonnade embedded on dome crown + patina cupola + gold cross.
                  b.translate(0, 13.1, 0, () => {
                    b.cylinder(4.4, 1.4, 16, C.stoneLight);
                    b.translate(0, 1.4, 0, () => {
                      b.cylinder(2.6, 5.2, 12, C.sandstoneLight);
                      for (let i = 0; i < 8; i++) {
                        const a = (i * Math.PI * 2) / 8;
                        b.rotateY(a, () =>
                          b.translate(0, 0, 3.45, () =>
                            b.column(0.42, 5.0, C.cream, { segments: 8, baseColor: C.stoneLight }),
                          ),
                        );
                      }
                      b.translate(0, 5.2, 0, () => {
                        b.cylinder(4.4, 0.8, 16, C.stoneLight);
                        b.translate(0, 0.8, 0, () => {
                          b.dome(4.0, 4.6, 16, C.patinaDark, { style: 'hemisphere' });
                          b.translate(0, 4.45, 0, () => {
                            b.cylinder(0.7, 0.9, 8, C.gold);
                            b.translate(0, 0.85, 0, () => b.cross(3.2, C.gold));
                          });
                        });
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });

      // Side/rear small pedimented chapel projections (all grounded on podium, backed by rotunda).
      for (const rot of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
        b.rotateY(rot, () => {
          b.translate(0, 0, -18, () => {
            b.box(15, podiumY, 10, C.stoneLight);
            b.translate(0, podiumY, 0, () => {
              b.box(14, 13, 9, C.sandstoneLight);
              facadeWindows(b, {
                count: 2,
                spacing: 4.4,
                y: 3.5,
                winW: 2.2,
                winH: 6,
                side: 'front',
                extent: 4.5,
              });
              b.translate(0, 13, 0, () =>
                b.pediment(14.6, 3.2, 9.4, C.sandstoneLight, { trimColor: C.stoneLight }),
              );
            });
          });
        });
      }

      // Front colonnade portico on local +z: 6 columns -> entablature on column tops -> pediment.
      b.translate(0, 0, 21.5, () => {
        b.box(31, podiumY, 15, C.stoneLight);
        b.translate(0, 0, 8.4, () => {
          b.box(29, 2.1, 2.2, C.sandstoneLight);
          b.translate(0, 0, 1.4, () => b.box(27, 1.05, 1.2, C.sandstoneLight));
        });
        for (const x of [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5])
          b.translate(x, podiumY, 4.0, () =>
            b.column(1.08, 16.0, C.stoneLight, { segments: 12, baseColor: C.greyLight }),
          );
        b.translate(0, podiumY + 16.0, 0, () => {
          b.box(30.5, 2.2, 13.5, C.stoneLight);
          b.translate(0, 2.2, 0, () => b.pediment(30.5, 5.0, 13.5, C.greyLight, { trimColor: C.stoneLight }));
        });
      });
    },
  },
  {
    id: 'copenhagen-city-hall',
    cityId: 'copenhagen-indre-by',
    position: [-666.2, 314.2],
    yaw: 0.8463,
    camYaw: 1.2,
    frontYaw: 1.2,
    scaleNote:
      'National Romantic red-brick city hall courtyard wings (~78×98 m outer) with broad dark hip roofs, crenellated parapets, central arched entrance/oriels and 105.6 m clock tower at measured OSM offset.',
    references: [
      {
        title: 'Copenhagen City Hall (Martin Nyrop, 1892–1905, National Romantic style, sixth incarnation)',
        url: 'https://en.wikipedia.org/wiki/Copenhagen_City_Hall',
      },
      {
        title: 'OSM Rådhustårnet part at (-654.6, 280.0) height tag 105.6 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      // Stone plinth courtyard base (courtyard in middle left open).
      b.box(78, 1.2, 98, C.sandstoneDark);
      const wings = [
        { x: -2, z: -38, w: 76, d: 22, axis: 'x' },
        { x: -2, z: 38, w: 76, d: 22, axis: 'x' },
        { x: -29, z: 0, w: 22, d: 54, axis: 'z' },
        { x: 25.75, z: 0, w: 27.5, d: 54, axis: 'z' },
      ];
      for (const wing of wings) {
        b.translate(wing.x, 0, wing.z, () => {
          b.box(wing.w + 1.2, 2.0, wing.d + 1.2, C.sandstoneDark);
          b.translate(0, 2.0, 0, () => {
            b.box(wing.w, 22, wing.d, C.brick);
            // Ground arcade windows + 2 upper window tiers + pilasters on all 4 faces (incl. courtyard).
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.2,
              y: 2.2,
              winW: 2.5,
              winH: 5.0,
              frame: C.sandstone,
            });
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.2,
              y: 10.2,
              winW: 2.2,
              winH: 4.6,
              frame: C.sandstone,
            });
            windowsAllSides(b, wing.w, wing.d, {
              spacing: 5.2,
              y: 16.6,
              winW: 2.2,
              winH: 4.2,
              frame: C.sandstoneLight,
            });
            pilastersBetween(b, wing.w, wing.d, 0.2, 21.6, 5.2, 5.2, C.brickDark, 1.0);
            b.translate(0, 8.6, 0, () => b.box(wing.w + 0.5, 0.5, wing.d + 0.5, C.sandstone));
            b.translate(0, 22.0, 0, () => {
              b.box(wing.w + 1.8, 1.2, wing.d + 1.8, C.sandstoneLight);
              // Broad, dark hipped roofs sit behind the City Hall's distinctive crenellated brick parapets.
              b.translate(0, 1.2, 0, () => {
                const roofH = 5.5;
                if (wing.axis === 'x') b.hipRoof(wing.w + 0.8, roofH, wing.d + 0.8, C.slateDark);
                else b.hipRoofZ(wing.w + 0.8, roofH, wing.d + 0.8, C.slateDark);
                b.parapet(wing.w + 1.5, wing.d + 1.5, 1.35, 0.65, C.brick, { merlons: true });
                for (const sx of [-1, 1])
                  for (const sz of [-1, 1])
                    b.translate(sx * (wing.w / 2 - 1.0), 1.35, sz * (wing.d / 2 - 1.0), () =>
                      b.box(1.3, 1.5, 1.3, C.sandstone),
                    );
              });
            });
          });
        });
      }

      // East Rådhuspladsen front: deep central arch, gilded crest balcony, oriels and small copper-roof turrets.
      b.translate(39.55, 1.2, 0, () =>
        b.rotateY(Math.PI / 2, () => {
          b.box(5.6, 7.8, 0.35, C.brownDark);
          b.translate(0, 0, 0.48, () =>
            b.archWall(10.0, 8.8, 0.9, 5.6, 5.0, 2.4, C.brickDark, { trimColor: C.sandstone }),
          );
          b.translate(0, 9.1, 0.6, () => {
            b.box(8.2, 0.6, 2.0, C.sandstone);
            for (let i = -5; i <= 5; i++)
              b.translate(i * 0.65, 0.6, 0.8, () => b.box(0.2, 1.0, 0.2, C.bronzeDark));
            b.translate(0, 1.7, 0, () => {
              b.box(2.8, 2.2, 0.65, C.goldDark);
              b.translate(0, 2.0, 0, () => b.figure(2.4, C.gold));
            });
          });
        }),
      );
      for (const oz of [-25, 25]) {
        b.translate(40.2, 10.2, oz, () =>
          b.rotateY(Math.PI / 2, () => {
            b.box(5.0, 5.4, 2.4, C.brickDark);
            for (const wx of [-1.55, 0, 1.55])
              b.translate(wx, 0.65, 1.22, () => b.box(1.05, 3.7, 0.25, C.glassDark));
            b.translate(0, 5.4, 0, () => {
              b.box(5.8, 0.5, 3.1, C.sandstone);
              b.translate(0, 0.5, 0, () => b.hipRoof(5.8, 2.2, 3.2, C.patina));
            });
            for (const sx of [-1, 1]) b.beam([sx * 1.8, -2.0, -0.2], [sx * 1.8, 0, 1.0], 0.6, C.sandstone);
          }),
        );
      }
      for (const pz of [-30, 43]) {
        b.translate(36.0, 25.0, pz, () => {
          b.cylinder(1.3, 3.5, 8, C.brick);
          b.translate(0, 3.5, 0, () => {
            b.cylinder(1.6, 0.45, 8, C.sandstone);
            b.translate(0, 0.45, 0, () => {
              b.cylinder(1.55, 4.8, 8, C.patina, { rTop: 0.08 });
              b.translate(0, 4.7, 0, () => b.cylinder(0.12, 1.0, 8, C.goldDark, { rTop: 0.03 }));
            });
          });
        });
      }

      // Prominent clock tower at measured OSM local offset (33.3, -14) rising to ~105.6 m.
      const [tx, tz] = toLocal(-654.6, 280.0, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(14, 3, 14, C.sandstoneDark);
        b.translate(0, 3, 0, () => {
          b.box(12.2, 68, 12.2, C.brick);
          cornerStrips(b, 12.2, 12.2, 0, 68, C.sandstone, 1.3);
          for (const side of ['front', 'back', 'left', 'right'])
            for (const wy of [28, 42, 55])
              facadeWindows(b, {
                count: 2,
                spacing: 4.0,
                y: wy,
                winW: 1.5,
                winH: 8.5,
                side,
                extent: 6.1,
                frame: C.sandstone,
              });
          b.translate(0, 68, 0, () => {
            b.box(13.8, 1.2, 13.8, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              // Clock stage at y ~ 72.2..82.2 (clock centre ~77.2 within 70–80 m).
              b.box(12.2, 10, 12.2, C.brick);
              cornerStrips(b, 12.2, 12.2, 0, 10, C.sandstone, 1.4);
              clock4(b, 5.0, 6.05, 3.5, C.gold, C.cream);
              b.translate(0, 10, 0, () => {
                b.box(14.2, 1.2, 14.2, C.stoneLight);
                b.translate(0, 1.2, 0, () => {
                  // Open belfry gallery with corner pinnacles + steep pyramidal dark copper roof.
                  belfryGallery(b, 0, 12.8, 7.0, C.patinaDark, C.slateLight);
                  b.translate(0, 7.0, 0, () => {
                    b.box(14.6, 1.2, 14.6, C.stoneLight);
                    b.translate(0, 1.2, 0, () => {
                      b.pyramid(13.4, 12.0, 13.4, C.patinaDark);
                      b.translate(0, 11.9, 0, () => {
                        b.cylinder(0.65, 1.2, 8, C.gold, { rTop: 0.35 });
                        b.translate(0, 1.1, 0, () => b.cross(1.55, C.gold));
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });
    },
  },
];
