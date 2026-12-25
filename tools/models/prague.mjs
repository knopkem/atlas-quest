/** Curated architectural model specifications for prague-old-town. Authored in metres, Y-up. */
import { C, discOnZ, roseWindow, clockFace, clock4 } from './common.mjs';

/** Draw geometry on a wall face (`side` of a box with half-extent `extent`), origin on wall plane at (u, y), +z outward. */
function onWall(b, side, extent, u, y, fn) {
  if (side === 'front') b.translate(u, y, extent, fn);
  else if (side === 'back') b.translate(-u, y, -extent, () => b.rotateY(Math.PI, fn));
  else if (side === 'right') b.translate(extent, y, -u, () => b.rotateY(Math.PI / 2, fn));
  else b.translate(-extent, y, u, () => b.rotateY(-Math.PI / 2, fn));
}

/** Place geometry on a polygonal drum face: `a` is angle in XZ (cos a, sin a), `r` is face apothem distance. */
function radial(b, r, y, a, fn) {
  b.rotateY(Math.PI / 2 - a, () => b.translate(0, y, r, fn));
}

/** Classical framed window in local wall coordinates (wall face at z=0, outward +z, base at y=0). */
function localFramedWindow(b, y, w, h, glass = C.glass, frame = C.stoneLight, mullions = true) {
  b.translate(0, y - 0.3, 0.1, () => b.box(w + 0.65, 0.3, 0.44, frame));
  b.translate(0, y + h, 0.06, () => b.box(w + 0.55, 0.3, 0.36, frame));
  for (const s of [-1, 1]) b.translate(s * (w / 2 + 0.15), y, 0.05, () => b.box(0.32, h, 0.34, frame));
  b.translate(0, y, -0.02, () => b.box(w, h, 0.26, glass));
  if (mullions) {
    b.translate(0, y, 0.1, () => b.box(0.12, h, 0.12, frame));
    b.translate(0, y + h * 0.58, 0.1, () => b.box(w, 0.12, 0.12, frame));
  }
}

function framedWindow(b, side, extent, u, y, w, h, glass = C.glass, frame = C.stoneLight) {
  onWall(b, side, extent, u, y, () => localFramedWindow(b, 0, w, h, glass, frame));
}

/** Gothic pointed lancet with stone surround, hood mould and mullion (local wall frame, base at y=0). */
function localGothicWindow(b, y, w, h, glass = C.glass, frame = C.stoneLight) {
  const headH = w * 0.55;
  const bh = h - headH;
  b.translate(0, y - 0.3, 0.1, () => b.box(w + 0.7, 0.3, 0.46, frame));
  b.translate(0, y, -0.02, () => b.box(w, bh, 0.26, glass));
  b.translate(0, y + bh, -0.02, () => b.prismGable(0.26, headH, w, glass, { axis: 'z' }));
  for (const s of [-1, 1]) {
    b.translate(s * (w / 2 + 0.15), y, 0.05, () => b.box(0.32, bh + 0.08, 0.34, frame));
    b.beam([s * (w / 2 + 0.28), y + bh - 0.12, 0.1], [0, y + h + 0.26, 0.1], 0.3, frame);
  }
  b.translate(0, y, 0.1, () => b.box(0.13, bh, 0.12, frame));
  b.translate(0, y + bh * 0.6, 0.1, () => b.box(w, 0.13, 0.12, frame));
}

function gothicWindow(b, side, extent, u, y, w, h, glass = C.glass, frame = C.stoneLight) {
  onWall(b, side, extent, u, y, () => localGothicWindow(b, 0, w, h, glass, frame));
}

/** Round / horseshoe arch window with real stone arch soffit, recessed glass and columns (local wall frame). */
function localArchWindow(b, y, w, h, glass = C.glass, frame = C.stoneLight, moorish = false) {
  const archRise = moorish ? w * 0.62 : w * 0.5;
  const springY = Math.max(0.8, h - archRise);
  b.translate(0, y - 0.3, 0.12, () => b.box(w + 1.0, 0.3, 0.5, frame));
  b.translate(0, y, 0.0, () => b.box(w + 0.06, h - 0.06, 0.26, glass));
  b.translate(0, y, 0.2, () =>
    b.archWall(w + 1.0, h + 0.35, 0.5, w, springY, archRise, frame, {
      trimColor: moorish ? C.goldDark : C.sandstoneDark,
    }),
  );
  if (moorish) {
    for (const s of [-1, 1])
      b.translate(s * (w / 2 - 0.12), y, 0.24, () =>
        b.column(0.14, springY, C.cream, { segments: 8, baseColor: frame }),
      );
  }
  b.translate(0, y, 0.12, () => b.box(0.12, springY, 0.12, frame));
  b.translate(0, y + springY * 0.62, 0.12, () => b.box(w, 0.12, 0.12, frame));
}

function archWindow(b, side, extent, u, y, w, h, glass = C.glass, frame = C.stoneLight, moorish = false) {
  onWall(b, side, extent, u, y, () => localArchWindow(b, 0, w, h, glass, frame, moorish));
}

/** Dormer embedded into a gable roof slope; ridge along local x at y = roofBaseY, spanD across z. sideSign = ±1 slope. */
function gableDormer(b, sideSign, x, dzPos, roofBaseY, roofH, spanD, wD, dD, colWall, colRoof) {
  const halfSpan = spanD / 2;
  const zFrontDist = dzPos + dD / 2;
  const zBackDist = dzPos - dD / 2;
  const surfFront = roofH * Math.max(0, 1 - zFrontDist / halfSpan);
  const surfBack = roofH * Math.max(0, 1 - zBackDist / halfSpan);
  const baseRel = Math.max(0.3, surfFront - 1.2);
  const hEff = Math.max(3.6, surfBack - baseRel + 1.35);
  const zc = sideSign * dzPos;
  const yBase = roofBaseY + baseRel;
  b.translate(x, yBase, zc, () => b.box(wD, hEff, dD, colWall));
  b.translate(x, yBase + hEff, zc, () =>
    b.rotateY(sideSign === 1 ? 0 : Math.PI, () =>
      b.prismGable(dD + 0.35, 1.2, wD + 0.4, colRoof, { axis: 'z', gableColor: colWall }),
    ),
  );
  const yWin = surfFront + 0.45 - baseRel;
  const winH = Math.max(1.2, hEff - yWin - 1.2);
  b.translate(x, yBase, sideSign * (dzPos + dD / 2), () =>
    b.rotateY(sideSign === 1 ? 0 : Math.PI, () =>
      localFramedWindow(b, yWin, Math.min(1.7, wD - 0.7), winH, C.glass, colWall, false),
    ),
  );
}

/** Square truncated pyramid (frustum) with axis-aligned flat sides and flat square top of half-width halfTop. */
function squareFrustum(b, halfBottom, halfTop, h, col) {
  b.rotateY(Math.PI / 4, () =>
    b.cylinder(halfBottom * Math.SQRT2, h, 4, col, { rTop: halfTop * Math.SQRT2 }),
  );
}

/** Ribs along a hemisphere dome surface (base at current y=0). */
function domeRibs(b, radius, height, count, col) {
  const segs = 5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    for (let j = 0; j < segs; j++) {
      const t0 = (j / segs) * (Math.PI / 2 - 0.05);
      const t1 = ((j + 1) / segs) * (Math.PI / 2 - 0.05);
      const p0 = [
        (radius + 0.05) * Math.cos(t0) * Math.cos(a),
        height * Math.sin(t0),
        (radius + 0.05) * Math.cos(t0) * Math.sin(a),
      ];
      const p1 = [
        (radius + 0.05) * Math.cos(t1) * Math.cos(a),
        height * Math.sin(t1),
        (radius + 0.05) * Math.cos(t1) * Math.sin(a),
      ];
      b.beam(p0, p1, 0.26, col);
    }
  }
}

/** Smooth segmental Baroque curved gable built from stacked slices (base at current y). */
function curvedPediment(b, w, h, d, col) {
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const sw = Math.max(0.8, w * Math.sqrt(Math.max(0.02, 1 - t * t)));
    b.translate(0, (i * h) / steps, 0, () => b.box(sw, h / steps + 0.04, d, col));
  }
}

export default [
  {
    id: 'old-town-hall-tower',
    cityId: 'prague-old-town',
    position: { x: -9.3, z: 83.8 },
    yaw: 0,
    height: 70.5,
    expectedHeight: 70,
    footprint: [25, 20],
    quizCamera: { yaw: 0.82, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 31 },
    explorerCamera: { yaw: 0.4, zoomIndex: 1, targetHeight: 30 },
    references: [
      { title: 'Old Town Hall (Prague)', url: 'https://en.wikipedia.org/wiki/Old_Town_Hall_(Prague)' },
      {
        title: 'OSM Radniční věž footprint (way 391354925 / building parts, height tags 52–60 m plus roof)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '70.5 m Gothic tower with an ashlar shaft, large plain clock dials below the arcaded gallery, truncated slate roof with dormers, corner pinnacles and paired finials; astronomical clock and chapel oriel at the base.',
    build(b) {
      // Ashlar shaft. Fine mortar courses and alternating joints keep the large stone
      // surfaces from reading as a featureless concrete extrusion.
      b.box(11.9, 1.0, 11.9, C.sandstoneDark);
      b.box(10.8, 46.0, 10.8, C.sandstone);
      for (const side of ['front', 'back', 'left', 'right']) {
        for (let course = 1; course < 32; course++) {
          const y = 1.0 + course * 1.12;
          onWall(b, side, 5.43, 0, y, () => b.box(10.55, 0.055, 0.07, C.sandstoneDark));
          for (let j = -2; j <= 2; j++) {
            const u = j * 2.05 + (course % 2 ? 0.95 : 0);
            if (Math.abs(u) < 4.9)
              onWall(b, side, 5.44, u, y - 1.05, () => b.box(0.045, 1.0, 0.07, C.tanDark));
          }
        }
      }
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.translate(sx * 5.25, 1, sz * 5.25, () => b.box(0.65, 44.5, 0.65, C.sandstoneLight));
      for (const y of [18.5, 34.8, 46.0])
        b.translate(0, y, 0, () => b.box(11.5, 0.4, 11.5, C.sandstoneLight));

      // Large plain clock dials immediately below the gallery, as in the reference view.
      clock4(b, 41.1, 5.48, 2.15, C.sandstoneDark, C.cream);
      for (const side of ['front', 'back', 'left', 'right']) {
        archWindow(b, side, 5.46, 0, 36.5, 0.95, 2.1, C.slateDark, C.sandstoneLight);
        gothicWindow(b, side, 5.45, 0, 23.5, 0.8, 3.0, C.glassDark, C.sandstoneLight);
      }

      // The astronomical clock belongs at the base on the opposite elevation. Both dials,
      // the Gothic canopy and flanking sculpted figures are modelled rather than painted on.
      b.translate(0, 5.0, -5.52, () =>
        b.rotateY(Math.PI, () => {
          b.box(8.8, 13.5, 0.8, C.sandstoneLight);
          discOnZ(b, 0.48, 8.8, 2.65, { frame: C.gold, face: C.glass, depth: 0.42, spokes: 12 });
          discOnZ(b, 0.48, 3.4, 1.75, { frame: C.gold, face: C.patinaDark, depth: 0.36, spokes: 12 });
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            b.translate(Math.cos(a) * 1.45, 8.8 + Math.sin(a) * 1.45, 1.02, () =>
              b.box(0.22, 0.22, 0.12, C.gold),
            );
          }
          b.translate(0, 13.5, 0.1, () =>
            b.prismGable(0.8, 2.4, 7.4, C.slate, { axis: 'z', gableColor: C.sandstoneLight }),
          );
          for (const s of [-1, 1]) {
            b.translate(s * 3.95, 0.8, 0.5, () => {
              b.box(0.8, 7.2, 0.75, C.sandstone);
              b.translate(0, 3.2, 0.45, () => b.figure(2.3, C.sandstoneDark));
              b.translate(0, 7.2, 0, () => b.cylinder(0.48, 2.3, 6, C.stoneLight, { rTop: 0.05 }));
            });
          }
        }),
      );

      // Gothic chapel oriel attached to the tower foot, including its steep slate roof,
      // pointed windows, pinnacles and carved portal.
      b.translate(-8.0, 0, 1.0, () => {
        b.box(8.0, 1.0, 11.0, C.sandstoneDark);
        b.box(7.6, 14.2, 10.6, C.sandstone);
        b.translate(0, 14.2, 0, () =>
          b.prismGable(11.0, 8.0, 8.2, C.slate, { axis: 'z', gableColor: C.sandstoneLight }),
        );
        for (const side of ['front', 'back', 'left']) {
          const extent = side === 'left' ? 3.82 : 5.32;
          gothicWindow(b, side, extent, 0, 4.0, 2.5, 8.4, C.glassDark, C.stoneLight);
          for (const u of [-2.6, 2.6]) {
            onWall(b, side, extent, u, 0.8, () => {
              b.box(0.7, 14.8, 0.75, C.sandstoneLight);
              b.translate(0, 14.8, 0, () => b.cylinder(0.52, 4.4, 6, C.slate, { rTop: 0.04 }));
            });
          }
        }
        b.translate(0, 21.9, 0, () => b.cross(2.0, C.gold));
      });

      // Open arcaded observation gallery with a pronounced cornice and stone balustrade.
      b.translate(0, 46.4, 0, () => {
        b.box(12.5, 0.8, 12.5, C.sandstoneLight);
        b.translate(0, 0.8, 0, () => {
          b.box(9.4, 4.4, 9.4, C.sandstoneDark);
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            b.rotateY(rot, () => {
              for (const x of [-4.35, -1.45, 1.45, 4.35]) {
                b.translate(x, 0, 5.65, () =>
                  b.archWall(3.0, 4.4, 0.7, 1.9, 2.5, 1.15, C.sandstoneLight, { trimColor: C.stoneLight }),
                );
              }
              b.translate(0, 0.15, 5.85, () => b.box(12.0, 0.45, 0.35, C.sandstoneLight));
            });
          }
          b.translate(0, 4.4, 0, () => b.box(12.8, 0.65, 12.8, C.sandstoneLight));
        });
      });

      // Broad truncated slate roof with small dormers. There is no central church-like spire.
      b.translate(0, 52.25, 0, () => squareFrustum(b, 6.15, 2.15, 12.05, C.slate));
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.beam([sx * 6.05, 52.35, sz * 6.05], [sx * 2.12, 64.25, sz * 2.12], 0.16, C.slateLight);
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => {
          b.translate(0, 56.8, 4.35, () => {
            b.box(1.9, 2.3, 0.85, C.sandstoneLight);
            localGothicWindow(b, 0.25, 1.05, 1.65, C.glassDark, C.stoneLight);
            b.translate(0, 2.3, 0, () => b.prismGable(1.1, 1.1, 2.2, C.slate, { axis: 'z' }));
          });
        });
      }
      b.translate(0, 64.25, 0, () => b.box(4.4, 0.25, 4.4, C.slateLight));

      // Slender corner pinnacles around the gallery.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 5.55, 47.0, sz * 5.55, () => {
            b.box(0.95, 7.0, 0.95, C.sandstoneLight);
            b.translate(0, 7.0, 0, () => {
              b.cylinder(0.72, 8.2, 8, C.slate, { rTop: 0.04 });
              b.translate(0, 8.0, 0, () => b.cylinder(0.09, 1.4, 6, C.gold, { rTop: 0.025 }));
            });
          });
        }
      }

      // Paired light finials on the flat roof crest reach the surveyed 70.5 m height.
      for (const x of [-1.45, 1.45]) {
        b.translate(x, 64.45, 0, () => {
          b.cylinder(0.16, 4.45, 8, C.cream, { rTop: 0.09 });
          b.translate(0, 3.85, 0, () => b.dome(0.32, 0.45, 10, C.white));
          b.translate(0, 5.35, 0, () => b.cylinder(0.07, 0.7, 8, C.gold, { rTop: 0.02 }));
        });
      }
    },
  },
  {
    id: 'church-of-our-lady-before-tyn',
    cityId: 'prague-old-town',
    position: { x: 135.75, z: 9.11 },
    yaw: -1.244,
    height: 80,
    expectedHeight: 80,
    footprint: [34, 56],
    quizCamera: { yaw: -1.1, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 38 },
    explorerCamera: { yaw: -0.85, zoomIndex: 0, targetHeight: 32 },
    references: [
      {
        title: 'Church of Our Lady before Týn (80 m towers, eight smaller spires per tower in two layers)',
        url: 'https://en.wikipedia.org/wiki/Church_of_Our_Lady_before_T%C3%BDn',
      },
      {
        title: 'OSM building:part tower footprints at (-10.1, 20.9) and (10.1, 21.0) local metres',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Twin 80 m Gothic spires separated by 20.2 m matching measured OSM tower footprints; local origin on nave axis.',
    build(b) {
      // Hall nave: local z from -28 to +16, width 23 m (x ±11.5), walls to y=21.
      b.translate(0, 0, -6, () => {
        b.box(23, 21, 44, C.sandstoneLight);
        b.box(23.5, 1.4, 44.4, C.sandstoneDark);
        b.translate(0, 20.3, 0, () => b.box(23.8, 0.7, 44.5, C.stoneLight));
        // Steep red tile gable roof, ridge along local z (axis 'z': w along z, d along x), stone gables.
        b.translate(0, 21, 0, () => {
          b.prismGable(44.5, 16.5, 25.6, C.tileRed, { axis: 'z', gableColor: C.sandstoneLight });
          b.translate(0, 16.45, 0, () => b.box(0.7, 0.55, 44.6, C.brickDark));
          // Six embedded gable dormers on each side slope (rotate so ridge lies along local x).
          b.rotateY(Math.PI / 2, () => {
            for (const s of [-1, 1]) {
              for (const x of [-14, -7, 0, 7, 14]) {
                gableDormer(b, s, x, 7.6, 0, 16.5, 25.6, 2.3, 2.5, C.sandstoneLight, C.tileRed);
              }
            }
          });
        });

        // Stepped buttresses with pinnacles and tall Gothic pointed windows on BOTH long sides.
        for (const bz of [-19.5, -13.5, -7.5, -1.5, 4.5, 10.5, 16.5]) {
          for (const sx of [-1, 1]) {
            b.translate(sx * 11.5, 0, bz, () => {
              b.box(1.9, 13, 1.25, C.sandstone);
              b.translate(sx * 0.12, 13, 0, () => b.box(1.4, 8, 1.15, C.sandstone));
              b.translate(sx * 0.12, 21, 0, () => {
                b.cylinder(0.62, 2.2, 6, C.stoneLight);
                b.cylinder(0.72, 3.8, 6, C.slate, { rTop: 0.05 });
              });
            });
          }
        }
        for (const side of ['left', 'right']) {
          for (const u of [-16.5, -10.5, -4.5, 1.5, 7.5, 13.5]) {
            gothicWindow(b, side, 11.5, u, 5.5, 2.3, 11.5, C.glass, C.stoneLight);
          }
        }

        // Rear east gable and choir end at local z = -22 (world-local z = -28): rose window + lancet triplet.
        b.translate(0, 0, -22, () =>
          b.rotateY(Math.PI, () => {
            for (const u of [-5.5, 0, 5.5])
              gothicWindow(b, 'front', 0, u, 5.5, 2.2, 10.5, C.glass, C.stoneLight);
            roseWindow(b, -0.06, 28.0, 3.1, C.stoneLight, C.glass);
          }),
        );
        for (const sx of [-1, 1]) {
          b.translate(sx * 10.8, 0, -22.6, () => {
            b.box(1.5, 22, 1.6, C.sandstone);
            b.translate(0, 22, 0, () => b.cylinder(0.8, 4.5, 6, C.slate, { rTop: 0.05 }));
          });
        }
        b.translate(0, 37.1, -22.2, () => b.cross(2.8, C.gold));
      });

      // West front facade block recessed between the twin towers (front wall at z = 20.75).
      b.translate(0, 0, 18.5, () => {
        b.box(11.8, 24, 4.5, C.sandstoneLight);
        b.translate(0, 24, 0, () => {
          b.prismGable(4.8, 20, 12.4, C.slate, { axis: 'z', gableColor: C.sandstoneDark });
          discOnZ(b, 2.45, 7.0, 1.55, { frame: C.gold, face: C.ochreLight, depth: 0.28, spokes: 12 });
          b.translate(0, 19.4, 0, () => b.cross(3.2, C.goldDark));
          for (const sx of [-1, 1]) {
            for (const zz of [-1.8, 1.8]) {
              b.translate(sx * 4.6, 0, zz, () => {
                b.box(0.75, 11.0, 0.75, C.sandstoneDark);
                b.translate(0, 11.0, 0, () => b.cylinder(0.65, 7.5, 6, C.slate, { rTop: 0.04 }));
              });
            }
          }
        });
        // Portal with pointed stone arch on front face (z local +2.25).
        b.translate(0, 0, 2.25, () => {
          b.archWall(7.4, 10.8, 1.2, 4.3, 5.0, 3.4, C.sandstone, {
            shape: 'pointed',
            trimColor: C.sandstoneDark,
          });
          b.translate(0, 0, -0.1, () => b.box(4.0, 8.2, 0.5, C.brownDark));
        });
        gothicWindow(b, 'front', 2.25, 0, 8.2, 4.4, 14.6, C.glassDark, C.sandstoneDark);
        for (const u of [-4.2, 4.2])
          gothicWindow(b, 'front', 2.25, u, 13.5, 1.0, 6.5, C.glassDark, C.stoneLight);
        // Small pinnacle finials on gable shoulders.
        for (const sx of [-1, 1]) {
          b.translate(sx * 5.6, 24, 2.0, () => b.cylinder(0.6, 4.2, 6, C.stoneLight, { rTop: 0.06 }));
        }
      });

      // Twin Gothic towers at exact OSM part offsets (-10.1, 20.9) and (10.1, 21.0).
      for (const [tx, tz] of [
        [-10.1, 20.9],
        [10.1, 21.0],
      ]) {
        b.translate(tx, 0, tz, () => {
          b.box(9.8, 3, 9.8, C.sandstoneDark);
          b.translate(0, 3, 0, () => {
            b.box(8.6, 33, 8.6, C.sandstone);
            for (const side of ['front', 'back', 'left', 'right']) {
              for (let course = 0; course < 18; course++) {
                onWall(b, side, 4.32, 0, course * 1.75, () => b.box(8.35, 0.055, 0.07, C.tanDark));
              }
            }
            for (const y of [12.5, 25.5, 32.5])
              b.translate(0, y - 3, 0, () => b.box(9.2, 0.55, 9.2, C.stoneLight));
          });
          // Corner buttresses in two steps up to tower cornice.
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              b.translate(sx * 4.15, 0, sz * 4.15, () => {
                b.box(1.35, 22, 1.35, C.stoneLight);
                b.translate(0, 22, 0, () => b.box(1.05, 14, 1.05, C.stoneLight));
              });
            }
          }
          for (const side of ['front', 'back', 'left', 'right']) {
            gothicWindow(b, side, 4.3, 0, 6.5, 1.3, 6.0, C.glass, C.stoneLight);
            gothicWindow(b, side, 4.3, -1.85, 16, 1.15, 6.8, C.glass, C.stoneLight);
            gothicWindow(b, side, 4.3, 1.85, 16, 1.15, 6.8, C.glass, C.stoneLight);
            gothicWindow(b, side, 4.3, 0, 24.0, 2.35, 10.0, C.glassDark, C.sandstoneDark);
          }

          // Square open belfry gallery with stone tracery and dark recessed openings.
          b.translate(0, 36, 0, () => {
            b.box(10.2, 0.8, 10.2, C.sandstoneDark);
            b.translate(0, 0.8, 0, () => {
              b.box(8.7, 6.2, 8.7, C.sandstoneDark);
              for (const side of ['front', 'back', 'left', 'right']) {
                gothicWindow(b, side, 4.38, 0, 0.65, 2.0, 4.9, C.slateDark, C.sandstoneLight);
                for (const u of [-3.75, 3.75])
                  onWall(b, side, 4.48, u, 0, () => b.box(0.55, 6.1, 0.5, C.sandstoneLight));
              }
              b.translate(0, 6.2, 0, () => {
                b.box(10.5, 0.55, 10.5, C.sandstoneDark);
                b.parapet(10.2, 10.2, 0.75, 0.35, C.sandstoneLight);
              });
            });
          });

          // Layered central spire: a broad eight-sided skirt, stepped upper stages and a
          // long needle. Fine ribs and dormers preserve the characteristic Tyn silhouette.
          b.translate(0, 43.5, 0, () => {
            b.cylinder(5.0, 0.6, 8, C.sandstoneDark);
            b.translate(0, 0.6, 0, () => {
              b.lathe(
                [
                  [4.75, 0],
                  [4.15, 5.0],
                  [3.25, 10.0],
                  [2.25, 16.0],
                  [1.1, 25.0],
                  [0.22, 32.6],
                ],
                8,
                C.slate,
              );
              for (let i = 0; i < 8; i++) {
                const a = (i + 0.5) * (Math.PI / 4);
                b.beam(
                  [Math.cos(a) * 4.65, 0.1, Math.sin(a) * 4.65],
                  [Math.cos(a) * 3.2, 10.0, Math.sin(a) * 3.2],
                  0.16,
                  C.slateLight,
                );
                b.beam(
                  [Math.cos(a) * 3.2, 10.0, Math.sin(a) * 3.2],
                  [Math.cos(a) * 0.2, 32.4, Math.sin(a) * 0.2],
                  0.12,
                  C.slateLight,
                );
              }
              for (const i of [0, 2, 4, 6]) {
                const a = (i + 0.5) * (Math.PI / 4);
                radial(b, 3.7, 3.0, a, () => {
                  b.box(1.25, 3.0, 1.6, C.slate);
                  localGothicWindow(b, 0.35, 0.7, 1.8, C.glassDark, C.sandstoneDark);
                  b.translate(0, 3.0, 0, () => b.prismGable(1.8, 1.0, 1.4, C.slate, { axis: 'z' }));
                });
              }
            });
          });
          b.translate(0, 76.7, 0, () => {
            b.cylinder(0.16, 1.0, 8, C.goldDark, { rTop: 0.07 });
            b.translate(0, 0.2, 0, () => b.cross(3.1, C.gold));
          });

          // Four large corner spirelets and four smaller cardinal pinnacles per tower.
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              b.translate(sx * 4.4, 37.0, sz * 4.4, () => {
                b.box(1.35, 8.0, 1.35, C.sandstoneDark);
                gothicWindow(b, 'front', 0.7, 0, 2.0, 0.55, 3.2, C.glassDark, C.sandstoneLight);
                b.translate(0, 8.0, 0, () => {
                  b.cylinder(1.12, 11.5, 8, C.slate, { rTop: 0.05 });
                  b.translate(0, 11.2, 0, () => b.cylinder(0.08, 1.8, 6, C.goldDark, { rTop: 0.02 }));
                });
              });
            }
          }
          for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
            b.translate(Math.cos(a) * 3.75, 48.0, Math.sin(a) * 3.75, () => {
              b.cylinder(0.68, 3.2, 8, C.sandstoneDark);
              b.translate(0, 3.2, 0, () => {
                b.cylinder(0.85, 9.0, 8, C.slate, { rTop: 0.04 });
                b.translate(0, 8.8, 0, () => b.cylinder(0.07, 1.4, 6, C.goldDark, { rTop: 0.02 }));
              });
            });
          }
        });
      }
    },
  },
  {
    id: 'st-nicholas-church-old-town',
    cityId: 'prague-old-town',
    position: { x: -62, z: -10 },
    yaw: 0.19,
    height: 45.55,
    expectedHeight: 45,
    footprint: [37, 27],
    quizCamera: { yaw: 0.62, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 1.1, zoomIndex: 1, targetHeight: 20 },
    references: [
      {
        title: 'St. Nicholas Church (Staré Město)',
        url: 'https://en.wikipedia.org/wiki/St._Nicholas_Church_(Star%C3%A9_M%C4%9Bsto)',
      },
      {
        title:
          'OSM church footprint and bundled street reference: paired west towers, rounded apse and recessed crossing dome',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Dientzenhofer Baroque church with paired ornate green-topped front towers, warm stucco facades, rounded apse, red roofs and a recessed patinated crossing dome.',
    build(b) {
      // Warm stucco nave and rounded apse. Red roofs and the paired front towers dominate
      // the supplied street view; the crossing dome remains comparatively small and recessed.
      b.box(30, 15.2, 22, C.ochrePale);
      b.box(30.5, 0.9, 22.5, C.sandstoneLight);
      for (const y of [1.2, 6.4, 14.5]) b.translate(0, y, 0, () => b.box(30.6, 0.45, 22.6, C.stoneLight));
      b.translate(0, 15.2, 0, () => b.hipRoofZ(30.0, 6.2, 21.8, C.tileRed));
      b.translate(0, 0, -9.0, () => {
        b.cylinder(7.0, 13.8, 20, C.ochrePale);
        b.translate(0, 13.8, 0, () => b.cylinder(7.5, 5.3, 20, C.tileRed, { rTop: 0.3 }));
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + (i * Math.PI) / 6;
          radial(b, 6.65, 4.0, a, () => localArchWindow(b, 0, 1.6, 6.5, C.glassDark, C.stoneLight));
          radial(b, 6.85, 0.8, a + Math.PI / 12, () => b.box(0.55, 12.2, 0.35, C.stoneLight));
        }
      });
      for (const side of ['left', 'right']) {
        for (const u of [-7.5, -2.5, 2.5, 7.5]) {
          archWindow(b, side, 15.03, u, 2.1, 1.5, 3.1, C.glassDark, C.stoneLight);
          archWindow(b, side, 15.03, u, 7.4, 1.85, 5.6, C.glassDark, C.stoneLight);
          onWall(b, side, 15.08, u + 2.35, 1.0, () => b.box(0.65, 13.4, 0.38, C.stoneLight));
        }
      }

      // Curved central Baroque front with layered portal, niches and sculpture.
      b.translate(0, 0, 11.0, () => {
        b.box(14.8, 18.5, 1.3, C.ochrePale);
        for (const x of [-6.4, -3.5, 3.5, 6.4]) {
          b.translate(x, 0.8, 0.75, () => {
            b.column(0.38, 16.4, C.stoneLight, { segments: 12, baseColor: C.sandstoneLight });
            b.translate(0, 15.9, 0, () => b.box(1.15, 0.55, 0.8, C.white));
          });
        }
        archWindow(b, 'front', 0.72, 0, 0.7, 3.0, 6.3, C.brownDark, C.stoneLight);
        for (const x of [-4.6, 4.6]) {
          archWindow(b, 'front', 0.72, x, 2.1, 1.4, 4.3, C.glassDark, C.stoneLight);
          archWindow(b, 'front', 0.72, x, 9.0, 1.55, 5.3, C.glassDark, C.stoneLight);
          b.translate(x, 13.8, 1.1, () => b.figure(2.4, C.sandstoneLight));
        }
        archWindow(b, 'front', 0.72, 0, 9.1, 2.0, 5.6, C.glassDark, C.stoneLight);
        b.translate(0, 18.5, 0, () => {
          b.box(15.8, 0.65, 1.9, C.stoneLight);
          b.translate(0, 0.65, 0, () => curvedPediment(b, 14.8, 4.6, 1.4, C.ochrePale));
        });
        b.translate(0, 23.0, 0, () => b.cross(1.8, C.gold));
      });

      // Twin ornate towers: square stone shafts, open belfries, green skirts and lanterns.
      for (const tx of [-10.2, 10.2]) {
        b.translate(tx, 0, 9.2, () => {
          b.box(7.2, 0.9, 7.2, C.sandstoneDark);
          b.box(6.7, 24.7, 6.7, C.ochrePale);
          for (const y of [6.5, 15.5, 23.8]) b.translate(0, y, 0, () => b.box(7.25, 0.5, 7.25, C.stoneLight));
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 3.15, 0.9, sz * 3.15, () => b.box(0.6, 23.0, 0.6, C.stoneLight));
          for (const side of ['front', 'back', 'left', 'right']) {
            archWindow(b, side, 3.38, 0, 2.1, 1.35, 3.4, C.glassDark, C.stoneLight);
            archWindow(b, side, 3.38, 0, 8.2, 1.55, 5.0, C.glassDark, C.stoneLight);
            archWindow(b, side, 3.38, 0, 17.0, 1.6, 5.2, C.glassDark, C.stoneLight);
          }
          b.translate(0, 24.7, 0, () => {
            b.box(6.5, 6.1, 6.5, C.sandstoneDark);
            for (const side of ['front', 'back', 'left', 'right']) {
              archWindow(b, side, 3.3, 0, 0.7, 2.15, 4.8, C.slateDark, C.stoneLight);
              for (const u of [-2.75, 2.75])
                onWall(b, side, 3.42, u, 0, () => b.column(0.28, 5.9, C.stoneLight));
            }
            b.translate(0, 6.1, 0, () => {
              b.box(7.5, 0.65, 7.5, C.stoneLight);
              b.translate(0, 0.65, 0, () => {
                b.dome(4.0, 3.3, 20, C.patina, { style: 'onion' });
                b.translate(0, 2.9, 0, () => {
                  b.cylinder(2.35, 3.7, 12, C.slateDark);
                  for (let i = 0; i < 8; i++) {
                    const a = (i + 0.5) * (Math.PI / 4);
                    radial(b, 2.2, 0, a, () => b.column(0.2, 3.6, C.stoneLight));
                  }
                  b.translate(0, 3.7, 0, () => {
                    b.cylinder(2.75, 0.45, 16, C.stoneLight);
                    b.translate(0, 0.45, 0, () => {
                      b.dome(2.65, 2.65, 16, C.patina, { style: 'onion' });
                      b.translate(0, 2.35, 0, () => {
                        b.cylinder(0.55, 1.2, 8, C.cream);
                        b.translate(0, 1.2, 0, () => {
                          b.cylinder(0.1, 2.15, 8, C.goldDark, { rTop: 0.05 });
                          b.translate(0, 2.05, 0, () => b.cross(1.35, C.gold));
                        });
                      });
                    });
                  });
                });
              });
            });
          });
        });
      }

      // Recessed crossing drum and compact patinated dome behind the front towers.
      b.translate(0, 15.0, -3.2, () => {
        b.cylinder(5.5, 5.7, 20, C.ochrePale);
        for (let i = 0; i < 10; i++) {
          const a = (i + 0.5) * (Math.PI / 5);
          radial(b, 5.35, 1.0, a, () => localArchWindow(b, 0, 1.1, 3.3, C.glassDark, C.stoneLight));
        }
        b.translate(0, 5.7, 0, () => {
          b.cylinder(5.9, 0.5, 20, C.stoneLight);
          b.translate(0, 0.5, 0, () => {
            b.dome(5.65, 4.3, 24, C.patina);
            domeRibs(b, 5.65, 4.3, 10, C.patinaLight);
            b.translate(0, 3.95, 0, () => {
              b.cylinder(1.15, 1.8, 10, C.cream);
              b.translate(0, 1.8, 0, () => {
                b.cylinder(1.3, 1.2, 10, C.patinaDark, { rTop: 0.12 });
                b.translate(0, 1.1, 0, () => b.cross(1.5, C.gold));
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'estates-theatre',
    cityId: 'prague-old-town',
    position: { x: 203, z: 204.5 },
    yaw: -Math.PI / 2,
    height: 28.75,
    expectedHeight: 29,
    footprint: [42, 48],
    quizCamera: { yaw: -1.36, zoomIndex: 3, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 12 },
    explorerCamera: { yaw: -1.05, zoomIndex: 2, targetHeight: 13 },
    references: [
      { title: 'Estates Theatre', url: 'https://en.wikipedia.org/wiki/Estates_Theatre' },
      {
        title: 'OSM relation 5012258 Stavovské divadlo footprint centre (203.0, 204.5)',
        url: 'https://www.openstreetmap.org/relation/5012258',
      },
    ],
    scaleNote:
      'Neoclassical Estates Theatre ~40 m front width with a recessed pale-olive facade, four-column upper order, triangular pediment, rusticated ground floor, side staircase and red hipped roof to 28.75 m.',
    build(b) {
      const wall = '#c5c6ad';

      // Long auditorium wing with the red roof visible behind the street facade.
      b.translate(0, 0, -5.0, () => {
        b.box(36, 19.2, 38, wall);
        b.box(36.4, 6.8, 38.4, C.cream);
        for (const y of [1.1, 2.25, 3.4, 4.55, 5.7])
          b.translate(0, y, 0, () => b.box(36.5, 0.1, 38.5, C.sandstoneLight));
        for (const side of ['back', 'left', 'right']) {
          const extent = side === 'back' ? 19.03 : 18.03;
          const us = side === 'back' ? [-14, -7, 0, 7, 14] : [-15, -10, -5, 0, 5, 10, 15];
          for (const u of us) {
            framedWindow(b, side, extent, u, 7.9, 1.8, 3.8, C.glassDark, C.white);
            framedWindow(b, side, extent, u, 13.0, 1.8, 4.2, C.glassDark, C.white);
          }
        }
        for (const y of [6.8, 18.55]) b.translate(0, y, 0, () => b.box(37.0, 0.65, 39.0, C.cream));
        b.translate(0, 19.2, 0, () => b.hipRoof(35.5, 9.55, 37.5, C.tileRed));
      });

      // Recessed centre and slightly projecting wings approximate the photographed concave front.
      b.translate(0, 0, 15.4, () => {
        b.box(20.5, 19.2, 4.2, wall);
        b.box(20.7, 6.8, 4.4, C.cream);
      });
      for (const x of [-15.25, 15.25]) {
        b.translate(x, 0, 16.8, () => {
          b.box(10.0, 19.2, 7.2, wall);
          b.box(10.2, 6.8, 7.4, C.cream);
          for (const y of [1.1, 2.25, 3.4, 4.55, 5.7])
            b.translate(0, y, 0, () => b.box(10.3, 0.1, 7.5, C.sandstoneLight));
        });
      }

      // Rusticated ground floor: a real central arched passage and rectangular side doors.
      archWindow(b, 'front', 17.55, 0, 0.25, 3.1, 5.65, C.brownDark, C.sandstoneLight);
      for (const x of [-15.25, 15.25]) {
        framedWindow(b, 'front', 20.43, x, 0.35, 2.5, 4.9, C.brownDark, C.sandstoneLight);
        framedWindow(b, 'front', 20.43, x + (x < 0 ? 3.6 : -3.6), 1.1, 1.1, 2.2, C.glassDark, C.stoneLight);
      }
      for (const x of [-7.0, 7.0])
        framedWindow(b, 'front', 17.55, x, 1.1, 0.9, 1.6, C.glassDark, C.stoneLight);
      b.translate(0, 6.8, 18.2, () => b.box(41.0, 0.65, 5.3, C.cream));

      // Two storeys of carefully framed windows behind the upper order.
      for (const x of [-5.2, 0, 5.2]) {
        framedWindow(b, 'front', 17.55, x, 7.9, 2.0, 3.8, C.glassDark, C.white);
        archWindow(b, 'front', 17.55, x, 12.8, 2.0, 4.25, C.glassDark, C.white);
      }
      for (const x of [-15.25, 15.25]) {
        framedWindow(b, 'front', 20.43, x, 7.9, 1.9, 3.8, C.glassDark, C.white);
        archWindow(b, 'front', 20.43, x, 12.8, 1.9, 4.25, C.glassDark, C.white);
        for (const sx of [-1, 1]) {
          b.translate(x + sx * 4.55, 7.2, 20.48, () => b.box(0.55, 11.1, 0.32, C.cream));
        }
      }

      // Four attached Corinthian columns, not a freestanding six-column portico.
      for (const x of [-8.3, -2.8, 2.8, 8.3]) {
        b.translate(x, 7.25, 18.15, () => {
          b.box(1.55, 0.55, 1.55, C.stoneLight);
          b.translate(0, 0.55, 0, () => {
            b.column(0.58, 10.35, C.cream, { segments: 16, baseColor: C.stoneLight });
            b.translate(0, 9.85, 0, () => {
              b.box(1.45, 0.4, 1.45, C.ochreLight);
              b.box(1.7, 0.3, 1.7, C.cream);
            });
          });
        });
      }

      // Continuous entablature and the shallow triangular pediment in the photograph.
      b.translate(0, 18.55, 18.2, () => {
        b.box(21.8, 0.65, 4.0, C.cream);
        b.translate(0, 0.65, 0, () => b.box(22.3, 0.35, 4.3, C.white));
        b.translate(0, 1.0, 0, () => {
          b.pediment(22.0, 4.45, 3.6, wall, { trimColor: C.cream });
          discOnZ(b, 1.85, 1.9, 0.65, { frame: C.ochreLight, face: C.sandstoneLight, depth: 0.2 });
        });
      });
      for (const x of [-15.25, 15.25]) {
        b.translate(x, 18.55, 18.1, () => {
          b.box(10.6, 0.7, 5.4, C.cream);
          b.translate(0, 0.7, 0, () => b.box(10.9, 0.3, 5.7, C.white));
        });
      }

      // Side entrance staircase and iron balustrade visible on the right of the reference.
      for (let i = 0; i < 13; i++) {
        b.translate(20.2, 0, 12.0 - i * 0.72, () => b.box(2.7, 0.42 * (i + 1), 0.78, C.sandstoneLight));
      }
      b.translate(20.2, 5.45, 2.7, () => b.box(3.0, 0.35, 3.0, C.stoneLight));
      for (const x of [18.85, 21.55]) {
        b.beam([x, 1.0, 12.2], [x, 6.6, 3.0], 0.12, C.dark);
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          b.beam([x, 0.5 + t * 5.0, 12.0 - t * 8.7], [x, 1.45 + t * 5.0, 12.0 - t * 8.7], 0.09, C.dark);
        }
      }
    },
  },
  {
    id: 'st-james-church-prague',
    cityId: 'prague-old-town',
    position: { x: 307.7, z: -60.5 },
    yaw: 0.0937,
    height: 74.5,
    expectedHeight: 74,
    footprint: [78, 28],
    buildAxis: 'x-long',
    quizCamera: { yaw: -1.62, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 35 },
    explorerCamera: { yaw: -1.3, zoomIndex: 0, targetHeight: 28 },
    references: [
      {
        title: 'Church of St. James the Greater (Prague) (built from 1232, Baroque rebuild after 1689 fire)',
        url: 'https://en.wikipedia.org/wiki/Church_of_St._James_the_Greater_(Prague)',
      },
      {
        title: 'OSM way footprint and SW bell-tower part at local (-33.9, 10.1)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Long basilica ~76 m along local x with round-arched side windows, Baroque west facade, plain flat-topped ~74.5 m bell tower and smaller green roof turret aligned to the reference photograph.',
    build(b) {
      // Nave along local x from -31.5 to +37.5 (length 69), centre z = -0.4, width 19, walls to 22 m.
      b.translate(3.0, 0, -0.4, () => {
        b.box(69, 22, 19, C.sandstoneLight);
        b.box(69.4, 1.4, 19.4, C.sandstoneDark);
        b.translate(0, 21.3, 0, () => b.box(69.6, 0.7, 19.8, C.stoneLight));
        // High pitched red tile roof with ridge along local x (top at 36 m, matching OSM envelope).
        b.translate(0, 22, 0, () => {
          b.prismGable(69.4, 14, 20.6, C.tileRed, { axis: 'x', gableColor: C.sandstoneLight });
          b.translate(0, 13.95, 0, () => b.box(69.5, 0.5, 0.7, C.brickDark));
        });
        // Buttresses and pointed Gothic windows on both long sides (10 bays clear of west tower).
        for (let i = 0; i <= 10; i++) {
          const bx = -29.5 + i * 6.0;
          for (const s of [-1, 1]) {
            b.translate(bx, 0, s * 9.5, () => {
              b.box(1.25, 14, 1.7, C.sandstone);
              b.translate(0, 14, -s * 0.2, () => b.box(1.0, 8, 1.3, C.sandstone));
              b.translate(0, 22, -s * 0.2, () => b.cylinder(0.55, 3.4, 6, C.stoneLight, { rTop: 0.06 }));
            });
          }
          if (i < 10) {
            const wx = bx + 3.0;
            for (const side of ['front', 'back'])
              archWindow(b, side, 9.5, wx, 6.5, 2.2, 10.5, C.glassDark, C.stoneLight);
          }
        }
        // East rear gable dressing (+x face).
        b.translate(34.5, 0, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            for (const u of [-5, 0, 5]) gothicWindow(b, 'front', 0, u, 6.0, 2.0, 10.0, C.glass, C.stoneLight);
            roseWindow(b, -0.06, 28.5, 2.8, C.stoneLight, C.glass);
          }),
        );
        b.translate(34.6, 36, 0, () => b.cross(2.6, C.gold));
      });

      // Baroque west facade screen at x = -32 facing local -x, with pilasters, volutes and curved pediment.
      b.translate(-32.2, 0, -0.4, () =>
        b.rotateY(-Math.PI / 2, () => {
          b.box(18.6, 24.5, 3.2, C.ochrePale);
          b.translate(0, 0, 1.6, () => {
            for (const x of [-7.6, -4.2, 4.2, 7.6])
              b.translate(x, 0.5, 0, () => b.box(0.9, 22, 0.45, C.stoneLight));
            for (const x of [-5.8, 0, 5.8])
              archWindow(b, 'front', 0, x, 8.5, 2.1, 5.8, C.glass, C.stoneLight);
            archWindow(b, 'front', 0, 0, 0.4, 3.6, 7.2, C.brownDark, C.stoneLight);
            for (const x of [-5.8, 5.8]) archWindow(b, 'front', 0, x, 1.5, 2.0, 4.4, C.glass, C.stoneLight);
            roseWindow(b, -0.08, 20.0, 2.2, C.gold, C.glass);
            b.translate(0, 23.2, 0.2, () => b.box(19.6, 1.0, 0.8, C.stoneLight));
          });
          // Curvy Baroque pediment with volute shoulders (rotate to face local -x of church).
          b.translate(0, 24.5, 0, () => curvedPediment(b, 18.6, 6.5, 3.4, C.ochrePale));
          // Volute scroll blocks flanking curved gable base (supported on facade cornice).
          for (const sx of [-1, 1]) {
            b.translate(sx * 8.2, 24.5, 0, () => {
              b.box(2.2, 2.6, 3.0, C.stoneLight);
              b.translate(0, 2.6, 0, () => b.figure(2.6, C.stoneLight));
            });
          }
          b.translate(0, 31.0, 0, () => b.cross(3.0, C.gold));
        }),
      );

      // The reference tower is a tall, almost unadorned square shaft with a flat roof,
      // not a Baroque clock tower with an onion dome. Its red-edged cornices divide the stages.
      b.translate(-33.9, 0, 10.1, () => {
        b.box(10.8, 1.2, 10.8, C.sandstoneDark);
        b.box(10.0, 53.0, 10.0, C.cream);
        b.box(10.15, 6.0, 10.15, C.sandstoneLight);
        for (const y of [1.4, 2.7, 4.0, 5.3]) b.translate(0, y, 0, () => b.box(10.2, 0.1, 10.2, C.sandstone));
        for (const y of [20.0, 39.0, 53.0]) {
          b.translate(0, y, 0, () => {
            b.box(10.8, 0.45, 10.8, C.white);
            b.translate(0, 0.45, 0, () => b.hipRoof(11.0, 0.75, 11.0, C.tileRed));
            b.translate(0, 1.15, 0, () => b.box(10.35, 0.22, 10.35, C.stoneLight));
          });
        }
        for (const side of ['front', 'back', 'left', 'right']) {
          archWindow(b, side, 5.03, 0, 8.0, 1.55, 3.8, C.glassDark, C.sandstoneLight);
          archWindow(b, side, 5.03, 0, 26.0, 1.3, 4.0, C.cream, C.sandstoneLight);
          onWall(b, side, 5.08, 0, 35.0, () =>
            discOnZ(b, 0, 0, 0.65, { frame: C.sandstoneLight, face: C.glassDark, depth: 0.18 }),
          );
          archWindow(b, side, 5.03, 0, 43.0, 0.85, 2.0, C.glassDark, C.sandstoneLight);
        }

        // Rectangular belfry stage and simple flat cornice seen in the supplied photograph.
        b.translate(0, 54.2, 0, () => {
          b.box(10.0, 13.0, 10.0, C.cream);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 4.8, 0, sz * 4.8, () => b.box(0.45, 13.0, 0.45, C.white));
          for (const side of ['front', 'back', 'left', 'right']) {
            archWindow(b, side, 5.03, 0, 3.1, 1.8, 5.4, C.brownDark, C.sandstoneLight);
            b.translate(0, 10.2, side === 'front' ? 5.1 : side === 'back' ? -5.1 : 0, () => {
              if (side === 'left' || side === 'right') return;
              b.box(2.0, 0.25, 0.2, C.sandstoneLight);
            });
          }
          b.translate(0, 12.7, 0, () => {
            b.box(11.2, 0.45, 11.2, C.white);
            b.translate(0, 0.45, 0, () => b.hipRoof(10.5, 0.7, 10.5, C.slateLight));
          });
        });
        b.translate(0, 68.3, 0, () => {
          b.cylinder(0.18, 4.6, 8, C.goldDark, { rTop: 0.07 });
          b.translate(0, 4.4, 0, () => b.cross(1.7, C.gold));
        });

        // Richly carved lower facade niches and figures, rather than clock faces.
        for (const x of [-3.1, 0, 3.1]) {
          b.translate(x, 7.0, 5.15, () => {
            b.archWall(2.6, 8.5, 0.45, 1.65, 5.2, 1.2, C.sandstoneLight, { trimColor: C.stoneLight });
            b.translate(0, 1.0, -0.05, () => b.figure(4.4, C.stoneLight));
            for (const sx of [-1, 1]) b.translate(sx * 1.25, 0, 0.3, () => b.column(0.18, 7.5, C.cream));
          });
        }
      });

      // Smaller clock turret and green cupola visible behind the plain main tower.
      b.translate(-12.0, 28.0, -0.4, () => {
        b.box(5.2, 8.2, 5.2, C.cream);
        clock4(b, 5.1, 2.64, 1.15, C.sandstoneDark, C.cream);
        b.translate(0, 8.2, 0, () => {
          b.box(5.8, 0.5, 5.8, C.stoneLight);
          b.translate(0, 0.5, 0, () => {
            b.cylinder(2.25, 2.2, 8, C.cream);
            b.translate(0, 2.2, 0, () => {
              b.dome(2.5, 3.6, 16, C.patina, { style: 'onion' });
              b.translate(0, 3.3, 0, () => {
                b.cylinder(0.65, 1.5, 8, C.cream);
                b.translate(0, 1.5, 0, () => {
                  b.cylinder(0.8, 1.2, 8, C.patinaDark, { rTop: 0.08 });
                  b.translate(0, 1.1, 0, () => b.cross(1.5, C.gold));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'spanish-synagogue-prague',
    cityId: 'prague-old-town',
    position: { x: 1.4, z: -285.9 },
    yaw: 0,
    height: 21.4,
    expectedHeight: 21.4,
    footprint: [28, 28],
    quizCamera: { yaw: 0.65, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 9.5 },
    explorerCamera: { yaw: 0.1, zoomIndex: 1, targetHeight: 9.5 },
    references: [
      {
        title: 'Spanish Synagogue (Prague), completed 1868 in Moorish Revival style',
        url: 'https://en.wikipedia.org/wiki/Spanish_Synagogue_(Prague)',
      },
      {
        title:
          'Bundled reference photograph by Chmee2: pale street facade, decorative parapets and small green cupola',
        url: 'https://commons.wikimedia.org/wiki/File:Spanish_Synagogue.jpg',
      },
      { title: 'OSM way 28517451 footprint (1.4, -285.9), 29×30 m', url: 'https://www.openstreetmap.org/' },
    ],
    scaleNote:
      'Moorish Revival 26 m square street block with pale stucco walls, a shallow roof, raised central facade, grouped horseshoe-arch windows, gilded ornament and small corner cupolas; maximum height 21.4 m.',
    build(b) {
      const finial = (x, y, z, scale = 1) => {
        b.translate(x, y, z, () =>
          b.scale(scale, scale, scale, () => {
            b.box(0.52, 0.3, 0.52, C.sandstoneLight);
            b.translate(0, 0.3, 0, () => {
              b.cylinder(0.19, 0.55, 8, C.cream, { rTop: 0.13 });
              b.translate(0, 0.52, 0, () => {
                b.dome(0.27, 0.32, 8, C.ochreLight);
                b.translate(0, 0.29, 0, () => b.cylinder(0.07, 0.24, 6, C.goldDark, { rTop: 0.025 }));
              });
            });
          }),
        );
      };
      const finialRow = (width, y, z, count) => {
        for (let i = 0; i < count; i++) finial(-width / 2 + (width * i) / (count - 1), y, z, 0.9);
      };

      // The reference shows a restrained pale street block, not a domed basilica.
      b.box(26, 14.8, 26, C.cream);
      b.box(26.5, 0.75, 26.5, C.sandstoneLight);
      for (const y of [1.25, 2.45, 3.65, 4.85]) {
        b.translate(0, y, 0, () => b.box(26.1, 0.12, 26.1, C.sandstoneLight));
      }
      for (const [y, h, col] of [
        [5.65, 0.55, C.sandstoneLight],
        [6.15, 0.18, C.ochreLight],
        [13.55, 0.3, C.ochreLight],
        [14.15, 0.65, C.white],
      ]) {
        b.translate(0, y, 0, () => b.box(26.45, h, 26.45, col));
      }

      // A shallow, dark roof sits behind the ornamented parapets.
      b.translate(0, 14.8, 0, () => b.hipRoof(25.3, 2.5, 25.3, C.slate));
      b.translate(0, 14.8, 0, () => {
        b.parapet(26.4, 26.4, 0.8, 0.42, C.cream);
        b.box(26.65, 0.18, 26.65, C.sandstoneLight);
      });
      for (const z of [-13.15, 13.15]) finialRow(25.2, 15.65, z, 19);
      for (const x of [-13.15, 13.15]) {
        for (let i = 1; i < 18; i++) finial(x, 15.65, -13.15 + (26.3 * i) / 18, 0.9);
      }

      // Side and rear elevations: paired round-headed windows, warm stone frames and gilded friezes.
      for (const side of ['back', 'left', 'right']) {
        const extent = 13.03;
        for (const u of [-9.2, -4.6, 0, 4.6, 9.2]) {
          archWindow(b, side, extent, u, 7.35, 1.65, 4.45, C.glassDark, C.sandstoneLight, true);
          onWall(b, side, extent + 0.48, u, 7.45, () => b.box(0.16, 3.85, 0.16, C.cream));
          archWindow(b, side, extent, u, 1.25, 1.55, 3.65, C.glassDark, C.sandstoneLight, true);
        }
        for (const u of [-11.7, -6.9, -2.3, 2.3, 6.9, 11.7]) {
          onWall(b, side, extent, u, 5.95, () => {
            b.box(0.42, 7.6, 0.32, C.sandstoneLight);
            b.translate(0, 7.25, 0.05, () => b.box(0.75, 0.35, 0.45, C.white));
          });
        }
      }

      // A lower arched entrance on the side elevation, with a projecting stone surround and steps.
      archWindow(b, 'left', 13.15, 7.0, 0.75, 2.65, 4.9, C.brownDark, C.white, true);
      b.translate(-13.8, 0, 7.0, () => {
        b.box(1.7, 0.25, 4.5, C.sandstoneLight);
        b.translate(-0.35, 0.25, 0, () => b.box(1.4, 0.22, 4.1, C.stoneLight));
      });

      // Raised central street front. Its large enclosing arch and gilded tablet panel are the
      // defining features in the supplied photograph; there is no central red dome.
      b.translate(0, 0, 13.12, () => b.box(15.9, 18.15, 1.4, C.cream));
      for (const x of [-7.45, -4.65, 4.65, 7.45]) {
        b.translate(x, 5.9, 13.88, () => {
          b.box(0.48, 11.7, 0.42, C.sandstoneLight);
          b.box(0.82, 0.45, 0.58, C.white);
          b.translate(0, 11.25, 0, () => b.box(0.85, 0.45, 0.58, C.white));
        });
      }
      for (const x of [-6.55, 6.55]) {
        archWindow(b, 'front', 14.3, x, 6.75, 1.4, 7.3, C.glassDark, C.sandstoneLight, true);
        archWindow(b, 'front', 13.86, x, 1.25, 1.25, 3.8, C.glassDark, C.sandstoneLight, true);
      }
      for (const x of [-2.45, 0, 2.45]) {
        archWindow(b, 'front', 13.87, x, 6.15, 1.7, 7.1, C.glassDark, C.white, true);
        archWindow(b, 'front', 13.87, x, 1.25, 1.45, 3.8, C.glassDark, C.sandstoneLight, true);
      }

      // Nested horseshoe-arch moulding around the central window group.
      b.translate(0, 4.9, 14.38, () =>
        b.archWall(12.2, 12.55, 0.38, 10.9, 7.65, 3.85, C.sandstoneLight, {
          trimColor: C.ochreLight,
          segments: 20,
        }),
      );
      b.translate(0, 13.45, 13.98, () => {
        b.box(4.9, 2.65, 0.2, C.ochreLight);
        b.box(5.25, 0.18, 0.28, C.goldDark);
        for (const x of [-0.7, 0.7]) {
          b.translate(x, 0.25, 0.18, () => {
            b.box(1.18, 1.85, 0.18, C.bronzeDark);
            b.translate(0, 1.68, 0, () =>
              b.rotateX(Math.PI / 2, () => b.cylinder(0.59, 0.18, 16, C.bronzeDark)),
            );
            for (const yy of [0.42, 0.78, 1.14])
              b.translate(0, yy, 0.13, () => b.box(0.72, 0.08, 0.08, C.gold));
          });
        }
      });
      // Small gilded tesserae read as ornament rather than a flat yellow sign.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const a = (i / 8) * Math.PI * 0.5;
          const x = side * (3.15 + Math.cos(a) * 1.65);
          const y = 12.5 + Math.sin(a) * 3.35;
          b.translate(x, y, 14.62, () => b.rotateZ(side * -a, () => b.box(0.32, 0.5, 0.12, C.gold)));
        }
      }

      // Layered cornice and the dense row of small parapet ornaments visible in the photograph.
      for (const [y, w, h, col] of [
        [16.95, 16.5, 0.28, C.ochreLight],
        [17.35, 16.75, 0.36, C.white],
        [17.85, 17.1, 0.3, C.sandstoneLight],
        [18.15, 16.7, 0.65, C.cream],
      ]) {
        b.translate(0, y, 13.25, () => b.box(w, h, 1.8, col));
      }
      finialRow(16.0, 18.8, 13.45, 15);
      for (const x of [-7.45, 7.45]) {
        b.translate(x, 17.6, 13.05, () => {
          b.cylinder(0.72, 0.35, 8, C.sandstoneLight);
          b.translate(0, 0.35, 0, () => {
            b.cylinder(0.55, 2.1, 8, C.cream);
            for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
              radial(b, 0.51, 0.55, a, () => b.box(0.18, 1.15, 0.12, C.slateDark));
            }
            b.translate(0, 2.1, 0, () => {
              b.cylinder(0.75, 0.25, 8, C.white);
              b.translate(0, 0.25, 0, () => b.cylinder(0.65, 0.85, 8, C.cream, { rTop: 0.08 }));
            });
          });
        });
      }

      // Only a small green corner cupola breaks the roof, as in the reference view.
      b.translate(10.7, 15.0, -9.8, () => {
        b.cylinder(0.95, 0.35, 8, C.sandstoneLight);
        b.translate(0, 0.35, 0, () => {
          b.cylinder(0.75, 2.15, 8, C.cream);
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 0.7, 0.55, a, () => b.box(0.22, 1.05, 0.12, C.glassDark));
          }
          b.translate(0, 2.15, 0, () => {
            b.cylinder(1.0, 0.25, 8, C.white);
            b.translate(0, 0.25, 0, () => {
              b.dome(1.08, 1.35, 16, C.patina, { style: 'onion' });
              b.translate(0, 1.25, 0, () => b.cylinder(0.09, 0.75, 8, C.goldDark, { rTop: 0.025 }));
            });
          });
        });
      });
    },
  },
];
