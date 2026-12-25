/** Curated architectural model specifications for leipzig-center. Authored in metres, Y-up. */
import { C, clock4, roseWindow } from './common.mjs';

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

/** Round arch window with real stone arch soffit and recessed glass (local wall frame, base at y=0). */
function localArchWindow(b, y, w, h, glass = C.glass, frame = C.stoneLight, door = false) {
  const archRise = w * 0.5;
  const springY = Math.max(0.8, h - archRise);
  b.translate(0, y - (door ? 0 : 0.3), 0.1, () => b.box(w + 0.9, 0.3, 0.44, frame));
  b.translate(0, y, 0.0, () => b.box(w + 0.06, h - 0.06, 0.26, glass));
  b.translate(0, y, 0.2, () =>
    b.archWall(w + 1.0, h + 0.35, 0.5, w, springY, archRise, frame, { trimColor: C.sandstoneDark }),
  );
  if (!door) {
    b.translate(0, y, 0.12, () => b.box(0.12, springY, 0.12, frame));
    b.translate(0, y + springY * 0.62, 0.12, () => b.box(w, 0.12, 0.12, frame));
  }
}

function archWindow(b, side, extent, u, y, w, h, glass = C.glass, frame = C.stoneLight, door = false) {
  onWall(b, side, extent, u, y, () => localArchWindow(b, 0, w, h, glass, frame, door));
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

/** Compact framed office window (stone surround plate + glass pane + sill). */
function officeWindow(b, side, extent, u, y, w, h) {
  onWall(b, side, extent, u, y, () => {
    b.translate(0, -0.18, -0.02, () => b.box(w + 0.4, h + 0.36, 0.24, C.stoneLight));
    b.translate(0, 0, 0.04, () => b.box(w, h, 0.24, C.glass));
  });
}

/** Vertical louvre slit with horizontal stone louvre slats on all sides. */
function localLouvre(b, y, w, h) {
  b.translate(0, y, -0.02, () => b.box(w, h, 0.26, C.slateDark));
  for (const s of [-1, 1])
    b.translate(s * (w / 2 + 0.14), y, 0.05, () => b.box(0.3, h + 0.2, 0.34, C.stoneLight));
  const slats = 5;
  for (let i = 1; i <= slats; i++) {
    b.translate(0, y + (h * i) / (slats + 1), 0.08, () => b.box(w, 0.2, 0.3, C.stoneLight));
  }
}

export default [
  {
    id: 'old-town-hall-leipzig',
    cityId: 'leipzig-center',
    position: { x: -80.1, z: -63.8 },
    yaw: -1.6,
    height: 44,
    expectedHeight: 44,
    footprint: [94, 25],
    quizCamera: { yaw: -1.52, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 3, targetHeight: 17 },
    explorerCamera: { yaw: -1.2, zoomIndex: 0, targetHeight: 16 },
    references: [
      {
        title: 'Altes Rathaus (Leipzig) (93.2 m Markt facade, 20.6 m depth, left-offset tower, steep roof)',
        url: 'https://de.wikipedia.org/wiki/Altes_Rathaus_(Leipzig)',
      },
      {
        title: 'OSM Altes Rathaus way 8031319 footprint (-80.1, -63.8), tower part offset (-11.57, +7.94)',
        url: 'https://www.openstreetmap.org/way/8031319',
      },
    ],
    scaleNote:
      '93.2 m Renaissance hall with ground arcades, continuous frieze and cornices, steep dormered roof to 31 m and left-offset clock tower to 44 m.',
    build(b) {
      // Two-storey Renaissance body: 93.2 m along local x, 20.6 m deep.
      b.box(93.2, 15.6, 20.6, C.sandstoneLight);
      b.box(93.5, 1.0, 20.9, C.sandstoneDark);
      b.translate(0, 5.6, 0, () => b.box(94.0, 0.65, 21.4, C.stoneLight));
      b.translate(0, 14.6, 0, () => b.box(93.8, 1.0, 21.2, C.sandstone));
      b.translate(0, 15.6, 0, () => b.box(94.4, 0.8, 21.8, C.stoneLight));

      const bayX = [];
      for (let i = 0; i <= 20; i++) bayX.push(-43.2 + i * 4.32);

      // Continuous ground-storey arcades and framed windows on BOTH front and back plus short ends.
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 10.3 : 46.6;
        const us = isLong ? bayX : [-6.5, -2.2, 2.2, 6.5];
        for (const u of us) {
          const towerOverlap = side === 'front' && Math.abs(u + 11.57) < 6.2;
          if (!towerOverlap) {
            archWindow(b, side, ext, u, 0.6, 2.4, 4.6, C.glass, C.sandstone, false);
            framedWindow(b, side, ext, u, 6.9, 2.0, 3.2, C.glass, C.stoneLight);
            framedWindow(b, side, ext, u, 10.9, 2.0, 3.0, C.glass, C.stoneLight);
          }
        }
        // Stone pilasters and Latin frieze rhythm blocks around all four facades.
        const pilUs = isLong
          ? bayX.map((x) => x + 2.16).filter((x) => x < 45.5)
          : [-8.7, -4.35, 0, 4.35, 8.7];
        for (const u of pilUs) {
          if (side === 'front' && Math.abs(u + 11.57) < 5.4) continue;
          onWall(b, side, ext, u, 6.25, () => b.box(0.55, 8.35, 0.3, C.stoneLight));
        }
        const friezeUs = isLong
          ? bayX.map((x) => x + 2.16).filter((x) => x < 45.5)
          : [-8.7, -4.35, 0, 4.35, 8.7];
        for (const u of friezeUs) {
          onWall(b, side, ext, u, 14.85, () => b.box(0.5, 0.5, 0.28, C.stoneLight));
        }
      }

      // Steep red tile roof rising from y=16.4 to ridge 31.0 m with two embedded dormer rows on BOTH slopes.
      b.translate(0, 16.4, 0, () => {
        b.prismGable(94.0, 14.6, 21.6, C.tileRed, { axis: 'x', gableColor: C.sandstoneLight });
        b.translate(0, 14.5, 0, () => b.box(94.2, 0.5, 0.8, C.brickDark));
        for (const sideSign of [-1, 1]) {
          for (const x of bayX) {
            if (sideSign === 1 && Math.abs(x + 11.57) < 6.8) continue;
            gableDormer(b, sideSign, x, 7.6, 0, 14.6, 21.6, 2.3, 2.4, C.sandstoneLight, C.tileRed);
            gableDormer(b, sideSign, x, 4.3, 0, 14.6, 21.6, 2.2, 2.2, C.sandstoneLight, C.tileRed);
          }
        }
      });
      // Gable-end windows on east and west roof triangles.
      for (const side of ['left', 'right']) {
        for (const u of [-3.5, 3.5]) framedWindow(b, side, 47.0, u, 18.8, 1.8, 3.0, C.glass, C.stoneLight);
      }

      // Asymmetric clock tower rising from ground at measured OSM offset (-11.57, +7.94).
      b.translate(-11.57, 0, 7.94, () => {
        b.box(10.6, 2.4, 10.6, C.sandstoneDark);
        b.box(9.6, 27.6, 9.6, C.sandstoneLight);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 4.55, 2.4, sz * 4.55, () => b.box(1.2, 25.2, 1.2, C.stoneLight));
        }
        for (const side of ['front', 'back', 'left', 'right']) {
          if (side === 'front') {
            archWindow(b, side, 4.8, 0, 0.2, 3.2, 6.4, C.brownDark, C.stoneLight, true);
            onWall(b, side, 4.8, 0, 0, () => {
              b.box(5.8, 0.35, 1.5, C.sandstoneDark);
            });
          } else {
            framedWindow(b, side, 4.8, 0, 4.0, 1.9, 4.0, C.glass, C.stoneLight);
          }
          framedWindow(b, side, 4.8, 0, 10.5, 1.9, 4.2, C.glass, C.stoneLight);
          framedWindow(b, side, 4.8, 0, 18.8, 1.9, 4.2, C.glass, C.stoneLight);
        }
        b.translate(0, 27.0, 0, () => b.box(10.6, 0.8, 10.6, C.stoneLight));

        // Clock stage with clock4 on all four tower walls centred at y = 30 m.
        b.translate(0, 27.4, 0, () => {
          b.box(9.8, 5.6, 9.8, C.sandstone);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1])
              b.translate(sx * 4.65, 0, sz * 4.65, () => b.box(1.0, 5.6, 1.0, C.stoneLight));
          }
          clock4(b, 2.6, 4.93, 1.95, C.gold, C.cream);
        });
        b.translate(0, 33.0, 0, () => b.box(10.8, 0.9, 10.8, C.stoneLight));
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * 4.5, 33.9, sz * 4.5, () =>
              b.cylinder(0.55, 3.4, 6, C.stoneLight, { rTop: 0.05 }),
            );
          }
        }

        // Octagonal lantern drum and Baroque tower helmet reaching 44.0 m total.
        b.translate(0, 33.9, 0, () => {
          b.cylinder(4.2, 2.3, 8, C.sandstoneLight);
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 4.2 * Math.cos(Math.PI / 8), 0.5, a, () => b.box(0.85, 1.3, 0.24, C.slateDark));
          }
          b.translate(0, 2.3, 0, () => {
            b.cylinder(4.75, 0.5, 8, C.stoneLight);
            b.translate(0, 0.5, 0, () => {
              b.dome(4.6, 4.8, 16, C.slate, { style: 'onion' });
              b.translate(0, 4.2, 0, () => {
                b.cylinder(1.15, 1.7, 8, C.sandstoneLight);
                b.translate(0, 1.7, 0, () => b.cylinder(1.3, 0.85, 8, C.slate, { rTop: 0.12 }));
              });
            });
          });
        });
        b.translate(0, 42.85, 0, () => b.cross(1.15, C.gold));
      });
    },
  },
  {
    id: 'st-thomas-church-leipzig',
    cityId: 'leipzig-center',
    position: { x: -272, z: 52.5 },
    yaw: 0.12,
    height: 68,
    expectedHeight: 68,
    footprint: [82, 30],
    quizCamera: { yaw: 2.95, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 27 },
    explorerCamera: { yaw: -2.8, zoomIndex: 0, targetHeight: 26 },
    references: [
      {
        title: 'St. Thomas Church, Leipzig (76 m length, tower 68 m, 25 m wide nave)',
        url: 'https://en.wikipedia.org/wiki/St._Thomas_Church,_Leipzig',
      },
      { title: 'OSM Thomaskirche way 41803555 footprint', url: 'https://www.openstreetmap.org/way/41803555' },
    ],
    scaleNote:
      'Late-Gothic hall church with warm sandstone nave, buttressed lancet bays, polygonal choir and 68 m west tower with steep slate spire.',
    build(b) {
      // Nave along local x from -24 to +29 (53 m), width 24 m, walls to 21 m.
      b.translate(2.5, 0, 0, () => {
        b.box(53, 21, 24, C.sandstone);
        b.box(53.4, 1.4, 24.4, C.sandstoneDark);
        b.translate(0, 20.3, 0, () => b.box(53.8, 0.7, 24.8, C.stoneLight));
        b.translate(0, 21, 0, () => {
          b.prismGable(53.4, 14, 25.6, C.slate, { axis: 'x', gableColor: C.sandstone });
          b.translate(0, 13.95, 0, () => b.box(53.5, 0.45, 0.7, C.slateDark));
        });
        // Gothic buttresses and tall pointed lancet windows on both long sides.
        for (let i = 0; i < 10; i++) {
          const bx = -23.0 + i * 5.6;
          for (const s of [-1, 1]) {
            b.translate(bx, 0, s * 12, () => {
              b.box(1.3, 14, 1.9, C.sandstoneLight);
              b.translate(0, 14, -s * 0.2, () => b.box(1.05, 7.5, 1.45, C.sandstoneLight));
              b.translate(0, 21.5, -s * 0.2, () => b.cylinder(0.55, 3.2, 6, C.stoneLight, { rTop: 0.06 }));
            });
          }
          if (i < 9) {
            for (const side of ['front', 'back'])
              gothicWindow(b, side, 12, bx + 2.8, 5.5, 2.3, 11.5, C.glass, C.stoneLight);
          }
        }
      });

      // East choir bay with pitched gable roof (x 29..35.5) and polygonal choir apse with tall windows.
      b.translate(32.25, 0, 0, () => {
        b.box(6.5, 21, 21, C.sandstone);
        b.translate(0, 20.4, 0, () => b.box(6.9, 0.6, 21.8, C.stoneLight));
        b.translate(0, 21, 0, () =>
          b.prismGable(7.2, 13.5, 22.6, C.slate, { axis: 'x', gableColor: C.sandstone }),
        );
        for (const side of ['front', 'back'])
          gothicWindow(b, side, 10.5, 0, 5.5, 2.1, 11.0, C.glass, C.stoneLight);
      });
      b.translate(35.5, 0, 0, () => {
        b.cylinder(10.2, 21, 8, C.sandstone);
        b.translate(0, 20.3, 0, () => b.cylinder(10.5, 0.7, 8, C.stoneLight));
        for (const deg of [-67.5, -22.5, 22.5, 67.5]) {
          const a = (deg * Math.PI) / 180;
          radial(b, 10.2 * Math.cos(Math.PI / 8) - 0.02, 5.5, a, () =>
            localGothicWindow(b, 0, 2.3, 11.5, C.glass, C.stoneLight),
          );
        }
        for (const deg of [-45, 0, 45]) {
          const a = (deg * Math.PI) / 180;
          b.translate(Math.cos(a) * 9.9, 0, Math.sin(a) * 9.9, () => {
            b.box(1.3, 20.5, 1.3, C.sandstoneLight);
            b.translate(0, 20.5, 0, () => b.cylinder(0.6, 3.2, 6, C.stoneLight, { rTop: 0.06 }));
          });
        }
        b.translate(0, 21, 0, () => {
          b.cylinder(10.55, 13.5, 8, C.slate, { rTop: 0.18 });
          b.translate(0, 13.2, 0, () => b.cross(2.2, C.gold));
        });
      });

      // West tower at local x = -30 rising to 68 m total.
      b.translate(-30, 0, 0, () => {
        b.box(14.4, 3.5, 14.4, C.sandstoneDark);
        b.box(13, 35, 13, C.sandstone);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 6.3, 0, sz * 6.3, () => b.box(1.6, 38.5, 1.6, C.stoneLight));
        }
        for (const y of [15, 26, 37.6]) b.translate(0, y, 0, () => b.box(13.6, 0.55, 13.6, C.stoneLight));
        for (const side of ['front', 'back', 'left', 'right']) {
          if (side === 'left') {
            archWindow(b, side, 6.5, 0, 0.3, 3.4, 6.4, C.brownDark, C.stoneLight, true);
          } else {
            gothicWindow(b, side, 6.5, 0, 8.0, 1.6, 6.0, C.glass, C.stoneLight);
          }
          gothicWindow(b, side, 6.5, -2.1, 19.5, 1.25, 5.5, C.glass, C.stoneLight);
          gothicWindow(b, side, 6.5, 2.1, 19.5, 1.25, 5.5, C.glass, C.stoneLight);
          gothicWindow(b, side, 6.5, 0, 29.0, 1.9, 7.0, C.glass, C.stoneLight);
        }
        b.translate(0, 38.5, 0, () => b.box(14.4, 1.1, 14.4, C.stoneLight));

        // Gothic belfry storey with pointed belfry windows on all 4 sides.
        b.translate(0, 39.6, 0, () => {
          b.box(11.8, 8.0, 11.8, C.sandstoneLight);
          for (const side of ['front', 'back', 'left', 'right']) {
            gothicWindow(b, side, 5.9, 0, 1.0, 2.8, 5.8, C.glass, C.stoneLight);
            for (const u of [-3.6, 3.6]) gothicWindow(b, side, 5.9, u, 1.8, 1.0, 4.2, C.glass, C.stoneLight);
          }
          b.translate(0, 8.0, 0, () => b.box(12.8, 0.8, 12.8, C.stoneLight));
          // Octagonal drum, spire ring and steeper slate spire.
          b.translate(0, 8.8, 0, () => {
            b.cylinder(4.9, 3.0, 8, C.sandstoneLight);
            for (let i = 0; i < 8; i++) {
              const a = (i + 0.5) * (Math.PI / 4);
              radial(b, 4.9 * Math.cos(Math.PI / 8), 0.45, a, () =>
                localGothicWindow(b, 0, 1.0, 2.3, C.glass, C.stoneLight),
              );
            }
            b.translate(0, 3.0, 0, () => {
              b.cylinder(5.4, 0.8, 8, C.stoneLight);
              b.translate(0, 0.8, 0, () => b.cylinder(4.8, 13.8, 8, C.slate, { rTop: 0.14 }));
            });
          });
        });
        // Corner pinnacles attached to belfry cornice top (y = 48.4).
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * 5.2, 48.4, sz * 5.2, () => {
              b.cylinder(0.65, 2.2, 8, C.stoneLight);
              b.cylinder(0.75, 4.8, 6, C.slate, { rTop: 0.05 });
            });
          }
        }
        b.translate(0, 65.8, 0, () => b.cross(2.2, C.gold));
      });
    },
  },
  {
    id: 'st-nicholas-church-leipzig',
    cityId: 'leipzig-center',
    position: { x: 132, z: -57.5 },
    yaw: 0.12,
    height: 78,
    expectedHeight: 78,
    footprint: [52, 30],
    quizCamera: { yaw: -2.85, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 32 },
    explorerCamera: { yaw: 2.4, zoomIndex: 0, targetHeight: 28 },
    references: [
      {
        title: 'St. Nicholas Church, Leipzig (Gothic hall church, Baroque main tower added 1730)',
        url: 'https://en.wikipedia.org/wiki/St._Nicholas_Church,_Leipzig',
      },
      {
        title: 'OSM tower part at world (117.7, -58.7) -> local (-14.05, -2.9)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Hall church with western Baroque tower at OSM local (-14.05, -2.9) rising to 78 m pointed slate spire.',
    build(b) {
      // Nave body abutting tower east face: x from -9 to +30 (length 39), centre z = -2.9, width 25, walls to 23 m.
      b.translate(10.5, 0, -2.9, () => {
        b.box(39, 23, 25, C.sandstoneLight);
        b.box(39.4, 1.4, 25.4, C.sandstone);
        b.translate(0, 22.3, 0, () => b.box(39.8, 0.7, 25.8, C.stoneLight));
        b.translate(0, 23, 0, () => {
          b.prismGable(39.6, 13, 26.6, C.slate, { axis: 'x', gableColor: C.sandstoneLight });
          b.translate(0, 12.95, 0, () => b.box(39.7, 0.45, 0.7, C.slateDark));
        });
        for (let i = 0; i < 7; i++) {
          const bx = -18 + i * 6;
          for (const s of [-1, 1]) {
            b.translate(bx, 0, s * 12.5, () => {
              b.box(1.3, 16, 1.9, C.sandstone);
              b.translate(0, 16, -s * 0.2, () => b.box(1.05, 6.8, 1.4, C.sandstone));
            });
          }
          if (i < 6) {
            for (const side of ['front', 'back'])
              gothicWindow(b, side, 12.5, bx + 3, 6.5, 2.4, 11, C.glass, C.stoneLight);
          }
        }
        // East gable windows and rose window on local +x face (nave local x = +19.5).
        b.translate(19.5, 0, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            for (const u of [-5, 0, 5]) {
              b.translate(u, 0, 0, () => localGothicWindow(b, 5.5, 2.2, 11, C.glass, C.stoneLight));
            }
          }),
        );
        // Rose window mounted on roof east gable plane (nave local x = 19.8).
        b.translate(19.8, 0, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            roseWindow(b, -0.1, 28.5, 2.6, C.stoneLight, C.glass);
          }),
        );
      });

      // Baroque main tower at OSM local (-14.05, -2.9) cleanly at west gable end.
      b.translate(-14.05, 0, -2.9, () => {
        b.box(12.8, 3, 12.8, C.sandstone);
        b.box(11.6, 27, 11.6, C.sandstone);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 5.55, 3, sz * 5.55, () => b.box(1.3, 27, 1.3, C.stoneLight));
        }
        for (const y of [12, 23.5]) b.translate(0, y, 0, () => b.box(12.2, 0.55, 12.2, C.stoneLight));
        for (const side of ['front', 'back', 'left', 'right']) {
          if (side === 'left') {
            archWindow(b, side, 5.8, 0, 0.3, 3.2, 6.4, C.brownDark, C.stoneLight, true);
          } else {
            framedWindow(b, side, 5.8, 0, 6.5, 1.8, 4.5, C.glass, C.stoneLight);
          }
          framedWindow(b, side, 5.8, 0, 15.5, 1.9, 4.8, C.glass, C.stoneLight);
        }
        clock4(b, 27.0, 5.83, 1.7, C.gold, C.cream);
        b.translate(0, 30, 0, () => b.box(12.8, 1.0, 12.8, C.stoneLight));

        // Classical arched belfry stage.
        b.translate(0, 31, 0, () => {
          b.box(10.6, 12.5, 10.6, C.sandstoneLight);
          for (const side of ['front', 'back', 'left', 'right']) {
            archWindow(b, side, 5.3, 0, 1.8, 3.4, 8.2, C.slateDark, C.cream);
            for (const u of [-4.0, 4.0]) onWall(b, side, 5.3, u, 0.5, () => b.box(0.85, 11.2, 0.35, C.cream));
          }
          b.translate(0, 12.5, 0, () => b.box(11.8, 0.9, 11.8, C.stoneLight));
        });

        // Corner stone pinnacles on belfry cornice top (y = 44.4).
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * 4.9, 44.4, sz * 4.9, () => {
              b.cylinder(0.65, 1.8, 8, C.stoneLight);
              b.cylinder(0.75, 3.8, 8, C.sandstoneLight, { rTop: 0.05 });
            });
          }
        }

        // Octagonal drum and pointed slate spire to 78.0 m.
        b.translate(0, 44.4, 0, () => {
          b.cylinder(5.0, 6.5, 8, C.sandstoneLight);
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 5.0 * Math.cos(Math.PI / 8), 1.2, a, () =>
              localArchWindow(b, 0, 1.1, 3.8, C.glass, C.stoneLight),
            );
          }
          b.translate(0, 6.5, 0, () => {
            b.cylinder(5.5, 0.9, 8, C.stoneLight);
            b.translate(0, 0.9, 0, () => {
              b.cylinder(5.2, 3.5, 8, C.slate, { rTop: 3.7 });
              b.translate(0, 3.5, 0, () => b.cylinder(3.7, 20.5, 8, C.slate, { rTop: 0.1 }));
            });
          });
        });
        for (const a of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
          radial(b, 3.8, 52.1, a, () => {
            b.box(1.2, 2.6, 2.6, C.slate);
            b.translate(0, 2.6, 0, () => b.prismGable(2.8, 0.9, 1.3, C.slate, { axis: 'z' }));
          });
        }
        b.translate(0, 75.6, 0, () => b.cylinder(0.45, 0.6, 8, C.gold));
        b.translate(0, 76.1, 0, () => b.cross(1.9, C.gold));
      });
    },
  },
  {
    id: 'krochhochhaus-leipzig',
    cityId: 'leipzig-center',
    position: { x: 234.8, z: -14.1 },
    yaw: -Math.PI / 2,
    height: 43.6,
    expectedHeight: 43,
    footprint: [23, 18],
    quizCamera: { yaw: -1.35, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 22 },
    explorerCamera: { yaw: -1.1, zoomIndex: 2, targetHeight: 22 },
    references: [
      {
        title: 'Kroch High-rise (43 m, 12 storeys, 1927/28, clock, bells and two bellmen figures)',
        url: 'https://en.wikipedia.org/wiki/Kroch_High-rise',
      },
      {
        title: 'OSM Kroch-Hochhaus way 125212973 footprint (22×16 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '12-storey 22×16 m limestone office block with 33 m cornice, rooftop clock pavilion with clock4 and arched belfry housing three bronze bells and two bellmen (43.6 m overall).',
    build(b) {
      b.box(22.6, 3.2, 16.6, C.sandstoneDark);
      b.box(22, 29.0, 16, C.sandstoneLight);

      // Regular grid of framed windows on all 4 sides with continuous vertical limestone piers.
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 8 : 11;
        const cols = isLong ? 7 : 5;
        const spacing = isLong ? 2.8 : 2.7;
        for (let r = 0; r < 10; r++) {
          const y = 4.8 + r * 2.65;
          for (let c = 0; c < cols; c++) {
            const u = (c - (cols - 1) / 2) * spacing;
            officeWindow(b, side, ext, u, y, 1.6, 1.6);
          }
        }
        // Vertical limestone pilasters between window bays and corner piers.
        for (let c = 0; c <= cols; c++) {
          const u = (c - cols / 2) * spacing;
          onWall(b, side, ext, u, 3.2, () => b.box(0.55, 28.8, 0.34, C.stoneLight));
        }
      }

      // Main cornice at 33 m (band from 32.2 to 33.0 m) and roof parapet.
      b.translate(0, 32.2, 0, () => b.box(23.6, 0.8, 17.6, C.stoneLight));
      b.translate(0, 32.8, 0, () => b.parapet(22.8, 16.8, 1.0, 0.45, C.sandstoneLight));

      // Rooftop clock pavilion (y = 32.8 to 36.7) with clock4 faces on its four walls.
      b.translate(0, 32.8, 0, () => {
        b.box(10.6, 3.9, 10.6, C.sandstone);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 5.05, 0, sz * 5.05, () => b.box(0.9, 3.9, 0.9, C.stoneLight));
        }
        clock4(b, 1.95, 5.33, 1.55, C.gold, C.cream);
        b.translate(0, 3.9, 0, () => b.box(12.2, 0.7, 12.2, C.stoneLight));
      });

      // Tall arched belfry gallery from y = 37.4 to 42.3 with wide open arches revealing three bronze bells.
      b.translate(0, 37.4, 0, () => {
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          b.rotateY(rot, () => {
            b.translate(0, 0, 5.25, () =>
              b.archWall(11.4, 4.9, 0.9, 8.4, 2.0, 2.2, C.sandstoneLight, { trimColor: C.stoneLight }),
            );
          });
        }
        // Bell support beam (local y = 4.2..4.75) with ends embedded in solid arch spandrel masonry.
        b.translate(0, 4.2, 1.0, () => b.box(11.4, 0.55, 0.6, C.brownDark));

        // Three bronze bells with flared lathe profiles hung on straps from the beam (mouths at abs y = 38.0).
        const bellProfile = [
          [1.14, 0],
          [1.18, 0.16],
          [0.96, 0.48],
          [0.7, 1.25],
          [0.52, 1.9],
          [0.25, 2.15],
          [0.05, 2.25],
        ];
        for (const x of [-2.5, 0, 2.5]) {
          b.translate(x, 0.6, 1.0, () => {
            b.lathe(bellProfile, 14, C.bronzeDark, { capTop: true });
            b.cylinder(1.2, 0.2, 14, C.goldDark);
            b.translate(0, 2.2, 0, () => b.box(0.4, 0.25, 0.4, C.goldDark));
            b.translate(0, 2.1, 0, () => b.box(0.28, 1.65, 0.28, C.bronzeDark));
          });
        }
      });

      // Two stylised bellman figures standing on corbel platforms in front of the belfry, flanking the bells.
      for (const s of [-1, 1]) {
        b.translate(s * 4.3, 36.8, 6.2, () => b.box(2.2, 0.6, 2.8, C.stoneLight));
        b.translate(s * 4.3, 37.4, 6.4, () => {
          b.box(1.5, 0.3, 1.5, C.stoneLight);
          b.translate(0, 0.3, 0, () => b.figure(3.4, C.sandstoneDark));
        });
      }

      // Belfry top cornice and clean cap reaching 43.6 m.
      b.translate(0, 42.3, 0, () => {
        b.box(12.2, 0.5, 12.2, C.stoneLight);
        b.translate(0, 0.5, 0, () => b.pyramid(11.6, 0.8, 11.6, C.slate));
      });
      b.translate(0, 43.25, 0, () => b.cylinder(0.26, 0.35, 6, C.gold));
    },
  },
  {
    id: 'city-hochhaus-leipzig',
    cityId: 'leipzig-center',
    position: { x: 190, z: 210 },
    yaw: 0.18,
    height: 142.5,
    expectedHeight: 142.5,
    footprint: [36, 28],
    quizCamera: { yaw: 0.72, zoomIndex: 0, minZoomIndex: 0, maxZoomIndex: 2, targetHeight: 62 },
    explorerCamera: { yaw: 0.5, zoomIndex: 0, targetHeight: 68 },
    references: [
      {
        title: 'City-Hochhaus Leipzig (142.5 m, 36 storeys, Hermann Henselmann, shaped like an open book)',
        url: 'https://en.wikipedia.org/wiki/City-Hochhaus_Leipzig',
      },
      {
        title: 'OSM building parts with height=142 m near (190, 210)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '142.5 m twin-slab curtain-wall tower with limestone pilasters, window grids on all 4 sides and signature split parallel crown slabs.',
    build(b) {
      // Plinth podium (y = 0 to 4).
      b.box(35, 4, 26, C.sandstoneDark);
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 13 : 17.5;
        onWall(b, side, ext, 0, 0.7, () => b.box(isLong ? 30 : 21, 2.4, 0.24, C.glass));
      }

      // Two parallel slabs forming Henselmann's open-book twin-slab plan with central recessed spine.
      for (const sx of [-9.0, 9.0]) {
        b.translate(sx, 4, 0, () => b.box(15.6, 120, 25, C.sandstoneLight));
      }
      b.translate(0, 4, 0, () => b.box(5.0, 120, 18, C.stoneLight));

      // Vertical limestone fins and 32 rows of blue glass windows on all 4 sides.
      for (const sx of [-9.0, 9.0]) {
        // Front and back faces (z = ±12.5): 5 window bays per slab.
        for (const zs of [-1, 1]) {
          for (const off of [-7.3, -4.2, -1.4, 1.4, 4.2, 7.3]) {
            b.translate(sx + off, 4, zs * 12.46, () => b.box(0.85, 120, 0.5, C.cream));
          }
          for (let r = 0; r < 32; r++) {
            const y = 6.0 + r * 3.6;
            for (const off of [-5.6, -2.8, 0, 2.8, 5.6]) {
              b.translate(sx + off, y, zs * (12.5 - 0.02), () => b.box(1.75, 1.85, 0.26, C.glass));
            }
          }
        }
        // Outer narrow faces (x = ±16.8): 8 window bays with limestone fins.
        const xs = Math.sign(sx);
        for (const off of [-11.2, -8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4, 11.2]) {
          b.translate(sx + xs * 7.75, 4, off, () => b.box(0.5, 120, 0.85, C.cream));
        }
        for (let r = 0; r < 32; r++) {
          const y = 6.0 + r * 3.6;
          for (const z of [-9.8, -7, -4.2, -1.4, 1.4, 4.2, 7, 9.8]) {
            b.translate(sx + xs * (7.8 - 0.02), y, z, () => b.box(0.26, 1.85, 1.75, C.glass));
          }
        }
      }
      // Stair-strip windows in the central open-book recess on front and back spine faces (z = ±9).
      for (let r = 0; r < 32; r++) {
        const y = 6.0 + r * 3.6;
        for (const zs of [-1, 1]) b.translate(0, y, zs * (9 - 0.02), () => b.box(1.1, 1.85, 0.26, C.glass));
      }

      // Clean shaft cornice bridging both slabs.
      b.translate(0, 123.6, 0, () => b.box(34.4, 1.0, 25.8, C.stoneLight));

      // Signature two parallel crown slabs with open notch between them (y = 124.6 to 138.6).
      for (const sx of [-9.0, 9.0]) {
        b.translate(sx, 124.6, 0, () => {
          b.box(15.0, 13.0, 23.6, C.sandstoneLight);
          for (let r = 0; r < 3; r++) {
            const y = 2.0 + r * 3.5;
            for (const off of [-4.5, -1.5, 1.5, 4.5]) {
              for (const zs of [-1, 1])
                b.translate(off, y, zs * (11.8 - 0.02), () => b.box(1.7, 1.9, 0.26, C.glass));
            }
            for (const off of [-7, -3.5, 0, 3.5, 7]) {
              for (const xs of [-1, 1])
                b.translate(xs * (7.5 - 0.02), y, off, () => b.box(0.26, 1.9, 1.7, C.glass));
            }
          }
          // Vertical limestone fins on crown faces.
          for (const off of [-6.2, -3.0, 0, 3.0, 6.2]) {
            for (const zs of [-1, 1]) b.translate(off, 0, zs * 11.76, () => b.box(0.6, 13, 0.4, C.cream));
          }
          b.translate(0, 13.0, 0, () => b.box(15.8, 1.0, 24.4, C.stoneLight));
        });
      }

      // Rooftop technical penthouse and antenna mast reaching 142.5 m.
      b.translate(9.0, 138.6, -5.0, () => {
        b.box(4.0, 1.8, 4.0, C.stoneLight);
        b.translate(0, 1.8, 0, () => b.cylinder(0.35, 1.1, 8, C.slateDark));
        b.translate(0, 2.8, 0, () => b.cylinder(0.14, 1.1, 6, C.slateDark));
      });
    },
  },
  {
    id: 'paulinum-leipzig',
    cityId: 'leipzig-center',
    position: { x: 187.7, z: 84 },
    yaw: -0.23,
    height: 55,
    expectedHeight: 55,
    footprint: [43, 45],
    quizCamera: { yaw: 0.88, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 0.7, zoomIndex: 1, targetHeight: 22 },
    references: [
      {
        title: 'Paulinum (University of Leipzig), designed by Erick van Egeraat, collegiate Gothic facade',
        url: 'https://en.wikipedia.org/wiki/Paulinum_(University_of_Leipzig)',
      },
      {
        title: 'OSM Paulinum (55 m tower part at local (15.67, 14.3), main hall along local z)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Contemporary collegiate-Gothic hall with dark pitched roof (ridge 39 m), framed slot windows, mullioned choir glazing and louvre-slotted tower to 55 m.',
    build(b) {
      // Hall with ridge along local z from -23.8 to +14.8 (centre z = -4.5, width 26, walls to 23 m, ridge 39 m).
      b.translate(0, 0, -4.5, () => {
        b.box(26, 23, 37, C.sandstoneLight);
        b.box(26.4, 1.2, 37.4, C.stoneLight);
        b.translate(0, 22.4, 0, () => b.box(26.8, 0.7, 37.6, C.stoneLight));
        b.translate(0, 23, 0, () => {
          b.prismGable(38.6, 16, 27.2, C.slateDark, { axis: 'z', gableColor: C.sandstoneLight });
          b.translate(0, 15.9, 0, () => b.box(0.7, 0.5, 38.8, C.slate));
        });

        // Vertical framed slot windows on both side walls below roofline with concrete pilaster fins between.
        for (const side of ['left', 'right']) {
          for (let i = 0; i < 8; i++) {
            const u = -14.7 + i * 4.2;
            onWall(b, side, 13, u, 4.5, () => localFramedWindow(b, 0, 1.6, 14, C.glass, C.stoneLight, true));
          }
          for (let i = 0; i <= 8; i++) {
            const u = -16.8 + i * 4.2;
            onWall(b, side, 13, u, 1.2, () => b.box(0.5, 21.2, 0.8, C.stoneLight));
          }
        }

        // Rear choir glazing wall (-z) with full mullion grid below roofline and gable slots above.
        b.translate(0, 0, -18.5, () =>
          b.rotateY(Math.PI, () => {
            b.translate(0, 3.0, -0.02, () => b.box(20, 17, 0.26, C.glass));
            for (const x of [-9.8, -6.5, -3.25, 0, 3.25, 6.5, 9.8]) {
              b.translate(x, 3.0, 0.11, () => b.box(0.34, 17, 0.14, C.stoneLight));
            }
            for (let i = 0; i <= 5; i++) {
              b.translate(0, 3.0 + i * 3.35, 0.11, () => b.box(20.2, 0.32, 0.14, C.stoneLight));
            }
            b.translate(0, 2.4, 0.1, () => b.box(20.8, 0.6, 0.4, C.stoneLight));
          }),
        );
        // Gable lancets mounted flush on roof gable planes (local z = ±19.3) above roof base 23.
        for (const zs of [-1, 1]) {
          b.translate(0, 0, zs * 19.25, () =>
            b.rotateY(zs === 1 ? 0 : Math.PI, () => {
              for (const u of [-4, 0, 4]) b.translate(u, 0, 0, () => localGothicWindow(b, 24.5, 1.6, 6.0));
            }),
          );
        }

        // Front collegiate facade (+z) with vertical glazing bays, portal and upper window.
        b.translate(0, 0, 18.5, () => {
          for (const u of [-8, -4, 4, 8])
            framedWindow(b, 'front', 0, u, 6.0, 1.8, 12.0, C.glass, C.stoneLight);
          archWindow(b, 'front', 0.05, 0, 0.5, 3.4, 5.6, C.brownDark, C.stoneLight, true);
          framedWindow(b, 'front', 0, 0, 7.0, 2.2, 9.0, C.glass, C.stoneLight);
        });
      });

      // Low assembly / auditorium side wing attached on -x side.
      b.translate(-16, 0, -6, () => {
        b.box(9, 14, 24, C.sandstoneLight);
        b.translate(0, 13.3, 0, () => b.box(9.6, 0.7, 24.6, C.stoneLight));
        b.translate(0, 14, 0, () => b.hipRoof(9.4, 3.0, 24.4, C.slateDark));
        for (const u of [-8, -4, 0, 4, 8])
          framedWindow(b, 'left', 4.5, u, 4.0, 1.8, 6.0, C.glass, C.stoneLight);
        for (const side of ['front', 'back']) {
          for (const u of [-2, 2]) framedWindow(b, side, 12, u, 4.0, 1.6, 5.5, C.glass, C.stoneLight);
        }
      });

      // Slender tower at measured local offset (15.67, 14.3) with vertical louvre slits on all 4 sides to 55 m.
      b.translate(15.67, 0, 14.3, () => {
        b.box(10.4, 50.5, 10.4, C.sandstoneLight);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1])
            b.translate(sx * 4.95, 0, sz * 4.95, () => b.box(1.1, 50.5, 1.1, C.stoneLight));
        }
        for (const y of [20, 40]) b.translate(0, y, 0, () => b.box(10.9, 0.55, 10.9, C.stoneLight));
        for (const side of ['front', 'back', 'left', 'right']) {
          for (const u of [-2.7, 0, 2.7]) {
            onWall(b, side, 5.2, u, 6.5, () => localLouvre(b, 0, 1.3, 11.5));
            onWall(b, side, 5.2, u, 22.5, () => localLouvre(b, 0, 1.3, 15.0));
            onWall(b, side, 5.2, u, 42.0, () => localLouvre(b, 0, 1.35, 6.6));
          }
        }
        b.translate(0, 50.5, 0, () => b.box(11.4, 0.9, 11.4, C.stoneLight));
        b.translate(0, 51.4, 0, () => {
          b.box(11.2, 0.6, 11.2, C.stoneLight);
          b.translate(0, 0.6, 0, () => b.box(2.6, 0.8, 2.6, C.stoneLight));
        });
        b.translate(0, 51.6, 0, () => b.cross(3.4, C.gold));
      });
    },
  },
];
