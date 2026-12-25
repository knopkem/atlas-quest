/** Curated architectural model specifications for copenhagen-indre-by. Authored in metres, Y-up. */
import { C, clock4, helixStairs, steppedGable, toLocal } from './common.mjs';

/** Continuous 4-strand corkscrew dragon spire: helical ropes of overlapping blocks around a patina core. */
function dragonCorkscrewSpire(b, y0, bodyH, rBase) {
  const rcBottom = rBase * 0.62,
    rcTop = 0.22;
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
      const s = Math.max(0.34, rBase * 0.38 * (1 - 0.78 * t));
      const r = rc + s * 0.18;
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
      'Brick Round Tower (Rundetaarn) with balustraded observatory platform at 34.8 m and small dark copper observatory cap to ~41 m, attached to Trinitatis hall.',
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
              b.prismGable(23.6, 7.0, 19.8, C.tileRed, { axis: 'z', gableColor: C.brick }),
            );
            // Stepped gable on outward +z gable end, backed by the prism gable triangle.
            b.translate(0, 0, 11.55, () => steppedGable(b, 18.2, 7.4, 1.5, C.brick));
            b.translate(0, 7.3, 11.55, () => b.cross(1.8, C.sandstoneLight));
            // Matching stepped gable on inner gable end (-z) above tower-side roofline is omitted
            // where tower overlaps; rear gable peak finial sits on ridge.
          });
        });
      });

      // Round Tower red-brick cylinder with light stone string courses.
      b.cylinder(8.7, 1.2, 32, C.sandstoneDark);
      b.translate(0, 1.2, 0, () => b.cylinder(8.2, 32.3, 32, C.brick));
      for (const y of [6.5, 13, 19.5, 26]) {
        b.translate(0, y, 0, () => b.cylinder(8.32, 0.5, 32, C.sandstoneLight));
      }
      // Small windows around the circumference (spiral rhythm of the interior ramp), flush on wall.
      for (let i = 0; i < 18; i++) {
        const a = i * 0.92;
        const wy = 3.2 + i * 1.62;
        b.rotateY(a, () => {
          b.translate(0, wy, 8.12, () => b.box(1.4, 1.85, 0.3, C.sandstoneLight));
          b.translate(0, wy + 0.18, 8.2, () => b.box(1.0, 1.45, 0.3, C.glassDark));
        });
      }
      // Upper pilaster-like stone accents below cornice.
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        b.rotateY(a, () => b.translate(0, 29.8, 8.14, () => b.box(0.8, 3.4, 0.25, C.sandstone)));
      }

      // Cornice, platform floor, hollow balustrade parapet with merlon piers and dark copper cap.
      b.translate(0, 33.5, 0, () => {
        b.cylinder(9.15, 1.2, 32, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.cylinder(8.8, 0.3, 32, C.sandstone);
          // Hollow parapet ring (lathe closed profile) from platform floor upward.
          b.translate(0, 0.25, 0, () =>
            b.lathe(
              [
                [7.95, 0],
                [8.85, 0],
                [8.85, 2.3],
                [7.95, 2.3],
                [7.95, 0],
              ],
              32,
              C.sandstoneLight,
            ),
          );
          for (let i = 0; i < 16; i++) {
            const a = (i * Math.PI * 2) / 16;
            b.rotateY(a, () => b.translate(0, 2.5, 8.4, () => b.box(1.15, 0.75, 0.95, C.stoneLight)));
          }
          // Small observatory structure and truncated dark copper cone with gold band.
          b.translate(-1.0, 0.3, -0.6, () => {
            b.cylinder(3.8, 2.7, 16, C.sandstoneLight);
            b.translate(0, 2.7, 0, () => {
              b.cylinder(4.15, 2.8, 16, C.patinaDark, { rTop: 2.45 });
              b.translate(0, 2.75, 0, () => b.cylinder(2.55, 0.45, 16, C.gold));
              b.translate(0, 3.15, 0, () => b.cylinder(0.22, 0.95, 8, C.gold, { rTop: 0.05 }));
            });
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
      'Dutch Renaissance bourse hall (~124×25 m) with Dutch gable dormers on both roof slopes and historic four-dragon-tail twisted copper spire to 56 m at centre-east tower.',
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
        windowsAllSides(b, 122, 22, { spacing: 5.3, y: 8.4, winW: 2.2, winH: 4.6, frame: C.sandstoneLight });
        pilastersBetween(b, 122, 22, 0.2, 13.7, 5.3, 5.3, C.sandstone, 0.85);
        b.translate(0, 14.1, 0, () => {
          b.box(123.6, 0.9, 23.4, C.sandstoneLight);

          // Steep red tile pitched roof: ridge along x at local z = 0 (y base = 15.5, ridge = 24.0).
          b.translate(0, 0.9, 0, () => {
            const roofBase = 0;
            const roofH = 8.5;
            const roofD = 24;
            b.prismGable(123, roofH, roofD, C.tileRed, { axis: 'x', gableColor: C.brick });

            // Dutch gable dormers on BOTH slopes (+z and -z), bases embedded into roof slope.
            for (const sideSign of [1, -1]) {
              for (let x = -55; x <= 56; x += 7.4) {
                if (Math.abs(x - spireX) < 8.5) continue;
                const dz = sideSign * 8.2;
                const d = 3.2;
                const dzOut = dz + sideSign * (d / 2 - 0.15);
                const surfY = roofBase + roofH * (1 - Math.abs(dzOut) / (roofD / 2));
                placeDormer(
                  b,
                  x,
                  surfY - 1.25,
                  dz,
                  sideSign > 0 ? 0 : Math.PI,
                  3.5,
                  4.4,
                  3.2,
                  C.terracotta,
                  C.tileRed,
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
          // Octagonal spire foot drum above cornice (also supports the 4 dragon necks at base).
          b.translate(0, 1.2, 0, () => {
            b.cylinder(6.2, 2.6, 8, C.brickDark);
            b.translate(0, 2.4, 0, () => {
              b.cylinder(5.8, 0.7, 8, C.patinaDark);
            });
          });
          // Corkscrew dragon-tail spire from absolute y = 28.0 to ~56.0 m (local y0 = 1.2 above cornice).
          const y0 = 1.2;
          const bodyH = 24.6;
          dragonCorkscrewSpire(b, y0, bodyH, 5.5);
          // Finial rod + gold ball + cross on spire tip.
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
      'Palace courtyard wings (~88×84 m outer envelope) with verdigris copper hip roofs and tall square central palace tower to ~106 m at measured OSM tower offset.',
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
            b.box(wing.w, 23, wing.d, C.brick);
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
            pilastersBetween(b, wing.w, wing.d, 0.2, 22.6, 5.6, 5.6, C.terracotta, 1.0);
            b.translate(0, 9.0, 0, () => b.box(wing.w + 0.4, 0.5, wing.d + 0.4, C.sandstoneLight));
            b.translate(0, 16.5, 0, () => b.box(wing.w + 0.4, 0.5, wing.d + 0.4, C.sandstoneLight));
            b.translate(0, 23, 0, () => {
              b.box(wing.w + 1.8, 1.2, wing.d + 1.8, C.stoneLight);
              b.translate(0, 1.2, 0, () => {
                if (wing.roofAxis === 'x') b.hipRoof(wing.w, 6.8, wing.d, C.patinaDark);
                else b.hipRoofZ(wing.w, 6.8, wing.d, C.patinaDark);
              });
            });
          });
        });
      }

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
      'Baroque ochre/red-brick church nave (~44×40 m) with dark copper pitched roof and 91 m tower with external spiral staircase on octagonal spire (tower at OSM offset).',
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
          b.box(43, 20.4, 39, C.ochreLight);
          windowsAllSides(b, 43, 39, {
            spacing: 6.0,
            y: 5.2,
            winW: 2.4,
            winH: 10.5,
            frame: C.sandstoneLight,
          });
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
                    C.ochreLight,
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
          b.box(13, 41.0, 13, C.ochreLight);
          // Red brick corner pilasters and stone bands.
          cornerStrips(b, 13, 13, 0, 41.0, C.brick, 1.5);
          b.translate(0, 20.5, 0, () => b.box(13.4, 0.7, 13.4, C.sandstoneLight));
          // Clock faces mid-tower and tall arched belfry louvres above on all 4 sides.
          clock4(b, 14.0, 6.45, 2.35, C.goldDark, C.cream);
          for (const side of ['front', 'back', 'left', 'right']) {
            facadeWindows(b, {
              count: 2,
              spacing: 4.2,
              y: 26.0,
              winW: 2.4,
              winH: 10.5,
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
                // Tapered octagonal dark copper spire core + flush wrapping helical stairs.
                b.translate(0, 0.9, 0, () => {
                  const coreH = 37.4;
                  b.cylinder(5.6, coreH, 8, C.slateDark, { rTop: 1.05 });
                  // helixStairs starts at y0 = 0.4 above core base (y=0.4) and winds 36.4m up.
                  // Stairs centre radius r_stair is matched so inner edge (0.88*r_stair) stays inside core.
                  helixStairs(b, 0.4, 36.4, 5.35, 1.25, 3.5);
                  b.translate(0, coreH - 0.3, 0, () => {
                    b.cylinder(1.65, 0.8, 8, C.bronzeDark);
                    b.translate(0, 0.75, 0, () => {
                      b.dome(1.05, 1.2, 12, C.gold, { style: 'hemisphere' });
                      b.translate(0, 1.1, 0, () => b.cylinder(0.18, 1.2, 8, C.gold, { rTop: 0.04 }));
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
      'Baroque domed Marble Church (Frederik’s Church) with ~32 m dome span, full peristyle colonnaded drum, front pedimented portico and lantern/cross apex to ~73 m.',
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
        b.cylinder(18.0, 17.8, 32, C.sandstoneLight);
        for (let i = 0; i < 24; i++) {
          const aWin = ((i + 0.5) * Math.PI * 2) / 24;
          b.rotateY(aWin, () => {
            b.translate(0, 5.0, 17.96, () => b.box(2.7, 10.2, 0.3, C.stoneLight));
            b.translate(0, 5.3, 18.04, () => b.box(2.0, 9.5, 0.26, C.glassDark));
          });
        }
        // Peristyle colonnade: 24 columns from podium (y=0 relative) to y=17.8; caps support entablature.
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI * 2) / 24;
          b.rotateY(a, () =>
            b.translate(0, 0, 20.5, () =>
              b.column(0.86, 17.8, C.cream, { segments: 12, baseColor: C.stoneLight }),
            ),
          );
        }
        // Entablature ring directly on column tops (y = 17.8) and cornice.
        b.translate(0, 17.8, 0, () => {
          b.cylinder(22.3, 2.2, 32, C.stoneLight);
          b.translate(0, 2.2, 0, () => {
            b.cylinder(22.9, 0.8, 32, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              // Upper drum with arched drum windows and pilasters.
              b.cylinder(16.2, 10.5, 32, C.sandstoneLight);
              for (let i = 0; i < 20; i++) {
                const a = (i * Math.PI * 2) / 20;
                b.rotateY(a, () => b.translate(0, 2.2, 16.18, () => b.box(2.2, 6.2, 0.3, C.glassDark)));
                const ap = ((i + 0.5) * Math.PI * 2) / 20;
                b.rotateY(ap, () => b.translate(0, 0.2, 16.15, () => b.box(1.1, 10.2, 0.4, C.stoneLight)));
              }
              b.translate(0, 10.5, 0, () => {
                b.cylinder(17.4, 1.2, 32, C.stoneLight);
                b.translate(0, 1.2, 0, () => {
                  // Large ribbed patina dome (base y = 35.7 absolute).
                  b.dome(16.2, 23.5, 32, C.patina, { style: 'hemisphere' });
                  domeRibs(b, 16.2, 23.5, 0, 16, C.patinaDark, 0.5, 1.2);
                  // Lantern colonnade embedded on dome crown + patina cupola + gold cross.
                  b.translate(0, 21.1, 0, () => {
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
            b.column(1.08, 16.0, C.cream, { segments: 12, baseColor: C.stoneLight }),
          );
        b.translate(0, podiumY + 16.0, 0, () => {
          b.box(30.5, 2.2, 13.5, C.stoneLight);
          b.translate(0, 2.2, 0, () =>
            b.pediment(30.5, 5.0, 13.5, C.sandstoneLight, { trimColor: C.stoneLight }),
          );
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
      'National Romantic red-brick city hall courtyard wings (~78×98 m outer) with steep red-tile roofs, stepped brick gables and 105.6 m clock tower at measured OSM offset.',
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
              // Steep red-tile gable roofs with ridge along wing length.
              b.translate(0, 1.2, 0, () => {
                const roofBase = 2.0 + 22.0 + 1.2; // 25.2 absolute
                const roofH = 9.0;
                const span = wing.axis === 'x' ? wing.d + 0.8 : wing.w + 0.8;
                if (wing.axis === 'x')
                  b.prismGable(wing.w + 1.0, roofH, span, C.tileRed, { axis: 'x', gableColor: C.brick });
                else b.prismGable(wing.d + 0.8, roofH, span, C.tileRed, { axis: 'z', gableColor: C.brick });

                // Stepped brick gables flush on the vertical end gables of each wing.
                if (wing.axis === 'x') {
                  const gx = wing.w / 2 + 0.5 - 0.2;
                  for (const s of [-1, 1]) {
                    b.translate(s * gx, 0, 0, () =>
                      b.rotateY((s * Math.PI) / 2, () => {
                        steppedGable(b, span - 1.2, roofH + 0.8, 1.5, C.brick);
                        b.translate(0, roofH + 0.8, 0, () => b.box(1.1, 0.9, 1.4, C.sandstoneLight));
                      }),
                    );
                  }
                } else {
                  const gz = wing.d / 2 + 0.4 - 0.2;
                  for (const s of [-1, 1]) {
                    b.translate(0, 0, s * gz, () =>
                      b.rotateY(s > 0 ? 0 : Math.PI, () => {
                        steppedGable(b, span - 1.2, roofH + 0.8, 1.5, C.brick);
                        b.translate(0, roofH + 0.8, 0, () => b.box(1.1, 0.9, 1.4, C.sandstoneLight));
                      }),
                    );
                  }
                }

                // Small embedded roof dormers on the two slopes (brick bodies, slate/tile caps, no white spikes).
                const halfSpan = span / 2;
                if (wing.axis === 'x') {
                  for (const sideSign of [1, -1]) {
                    for (let x = -wing.w / 2 + 7; x <= wing.w / 2 - 7; x += 8.2) {
                      const dz = sideSign * (halfSpan * 0.62);
                      const d = 2.6;
                      const dzOut = dz + sideSign * (d / 2 - 0.1);
                      const surfY = roofH * (1 - Math.abs(dzOut) / halfSpan);
                      placeDormer(
                        b,
                        x,
                        surfY - 1.0,
                        dz,
                        sideSign > 0 ? 0 : Math.PI,
                        2.8,
                        3.4,
                        d,
                        C.brick,
                        C.tileRed,
                      );
                    }
                  }
                } else {
                  for (const sideSign of [1, -1]) {
                    for (let z = -wing.d / 2 + 7; z <= wing.d / 2 - 7; z += 8.2) {
                      // Keep clear of square clock tower footprint on east wing (x ~ 33.3, z ~ -14).
                      const worldX = wing.x + sideSign * (halfSpan * 0.62);
                      if (Math.abs(worldX - 33.3) < 9 && Math.abs(z - -14) < 10) continue;
                      const dx = sideSign * (halfSpan * 0.62);
                      const d = 2.6;
                      const dxOut = dx + sideSign * (d / 2 - 0.1);
                      const surfY = roofH * (1 - Math.abs(dxOut) / halfSpan);
                      placeDormer(
                        b,
                        dx,
                        surfY - 1.0,
                        z,
                        sideSign > 0 ? Math.PI / 2 : -Math.PI / 2,
                        2.8,
                        3.4,
                        d,
                        C.brick,
                        C.tileRed,
                      );
                    }
                  }
                }
              });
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
                  belfryGallery(b, 0, 12.8, 7.0, C.brick, C.sandstoneLight);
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
