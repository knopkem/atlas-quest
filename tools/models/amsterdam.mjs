/** Curated architectural model specifications for amsterdam-centrum. Authored in metres, Y-up. */
import { C, clock4, discOnZ, hipRoofSurfaceY, rose, toLocal } from './common.mjs';

/** Place a builder on a z-constant wall plane with outward normal dir (+1 or -1 along z). */
function onZ(b, zPlane, dir, x, y, fn) {
  b.translate(x, y, zPlane, () => b.rotateY(dir > 0 ? 0 : Math.PI, fn));
}

/** Place a builder on an x-constant wall plane with outward normal dir (+1 or -1 along x). */
function onX(b, xPlane, dir, z, y, fn) {
  b.translate(xPlane, y, z, () => b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, fn));
}

/** Framed window on local +z plane at z=0. */
function winLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark, mullion = true) {
  b.translate(0, -0.3, 0.06, () => b.box(w + 0.64, h + 0.6, 0.26, frame));
  b.translate(0, 0, 0.14, () => b.box(w, h, 0.16, glass));
  b.translate(0, -0.62, 0.18, () => b.box(w + 1.0, 0.34, 0.46, frame));
  if (mullion) {
    b.translate(0, 0.2, 0.25, () => b.box(0.2, h - 0.4, 0.12, frame));
    b.translate(0, h * 0.58, 0.25, () => b.box(w, 0.18, 0.12, frame));
  }
}

/** Round-arched window on local +z plane; glass sits behind spandrels so corners stay hidden. */
function archWinLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark) {
  b.translate(0, 0, 0.05, () => b.box(w + 0.12, h + w * 0.5, 0.14, glass));
  b.translate(0, 0, 0.2, () =>
    b.archWall(w + 1.4, h + w * 0.5 + 0.75, 0.34, w, h, w * 0.5, frame, { shape: 'round' }),
  );
  b.translate(0, -0.42, 0.2, () => b.box(w + 1.3, 0.36, 0.48, frame));
  b.translate(0, 0.3, 0.14, () => b.box(0.18, h - 0.2, 0.12, frame));
}

/** Pointed Gothic window on local +z plane with stone surround and tracery mullion. */
function gothicLocal(b, w, h) {
  b.translate(0, 0, 0.05, () => b.box(w + 0.05, h, 0.14, C.glassDark));
  b.translate(0, 0, 0.18, () =>
    b.archWall(w + 1.5, h + 0.8, 0.32, w, h - w * 1.05, w * 0.95, C.stoneLight, {
      shape: 'pointed',
      trimColor: C.sandstoneLight,
    }),
  );
  b.translate(0, -0.45, 0.2, () => b.box(w + 1.3, 0.4, 0.5, C.stoneLight));
  b.translate(0, 0.25, 0.33, () => b.box(0.22, (h - w) * 0.82, 0.1, C.stoneLight));
}

function winZ(b, zPlane, dir, x, y, w, h, frame, glass) {
  onZ(b, zPlane, dir, x, y, () => winLocal(b, w, h, frame, glass));
}
function winX(b, xPlane, dir, z, y, w, h, frame, glass) {
  onX(b, xPlane, dir, z, y, () => winLocal(b, w, h, frame, glass));
}
function archZ(b, zPlane, dir, x, y, w, h, glass = C.glassDark) {
  onZ(b, zPlane, dir, x, y, () => archWinLocal(b, w, h, C.stoneLight, glass));
}
function archX(b, xPlane, dir, z, y, w, h, glass = C.glassDark) {
  onX(b, xPlane, dir, z, y, () => archWinLocal(b, w, h, C.stoneLight, glass));
}
function gothicZ(b, zPlane, dir, x, y, w, h) {
  onZ(b, zPlane, dir, x, y, () => gothicLocal(b, w, h));
}
function gothicX(b, xPlane, dir, z, y, w, h) {
  onX(b, xPlane, dir, z, y, () => gothicLocal(b, w, h));
}

/** Polygon face group on an N-gon (vertices at k*2π/N) with local +z pointing along face normal. */
function polyFace(b, cx, cz, r, sides, k, y, fn) {
  const a = ((k + 0.5) * Math.PI * 2) / sides;
  const ap = r * Math.cos(Math.PI / sides);
  b.translate(cx + ap * Math.cos(a), y, cz + ap * Math.sin(a), () =>
    b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), fn),
  );
}

/** Dormer on a sloped roof in the current group frame; surfFn(x,z) gives roof surface height. */
function slopeDormer(b, surfFn, dx, dz, w, d, faceSide, bodyCol, roofCol) {
  let sMin = Infinity,
    sMax = -Infinity;
  for (const ox of [-w / 2, w / 2]) {
    for (const oz of [-d / 2, d / 2]) {
      const s = surfFn(dx + ox, dz + oz);
      sMin = Math.min(sMin, s);
      sMax = Math.max(sMax, s);
    }
  }
  const boxBase = sMin - 1.0;
  const boxH = sMax - sMin + 3.8;
  b.translate(dx, boxBase, dz, () => {
    b.box(w, boxH, d, bodyCol);
    b.translate(0, boxH, 0, () => b.prismGable(d + 0.5, 1.4, w + 0.5, roofCol, { axis: 'z' }));
  });
  const winY = sMax + 0.35;
  winZ(b, dz + faceSide * (d / 2), faceSide, dx, winY, w * 0.48, 1.6, C.stoneLight, C.glassDark);
}

export default [
  {
    id: 'royal-palace-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-48.5, -41.3],
    yaw: 1.57,
    camYaw: 1.5,
    frontYaw: 1.5,
    scaleNote:
      'Classical Dam-square palace (~78×64 m block) with front and rear triangular pediments and central clock cupola with dark patina dome and golden weathervane to ~47 m.',
    references: [
      {
        title: 'Royal Palace of Amsterdam (built mid-17th century as city hall, royal palace from 1808)',
        url: 'https://en.wikipedia.org/wiki/Royal_Palace_of_Amsterdam',
      },
      { title: 'OSM Royal Palace relation footprint (-48.5, -41.3)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Classical block 76×62 m, front facade on local +z facing Dam.
      b.box(77, 5, 63, C.sandstone);
      for (const ry of [1.4, 2.9, 4.4]) b.translate(0, ry, 0, () => b.box(77.2, 0.2, 63.2, C.sandstoneDark));
      b.translate(0, 5, 0, () => b.box(76, 21, 62, C.sandstoneLight)); // upper 5..26, planes x=±38, z=±31
      b.translate(0, 5, 0, () => b.box(77.8, 0.7, 62.8, C.stoneLight));
      b.translate(0, 16.0, 0, () => b.box(76.8, 0.5, 62.8, C.stoneLight));
      b.translate(0, 25.2, 0, () => b.box(78, 1.2, 64, C.stoneLight)); // cornice top y=26.4

      for (let i = -5; i <= 5; i++) {
        const u = i * 6.0;
        for (const s of [-1, 1]) {
          archZ(b, s * 31.5, s, u, 1.4, 2.2, 2.4);
          archZ(b, s * 31, s, u, 6.8, 2.3, 5.4);
          winZ(b, s * 31, s, u, 17.8, 2.2, 4.6);
          if (i < 5) onZ(b, s * 31, s, u + 3.0, 5.6, () => b.box(0.95, 19.4, 0.45, C.stoneLight));
        }
      }
      for (let i = -4; i <= 4; i++) {
        const u = i * 6.0;
        for (const s of [-1, 1]) {
          archX(b, s * 38.5, s, u, 1.4, 2.2, 2.4);
          archX(b, s * 38, s, u, 6.8, 2.3, 5.4);
          winX(b, s * 38, s, u, 17.8, 2.2, 4.6);
          if (i < 4) onX(b, s * 38, s, u + 3.0, 5.6, () => b.box(0.95, 19.4, 0.45, C.stoneLight));
        }
      }

      // Front and back central risalits with proud triangular pediments above roof eave.
      for (const s of [-1, 1]) {
        b.translate(0, 0, s * 30.8, () => b.box(36, 26.4, 2.4, C.sandstoneLight));
        for (const px of [-15, -9, -3, 3, 9, 15])
          onZ(b, s * 32.0, s, px, 5.6, () => b.box(1.0, 19.4, 0.5, C.stoneLight));
        onZ(b, s * 32.0, s, 0, 0, () => {
          b.archWall(8, 11.5, 1.4, 4.4, 7, 2.2, C.stoneLight, { trimColor: C.cream });
          b.translate(0, 0, -0.45, () => b.box(4.6, 6.8, 0.4, C.brownDark));
          b.translate(0, 7, -0.2, () => b.box(3.4, 1.8, 0.3, C.glass));
        });
        for (const wx of [-11.5, -6, 6, 11.5]) {
          archZ(b, s * 32.0, s, wx, 6.8, 2.4, 5.2);
          winZ(b, s * 32.0, s, wx, 17.8, 2.3, 4.6);
        }
        b.translate(0, 26.4, s * 28.0, () =>
          b.pediment(36, 7, 8, C.sandstoneLight, { trimColor: C.stoneLight }),
        );
        onZ(b, s * 32.0, s, 0, 29.4, () =>
          discOnZ(b, 0.0, 0, 1.4, { frame: C.stoneLight, face: C.sandstoneDark, depth: 0.35 }),
        );
      }

      b.translate(0, 26.4, 0, () => {
        b.parapet(77.4, 63.4, 1.4, 0.5, C.stoneLight);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) b.translate(sx * 38.2, 1.4, sz * 31.2, () => b.figure(1.5, C.stoneLight));
        b.hipRoof(72, 7.5, 58, C.slate);
        for (const dx of [-28, -22, 22, 28]) {
          slopeDormer(
            b,
            (x, z) => hipRoofSurfaceY(72, 7.5, 58, x, z),
            dx,
            21,
            3.2,
            3.2,
            1,
            C.sandstoneLight,
            C.slateDark,
          );
          slopeDormer(
            b,
            (x, z) => hipRoofSurfaceY(72, 7.5, 58, x, z),
            dx,
            -21,
            3.2,
            3.2,
            -1,
            C.sandstoneLight,
            C.slateDark,
          );
        }
      });

      // Central clock cupola on ridge (ridge y=33.9), dark patina dome and golden weathervane to ~47 m.
      b.translate(0, 31.6, 0, () => {
        b.box(9.6, 7.2, 9.6, C.sandstoneLight);
        clock4(b, 4.6, 4.83, 2.0, C.gold, C.cream);
        b.translate(0, 7.2, 0, () => {
          b.box(10.6, 0.8, 10.6, C.stoneLight);
          b.translate(0, 0.8, 0, () => {
            b.cylinder(4.7, 1.0, 12, C.sandstoneLight);
            b.translate(0, 1.0, 0, () => {
              b.dome(4.8, 4.4, 20, C.patina);
              b.translate(0, 4.0, 0, () => {
                b.cylinder(0.75, 0.8, 8, C.gold);
                b.translate(0, 0.5, 0, () => {
                  b.cylinder(0.24, 1.9, 6, C.gold, { rTop: 0.08 });
                  b.translate(0, 1.1, 0, () => b.box(2.2, 0.28, 0.2, C.gold));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'nieuwe-kerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-20.75, -128.73],
    yaw: -0.96,
    camYaw: 0.72,
    frontYaw: 0.72,
    scaleNote:
      'Towerless 15th-century Gothic cruciform basilica (Nieuwe Kerk has no tall tower) with steep dark slate roofs to 34 m ridge, stone buttresses and small ridge flèche to ~46 m.',
    references: [
      {
        title: 'Nieuwe Kerk, Amsterdam (15th-century church on Dam Square next to the Royal Palace)',
        url: 'https://en.wikipedia.org/wiki/Nieuwe_Kerk,_Amsterdam',
      },
      { title: 'OSM Nieuwe Kerk way 220749328 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      const stone = C.sandstone;
      // Nave along local x centred at z=1: walls y=0..24, ridge at y=34, gables at x=±28.
      b.translate(0, 0, 1, () => {
        b.box(56, 24, 22, stone);
        b.translate(0, 24, 0, () =>
          b.prismGable(56, 10, 22.4, C.slate, { axis: 'x', gableColor: C.sandstoneLight }),
        );
        b.translate(0, 33.9, 0, () => b.box(56, 0.5, 0.7, C.stoneLight));
        b.translate(0, 23.3, 0, () => b.box(56.4, 0.7, 22.6, C.stoneLight));
      });

      // Transept arms along local z centred at (x=1, z=6): walls to y=24, ridge y=34.
      b.translate(1, 0, 6, () => {
        b.box(20, 24, 66, stone);
        b.translate(0, 24, 0, () =>
          b.prismGable(66, 10, 20.4, C.slateDark, { axis: 'z', gableColor: C.sandstoneLight }),
        );
        b.translate(0, 33.9, 0, () => b.box(0.7, 0.5, 66, C.stoneLight));
        b.translate(0, 23.3, 0, () => b.box(20.6, 0.7, 66.4, C.stoneLight));
      });

      for (const s of [-1, 1]) {
        const zWall = 1 + s * 11;
        for (const px of [-26, -20, -14, 14, 20, 26]) {
          b.translate(px, 0, zWall + s * 1.0, () => {
            b.box(1.2, 23, 2.4, C.stoneLight);
            b.translate(0, 23, s * 0.4, () => b.cylinder(0.42, 4.6, 6, C.stoneLight, { rTop: 0.06 }));
          });
        }
        for (const wx of [-23, -17, 17, 23]) {
          for (const off of [-1.55, 1.55]) gothicZ(b, zWall, s, wx + off, 5.5, 1.6, 12.5);
        }
      }

      for (const s of [-1, 1]) {
        const xWall = 1 + s * 10;
        for (const pz of [-26, -20, -14, 14, 20, 26, 32, 38]) {
          b.translate(xWall + s * 1.0, 0, pz, () => {
            b.box(2.4, 23, 1.2, C.stoneLight);
            b.translate(s * 0.4, 23, 0, () => b.cylinder(0.42, 4.6, 6, C.stoneLight, { rTop: 0.06 }));
          });
        }
        for (const wz of [-23, -17, 17, 23, 29, 35]) {
          for (const off of [-1.55, 1.55]) gothicX(b, xWall, s, wz + off, 5.5, 1.6, 12.5);
        }
      }

      // Transept end gables (z=-27 and z=+39) with pointed arch window, side lancets, rose and cross.
      for (const [zEnd, dir] of [
        [-27, -1],
        [39, 1],
      ]) {
        onZ(b, zEnd, dir, 1, 0, () => {
          b.archWall(6.4, 16, 0.9, 4.4, 10, 3.4, C.stoneLight, { shape: 'pointed', trimColor: C.sandstone });
          b.translate(0, 0, -0.2, () => b.box(4.4, 12.5, 0.4, C.glassDark));
          rose(b, 0.02, 27.5, 3.5, C.stoneLight, C.glass);
          b.translate(0, 33.8, 0, () => b.cross(2.8, C.stoneLight));
        });
        for (const off of [-6.2, 6.2]) gothicZ(b, zEnd, dir, 1 + off, 6, 1.8, 11);
      }

      // West front facade integrated into local +x gable plane (x=28, facing Dam / frontYaw 0.72).
      onX(b, 28, 1, 1, 0, () => {
        b.archWall(15, 15, 2.2, 6.8, 9, 5.2, C.sandstoneLight, {
          shape: 'pointed',
          trimColor: C.stoneLight,
        });
        b.translate(0, 0, -0.05, () => b.box(6.8, 8.8, 0.4, C.brownDark));
        b.translate(0, 8.8, -0.05, () => b.box(4.6, 3.2, 0.3, C.glassDark));
        rose(b, 0.0, 23.5, 4.8, C.stoneLight, C.glass);
        b.translate(0, 33.8, 0, () => b.cross(3.0, C.stoneLight));
      });
      for (const pz of [-8.0, -3.2, 5.2, 10.0]) {
        b.translate(28.8, 0, pz, () => {
          b.box(1.8, 26, 1.6, C.stoneLight);
          b.translate(0.1, 26, 0, () => b.cylinder(0.45, 5, 6, C.stoneLight, { rTop: 0.06 }));
        });
      }

      // East choir end on local -x (x=-28) detailed for back view.
      for (const off of [-6.2, 0, 6.2]) gothicX(b, -28, -1, 1 + off, 5, 2.4, 13.5);
      onX(b, -28, -1, 1, 28, () => rose(b, 0.0, 0, 3.8, C.stoneLight, C.glass));
      b.translate(-28, 33.8, 1, () => b.cross(2.8, C.stoneLight));
      for (const pz of [-8.5, 10.5]) b.translate(-28.5, 0, pz, () => b.box(1.5, 26, 1.4, C.stoneLight));

      // Small slender octagonal ridge flèche on crossing (base embedded in ridge y=32).
      b.translate(1, 32, 6, () => {
        b.cylinder(2.8, 6, 8, C.sandstoneLight);
        for (let k = 0; k < 8; k++)
          polyFace(b, 0, 0, 2.8, 8, k, 2.2, () =>
            b.translate(0, 0, 0.04, () => b.box(1.0, 2.6, 0.25, C.slateDark)),
          );
        b.translate(0, 6, 0, () => {
          b.cylinder(3.2, 0.6, 8, C.stoneLight);
          b.translate(0, 0.6, 0, () => {
            b.cylinder(2.9, 6.4, 8, C.slateDark, { rTop: 0.08 });
            b.translate(0, 6.1, 0, () => b.cross(1.4, C.gold)); // tip ≈ 45.9 m
          });
        });
      });
    },
  },
  {
    id: 'oude-kerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [408.8, -176.16],
    yaw: -3.08,
    camYaw: 5.75,
    frontYaw: 5.75,
    scaleNote:
      'Red-brick medieval hall church with three steep slate roofs and tall brick tower to ~68 m (clock faces, belfry louvres, octagonal lantern and spire) at measured OSM tower offset.',
    references: [
      {
        title: 'Oude Kerk, Amsterdam (oldest parish church in Amsterdam, founded around 1213)',
        url: 'https://en.wikipedia.org/wiki/Oude_Kerk,_Amsterdam',
      },
      {
        title: 'OSM Oude Kerk way 57857592 and tower part near (372.9, -175.5)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      // Three parallel brick hall naves along local x (length 60 m, x=-30..30) with steep dark slate roofs.
      const roofZ = [-11, 0.5, 12];
      for (const zc of roofZ) {
        b.translate(0, 0, zc, () => {
          b.box(60, 16, 12.2, C.brick);
          b.translate(0, 15.4, 0, () => b.box(60.4, 0.6, 12.5, C.stoneLight));
          b.translate(0, 16, 0, () =>
            b.prismGable(60.4, 7, 12.4, C.slate, { axis: 'x', gableColor: C.brick }),
          );
          // Embedded dormers on both slopes, clear of transverse chapel wings at x=-3..11.
          for (const s of [-1, 1]) {
            for (const dx of [-22, -14, 14, 22]) {
              slopeDormer(
                b,
                (x, zLocal) => 7 * (1 - Math.abs(zLocal) / 6.2),
                dx,
                s * 3.4,
                2.8,
                2.8,
                s,
                C.brick,
                C.slateDark,
              );
            }
          }
        });
      }

      // Transverse side chapels at x≈4 on ±z (solidly overlapping outer hall walls, detailed outer faces).
      for (const [zc, dir] of [
        [-22, -1],
        [22.5, 1],
      ]) {
        b.translate(4, 0, zc, () => {
          b.box(14, 14, 11, C.brick); // outer z plane ±5.5 relative zc
          b.translate(0, 14, 0, () => b.prismGable(14.2, 5.5, 11.2, C.slate, { axis: 'x' }));
        });
        const zOuter = zc + dir * 5.5;
        for (const wx of [0.5, 7.5]) gothicZ(b, zOuter, dir, wx, 3.5, 2.4, 8.5);
        gothicX(b, 4 - 7, -1, zc, 3.5, 2.4, 8.5);
        gothicX(b, 4 + 7, 1, zc, 3.5, 2.4, 8.5);
      }

      // Stone-capped brick buttresses and pointed Gothic windows on both long outer walls (skip chapel bays).
      for (const [zWall, s] of [
        [-17, -1],
        [18.1, 1],
      ]) {
        for (const px of [-28.5, -22.5, -16.5, -10.5, -4.5, 12.5, 18.5, 24.5]) {
          b.translate(px, 0, zWall + s * 0.8, () => {
            b.box(1.2, 15.5, 2.0, C.brickDark);
            b.translate(0, 15.5, 0, () => b.pyramid(1.3, 1.3, 1.9, C.stoneLight));
          });
        }
        for (const wx of [-25.5, -19.5, -13.5, -7.5, 15.5, 21.5]) {
          gothicZ(b, zWall, s, wx, 3.6, 2.6, 10.2);
        }
      }
      // East choir gables on local -x (windows + rose/oculus on all 3 gables).
      for (const zc of roofZ) {
        gothicX(b, -30, -1, zc, 3.0, 3.0, 10.5);
        onX(b, -30, -1, zc, 19.4, () =>
          discOnZ(b, 0, 0, 1.7, { frame: C.stoneLight, face: C.glass, depth: 0.4, spokes: 6 }),
        );
        b.translate(-30, 22.8, zc, () => b.cross(1.8, C.stoneLight));
      }
      for (const bz of [-16.5, -5.5, 6, 17.5])
        b.translate(-30.6, 0, bz, () => b.box(1.5, 16, 1.2, C.brickDark));

      // Tower at OSM offset (≈35.9, 1.6), bridged solidly into nave end x=30, reaching ~68 m.
      const [tx, tz] = toLocal(372.9, -175.5, spec.position[0], spec.position[1], spec.yaw);
      b.translate((30 + tx) / 2, 0, (1 + tz) / 2, () => {
        b.box(tx - 30 + 12, 16, 14, C.brick); // connector overlaps both hall end and tower base
      });
      b.translate(tx, 0, tz, () => {
        b.box(11, 36, 11, C.brick);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 5.0, 0, sz * 5.0, () => b.box(1.4, 36, 1.4, C.brickDark));
        b.translate(0, 17.5, 0, () => b.box(11.6, 0.8, 11.6, C.stoneLight));
        b.translate(0, 35.2, 0, () => b.box(11.8, 0.8, 11.8, C.stoneLight));
        for (const s of [-1, 1]) {
          gothicZ(b, s * 5.5, s, 0, 4.5, 2.2, 10.5);
          gothicX(b, s * 5.5, s, 0, 4.5, 2.2, 10.5);
          gothicZ(b, s * 5.5, s, 0, 19.2, 1.8, 5.8);
          gothicX(b, s * 5.5, s, 0, 19.2, 1.8, 5.8);
          onZ(b, s * 5.0, s, 0, 38.5, () => {
            b.box(4.2, 7.2, 0.24, C.stoneLight);
            b.box(3.4, 6.6, 0.34, C.slateDark);
            b.translate(0, -0.32, 0.06, () => b.box(4.3, 0.34, 0.42, C.stoneLight));
            for (let k = 0; k < 6; k++)
              b.translate(0, 0.8 + k * 1.0, 0.2, () => b.box(3.3, 0.25, 0.12, C.slateLight));
          });
          onX(b, s * 5.0, s, 0, 38.5, () => {
            b.box(4.2, 7.2, 0.24, C.stoneLight);
            b.box(3.4, 6.6, 0.34, C.slateDark);
            b.translate(0, -0.32, 0.06, () => b.box(4.3, 0.34, 0.42, C.stoneLight));
            for (let k = 0; k < 6; k++)
              b.translate(0, 0.8 + k * 1.0, 0.2, () => b.box(3.3, 0.25, 0.12, C.slateLight));
          });
        }
        clock4(b, 29.5, 5.53, 2.2, C.gold, C.cream);

        // Open belfry brick stage walls behind louvre frames (36..47) and cornice.
        b.translate(0, 36, 0, () => {
          b.box(10, 11, 10, C.brick); // louvres above were placed relative to tower origin at 38.5..45.7 — matches
          b.translate(0, 11, 0, () => {
            b.box(11.8, 1.2, 11.8, C.stoneLight); // 47..48.2
            b.translate(0, 1.2, 0, () => {
              b.cylinder(4.7, 5.2, 8, C.slateDark); // octagonal lantern 48.2..53.4
              for (let k = 0; k < 8; k++)
                polyFace(b, 0, 0, 4.7, 8, k, 1.0, () =>
                  b.translate(0, 0, 0.04, () => b.box(1.6, 3.2, 0.25, C.brickDark)),
                );
              b.translate(0, 5.2, 0, () => {
                b.cylinder(5.4, 0.9, 8, C.stoneLight); // 53.4..54.3
                b.translate(0, 0.9, 0, () => {
                  b.cylinder(5.0, 12.2, 8, C.slateDark, { rTop: 0.14 }); // spire 54.3..66.5
                  for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI) / 4;
                    b.translate(Math.cos(a + Math.PI / 8) * 4.7, -0.4, Math.sin(a + Math.PI / 8) * 4.7, () =>
                      b.cylinder(0.4, 3.0, 6, C.slate, { rTop: 0.05 }),
                    );
                  }
                  b.translate(0, 11.9, 0, () => b.cross(1.8, C.gold)); // cross tip ≈ 68.0 m
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'amsterdam-centraal',
    cityId: 'amsterdam-centrum',
    position: [543.9, -617.75],
    yaw: Math.atan2(-(-608.0 - -627.5), 560.2 - 527.6),
    camYaw: -0.45,
    frontYaw: -0.45,
    scaleNote:
      'Gothic/Renaissance Revival red-brick station facade (~156 m wide, 3 grand portals) with twin towers to ~57 m and four pitched glass-and-steel train-shed roofs behind (local -z).',
    references: [
      {
        title: 'Amsterdam Centraal station (Gothic, Renaissance Revival station building)',
        url: 'https://en.wikipedia.org/wiki/Amsterdam_Centraal_station',
      },
      {
        title: 'OSM station tower parts at (527.6, -627.5) and (560.2, -608.0)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      const tA = toLocal(527.6, -627.5, spec.position[0], spec.position[1], spec.yaw);
      const tB = toLocal(560.2, -608.0, spec.position[0], spec.position[1], spec.yaw);

      // Main front facade block along local x (-78..78), front outer wall plane z=+3.6, back plane z=-22.4.
      b.translate(0, 0, -9.4, () => {
        b.box(156, 2.0, 26, C.sandstoneDark);
        b.translate(0, 2.0, 0, () => {
          b.box(156, 21, 26, C.brick); // walls y=2..23 (model), planes x=±78, z=±13 (model z -22.4..+3.6)
          b.translate(0, 9.2, 0, () => b.box(156.4, 0.7, 26.4, C.sandstoneLight));
          b.translate(0, 19.5, 0, () => b.box(157, 1.5, 27, C.stoneLight)); // cornice y 21.5..23 model
          // Stone pilasters and arched windows on front wings (outside twin towers at x=±19).
          for (const s of [-1, 1]) {
            for (let i = 0; i < 9; i++) {
              const u = s * (27 + i * 5.6);
              archZ(b, 13, 1, u, 1.6, 2.6, 5.2, C.glassDark);
              archZ(b, 13, 1, u, 11.0, 2.3, 5.0, C.glassDark);
              if (i < 8) onZ(b, 13, 1, u + s * 2.8, 2.0, () => b.box(1.0, 17.5, 0.5, C.sandstoneLight));
            }
          }
          // Side end walls (x=±78) and back wall (z=-22.4) detailed with arched windows.
          for (const sx of [-1, 1]) {
            for (const lz of [-9, -3, 3, 9]) archX(b, sx * 78, sx, lz, 5, 2.6, 7.5);
          }
          for (let i = -9; i <= 9; i++) {
            if (Math.abs(i) <= 1) continue;
            archZ(b, -13, -1, i * 7.2, 4, 2.4, 6.0);
          }
        });
        b.translate(0, 23, 0, () => b.prismGable(155, 7, 25.5, C.slate, { axis: 'x' })); // roof y=23..30
      });

      // Three grand arched entrance portals on front plane z=+3.6 between the towers.
      for (const ax of [-9.6, 0, 9.6]) {
        onZ(b, 3.6, 1, ax, 0, () => {
          b.translate(0, 0, 0.65, () =>
            b.archWall(9.2, 16.2, 2.2, 5.8, 9.6, 3.2, C.sandstoneLight, {
              trimColor: C.stoneLight,
            }),
          );
          // Recessed dark doors and glass transom behind arch soffit.
          b.translate(0, 0, -0.15, () => b.box(5.8, 9.4, 0.5, C.brownDark));
          b.translate(0, 9.6, -0.12, () => b.box(5.0, 2.6, 0.4, C.glass));
        });
        // Small arched frieze windows above portals (y 18.0..22.2).
        archZ(b, 3.6, 1, ax, 17.7, 2.2, 2.2, C.glassDark);
      }

      // Central neo-Gothic gable between the two towers with clock medallion.
      b.translate(0, 23, 4.2, () => {
        b.box(16, 4.5, 2.4, C.brick); // y 23..27.5 on cornice, front plane z=5.4
        b.translate(0, 4.5, 0, () => b.pediment(16, 6.5, 2.4, C.brick, { trimColor: C.sandstoneLight }));
      });
      onZ(b, 5.4, 1, 0, 25.3, () =>
        discOnZ(b, 0, 0, 1.65, { frame: C.gold, face: C.cream, depth: 0.4, hands: true }),
      );
      b.translate(0, 34.0, 4.2, () => b.cross(1.8, C.sandstoneLight));

      // Twin entrance towers at exact OSM local positions (±19, 0) with clocks, corner pinnacles and pyramid roofs.
      for (const [tx, tz] of [tA, tB]) {
        b.translate(tx, 0, tz, () => {
          b.box(10.4, 34, 10.4, C.brick);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 4.75, 0, sz * 4.75, () => b.box(1.3, 34, 1.3, C.sandstoneLight));
          b.translate(0, 11.5, 0, () => b.box(11.0, 0.7, 11.0, C.sandstoneLight));
          b.translate(0, 23.5, 0, () => b.box(11.0, 0.7, 11.0, C.sandstoneLight));
          for (const s of [-1, 1]) {
            archZ(b, s * 5.2, s, 0, 3.0, 2.2, 5.0);
            archX(b, s * 5.2, s, 0, 3.0, 2.2, 5.0);
            archZ(b, s * 5.2, s, 0, 13.2, 2.0, 4.4);
            archX(b, s * 5.2, s, 0, 13.2, 2.0, 4.4);
            archZ(b, s * 5.2, s, 0, 19.5, 1.8, 3.6);
            archX(b, s * 5.2, s, 0, 19.5, 1.8, 3.6);
          }
          clock4(b, 29.0, 5.23, 2.25, C.gold, C.cream);
          b.translate(0, 34, 0, () => {
            b.box(11.6, 1.2, 11.6, C.sandstoneLight); // cornice 34..35.2
            // 4 decorative corner pinnacles on cornice corners (no single thin needle spikes).
            for (const sx of [-1, 1])
              for (const sz of [-1, 1])
                b.translate(sx * 4.8, 1.2, sz * 4.8, () => {
                  b.cylinder(0.62, 4.2, 8, C.sandstoneLight);
                  b.translate(0, 4.2, 0, () => b.cylinder(0.62, 2.8, 8, C.slate, { rTop: 0.06 }));
                });
            b.translate(0, 1.2, 0, () => {
              b.pyramid(10.8, 17, 10.8, C.slate); // pyramid roof 35.2..52.2
              for (const sx of [-1, 1])
                for (const sz of [-1, 1]) b.beam([sx * 5.4, 0.1, sz * 5.4], [0, 17, 0], 0.38, C.slateDark);
              b.translate(0, 16.8, 0, () => {
                b.cylinder(0.42, 3.6, 8, C.gold, { rTop: 0.12 });
                b.translate(0, 3.4, 0, () => b.cross(1.4, C.gold)); // finial tip ≈ 56.6 m
              });
            });
          });
        });
      }

      // Arched steel-and-glass train shed roofs behind facade on local -z (z=-22..-86), strictly inside width.
      // Four pitched glass bays width 32 at x = -51, -17, 17, 51 (outer extent x=±67 < facade ±78).
      const bayCenters = [-51, -17, 17, 51];
      const yEave = 17,
        rise = 8,
        halfBayW = 16,
        zStart = -22,
        zEnd = -86;
      for (const cx of bayCenters) {
        b.translate(cx, yEave, (zStart + zEnd) / 2, () => {
          b.prismGable(zStart - zEnd, rise, halfBayW * 2, C.paleBlue, {
            axis: 'z',
            gableColor: C.paleBlue,
          });
        });
        // Steel ribs lying ON both slope planes at exact slope heights, plus purlins on the slopes.
        for (let z = zStart - 1.5; z >= zEnd + 1.0; z -= 7.5) {
          for (const s of [-1, 1]) {
            b.beam(
              [cx + s * (halfBayW - 0.1), yEave + 0.16, z],
              [cx, yEave + rise + 0.2, z],
              0.4,
              C.slateDark,
            );
          }
        }
        for (const u of [-12, -6, 6, 12]) {
          const yP = yEave + rise * (1 - Math.abs(u) / halfBayW) + 0.12;
          b.beam([cx + u, yP, zStart], [cx + u, yP, zEnd], 0.34, C.slateDark);
        }
        // Dark ridge cap along each bay.
        b.translate(cx, yEave + rise, (zStart + zEnd) / 2, () => b.box(0.7, 0.5, zStart - zEnd, C.slateDark));
      }
      // Outer brick platform side walls supporting shed outer eaves + arched end portal bays at far end.
      for (const s of [-1, 1]) {
        b.translate(s * 67, 0, (zStart + zEnd) / 2, () => {
          b.box(1.4, yEave, zStart - zEnd, C.brick);
          b.translate(0, yEave, 0, () => b.box(1.8, 0.4, zStart - zEnd + 0.4, C.stoneLight));
        });
        for (let z = -27; z >= -82; z -= 7.5) {
          archX(b, s * 67.7, s, z, 3, 2.4, 6.5);
        }
      }
      for (const cx of bayCenters) {
        onZ(b, zEnd, -1, cx, 0, () => {
          b.archWall(12, 15.5, 1.0, 9.0, 10.5, 4.5, C.brickDark, { trimColor: C.sandstone });
          b.translate(0, 0, 0.25, () => b.box(9.2, 13, 0.3, C.slateDark));
        });
      }
    },
  },
  {
    id: 'westerkerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-552.5, -198.98],
    yaw: 1.52,
    camYaw: -0.15,
    frontYaw: -0.15,
    scaleNote:
      'Renaissance cruciform church (58×29 m verified dimensions) with Westertoren to ~87 m (verified Wikipedia height 87 m) topped by blue-and-gold imperial crown at OSM tower offset.',
    references: [
      {
        title: 'Westerkerk (58 m × 29 m, Westertoren 87 m tall, Hendrick de Keyser 1620–1631)',
        url: 'https://en.wikipedia.org/wiki/Westerkerk',
      },
      {
        title: 'OSM Westerkerk way 99205257 and tower part at (-578.0, -195.3)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      // Patriarchal/double-cross church per OSM parts: spine along local z centred at x=-4.8, z=5.
      const cx = -4.8;
      b.translate(cx, 0, 5, () => {
        b.box(14.5, 25, 50, C.brick); // x -12.05..2.45, z -20..30, wall top 25
        b.translate(0, 24.2, 0, () => b.box(15.4, 0.8, 50.4, C.stoneLight));
        b.translate(0, 25, 0, () => b.prismGable(50.4, 9, 15, C.slate, { axis: 'z', gableColor: C.brick }));
      });
      // Two transept crossbars along x at z=-7.4 and z=16.6 (width 28.5 along x, depth 10 along z).
      for (const zt of [-7.4, 16.6]) {
        b.translate(cx, 0, zt, () => {
          b.box(28.5, 25, 10, C.brick);
          b.translate(0, 24.2, 0, () => b.box(28.8, 0.8, 10.5, C.stoneLight));
          b.translate(0, 25, 0, () =>
            b.prismGable(28.8, 9, 10.4, C.slate, { axis: 'x', gableColor: C.brick }),
          );
        });
        // Arched windows on crossbar front/back faces at exposed wings (x offsets ±11 from cx).
        for (const zs of [-1, 1]) {
          for (const ux of [-11, 11]) {
            archZ(b, zt + zs * 5, zs, cx + ux, 6.5, 2.6, 8.5);
            archZ(b, zt + zs * 5, zs, cx + ux, 17.5, 2.2, 4.2);
          }
          // Buttress piers on crossbar corners/wings.
          for (const ux of [-13.8, -8.2, 8.2, 13.8]) {
            b.translate(cx + ux, 0, zt + zs * 5.6, () => {
              b.box(1.2, 24, 1.6, C.brickDark);
              b.translate(0, 24, 0, () => b.box(1.3, 0.8, 1.7, C.stoneLight));
            });
          }
        }
      }
      // Spine long walls (x=cx±7.25): windows in exposed bays between/beside crossbars.
      for (const s of [-1, 1]) {
        const xWall = cx + s * 7.25;
        for (const wz of [-15.8, 1.6, 7.6, 25.5]) {
          archX(b, xWall, s, wz, 6.5, 2.4, 8.0);
          if (wz > 0) archX(b, xWall, s, wz, 17.5, 2.0, 4.0);
          else archX(b, xWall, s, wz, 17.2, 2.0, 4.2);
        }
        for (const pz of [-1.5, 4.6, 10.6, 22.5, 28.8]) {
          b.translate(xWall + s * 0.7, 0, pz, () => {
            b.box(1.5, 24, 1.2, C.brickDark);
            b.translate(0, 24, 0, () => b.box(1.6, 0.8, 1.3, C.stoneLight));
          });
        }
      }
      // Gable-end windows and roses: transept ends at x=cx±14.25 (=-19.05, +9.45) and choir end z=30.
      for (const s of [-1, 1]) {
        for (const zt of [-7.4, 16.6]) {
          archX(b, cx + s * 14.25, s, zt, 4.5, 3.8, 10.5);
          onX(b, cx + s * 14.25, s, zt, 28.0, () =>
            discOnZ(b, 0, 0, 1.9, { frame: C.stoneLight, face: C.glass, spokes: 8 }),
          );
          b.translate(cx + s * 14.25, 33.8, zt, () => b.cross(2.0, C.stoneLight));
        }
      }
      onZ(b, 30, 1, cx, 5, () => archWinLocal(b, 4.2, 11, C.stoneLight, C.glassDark));
      onZ(b, 30, 1, cx, 28.2, () => discOnZ(b, 0, 0, 2.2, { frame: C.stoneLight, face: C.glass, spokes: 8 }));
      b.translate(cx, 33.8, 30, () => b.cross(2.2, C.stoneLight));

      // Westertoren at exact OSM local offset (-5, -25.3), tower box matching OSM footprint 1:1.
      const [tx, tz] = toLocal(-578.0, -195.3, spec.position[0], spec.position[1], spec.yaw);
      // Solid link block joining tower north wall to church spine start z=-20.
      b.translate((tx + cx) / 2, 0, tz + 4.2, () => b.box(11.5, 24, 8, C.brick));
      b.translate(tx, 0, tz, () => {
        b.box(11, 45, 11, C.brick);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 5.05, 0, sz * 5.05, () => b.box(1.3, 45, 1.3, C.stoneLight));
        for (const by of [16, 32]) b.translate(0, by, 0, () => b.box(11.8, 1.0, 11.8, C.stoneLight));
        for (const s of [-1, 1]) {
          for (const [wy, w, h] of [
            [4.5, 2.4, 7],
            [19, 2.6, 8],
            [34.5, 2.6, 7.2],
          ]) {
            archZ(b, s * 5.5, s, 0, wy, w, h, C.glassDark);
            archX(b, s * 5.5, s, 0, wy, w, h, C.glassDark);
          }
        }
        b.translate(0, 45, 0, () => {
          b.box(12.6, 1.2, 12.6, C.stoneLight); // 45..46.2
          b.translate(0, 1.2, 0, () => {
            b.box(11, 8, 11, C.brick); // clock stage 46.2..54.2
            clock4(b, 4.0, 5.53, 2.5, C.gold, C.cream);
            b.translate(0, 8, 0, () => {
              b.box(12.4, 1.2, 12.4, C.stoneLight); // 54.2..55.4
              b.translate(0, 1.2, 0, () => {
                b.cylinder(5.2, 8.6, 8, C.stoneLight); // octagonal lantern 55.4..64.0
                for (let k = 0; k < 8; k++) {
                  polyFace(b, 0, 0, 5.2, 8, k, 1.4, () => {
                    b.translate(0, 0, 0.05, () => b.box(2.2, 5.8, 0.3, C.slate));
                    b.translate(0, 0, 0.1, () => b.box(1.6, 5.2, 0.32, C.slateDark));
                  });
                }
                b.translate(0, 8.6, 0, () => {
                  b.cylinder(5.9, 1.0, 8, C.stoneLight); // 64.0..65.0
                  b.translate(0, 1.0, 0, () => {
                    b.cylinder(4.8, 13.8, 8, C.slateDark, { rTop: 1.7 }); // dark spire 65.0..78.8
                    for (let i = 0; i < 8; i++) {
                      const a = (i * Math.PI) / 4;
                      b.beam(
                        [Math.cos(a) * 4.8, 0.1, Math.sin(a) * 4.8],
                        [Math.cos(a) * 1.7, 13.8, Math.sin(a) * 1.7],
                        0.3,
                        C.slate,
                      );
                    }
                    // Blue-and-gold imperial crown on spire top (Westertoren signature).
                    b.translate(0, 13.0, 0, () => {
                      b.cylinder(2.4, 2.8, 12, C.copperBlue); // blue crown ring 78.0..80.8
                      b.translate(0, 0.05, 0, () => b.cylinder(2.5, 0.4, 12, C.gold));
                      b.translate(0, 2.4, 0, () => b.cylinder(2.5, 0.4, 12, C.gold));
                      for (const [fx, fz] of [
                        [1.8, 0],
                        [-1.8, 0],
                        [0, 1.8],
                        [0, -1.8],
                      ])
                        b.translate(fx, 2.8, fz, () => b.cross(1.3, C.gold));
                      b.translate(0, 2.5, 0, () => {
                        b.cylinder(0.44, 4.7, 8, C.gold, { rTop: 0.14 });
                        b.translate(0, 4.4, 0, () => b.cross(1.7, C.gold)); // tip ≈ 86.6 m (~87 m)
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
    id: 'munttoren-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [87.1, 648.2],
    yaw: 0.2,
    camYaw: 0.5,
    frontYaw: 0.5,
    scaleNote:
      'Amsterdam Mint Tower (~45 m spire cross above ground): medieval stone gate base with arched passages, octagonal Renaissance lantern and slender dark slate spire on stone quay plinth.',
    references: [
      {
        title:
          'Munttoren (medieval Regulierspoort base, rebuilt 1620 with octagonal upper half and open spire by Hendrick de Keyser)',
        url: 'https://en.wikipedia.org/wiki/Munttoren',
      },
      {
        title: 'Wikidata P625 tower coordinate projected into city map',
        url: 'https://www.wikidata.org/wiki/Q1429748',
      },
    ],
    build(b) {
      // Low wide stone quay plinth from y=-1.5 to y=+0.8 so tower never floats or sinks in canal water.
      b.translate(0, -1.5, 0, () => b.box(19.5, 2.3, 19.5, C.sandstoneDark)); // top y=0.8
      b.translate(0, 0.45, 0, () => b.box(20.2, 0.35, 20.2, C.stoneLight)); // quay coping at 0.8

      // Square medieval gate tower y=0..19 (planes x=±5.7, z=±5.7).
      b.box(11.4, 19, 11.4, C.sandstone);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.translate(sx * 4.95, 0, sz * 4.95, () => b.box(1.7, 19, 1.7, C.sandstoneLight));
      b.translate(0, 10.6, 0, () => b.box(11.8, 0.6, 11.8, C.stoneLight));
      b.translate(0, 18, 0, () => b.box(12.4, 1.0, 12.4, C.stoneLight)); // cornice 18..19 (top 19)

      // Arched passage openings on front/back (+z/-z) with dark recessed door panels.
      for (const s of [-1, 1]) {
        onZ(b, s * 5.7, s, 0, 0, () => {
          b.archWall(7.4, 10.5, 1.3, 4.4, 6.2, 2.2, C.stoneLight, { trimColor: C.sandstoneLight });
          b.translate(0, 0, -0.45, () => b.box(4.4, 6.0, 0.4, C.brownDark));
        });
      }
      clock4(b, 14.3, 5.73, 1.75, C.gold, C.cream);

      // Octagonal Renaissance lantern mid-section y=20..29 on square cornice top.
      b.translate(0, 19, 0, () => b.box(12.8, 1.0, 12.8, C.stoneLight)); // extra cornice slab y 19..20
      b.translate(0, 20, 0, () => {
        b.cylinder(5.0, 9.0, 8, C.sandstoneLight);
        for (let k = 0; k < 8; k++) {
          // Pilasters on octagon vertices (radius 5.0).
          const av = (k * Math.PI) / 4;
          b.translate(Math.cos(av) * 5.0, 0, Math.sin(av) * 5.0, () =>
            b.rotateY(Math.atan2(Math.cos(av), Math.sin(av)), () => b.box(0.85, 9.0, 0.85, C.stoneLight)),
          );
          polyFace(b, 0, 0, 5.0, 8, k, 1.5, () => archWinLocal(b, 1.4, 4.0, C.stoneLight, C.glassDark));
        }
        b.translate(0, 9.0, 0, () => {
          b.cylinder(5.8, 0.9, 8, C.stoneLight); // 29.0..29.9
          b.translate(0, 0.9, 0, () => {
            b.cylinder(4.5, 2.4, 8, C.cream); // short spire drum 29.9..32.3
            for (let k = 0; k < 8; k++)
              polyFace(b, 0, 0, 4.5, 8, k, 0.5, () =>
                b.translate(0, 0, 0.04, () => b.box(1.1, 1.5, 0.24, C.slateDark)),
              );
            b.translate(0, 2.4, 0, () => {
              b.cylinder(4.9, 0.6, 8, C.stoneLight); // 32.3..32.9
              b.translate(0, 0.6, 0, () => {
                b.cylinder(4.3, 10.4, 8, C.slateDark, { rTop: 0.12 }); // slender spire 32.9..43.3
                b.translate(0, 10.1, 0, () => b.cross(2.0, C.gold)); // cross tip = 20 + 9 + 0.9 + 2.4 + 0.6 + 10.1 + 2.0 = 45.0 m
              });
            });
          });
        });
      });
    },
  },
];
