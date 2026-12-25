/** Curated architectural model specifications for leipzig-center. Authored in metres, Y-up. */
import { C, clock4, clockFace, roseWindow } from './common.mjs';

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
    b.translate(0, 0, 0.18, () => b.box(0.14, h, 0.12, C.stoneLight));
  });
}

/** Ornate Renaissance dormer with three window bays and a stepped/voluted gable. */
function renaissanceGable(b, sideSign, x) {
  b.translate(x, 1.4, sideSign * 6.2, () =>
    b.rotateY(sideSign === 1 ? 0 : Math.PI, () => {
      b.box(6.2, 6.4, 3.6, C.sandstoneLight);
      for (const y of [0.8, 3.8]) {
        for (const u of [-1.65, 0, 1.65])
          b.translate(u, 0, 1.84, () => localFramedWindow(b, y, 1.05, 2.15, C.glassDark, C.stoneLight, true));
      }
      b.translate(0, 6.4, 0, () => {
        b.box(6.8, 0.45, 4.0, C.stoneLight);
        let lastW = 6.2;
        for (const [i, w] of [5.2, 3.7, 2.2].entries()) {
          const y = 0.45 + i * 1.35;
          b.translate(0, y, 0, () => b.box(w, 1.4, 3.2 - i * 0.45, C.sandstoneLight));
          for (const s of [-1, 1]) {
            b.beam([s * lastW * 0.5, y, 1.85], [s * w * 0.5, y + 1.25, 1.85], 0.38, C.stoneLight);
            b.translate(s * (w / 2 + 0.15), y + 0.3, 1.75, () =>
              b.cylinder(0.28, 0.8, 8, C.stoneLight, { rTop: 0.06 }),
            );
          }
          lastW = w;
        }
        b.translate(0, 4.45, 0, () => b.cylinder(0.3, 1.0, 8, C.stoneLight, { rTop: 0.05 }));
      });
    }),
  );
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
      '93.2 m Renaissance hall with ground arcades, ornamental stepped roof gables, red tile roof to 31 m and left-offset clock/copper-lantern tower to 44 m.',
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

      // Steep red tile roof with large ornamental Renaissance gables and only small dormers between them.
      b.translate(0, 16.4, 0, () => {
        b.prismGable(94.0, 14.6, 21.6, C.tileRed, { axis: 'x', gableColor: C.sandstoneLight });
        b.translate(0, 14.5, 0, () => b.box(94.2, 0.5, 0.8, C.brickDark));
        const ornate = [-36, -24, 3, 18, 33];
        for (const sideSign of [-1, 1]) {
          for (const x of ornate) renaissanceGable(b, sideSign, x);
          for (const x of bayX) {
            if (Math.abs(x + 11.57) < 6.8 || ornate.some((g) => Math.abs(g - x) < 4.5)) continue;
            if (Math.round((x + 43.2) / 4.32) % 2 === 0)
              gableDormer(b, sideSign, x, 7.7, 0, 14.6, 21.6, 1.8, 2.0, C.sandstoneLight, C.tileRed);
          }
        }
      });
      // The west roof end has the tall stepped Renaissance gable visible in the reference.
      b.translate(-46.65, 16.4, 0, () => {
        for (let i = 0; i < 6; i++)
          b.translate(0, i * 2.4, 0, () => b.box(0.9, 2.4, 21.4 - i * 3.25, C.sandstoneLight));
        b.translate(0, 14.4, 0, () => b.cylinder(0.32, 1.0, 8, C.stoneLight, { rTop: 0.05 }));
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
        // Projecting Renaissance oriel and its dark roof above the entrance balcony.
        b.translate(0, 12.8, 0, () => {
          b.box(11.4, 3.8, 11.4, C.sandstoneLight);
          for (const side of ['front', 'back', 'left', 'right']) {
            for (const u of [-3.1, 0, 3.1])
              framedWindow(b, side, 5.72, u, 0.65, 1.45, 2.2, C.glassDark, C.stoneLight);
          }
          b.translate(0, 3.8, 0, () => b.hipRoof(12.2, 1.6, 12.2, C.slateDark));
        });
        b.translate(0, 27.0, 0, () => b.box(10.6, 0.8, 10.6, C.stoneLight));

        // Clock stage with large blue-and-gold dials on all four tower walls centred at y = 30 m.
        b.translate(0, 27.4, 0, () => {
          b.box(9.8, 5.6, 9.8, C.sandstone);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1])
              b.translate(sx * 4.65, 0, sz * 4.65, () => b.box(1.0, 5.6, 1.0, C.stoneLight));
          }
          clock4(b, 2.6, 4.93, 2.3, C.gold, C.glassLight);
        });
        b.translate(0, 33.0, 0, () => b.box(10.8, 0.9, 10.8, C.stoneLight));

        // Copper Baroque helmet and dark open lantern, topped by the small gilt weather vane.
        b.translate(0, 33.9, 0, () => {
          b.cylinder(4.6, 1.6, 12, C.sandstoneLight);
          for (let i = 0; i < 8; i++) {
            const a = (i + 0.5) * (Math.PI / 4);
            radial(b, 4.55, 0.35, a, () => b.box(0.7, 0.85, 0.24, C.glassDark));
          }
          b.translate(0, 1.6, 0, () => {
            b.cylinder(5.0, 0.5, 16, C.stoneLight);
            b.translate(0, 0.5, 0, () => {
              b.dome(4.8, 3.8, 20, C.patina, { style: 'onion' });
              b.translate(0, 3.2, 0, () => {
                b.cylinder(1.45, 3.2, 12, C.slateDark);
                for (let i = 0; i < 8; i++) {
                  const a = (i * Math.PI * 2) / 8;
                  radial(b, 1.9, 0, a, () => b.column(0.17, 3.2, C.slateDark, { segments: 6 }));
                }
                b.translate(0, 3.2, 0, () => {
                  b.cylinder(2.3, 0.35, 12, C.patinaDark);
                  b.translate(0, 0.35, 0, () => {
                    b.dome(1.9, 0.75, 12, C.patinaDark, { style: 'onion' });
                    b.translate(0, 0.75, 0, () => {
                      b.cylinder(0.09, 0.5, 6, C.gold);
                      b.translate(0, 0.28, 0, () => b.box(1.0, 0.08, 0.08, C.gold));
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
      'Late-Gothic hall church with pale plastered nave, stone buttresses, polygonal choir and 68 m west tower with copper Baroque cupola and open lantern.',
    build(b) {
      // Nave along local x from -24 to +29 (53 m), width 24 m, walls to 21 m.
      b.translate(2.5, 0, 0, () => {
        b.box(53, 21, 24, C.cream);
        b.box(53.4, 1.4, 24.4, C.sandstoneDark);
        b.translate(0, 20.3, 0, () => b.box(53.8, 0.7, 24.8, C.stoneLight));
        b.translate(0, 21, 0, () => {
          b.prismGable(53.4, 14, 25.6, C.slate, { axis: 'x', gableColor: C.cream });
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
        b.box(6.5, 21, 21, C.cream);
        b.translate(0, 20.4, 0, () => b.box(6.9, 0.6, 21.8, C.stoneLight));
        b.translate(0, 21, 0, () =>
          b.prismGable(7.2, 13.5, 22.6, C.slate, { axis: 'x', gableColor: C.cream }),
        );
        for (const side of ['front', 'back'])
          gothicWindow(b, side, 10.5, 0, 5.5, 2.1, 11.0, C.glass, C.stoneLight);
      });
      b.translate(35.5, 0, 0, () => {
        b.cylinder(10.2, 21, 8, C.cream);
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

      // West tower: stone lower shaft, pale quoined upper shaft and Baroque cupola to 68 m.
      b.translate(-30, 0, 0, () => {
        b.box(14.4, 3.5, 14.4, C.sandstoneDark);
        b.box(13, 17, 13, C.sandstone);
        b.translate(0, 17, 0, () => {
          b.box(13, 22, 13, C.cream);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              for (let y = 0; y < 22; y += 1.45)
                b.translate(sx * 6.25, y, sz * 6.25, () => b.box(1.25, 0.72, 1.25, C.sandstoneDark));
            }
          }
          for (const side of ['front', 'back', 'left', 'right']) {
            gothicWindow(b, side, 6.5, 0, 3.5, 2.0, 7.0, C.glassDark, C.sandstoneLight);
            framedWindow(b, side, 6.5, 0, 13.0, 1.25, 2.8, C.glassDark, C.sandstoneLight);
            gothicWindow(b, side, 6.5, 0, 17.0, 1.55, 4.0, C.glassDark, C.sandstoneLight);
          }
        });
        for (const side of ['front', 'back', 'left', 'right']) {
          if (side === 'left') archWindow(b, side, 6.5, 0, 0.3, 3.4, 6.4, C.brownDark, C.stoneLight, true);
          else framedWindow(b, side, 6.5, 0, 9.0, 0.75, 2.0, C.glassDark, C.stoneLight);
        }
        for (const y of [17, 38.5]) b.translate(0, y, 0, () => b.box(14.0, 0.7, 14.0, C.stoneLight));
        b.translate(0, 39.2, 0, () => {
          b.box(14.4, 0.9, 14.4, C.stoneLight);
          b.translate(0, 0.9, 0, () => {
            b.cylinder(6.2, 8.0, 8, C.cream);
            for (let i = 0; i < 8; i++) {
              const a = (i + 0.5) * (Math.PI / 4);
              radial(b, 6.2 * Math.cos(Math.PI / 8), 1.6, a, () =>
                localFramedWindow(b, 0, 1.5, 3.8, C.glassDark, C.sandstoneLight, true),
              );
            }
            b.translate(0, 8.0, 0, () => {
              b.cylinder(6.55, 0.5, 16, C.sandstoneDark);
              b.translate(0, 0.5, 0, () => {
                b.dome(5.8, 6.0, 20, C.slate, { style: 'hemisphere' });
                b.translate(0, 5.8, 0, () => {
                  b.cylinder(1.6, 5.8, 12, C.slateDark);
                  for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI * 2) / 8;
                    radial(b, 2.05, 0, a, () => b.column(0.2, 5.8, C.sandstoneLight, { segments: 8 }));
                  }
                  b.translate(0, 5.8, 0, () => {
                    b.cylinder(2.6, 0.5, 12, C.slateDark);
                    b.translate(0, 0.5, 0, () => {
                      b.dome(2.2, 2.0, 12, C.slate, { style: 'hemisphere' });
                      b.translate(0, 1.9, 0, () => {
                        b.cylinder(0.08, 5.4, 6, C.gold);
                        b.translate(0, 1.2, 0, () => b.cylinder(0.24, 0.35, 8, C.gold));
                        b.translate(0, 4.4, 0, () => b.box(1.2, 0.08, 0.08, C.gold));
                      });
                    });
                  });
                });
              });
            });
          });
        });
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 5.6, 40.1, sz * 5.6, () => {
              b.cylinder(0.35, 1.4, 8, C.sandstoneLight);
              b.translate(0, 1.4, 0, () => b.cylinder(0.45, 1.1, 6, C.slate, { rTop: 0.05 }));
            });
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
      'Hall church with steep intersecting slate roofs and western Baroque tower at OSM local (-14.05, -2.9), with staged open lanterns and slender spire to 78 m.',
    build(b) {
      // Nave body abutting tower east face: x from -9 to +30 (length 39), centre z = -2.9, width 25, walls to 23 m.
      b.translate(10.5, 0, -2.9, () => {
        b.box(39, 23, 25, C.sandstone);
        b.box(39.4, 1.4, 25.4, C.sandstone);
        b.translate(0, 22.3, 0, () => b.box(39.8, 0.7, 25.8, C.stoneLight));
        b.translate(0, 23, 0, () => {
          b.prismGable(39.6, 13, 26.6, C.slate, { axis: 'x', gableColor: C.sandstone });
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
      });

      // Cross-gabled transept produces the clustered steep roof silhouette visible in the photograph.
      b.translate(8, 0, -2.9, () => {
        b.box(12.4, 23, 30, C.sandstone);
        b.translate(0, 22.3, 0, () => b.box(12.8, 0.7, 30.4, C.stoneLight));
        b.translate(0, 23, 0, () =>
          b.prismGable(30.6, 13, 13.0, C.slateDark, { axis: 'z', gableColor: C.sandstone }),
        );
        for (const side of ['front', 'back']) {
          for (const u of [-2.7, 2.7])
            gothicWindow(b, side, 15, u, 5.5, 2.2, 12.0, C.glassDark, C.stoneLight);
          onWall(b, side, 15, 0, 23.5, () => localGothicWindow(b, 0, 2.0, 6.0, C.glassDark, C.stoneLight));
        }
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

        // Staged octagonal drums, a dark open lantern and only a slender terminal spire.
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
              b.cylinder(4.6, 6.0, 8, C.ochreLight);
              for (let i = 0; i < 8; i++) {
                const a = (i + 0.5) * (Math.PI / 4);
                radial(b, 4.6 * Math.cos(Math.PI / 8), 1.0, a, () =>
                  localArchWindow(b, 0, 1.15, 3.7, C.glassDark, C.cream),
                );
              }
              b.translate(0, 6.0, 0, () => {
                b.cylinder(5.1, 0.7, 12, C.stoneLight);
                for (let i = 0; i < 8; i++) {
                  const a = (i * Math.PI * 2) / 8;
                  radial(b, 4.25, 0.7, a, () => {
                    b.box(0.7, 0.8, 0.7, C.stoneLight);
                    b.translate(0, 0.8, 0, () => b.cylinder(0.26, 1.8, 6, C.sandstoneLight, { rTop: 0.05 }));
                  });
                }
                b.translate(0, 0.7, 0, () => {
                  b.cylinder(2.7, 7.0, 12, C.slateDark);
                  for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI * 2) / 8;
                    radial(b, 3.35, 0, a, () => b.column(0.25, 7.0, C.sandstoneLight, { segments: 8 }));
                  }
                  b.translate(0, 7.0, 0, () => {
                    b.cylinder(3.8, 0.6, 12, C.slateDark);
                    b.translate(0, 0.6, 0, () => {
                      b.cylinder(3.0, 4.0, 10, C.slate, { rTop: 1.4 });
                      b.translate(0, 4.0, 0, () => b.cylinder(1.4, 5.5, 10, C.slate, { rTop: 0.12 }));
                      b.translate(0, 9.5, 0, () => {
                        b.cylinder(0.45, 0.6, 8, C.gold);
                        b.translate(0, 0.5, 0, () => {
                          b.cylinder(0.09, 1.9, 6, C.gold);
                          b.translate(0, 1.2, 0, () => b.box(1.0, 0.08, 0.08, C.gold));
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
      '12-storey 22×16 m limestone slab with three-bay paired windows, a large facade clock, inscription frieze and rooftop bell with two bellmen (43.6 m overall).',
    build(b) {
      b.box(22.6, 3.2, 16.6, C.sandstoneDark);
      b.box(22, 29.0, 16, C.sandstoneLight);

      // Three paired-window bays on the broad faces and two on the narrow faces.
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 8 : 11;
        const cols = isLong ? 3 : 2;
        const spacing = isLong ? 5.6 : 5.0;
        for (let r = 0; r < 10; r++) {
          const y = 4.8 + r * 2.65;
          for (let c = 0; c < cols; c++) {
            const u = (c - (cols - 1) / 2) * spacing;
            officeWindow(b, side, ext, u, y, 2.0, 1.7);
          }
        }
        for (const u of isLong ? [-7.5, -2.5, 2.5, 7.5] : [-4.5, 0, 4.5])
          onWall(b, side, ext, u, 0.45, () => b.box(isLong ? 3.6 : 3.0, 2.25, 0.28, C.glassDark));
      }

      // The large clock is applied directly to the main facade, with sculpture and the blue orb above it.
      clockFace(b, 8.08, 27.8, 2.55, C.goldDark, C.sandstoneDark);
      for (const sx of [-1, 1]) {
        b.translate(sx * 3.6, 29.0, 8.22, () => {
          b.box(1.4, 0.6, 0.5, C.stoneLight);
          b.translate(0, 0.6, 0, () => b.figure(1.7, C.sandstoneDark));
        });
      }
      b.translate(0, 31.35, 8.1, () => {
        b.rotateX(Math.PI / 2, () => b.cylinder(0.9, 0.2, 20, C.goldDark));
        b.translate(0, 0, 0.15, () => b.rotateX(Math.PI / 2, () => b.cylinder(0.7, 0.2, 20, C.glassLight)));
      });

      // Inscription attic, dentilled cornice and shallow roof terrace.
      b.translate(0, 32.2, 0, () => b.box(23.6, 0.8, 17.6, C.stoneLight));
      b.translate(0, 33.0, 0, () => {
        b.box(22.5, 2.0, 16.1, C.sandstoneLight);
        for (const rot of [0, Math.PI]) {
          b.rotateY(rot, () => {
            for (let i = -12; i <= 12; i++)
              b.translate(i * 0.72, 0.72 + (i % 2) * 0.15, 8.09, () =>
                b.box(0.38, 0.55, 0.12, C.sandstoneDark),
              );
          });
        }
        b.translate(0, 2.0, 0, () => {
          b.box(23.7, 0.7, 17.7, C.stoneLight);
          for (const z of [-8.45, 8.45])
            for (let x = -10.5; x <= 10.5; x += 1.2)
              b.translate(x, -0.45, z, () => b.box(0.48, 0.5, 0.5, C.stoneLight));
          b.translate(0, 0.7, 0, () => b.parapet(22.8, 16.8, 0.6, 0.4, C.sandstoneLight));
        });
      });

      // A single prominent rooftop bell and its two bellmen, as in the reference silhouette.
      for (const x of [-1.8, 1.8]) b.translate(x, 36.3, 0, () => b.box(0.35, 4.7, 0.35, C.brownDark));
      b.translate(0, 40.7, 0, () => b.box(4.4, 0.4, 0.45, C.brownDark));
      const bellProfile = [
        [1.45, 0],
        [1.5, 0.2],
        [1.15, 0.7],
        [0.8, 2.0],
        [0.55, 2.8],
        [0.2, 3.1],
        [0.05, 3.2],
      ];
      b.translate(0, 37.0, 0, () => {
        b.lathe(bellProfile, 16, C.bronzeDark, { capTop: true });
        b.cylinder(1.5, 0.2, 16, C.goldDark);
        b.translate(0, 3.1, 0, () => b.box(0.35, 1.1, 0.35, C.bronzeDark));
      });
      for (const sx of [-1, 1]) {
        b.translate(sx * 4.1, 36.3, 1.0, () => {
          b.box(1.6, 0.35, 1.6, C.stoneLight);
          b.translate(0, 0.35, 0, () => {
            b.figure(3.6, C.sandstoneDark);
            b.beam([0, 2.2, 0], [-sx * 1.3, 2.8, 0], 0.22, C.sandstoneDark);
            b.translate(-sx * 1.3, 2.7, 0, () => b.box(0.65, 0.3, 0.35, C.bronzeDark));
          });
        });
      }
      for (const x of [-9.0, 9.0])
        for (const z of [-6.2, 6.2])
          b.translate(x, 35.7, z, () => {
            b.cylinder(0.12, 2.0, 6, C.slateDark);
            b.translate(0, 1.7, 0, () => b.cylinder(0.35, 0.5, 8, C.gold));
          });
      b.translate(0, 41.0, 0, () => b.cylinder(0.12, 2.6, 6, C.gold));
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
      '142.5 m open-book tower with a shallow-V plan, continuously swept saddle roof, silver window-grid facade and dark glazed narrow face.',
    build(b) {
      // Glazed podium.
      b.box(35, 4, 26, C.slateDark);
      for (const side of ['front', 'back', 'left', 'right']) {
        const isLong = side === 'front' || side === 'back';
        const ext = isLong ? 13 : 17.5;
        onWall(b, side, ext, 0, 0.7, () => b.box(isLong ? 30 : 21, 2.4, 0.24, C.glass));
      }

      const halfW = 17;
      const segments = 14;
      const step = (halfW * 2) / segments;
      const topAt = (x) => 126 + (x < 0 ? 12 : 6) * Math.pow(Math.abs(x) / halfW, 1.65);
      const frontAt = (x) => 6.0 + 9.0 * (Math.abs(x) / halfW);
      const leftTop = topAt(-halfW);
      const rightTop = topAt(halfW);
      const outerFront = frontAt(halfW);

      // A single continuous crescent slab: both plan and roofline sweep smoothly into the central valley.
      for (let i = 0; i < segments; i++) {
        const x0 = -halfW + i * step;
        const x1 = x0 + step;
        const xc = (x0 + x1) / 2;
        const z0 = frontAt(x0);
        const z1 = frontAt(x1);
        const zc = (z0 + z1) / 2;
        const h0 = topAt(x0);
        const h1 = topAt(x1);
        const hMin = Math.min(h0, h1);
        b.quad([x0, 4, z0], [x1, 4, z1], [x1, h1, z1], [x0, h0, z0], C.greyLight);
        b.quad([x1, 4, -12.5], [x0, 4, -12.5], [x0, h0, -12.5], [x1, h1, -12.5], C.greyLight);
        b.quad([x0, h0, z0], [x1, h1, z1], [x1, h1, -12.5], [x0, h0, -12.5], C.stoneLight);
        b.beam([x0, h0, z0], [x1, h1, z1], 0.42, C.stoneLight);
        b.beam([x0, h0, -12.5], [x1, h1, -12.5], 0.42, C.stoneLight);

        const angle = -Math.atan2(z1 - z0, step);
        const panelW = Math.hypot(step, z1 - z0);
        b.translate(xc, 0, zc, () =>
          b.rotateY(angle, () => {
            b.translate(-panelW / 2, 4, 0.04, () => b.box(0.32, hMin - 4, 0.34, C.stoneLight));
            for (let r = 0; r < 36; r++) {
              const y = 6.0 + r * 3.5;
              if (y + 1.9 < hMin - 0.8) b.translate(0, y, 0.06, () => b.box(1.28, 1.85, 0.26, C.glassDark));
            }
          }),
        );
        for (let r = 0; r < 36; r++) {
          const y = 6.0 + r * 3.5;
          if (y + 1.9 < hMin - 0.8) {
            b.translate(xc, y, -12.54, () => b.box(1.28, 1.85, 0.26, C.glassDark));
          }
        }
        b.translate(x0, 4, -12.46, () => b.box(0.32, h0 - 4, 0.34, C.stoneLight));
      }

      // The narrow outer face is a blue curtain wall with dense horizontal transoms.
      const sideDepth = outerFront + 12.5;
      b.quad(
        [17, 4, outerFront],
        [17, 4, -12.5],
        [17, rightTop, -12.5],
        [17, rightTop, outerFront],
        C.glassDark,
      );
      for (let c = 0; c <= 9; c++) {
        const z = -12.5 + c * (sideDepth / 9);
        b.translate(17.08, 4, z, () => b.box(0.3, rightTop - 4, 0.24, C.stoneLight));
      }
      for (let r = 0; r < 38; r++) {
        const y = 5.2 + r * 3.45;
        const sideMid = (outerFront - 12.5) * 0.5;
        if (y < rightTop - 0.4) b.translate(17.1, y, sideMid, () => b.box(0.3, 0.22, sideDepth, C.greyLight));
        if (y + 2.2 < rightTop - 0.8) {
          for (let c = 0; c < 9; c++) {
            const z = -12.5 + (c + 0.5) * (sideDepth / 9);
            b.translate(17.04, y + 0.35, z, () =>
              b.box(0.24, 2.25, sideDepth / 11, c % 3 === 0 ? C.glass : C.glassLight),
            );
          }
        }
      }
      // Opposite narrow face stays predominantly silver stone.
      b.quad(
        [-17, 4, -12.5],
        [-17, 4, outerFront],
        [-17, leftTop, outerFront],
        [-17, leftTop, -12.5],
        C.greyLight,
      );
      for (const z of [-9, -3, 3, 9]) {
        b.translate(-17.06, 4, z, () => b.box(0.34, leftTop - 4, 0.5, C.stoneLight));
        for (let r = 0; r < 34; r++)
          b.translate(-17.1, 6 + r * 3.6, z + 1.5, () => b.box(0.24, 1.8, 1.15, C.glassDark));
      }

      // Slim antenna on the tallest outer corner, reaching the legacy 142.5 m overall height.
      const mastBase = topAt(-16.5);
      b.translate(-16.5, mastBase, 0, () => {
        b.box(1.2, 0.8, 1.2, C.stoneLight);
        b.translate(0, 0.8, 0, () => b.cylinder(0.18, 3.2, 8, C.slateDark));
        b.translate(0, 4.0, 0, () => b.cylinder(0.09, 1.02, 6, C.slateDark));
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
    quizCamera: { yaw: 0.25, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 0.4, zoomIndex: 1, targetHeight: 22 },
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
      'Contemporary glazed university hall with white curtain-wall fins, 39 m glazed gable and rose, pointed portal and slender 55 m blade tower.',
    build(b) {
      // Blue-green curtain-wall hall with a dark glass-and-metal pitched roof.
      b.translate(0, 0, -4.5, () => {
        b.box(26, 20, 37, C.copperBlue);
        b.box(26.4, 1.2, 37.4, C.stoneLight);
        b.translate(0, 20, 0, () => b.box(26.8, 0.7, 37.6, C.stoneLight));
        b.translate(0, 20.7, 0, () => {
          b.prismGable(38.6, 18.3, 27.2, C.glassLight, { axis: 'z', gableColor: C.copperBlue });
          b.translate(0, 18.2, 0, () => b.box(0.65, 0.45, 38.8, C.stoneLight));
          for (const sx of [-1, 1]) {
            for (const z of [-17, -12, -7, -2, 3, 8, 13, 18])
              b.beam([sx * 13.6, 0, z], [0, 18.3, z], 0.28, C.stoneLight);
            for (const t of [0.25, 0.5, 0.75])
              b.beam(
                [sx * 13.6 * (1 - t), 18.3 * t, -19.2],
                [sx * 13.6 * (1 - t), 18.3 * t, 19.2],
                0.18,
                C.greyLight,
              );
          }
        });

        // Dense curtain-wall mullions on both long sides.
        for (const side of ['left', 'right']) {
          for (let i = 0; i <= 10; i++) {
            const u = -16.8 + i * 3.36;
            onWall(b, side, 13, u, 1.2, () => b.box(0.45, 18.8, 0.55, C.stoneLight));
          }
          for (const y of [4.0, 8.0, 12.0, 16.0, 19.8])
            onWall(b, side, 13, 0, y, () => b.box(37, 0.22, 0.3, C.greyLight));
        }

        // Front gable: white sloping frame, vertical fins and circular tracery window.
        b.translate(0, 0, 19.35, () => {
          b.tri([13.6, 20.7, 0], [-13.6, 20.7, 0], [0, 39.0, 0], C.cream);
          b.beam([-13.6, 20.7, 0], [0, 39.0, 0], 0.75, C.cream);
          b.beam([13.6, 20.7, 0], [0, 39.0, 0], 0.75, C.cream);
          for (const x of [-8, -4, 0, 4, 8]) {
            const h = 18.3 * (1 - Math.abs(x) / 13.6);
            b.translate(x, 20.7, 0.03, () => b.box(0.38, h, 0.3, C.stoneLight));
          }
          roseWindow(b, 0.12, 29.3, 2.2, C.cream, C.glassDark);
        });

        // Glazed lower front with the large white pointed portal surround and entrance canopy.
        b.translate(0, 0, 18.55, () => {
          for (const x of [-12, -8, -4, 4, 8, 12])
            b.translate(x, 1.2, 0, () => b.box(0.45, 18.8, 0.45, C.stoneLight));
          for (const y of [4, 8, 12, 16]) b.translate(0, y, 0, () => b.box(25.5, 0.22, 0.3, C.greyLight));
          b.translate(0, 0.5, 0.08, () => {
            b.box(5.9, 12.8, 0.25, C.glassDark);
            b.archWall(10.5, 15.5, 0.9, 6.0, 8.5, 4.8, C.cream, { shape: 'pointed', trimColor: C.white });
            for (const x of [-1.8, 0, 1.8])
              b.translate(x, 0, 0.22, () => b.box(0.18, 11.5, 0.16, C.stoneLight));
          });
          b.translate(0, 4.6, 1.3, () => b.box(12.0, 0.45, 3.0, C.slateDark));
        });

        // Rear wall uses the same glazed curtain-wall language rather than Gothic masonry.
        b.translate(0, 0, -18.55, () =>
          b.rotateY(Math.PI, () => {
            for (const x of [-12, -8, -4, 0, 4, 8, 12])
              b.translate(x, 1.2, 0, () => b.box(0.45, 18.8, 0.45, C.stoneLight));
            for (const y of [4, 8, 12, 16]) b.translate(0, y, 0, () => b.box(25.5, 0.22, 0.3, C.greyLight));
          }),
        );
      });

      // Glazed auditorium wing with vertical fins and a long rooflight.
      b.translate(-16, 0, -6, () => {
        b.box(9, 17, 24, C.copperBlue);
        b.translate(0, 16.5, 0, () => b.box(9.6, 0.5, 24.6, C.stoneLight));
        b.translate(0, 17, 0, () => {
          b.hipRoofZ(9.4, 3.0, 24.4, C.slateDark);
          b.translate(0, 2.75, 0, () => b.box(1.8, 0.3, 16, C.glassLight));
        });
        for (const side of ['left', 'right']) {
          for (const u of [-10, -6, -2, 2, 6, 10])
            onWall(b, side, 4.5, u, 0.8, () => b.box(0.4, 15.7, 0.5, C.stoneLight));
          for (const y of [4, 8, 12, 16]) onWall(b, side, 4.5, 0, y, () => b.box(24, 0.2, 0.28, C.greyLight));
        }
      });

      // A second glazed wing balances the broad modern complex in the reference photograph.
      b.translate(18.0, 0, -8.0, () => {
        b.box(10, 16, 28, C.copperBlue);
        b.translate(0, 16, 0, () => {
          b.box(10.5, 0.5, 28.5, C.stoneLight);
          b.translate(0, 0.5, 0, () => b.hipRoofZ(10.2, 2.4, 28.2, C.glassLight));
        });
        for (const side of ['left', 'right']) {
          for (const u of [-12, -8, -4, 0, 4, 8, 12])
            onWall(b, side, 5, u, 0.8, () => b.box(0.4, 14.8, 0.5, C.stoneLight));
          for (const y of [4, 8, 12, 15.5]) onWall(b, side, 5, 0, y, () => b.box(28, 0.2, 0.28, C.greyLight));
        }
        for (const zSide of [-1, 1]) {
          b.translate(0, 0.8, zSide * 14.05, () => {
            for (const x of [-4, -2, 0, 2, 4])
              b.translate(x, 0, 0, () => b.box(0.35, 14.8, 0.3, C.stoneLight));
            for (const y of [4, 8, 12]) b.translate(0, y, 0, () => b.box(9.5, 0.2, 0.3, C.greyLight));
          });
        }
      });

      // Slender white blade at the measured tower offset; no masonry louvre box or cross.
      b.translate(15.67, 0, 14.3, () => {
        b.box(9.0, 12.0, 4.2, C.stoneLight);
        b.translate(0, 12.0, 0, () => b.prismGable(4.2, 43.0, 9.0, C.stoneLight, { axis: 'z' }));
        b.translate(0, 0, 2.14, () => {
          b.box(6.8, 10.5, 0.24, C.glassLight);
          b.tri([-3.6, 12.0, 0], [3.6, 12.0, 0], [0, 53.5, 0], C.glassLight);
          b.tri([-1.2, 15.0, 0.05], [1.2, 15.0, 0.05], [0, 52.0, 0.05], C.glassDark);
          b.beam([-4.5, 0, 0.1], [0, 55.0, 0.1], 0.5, C.cream);
          b.beam([4.5, 0, 0.1], [0, 55.0, 0.1], 0.5, C.cream);
          b.beam([0, 0, 0.16], [0, 55.0, 0.16], 0.38, C.cream);
        });
      });
    },
  },
];
