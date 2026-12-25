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
    footprint: [15, 15],
    quizCamera: { yaw: 0.82, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 29 },
    explorerCamera: { yaw: 0.4, zoomIndex: 1, targetHeight: 30 },
    references: [
      { title: 'Old Town Hall (Prague)', url: 'https://en.wikipedia.org/wiki/Old_Town_Hall_(Prague)' },
      {
        title: 'OSM Radniční věž footprint (way 391354925 / building parts, height tags 52–60 m plus roof)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '70.5 m Gothic tower height; stone shaft with corner buttresses, astronomical clock on south face, arcaded top gallery and steep roof.',
    build(b) {
      // Stepped stone plinth and main Gothic shaft (OSM tower envelope ~13.2 x 13.3 m).
      b.box(14.2, 2.5, 14.2, C.sandstoneDark);
      b.translate(0, 2.5, 0, () => b.box(11.6, 30.5, 11.6, C.sandstone));
      for (const y of [10.5, 19.5, 32.8]) b.translate(0, y, 0, () => b.box(12.2, 0.55, 12.2, C.stoneLight));

      // Stepped corner buttresses with light stone caps.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 5.65, 2.5, sz * 5.65, () => {
            b.box(1.6, 19, 1.6, C.sandstoneLight);
            b.translate(0, 19, 0, () => b.box(1.3, 12.5, 1.3, C.sandstoneLight));
          });
        }
      }

      // Lancet windows on all 4 sides (south/front leaves space for astronomical clock housing).
      for (const side of ['front', 'back', 'left', 'right']) {
        for (const u of [-2.5, 2.5]) gothicWindow(b, side, 5.8, u, 5.5, 1.3, 5.2, C.glass, C.stoneLight);
        if (side !== 'front') {
          for (const u of [-2.5, 2.5]) gothicWindow(b, side, 5.8, u, 14, 1.3, 5.2, C.glass, C.stoneLight);
        }
        if (side !== 'front') gothicWindow(b, side, 5.8, 0, 20.8, 1.5, 6.2, C.glass, C.stoneLight);
      }

      // Astronomical clock (Orloj) on south (+z) face: Gothic stone housing, blue-and-gold upper dial,
      // calendar lower dial, gold spokes, pointed arch canopies and flanking statues.
      b.translate(0, 0, 5.8, () => {
        b.translate(0, 21.5, 0.1, () => b.box(8.8, 13.2, 0.75, C.sandstoneLight));
        b.translate(0, 21.5, 0.52, () => b.box(8.0, 0.5, 0.2, C.goldDark));
        // Upper astronomical dial.
        discOnZ(b, 0.45, 30.2, 3.05, { frame: C.gold, face: C.glass, depth: 0.42, spokes: 12 });
        // Inner zodiac ring accent.
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          b.translate(Math.cos(a) * 1.65, 30.2 + Math.sin(a) * 1.65, 1.0, () =>
            b.box(0.26, 0.26, 0.12, C.gold),
          );
        }
        // Lower calendar dial.
        discOnZ(b, 0.45, 24.6, 2.05, { frame: C.gold, face: C.patinaDark, depth: 0.36, spokes: 8 });
        // Pointed Gothic arch canopy above dial and blind arcades flanking it.
        b.translate(0, 34.7, 0.15, () =>
          b.prismGable(0.7, 2.1, 6.8, C.stoneLight, { axis: 'z', gableColor: C.sandstoneLight }),
        );
        for (const s of [-1, 1]) {
          b.translate(s * 3.95, 22.0, 0.2, () => {
            b.box(0.95, 6.8, 0.9, C.sandstone);
            b.translate(0, 6.8, 0, () => b.figure(2.3, C.sandstoneDark));
          });
          b.translate(s * 2.6, 33.6, 0.25, () => {
            b.cylinder(0.42, 1.8, 6, C.stoneLight, { rTop: 0.06 });
          });
        }
        // Smaller clock faces on non-south walls below; south face carries only the Orloj.
      });

      // Upper stage with smaller clock faces on east, north and west walls and cornice.
      b.translate(0, 33, 0, () => b.box(12.6, 5.4, 12.6, C.sandstone));
      for (const rot of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => clockFace(b, 6.33, 35.8, 1.85, C.gold, C.cream));
      }
      b.translate(0, 38.4, 0, () => b.box(14.2, 1.1, 14.2, C.stoneLight));

      // Ornate openwork arcaded observation gallery (base cornice top at 39.5).
      b.translate(0, 39.5, 0, () => {
        b.parapet(13.8, 13.8, 1.2, 0.5, C.sandstoneLight);
        b.box(10.6, 7.0, 10.6, C.sandstoneDark);
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          b.rotateY(rot, () => {
            for (const x of [-4.35, -1.45, 1.45, 4.35]) {
              b.translate(x, 0, 6.15, () =>
                b.archWall(3.05, 6.9, 0.85, 2.05, 4.0, 1.85, C.sandstoneLight, {
                  shape: 'pointed',
                  trimColor: C.stoneLight,
                }),
              );
            }
          });
        }
        b.translate(0, 6.9, 0, () => b.box(14.0, 1.0, 14.0, C.stoneLight));
      });

      // Corner turrets flanking steep roof (attached to gallery top at y=46.4 and lower cornice).
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 5.9, 39.5, sz * 5.9, () => {
            b.box(1.8, 8.2, 1.8, C.sandstoneLight);
            b.translate(0, 8.2, 0, () => {
              b.cylinder(1.25, 2.6, 8, C.cream);
              b.translate(0, 2.6, 0, () => b.cylinder(1.4, 5.4, 8, C.slate, { rTop: 0.06 }));
              b.translate(0, 7.9, 0, () => b.cylinder(0.18, 0.8, 6, C.gold));
            });
          });
        }
      }

      // Steep square dark spire roof (frustum) with flat platform carrying octagonal lantern and cross to 70.5 m.
      b.translate(0, 47.0, 0, () => squareFrustum(b, 6.3, 2.3, 15.0, C.slate));
      b.translate(0, 62.0, 0, () => {
        b.box(4.8, 0.5, 4.8, C.stoneLight);
        b.translate(0, 0.5, 0, () => {
          b.cylinder(1.85, 2.9, 8, C.sandstoneLight);
          for (let i = 0; i < 4; i++) {
            const a = i * (Math.PI / 2);
            radial(b, 1.7, 0.8, a, () => b.box(0.7, 1.8, 0.24, C.slateDark));
          }
          b.translate(0, 2.9, 0, () => {
            b.cylinder(2.1, 0.35, 8, C.stoneLight);
            b.translate(0, 0.35, 0, () => b.cylinder(2.0, 3.2, 8, C.slate, { rTop: 0.1 }));
          });
        });
      });
      b.translate(0, 68.9, 0, () => b.cross(1.6, C.gold));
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
          b.prismGable(4.8, 11, 12.4, C.tileRed, { axis: 'z', gableColor: C.sandstoneLight });
          b.translate(0, 10.3, 0, () => b.cross(2.8, C.gold));
        });
        // Portal with pointed stone arch on front face (z local +2.25).
        b.translate(0, 0, 2.25, () => {
          b.archWall(7.4, 10.8, 1.2, 4.3, 5.0, 3.4, C.sandstone, {
            shape: 'pointed',
            trimColor: C.sandstoneDark,
          });
          b.translate(0, 0, -0.1, () => b.box(4.0, 8.2, 0.5, C.brownDark));
        });
        roseWindow(b, 2.18, 17.8, 2.75, C.stoneLight, C.glass);
        for (const u of [-4.2, 4.2]) gothicWindow(b, 'front', 2.25, u, 13.5, 1.0, 4.5, C.glass, C.stoneLight);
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
            gothicWindow(b, side, 4.3, 0, 26.2, 1.8, 7.2, C.glass, C.stoneLight);
          }

          // Tower gallery cornice and octagonal belfry drum.
          b.translate(0, 36, 0, () => {
            b.box(10.2, 1.0, 10.2, C.stoneLight);
            b.translate(0, 1, 0, () => {
              b.cylinder(4.65, 6.5, 8, C.sandstoneLight);
              for (let i = 0; i < 8; i++) {
                const a = (i + 0.5) * (Math.PI / 4);
                radial(b, 4.65 * Math.cos(Math.PI / 8) - 0.02, 2.0, a, () =>
                  localGothicWindow(b, 0, 1.15, 4.0, C.glass, C.stoneLight),
                );
              }
            });
          });

          // Gallery ring for eight smaller spires per tower (4 corner + 4 cardinal pinnacles).
          b.translate(0, 43.5, 0, () => {
            b.cylinder(5.35, 0.9, 8, C.stoneLight);
            b.translate(0, 0.9, 0, () => {
              b.cylinder(4.95, 32.6, 8, C.slate, { rTop: 0.16 });
              // Four spire dormers embedded in the lower cone slope on octagon flat-face directions.
              for (const i of [0, 2, 4, 6]) {
                const a = (i + 0.5) * (Math.PI / 4);
                radial(b, 3.65, 0.6, a, () => {
                  b.box(1.3, 3.2, 2.4, C.slate);
                  b.translate(0, 3.2, 0, () => b.prismGable(2.5, 1.1, 1.4, C.slate, { axis: 'z' }));
                });
              }
            });
          });
          // Cross base embedded in spire apex at y = 77.0, top at exactly 80.0 m.
          b.translate(0, 76.9, 0, () => b.cross(3.1, C.gold));

          // Four large corner spirelets rising from square cornice (y=37) past drum.
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              b.translate(sx * 4.4, 37, sz * 4.4, () => {
                b.box(1.45, 7.0, 1.45, C.sandstoneLight);
                b.translate(0, 7, 0, () => b.cylinder(1.08, 8.4, 6, C.slate, { rTop: 0.06 }));
              });
            }
          }
          // Four secondary cardinal pinnacles on the drum cornice ring.
          for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
            b.translate(Math.cos(a) * 4.55, 44.0, Math.sin(a) * 4.55, () => {
              b.cylinder(0.58, 2.2, 6, C.sandstoneLight);
              b.cylinder(0.66, 4.6, 6, C.slate, { rTop: 0.05 });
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
        title: 'OSM building parts: dome drum near (-3.9, -3.1) and bell tower near (8.3, 5.5) local metres',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Dientzenhofer Baroque church with oval-drum green patina dome (~45.5 m) and adjacent bell tower at OSM offset.',
    build(b) {
      // Main Baroque hall block (35 x 22 m) and raised crossing block supporting the dome.
      b.box(35, 16, 22, C.cream);
      b.box(35.4, 1.2, 22.4, C.sandstoneLight);
      b.translate(0, 15.1, 0, () => b.box(35.8, 0.9, 22.8, C.stoneLight));
      b.translate(0, 16, 0, () => b.hipRoof(34.4, 4.2, 21.4, C.patinaDark));

      // Pilasters and two tiers of framed windows on all four sides.
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 11 : 17.5;
        const us = isLong ? [-14, -9.3, -4.6, 0, 4.6, 9.3, 14] : [-7.5, -2.5, 2.5, 7.5];
        for (const u of us) {
          framedWindow(b, side, ext, u, 2.2, 1.7, 3.0, C.glass, C.stoneLight);
          framedWindow(b, side, ext, u, 7.2, 1.9, 5.6, C.glass, C.stoneLight);
        }
        const pil = isLong ? [-16.3, -11.6, -6.9, -2.3, 2.3, 6.9, 11.6, 16.3] : [-10.2, -5.0, 0, 5.0, 10.2];
        for (const u of pil) onWall(b, side, ext, u, 1.2, () => b.box(0.7, 13.9, 0.34, C.stoneLight));
      }

      // Curvy Baroque front facade screen (+z) with volute shoulders, pilasters and gold cross.
      b.translate(-3.9, 0, 11.3, () => {
        b.box(17.5, 17.2, 1.8, C.cream);
        for (const x of [-7.5, -4.5, 4.5, 7.5])
          b.translate(x, 1.2, 0.9, () => b.box(0.8, 14.5, 0.4, C.stoneLight));
        for (const x of [-5.6, 0, 5.6]) archWindow(b, 'front', 0.9, x, 7.5, 2.1, 5.4, C.glass, C.stoneLight);
        b.translate(0, 17.2, 0, () => {
          b.box(18.2, 0.7, 2.2, C.stoneLight);
          b.translate(0, 0.7, 0, () => curvedPediment(b, 17.4, 4.6, 1.7, C.cream));
        });
        b.translate(0, 22.3, 0, () => b.cross(2.2, C.gold));
      });

      // Raised dome crossing block and oval drum at OSM part offset (-3.9, -3.1).
      b.translate(-3.9, 0, -3.1, () => {
        b.box(19.5, 19.2, 19.5, C.cream);
        b.translate(0, 18.5, 0, () => b.box(20.4, 0.8, 20.4, C.stoneLight));
        b.translate(0, 19.3, 0, () => b.hipRoof(19.8, 2.6, 19.8, C.patinaDark));

        b.scale(1, 1, 0.88, () => {
          b.translate(0, 19.8, 0, () => b.cylinder(10.0, 1.2, 24, C.stoneLight));
          b.translate(0, 21.0, 0, () => {
            b.cylinder(9.2, 9.9, 24, C.cream);
            for (let i = 0; i < 12; i++) {
              const a = (i + 0.5) * (Math.PI / 6);
              radial(b, 9.2 * Math.cos(Math.PI / 24), 2.2, a, () =>
                localArchWindow(b, 0, 1.55, 5.4, C.glass, C.stoneLight),
              );
              radial(b, 9.1, 0.4, a + Math.PI / 12, () => b.box(0.75, 9.0, 0.35, C.stoneLight));
            }
          });
          b.translate(0, 30.9, 0, () => b.cylinder(9.95, 1.1, 24, C.stoneLight));
          b.translate(0, 32.0, 0, () => {
            b.dome(9.6, 8.6, 28, C.patina);
            domeRibs(b, 9.6, 8.6, 12, C.patinaLight);
          });
        });

        // Octagonal lantern on dome apex (base embedded in dome cap) reaching total 45.55 m.
        b.translate(0, 40.2, 0, () => {
          b.cylinder(2.5, 0.7, 8, C.stoneLight);
          b.translate(0, 0.7, 0, () => {
            b.cylinder(1.8, 2.4, 8, C.cream);
            for (let i = 0; i < 8; i++) {
              const a = (i + 0.5) * (Math.PI / 4);
              radial(b, 1.8 * Math.cos(Math.PI / 8), 0.55, a, () => b.box(0.65, 1.3, 0.22, C.glass));
            }
            b.translate(0, 2.4, 0, () => b.cylinder(2.0, 1.4, 8, C.patina, { rTop: 0.15 }));
          });
        });
        b.translate(0, 44.25, 0, () => b.cross(1.3, C.gold));
      });

      // Slender Baroque bell tower adjacent to dome block at measured local offset (8.3, 5.5).
      b.translate(8.3, 0, 5.5, () => {
        b.box(8.0, 1.0, 8.0, C.sandstoneDark);
        b.box(7.4, 22.2, 7.4, C.cream);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 3.55, 1, sz * 3.55, () => b.box(0.8, 21.2, 0.8, C.stoneLight));
        }
        for (const side of ['front', 'back', 'left', 'right']) {
          framedWindow(b, side, 3.7, 0, 5.0, 1.5, 4.2, C.glass, C.stoneLight);
          framedWindow(b, side, 3.7, 0, 12.5, 1.6, 4.8, C.glass, C.stoneLight);
        }
        b.translate(0, 22.2, 0, () => b.box(8.4, 0.8, 8.4, C.stoneLight));
        b.translate(0, 23.0, 0, () => {
          b.box(6.6, 6.2, 6.6, C.cream);
          for (const side of ['front', 'back', 'left', 'right']) {
            archWindow(b, side, 3.3, 0, 1.2, 2.2, 4.2, C.slateDark, C.stoneLight);
          }
          b.translate(0, 6.2, 0, () => {
            b.box(7.6, 0.8, 7.6, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              b.cylinder(3.3, 2.2, 8, C.cream);
              b.translate(0, 2.2, 0, () => {
                b.dome(3.5, 4.8, 16, C.patina, { style: 'onion' });
                b.translate(0, 4.6, 0, () => b.cylinder(0.3, 0.9, 8, C.gold));
                b.translate(0, 5.3, 0, () => b.cross(1.4, C.gold));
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
      'Neoclassical Estates Theatre ~40 m front width with rusticated arcades on all sides, hexastyle upper portico, balustrades and hipped roof to 28.75 m.',
    build(b) {
      // Rusticated ground arcade bays along a wall face of a solid block (arch openings reveal blue glass).
      const groundArcade = (halfW, halfD, positionsBySide) => {
        for (const [side, uPositions] of Object.entries(positionsBySide)) {
          const ext = side === 'front' || side === 'back' ? halfD : halfW;
          for (const u of uPositions) {
            onWall(b, side, ext, u, 0, () => {
              b.translate(0, 0, 0.01, () => b.box(4.2, 6.2, 0.26, C.glass));
              b.translate(0, 0, 0.32, () =>
                b.archWall(6.4, 7.2, 0.75, 4.2, 4.0, 2.3, C.sandstone, { trimColor: C.stoneLight }),
              );
            });
          }
        }
      };

      // Rear auditorium/fly body: x ±18, z from -24 to +14 (centre z = -5), walls to 20.8 m.
      b.translate(0, 0, -5, () => {
        b.box(36, 20.8, 38, C.ochrePale);
        b.translate(0, 0, 0, () => b.box(36.4, 7.2, 38.4, C.sandstoneLight));
        for (const y of [1.4, 2.8, 4.2, 5.6])
          b.translate(0, y, 0, () => b.box(36.5, 0.14, 38.5, C.sandstoneDark));
        groundArcade(18.2, 19.2, {
          back: [-14, -7, 0, 7, 14],
          left: [-14, -7, 0, 7, 14],
          right: [-14, -7, 0, 7, 14],
        });
        // Piano nobile windows, pilasters and cornice on all rear body faces.
        for (const side of ['back', 'left', 'right']) {
          const ext = side === 'back' ? 19 : 18;
          const us = side === 'back' ? [-13.5, -6.75, 0, 6.75, 13.5] : [-14, -7, 0, 7, 14];
          for (const u of us) framedWindow(b, side, ext, u, 9.4, 2.1, 5.8, C.glass, C.stoneLight);
        }
        for (const side of ['front', 'back', 'left', 'right']) {
          const ext = side === 'front' || side === 'back' ? 19 : 18;
          const span = side === 'front' || side === 'back' ? 17 : 18;
          for (let u = -span; u <= span + 0.1; u += 4.5)
            onWall(b, side, ext, u, 7.6, () => b.box(0.8, 11.6, 0.35, C.stoneLight));
        }
        b.translate(0, 19.9, 0, () => b.box(37.2, 0.9, 39.2, C.stoneLight));
        // Clean hipped roof behind attic and surrounding stone balustrade.
        b.translate(0, 20.8, 0, () => {
          b.hipRoof(34.2, 7.6, 36.2, C.slate);
          b.parapet(37.2, 39.2, 1.35, 0.5, C.stoneLight);
          // Sculptural attic blocks with figures on solid balustrade piers (back and side parapets).
          for (const x of [-18.35, -9, 0, 9, 18.35]) {
            for (const z of [-19.35, 19.35]) {
              b.translate(x, 1.1, z, () => {
                b.box(1.5, 0.9, 1.5, C.stoneLight);
                b.translate(0, 0.9, 0, () => b.figure(2.5, C.stoneLight));
              });
            }
          }
          for (const z of [-9, 0, 9]) {
            for (const x of [-18.35, 18.35]) {
              b.translate(x, 1.1, z, () => {
                b.box(1.5, 0.9, 1.5, C.stoneLight);
                b.translate(0, 0.9, 0, () => b.figure(2.5, C.stoneLight));
              });
            }
          }
        });
      });

      // Front neoclassical facade block: width 40, depth 12, centre z = 13 (front wall at z = 19).
      b.translate(0, 0, 13, () => {
        b.box(40, 20.4, 12, C.ochrePale);
        b.box(40.4, 7.2, 12.4, C.sandstoneLight);
        for (const y of [1.4, 2.8, 4.2, 5.6])
          b.translate(0, y, 0, () => b.box(40.5, 0.14, 12.5, C.sandstoneDark));
        groundArcade(20.2, 6.2, { front: [-14, -7, 0, 7, 14], left: [0], right: [0] });
        // Sides of front block also get windows and pilasters above arcade.
        for (const side of ['left', 'right']) {
          for (const u of [-2.8, 2.8]) framedWindow(b, side, 20, u, 9.4, 2.0, 5.8, C.glass, C.stoneLight);
          for (const u of [-5.2, 0, 5.2])
            onWall(b, side, 20, u, 7.6, () => b.box(0.8, 11.6, 0.35, C.stoneLight));
        }
        for (const x of [-15, -9, -3, 3, 9, 15]) {
          b.translate(x, 7.6, 6.0, () => b.box(0.85, 11.6, 0.4, C.stoneLight));
        }
        for (const x of [-12, -6, 0, 6, 12]) {
          framedWindow(b, 'front', 6, x, 9.4, 2.2, 5.8, C.glass, C.stoneLight);
        }
        // Ground arcade entablature / porch floor cornice.
        b.translate(0, 7.2, 0, () => b.box(41.2, 0.8, 13.6, C.stoneLight));
        // Main cornice and front roof balustrade.
        b.translate(0, 19.6, 0, () => b.box(41.4, 0.8, 13.4, C.stoneLight));
        b.translate(0, 20.4, 0, () => {
          b.parapet(40.8, 12.8, 1.3, 0.45, C.stoneLight);
          for (const x of [-20.2, 20.2]) {
            for (const z of [-6.1, 0, 6.1]) {
              b.translate(x, 1.1, z, () => {
                b.box(1.4, 0.8, 1.4, C.stoneLight);
                b.translate(0, 0.8, 0, () => b.figure(2.4, C.stoneLight));
              });
            }
          }
        });
      });

      // Supported front balcony slab + ground piers beneath portico (front projects to z ≈ 22.4).
      b.translate(0, 0, 21.0, () => {
        for (const x of [-16, -8, 0, 8, 16]) b.translate(x, 0, 0.8, () => b.box(1.3, 7.2, 1.4, C.sandstone));
        b.translate(0, 7.2, -0.6, () => b.box(37.6, 0.9, 4.4, C.stoneLight));
        // Six Corinthian-style columns standing on plinths on porch slab.
        for (const x of [-15, -9, -3, 3, 9, 15]) {
          b.translate(x, 8.1, -0.1, () => {
            b.box(1.9, 0.6, 1.9, C.stoneLight);
            b.translate(0, 0.6, 0, () =>
              b.column(0.68, 9.1, C.cream, { segments: 12, baseColor: C.stoneLight }),
            );
          });
        }
        // Portico entablature bridging columns back into front facade wall, plus pediment.
        b.translate(0, 17.8, -0.8, () => b.box(37.6, 1.5, 5.6, C.stoneLight));
        b.translate(0, 19.3, -0.7, () => {
          b.pediment(37.6, 5.6, 5.6, C.ochrePale, { trimColor: C.stoneLight });
          discOnZ(b, 2.82, 2.2, 1.15, { frame: C.gold, face: C.ochreLight, depth: 0.3 });
        });
      });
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
    quizCamera: { yaw: 1.52, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 35 },
    explorerCamera: { yaw: 2.1, zoomIndex: 0, targetHeight: 28 },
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
      'Long Gothic basilica ~76 m along local x with Baroque west facade and ~74.5 m bell tower aligned to OSM tower part.',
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
              gothicWindow(b, side, 9.5, wx, 6.5, 2.2, 11, C.glass, C.stoneLight);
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

      // Prominent Baroque square bell tower aligned with OSM tower envelope centre (-33.9, 10.1).
      b.translate(-33.9, 0, 10.1, () => {
        b.box(10.6, 2.5, 10.6, C.sandstoneDark);
        b.box(9.4, 35.5, 9.4, C.ochrePale);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 4.5, 2.5, sz * 4.5, () => b.box(1.2, 35.5, 1.2, C.stoneLight));
        }
        for (const y of [14, 26, 36.5]) b.translate(0, y, 0, () => b.box(10.0, 0.6, 10.0, C.stoneLight));
        for (const side of ['front', 'back', 'left', 'right']) {
          framedWindow(b, side, 4.7, 0, 6.0, 1.7, 4.8, C.glass, C.stoneLight);
          framedWindow(b, side, 4.7, 0, 17.5, 1.8, 5.2, C.glass, C.stoneLight);
          archWindow(b, side, 4.7, 0, 28.2, 2.0, 5.4, C.glass, C.stoneLight);
        }
        clock4(b, 35.2, 4.76, 1.65, C.gold, C.cream);

        // Clock/belfry upper stage with arched openings on 4 sides and Baroque onion-bulb helmet.
        b.translate(0, 38, 0, () => {
          b.box(10.8, 1.1, 10.8, C.stoneLight);
          b.translate(0, 1.1, 0, () => {
            b.box(8.8, 10.0, 8.8, C.cream);
            for (const side of ['front', 'back', 'left', 'right']) {
              archWindow(b, side, 4.4, 0, 1.8, 2.6, 6.8, C.slateDark, C.stoneLight);
            }
            b.translate(0, 10.0, 0, () => {
              b.box(10.6, 1.0, 10.6, C.stoneLight);
              b.translate(0, 1.0, 0, () => {
                b.cylinder(4.4, 4.5, 8, C.cream);
                for (let i = 0; i < 8; i++) {
                  const a = (i + 0.5) * (Math.PI / 4);
                  radial(b, 4.4 * Math.cos(Math.PI / 8), 1.1, a, () => b.box(0.9, 2.3, 0.24, C.glass));
                }
              });
            });
          });
        });
        // Corner urn pinnacles on belfry cornice.
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * 4.5, 49.1, sz * 4.5, () => {
              b.cylinder(0.85, 2.0, 8, C.cream);
              b.cylinder(1.05, 4.2, 8, C.patinaDark, { rTop: 0.08 });
            });
          }
        }
        // Octagonal cornice ring and Baroque onion bulb cap (bulb top at 67.9 m).
        b.translate(0, 54.6, 0, () => b.cylinder(5.0, 0.8, 8, C.stoneLight));
        b.translate(0, 55.4, 0, () => {
          b.dome(4.8, 12.5, 20, C.patinaDark, { style: 'onion' });
          b.translate(0, 11.4, 0, () => {
            b.cylinder(1.45, 3.2, 8, C.cream);
            b.translate(0, 3.2, 0, () => {
              b.cylinder(1.75, 2.2, 8, C.patinaDark, { rTop: 0.22 });
            });
          });
        });
        // Lantern ends at 55.4 + 11.4 + 3.2 + 2.2 = 72.2 m; cross to 74.5 m.
        b.translate(0, 72.1, 0, () => b.cross(2.4, C.gold));
      });
    },
  },
  {
    id: 'spanish-synagogue-prague',
    cityId: 'prague-old-town',
    position: { x: 1.4, z: -285.9 },
    yaw: 0,
    height: 35.4,
    expectedHeight: 35,
    footprint: [28, 28],
    quizCamera: { yaw: 0.65, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 15 },
    explorerCamera: { yaw: 0.1, zoomIndex: 1, targetHeight: 15 },
    references: [
      {
        title: 'Spanish Synagogue (Prague), completed 1868 in Moorish Revival style',
        url: 'https://en.wikipedia.org/wiki/Spanish_Synagogue_(Prague)',
      },
      { title: 'OSM way 28517451 footprint (1.4, -285.9), 29×30 m', url: 'https://www.openstreetmap.org/' },
    ],
    scaleNote:
      'Moorish Revival square block ~26 m wide with striped brick/sandstone walls, horseshoe-arch arcades, twin octagonal corner turrets and ribbed red dome to 35.4 m.',
    build(b) {
      // Polychrome striped red-brick and sandstone walls.
      b.box(26, 16, 26, C.terracotta);
      b.box(26.3, 1.2, 26.3, C.sandstone);
      for (const y of [3.2, 4.4, 7.8, 9.0, 13.2, 14.4]) {
        b.translate(0, y, 0, () => b.box(26.12, 0.42, 26.12, C.sandstoneLight));
      }
      for (const y of [2.4, 6.8, 11.8]) b.translate(0, y, 0, () => b.box(26.08, 0.3, 26.08, C.brickDark));

      // Horseshoe / Moorish arch window arcades with thick trim on all four sides (two tiers).
      for (const side of ['front', 'back', 'left', 'right']) {
        for (const u of [-7.4, 0, 7.4]) {
          archWindow(b, side, 13, u, 1.9, 2.7, 6.6, C.glass, C.sandstoneLight, true);
        }
        for (const u of [-8.4, -4.2, 0, 4.2, 8.4]) {
          archWindow(b, side, 13, u, 10.3, 1.7, 3.5, C.glass, C.sandstoneLight, true);
        }
        // Striped corner pilasters on all four facades.
        for (const u of [-11.6, 11.6]) {
          onWall(b, side, 13, u, 1.2, () => b.box(1.3, 14.0, 0.4, C.sandstone));
        }
      }

      // Cornice and Moorish crenellated parapet.
      b.translate(0, 15.2, 0, () => b.box(27.0, 0.9, 27.0, C.sandstoneLight));
      b.translate(0, 16.1, 0, () => {
        b.parapet(26.9, 26.9, 1.3, 0.55, C.terracotta, { merlons: true });
      });

      // Ornate Moorish gable parapet on front (+z) with rose window and stepped merlons climbing gable slopes.
      b.translate(0, 16.1, 13.15, () => {
        b.prismGable(1.3, 5.3, 14.8, C.terracotta, { axis: 'z', gableColor: C.sandstoneLight });
        roseWindow(b, 0.58, 2.9, 2.0, C.gold, C.glass);
        for (let i = 0; i < 7; i++) {
          const xOff = 6.8 - i * 0.95;
          const ySlope = 5.3 * (1 - xOff / 7.4);
          for (const s of [-1, 1]) {
            b.translate(s * xOff, Math.max(0.4, ySlope - 0.3), 0.35, () =>
              b.box(0.68, 1.0, 0.7, C.terracotta),
            );
          }
        }
        b.translate(0, 5.3, 0, () => b.box(1.1, 0.9, 0.9, C.gold));
      });

      // Central octagonal drum and ribbed reddish-copper dome.
      b.translate(0, 15.4, -1, () => {
        b.cylinder(10.4, 1.4, 16, C.sandstoneLight);
        b.translate(0, 1.4, 0, () => {
          b.cylinder(9.2, 6.2, 8, C.ochrePale);
          for (const y of [1.2, 4.8]) b.translate(0, y, 0, () => b.cylinder(9.34, 0.36, 8, C.terracotta));
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 9.2 * Math.cos(Math.PI / 8) - 0.03, 1.4, a, () =>
              localArchWindow(b, 0, 1.45, 3.9, C.glass, C.sandstoneLight, true),
            );
          }
          b.translate(0, 6.2, 0, () => {
            b.cylinder(10.1, 0.8, 8, C.sandstoneLight);
            b.translate(0, 0.8, 0, () => {
              b.cylinder(9.9, 0.28, 8, C.gold);
              b.translate(0, 0.25, 0, () => {
                b.dome(9.5, 9.15, 24, C.terracotta);
                domeRibs(b, 9.5, 9.15, 16, C.sandstoneLight);
                // Gold finial on dome apex reaching total 35.4 m (base world y = 15.4 + 1.4 + 6.2 + 1.05 = 24.05).
              });
              b.translate(0, 8.65, 0, () => b.cylinder(0.95, 0.95, 8, C.gold));
              b.translate(0, 9.5, 0, () => b.cylinder(0.6, 1.1, 8, C.gold, { rTop: 0.1 }));
            });
          });
        });
      });
      b.translate(0, 34.7, -1, () => b.cylinder(0.22, 0.7, 6, C.gold));

      // Twin octagonal Moorish Revival corner towers flanking front with red onion cupolas.
      for (const x of [-10.5, 10.5]) {
        b.translate(x, 0, 10.5, () => {
          b.cylinder(3.5, 17.5, 8, C.terracotta);
          for (const y of [1.2, 3.2, 7.8, 13.2])
            b.translate(0, y, 0, () => b.cylinder(3.53, 0.42, 8, C.sandstoneLight));
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 3.5 * Math.cos(Math.PI / 8), 2.2, a, () =>
              localArchWindow(b, 0, 1.2, 4.2, C.glass, C.sandstoneLight, true),
            );
            radial(b, 3.5 * Math.cos(Math.PI / 8), 9.6, a, () =>
              localArchWindow(b, 0, 1.1, 3.2, C.glass, C.sandstoneLight, true),
            );
          }
          b.translate(0, 17.5, 0, () => {
            b.cylinder(3.9, 0.8, 8, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              b.cylinder(2.9, 4.6, 8, C.ochrePale);
              for (let i = 0; i < 8; i++) {
                const a = (i + 0.5) * (Math.PI / 4);
                radial(b, 2.9 * Math.cos(Math.PI / 8), 0.9, a, () =>
                  localArchWindow(b, 0, 1.0, 2.8, C.glass, C.sandstoneLight, true),
                );
              }
              b.translate(0, 4.6, 0, () => {
                b.cylinder(3.4, 0.6, 8, C.sandstoneLight);
                b.translate(0, 0.6, 0, () => {
                  b.dome(3.3, 5.2, 16, C.tileRed, { style: 'onion' });
                  b.translate(0, 5.0, 0, () => b.cylinder(0.22, 1.5, 6, C.gold, { rTop: 0.05 }));
                });
              });
            });
          });
        });
      }
    },
  },
];
