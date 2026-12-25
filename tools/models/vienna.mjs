/** Curated architectural model specifications for vienna-innere-stadt. Authored in metres, Y-up. */
import { C, discOnZ, hipRoofSurfaceY, rose } from './common.mjs';

/** Dormer on a sloped roof in current group frame; surfFn(x,z) gives roof surface height. */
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
  winZ(b, dz + faceSide * (d / 2), faceSide, dx, sMax + 0.35, w * 0.48, 1.6);
}

/** Place a builder on a z-constant wall plane with outward normal dir (+1 or -1 along z). */
function onZ(b, zPlane, dir, x, y, fn) {
  b.translate(x, y, zPlane, () => b.rotateY(dir > 0 ? 0 : Math.PI, fn));
}

/** Place a builder on an x-constant wall plane with outward normal dir (+1 or -1 along x). */
function onX(b, xPlane, dir, z, y, fn) {
  b.translate(xPlane, y, z, () => b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, fn));
}

/** Framed classical window built on local +z plane at z=0. */
function winLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark, mullion = true) {
  b.translate(0, -0.3, 0.06, () => b.box(w + 0.64, h + 0.6, 0.26, frame));
  b.translate(0, 0, 0.14, () => b.box(w, h, 0.16, glass));
  b.translate(0, -0.62, 0.18, () => b.box(w + 1.0, 0.34, 0.46, frame));
  if (mullion) {
    b.translate(0, 0.2, 0.25, () => b.box(0.2, h - 0.4, 0.12, frame));
    b.translate(0, h * 0.58, 0.25, () => b.box(w, 0.18, 0.12, frame));
  }
}

/** Round-arched window on local +z plane; glass sits behind stone spandrels so corners stay hidden. */
function archWinLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark) {
  b.translate(0, 0, 0.05, () => b.box(w + 0.12, h + w * 0.5, 0.14, glass));
  b.translate(0, 0, 0.2, () =>
    b.archWall(w + 1.4, h + w * 0.5 + 0.75, 0.34, w, h, w * 0.5, frame, { shape: 'round' }),
  );
  b.translate(0, -0.42, 0.2, () => b.box(w + 1.3, 0.36, 0.48, frame));
  b.translate(0, 0.3, 0.14, () => b.box(0.18, h - 0.2, 0.12, frame));
}

/** Pointed Gothic window on local +z plane. */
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
function winXHelper(b, xPlane, dir, z, y, w, h) {
  onX(b, xPlane, dir, z, y, () => winLocal(b, w, h));
}
/** Polygon face window on an N-gon centred at (cx,cz) whose vertices lie at angles k*2π/N. */
function polyFace(b, cx, cz, r, sides, k, y, fn, offsetAngle = 0) {
  const a = offsetAngle + ((k + 0.5) * Math.PI * 2) / sides;
  const ap = r * Math.cos(Math.PI / sides);
  b.translate(cx + ap * Math.cos(a), y, cz + ap * Math.sin(a), () =>
    b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), fn),
  );
}

/** Radial arched window on a circular/elliptical drum centred at (cx, cz). Angle a measured from +x toward +z. */
function radialArch(b, cx, cz, rx, rz, a, y, w, h, frame = C.stoneLight, glass = C.glassDark) {
  const nx = Math.cos(a) / rx,
    nz = Math.sin(a) / rz;
  const rot = Math.atan2(nx, nz);
  b.translate(cx + rx * Math.cos(a), y, cz + rz * Math.sin(a), () =>
    b.rotateY(rot, () => archWinLocal(b, w, h, frame, glass)),
  );
}

/** Quad lying exactly on a roof slope (normal forced upward) so tiles sit flush without floating. */
function slopeQuad(b, side, yAt, x0, x1, zA0, zB0, color, lift) {
  const p00 = [x0, yAt(zA0) + lift, side * zA0];
  const p10 = [x1, yAt(zA0) + lift, side * zA0];
  const p11 = [x1, yAt(zB0) + lift, side * zB0];
  const p01 = [x0, yAt(zB0) + lift, side * zB0];
  const ux = p10[0] - p00[0],
    uz = p10[2] - p00[2];
  const vx = p01[0] - p00[0],
    vz = p01[2] - p00[2];
  const ny = uz * vx - ux * vz;
  if (ny >= 0) b.quad(p00, p10, p11, p01, color);
  else b.quad(p01, p11, p10, p00, color);
}

/** Glazed chevron tile band on a pitched gable roof slope. */
function roofChevron(b, side, yAt, xc, zc, dx, dz, width, color, lift) {
  const quad = (coords) => {
    const [p0, p1, p2, p3] = coords.map(([x, z]) => [x, yAt(z) + lift, side * z]);
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const v = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
    const ny = u[2] * v[0] - u[0] * v[2];
    if (ny >= 0) b.quad(p0, p1, p2, p3, color);
    else b.quad(p3, p2, p1, p0, color);
  };
  const t = width * 0.5;
  quad([
    [xc - dx - t, zc - dz],
    [xc - dx + t, zc - dz],
    [xc + t, zc + dz],
    [xc - t, zc + dz],
  ]);
  quad([
    [xc - t, zc + dz],
    [xc + t, zc + dz],
    [xc + dx + t, zc - dz],
    [xc + dx - t, zc - dz],
  ]);
}

/** Hemisphere dome ribs following exact lathe facet profile of b.dome. */
function domeRibs(b, radius, height, count, color) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * (Math.PI / 2);
    pts.push([Math.max(0.05, radius * Math.cos(t)), height * Math.sin(t)]);
  }
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2;
    for (let i = 0; i < 7; i++) {
      const [r0, y0] = pts[i],
        [r1, y1] = pts[i + 1];
      b.beam(
        [(r0 + 0.05) * Math.cos(a), y0 + 0.08, (r0 + 0.05) * Math.sin(a)],
        [(r1 + 0.05) * Math.cos(a), y1 + 0.08, (r1 + 0.05) * Math.sin(a)],
        0.46,
        color,
      );
    }
  }
}

export default [
  {
    id: 'stephansdom',
    cityId: 'vienna-innere-stadt',
    position: [481.1, -407.2],
    yaw: -0.6134,
    camYaw: 5.25,
    frontYaw: 5.25,
    scaleNote:
      'Gothic cathedral 109 m long with grey-green glazed chevron tile roof; asymmetric south tower 138 m (OSM height tag 138 m) and shorter north tower ~67 m (OSM tag 66.3 m); tower offsets from OSM parts.',
    references: [
      {
        title: "St. Stephen's Cathedral, Vienna",
        url: 'https://en.wikipedia.org/wiki/St._Stephen%27s_Cathedral,_Vienna',
      },
      {
        title: 'OSM Stephansdom way 212496461 and tower building parts (height tags 138 m and 66.3 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const wallTop = 33;
      const roofRise = 22;
      const halfD = 18;
      b.box(100, wallTop, 36, C.stoneLight);
      b.box(101, 2.2, 37, C.sandstoneDark);
      b.translate(0, wallTop - 1.2, 0, () => b.box(101, 1.3, 37.2, C.sandstoneLight));
      b.translate(0, 14.5, 0, () => b.box(100.6, 0.7, 36.6, C.sandstone));

      for (let i = 0; i <= 16; i++) {
        const bx = -48 + i * 6;
        for (const s of [-1, 1]) {
          b.translate(bx, 0, s * (halfD + 0.55), () => {
            b.box(1.35, 31.5, 1.9, C.sandstoneLight);
            b.translate(0, 31.5, 0, () => b.cylinder(0.6, 4.0, 6, C.stoneLight, { rTop: 0.08 }));
          });
        }
      }
      for (let i = 0; i < 16; i++) {
        const wx = -45 + i * 6;
        gothicZ(b, halfD, 1, wx, 6, 2.6, 7.5);
        gothicZ(b, -halfD, -1, wx, 6, 2.6, 7.5);
        gothicZ(b, halfD, 1, wx, 16.2, 2.7, 12.2);
        gothicZ(b, -halfD, -1, wx, 16.2, 2.7, 12.2);
      }

      b.translate(0, wallTop, 0, () =>
        b.prismGable(102, roofRise, 36.4, C.slate, { axis: 'x', gableColor: C.sandstoneLight }),
      );
      b.translate(0, wallTop + roofRise - 0.05, 0, () => b.box(102, 0.6, 0.9, C.sandstoneDark));

      // Grey-green glazed tile chevrons + parallel-to-ridge bands on BOTH slopes, as seen from Stephansplatz.
      const yAt = (zAbs) => wallTop + roofRise * (1 - zAbs / 18.2);
      for (const side of [-1, 1]) {
        for (const [za, zb, col] of [
          [0.55, 1.5, C.ochreLight],
          [8.55, 9.35, C.slateDark],
          [16.4, 17.7, C.ochreLight],
        ]) {
          slopeQuad(b, side, yAt, -50.5, 50.5, za, zb, col, 0.12);
        }
        for (let row = 0; row < 2; row++) {
          const zc = row === 0 ? 5.0 : 13.0;
          for (let k = -5; k <= 5; k++) {
            const xc = k * 9.2 + (row === 1 ? 4.6 : 0);
            if (xc < -47 || xc > 47) continue;
            const tileColor = (k + row) % 2 === 0 ? C.ochrePale : C.patinaLight;
            roofChevron(b, side, yAt, xc, zc, 3.9, 3.25, 0.75, tileColor, 0.2);
          }
        }
      }

      // East choir octagonal apse on local +x.
      b.translate(44.5, 0, 0, () => {
        b.cylinder(10.5, 31, 8, C.stoneLight);
        b.translate(0, 31, 0, () => b.cylinder(11.0, 14, 8, C.slate, { rTop: 0.8 }));
      });
      // Octagon faces on outward (+x) side are k = -2..2 (normals from -90° to +90°).
      for (const k of [-2, -1, 0, 1]) {
        polyFace(b, 44.5, 0, 10.5, 8, k, 13, () => gothicLocal(b, 2.3, 10.5));
      }

      // West front facade between twin Romanesque Heidentürme (front plane x=-53.4).
      b.translate(-52.2, 0, 0, () => {
        b.box(2.4, 33, 19, C.sandstoneLight);
        b.translate(0, 33, 0, () => b.rotateY(Math.PI / 2, () => b.pediment(19, 7.5, 2.6, C.sandstoneLight)));
      });
      onX(b, -53.4, -1, 0, 0, () => {
        b.archWall(10, 14, 1.6, 6, 8, 5, C.sandstoneLight, { shape: 'pointed', trimColor: C.stoneLight });
        b.translate(0, 0, -0.4, () => b.box(6.2, 7.8, 0.5, C.brownDark));
        b.translate(0, 8, -0.2, () => b.box(4.2, 3.6, 0.3, C.glassDark));
        rose(b, 0.02, 23.5, 4.2, C.stoneLight, C.glass);
        b.translate(0, 40.2, 0, () => b.cross(2.4, C.gold));
      });
      for (const tz of [-10.8, 10.8]) {
        b.translate(-47.8, 0, tz, () => {
          b.box(8.8, 45, 8.8, C.sandstoneLight);
          b.translate(0, 22, 0, () => b.box(9.5, 1.0, 9.5, C.stoneLight));
          b.translate(0, 44, 0, () => b.box(9.8, 1.2, 9.8, C.stoneLight));
          for (const side of [-1, 1]) {
            gothicZ(b, side * 4.4, side, 0, 28, 2.0, 11);
            gothicX(b, side * 4.4, side, 0, 28, 2.0, 11);
          }
          b.translate(0, 45.2, 0, () => {
            b.pyramid(9.4, 18, 9.4, C.slateDark);
            b.translate(0, 17.6, 0, () => b.cross(1.9, C.gold));
          });
        });
      }

      // Slender Gothic south tower at OSM Südturm offset (4.5, 24.2), rising to ~138 m.
      b.translate(4.5, 0, 24.2, () => {
        b.box(16.5, 25, 17, C.stoneLight);
        b.translate(0, 24.4, 0, () => b.box(17.2, 1.1, 17.6, C.sandstoneLight));
        b.translate(0, 25, 0, () => {
          b.box(12.6, 35, 12.6, C.sandstoneLight);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 5.9, 0, sz * 5.9, () => {
                b.box(2.3, 36.5, 2.3, C.stoneLight);
                b.translate(0, 36.5, 0, () => b.cylinder(0.95, 6.5, 6, C.stoneLight, { rTop: 0.1 }));
              });
          for (const s of [-1, 1]) {
            for (const u of [-2.4, 2.4]) {
              gothicZ(b, s * 6.3, s, u, 5, 2.0, 22);
              gothicX(b, s * 6.3, s, u, 5, 2.0, 22);
            }
          }
          b.translate(0, 34, 0, () => b.box(13.4, 1.2, 13.4, C.stoneLight));
        });
        b.translate(0, 60.2, 0, () => {
          b.box(10.8, 28.8, 10.8, C.sandstoneLight);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 5.1, 0, sz * 5.1, () => {
                b.box(2.0, 30, 2.0, C.stoneLight);
                b.translate(0, 30, 0, () => b.cylinder(0.8, 5.5, 6, C.stoneLight, { rTop: 0.08 }));
              });
          for (const s of [-1, 1]) {
            for (const u of [-2.0, 2.0]) {
              gothicZ(b, s * 5.4, s, u, 3.5, 1.8, 21);
              gothicX(b, s * 5.4, s, u, 3.5, 1.8, 21);
            }
          }
          b.translate(0, 27.8, 0, () => b.box(12.2, 1.2, 12.2, C.stoneLight));
          b.translate(0, 29, 0, () => b.parapet(11.8, 11.8, 1.5, 0.45, C.stoneLight));
        });
        b.translate(0, 89, 0, () => {
          b.cylinder(6.4, 5.5, 8, C.stoneLight);
          b.translate(0, 5.5, 0, () => {
            b.cylinder(6.9, 40.8, 8, C.slateDark, { rTop: 0.16 });
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              b.beam(
                [Math.cos(a) * 6.9, 0.2, Math.sin(a) * 6.9],
                [Math.cos(a) * 0.2, 40.4, Math.sin(a) * 0.2],
                0.38,
                C.slate,
              );
              b.translate(Math.cos(a + Math.PI / 8) * 6.3, -0.5, Math.sin(a + Math.PI / 8) * 6.3, () =>
                b.cylinder(0.62, 7.5, 6, C.stoneLight, { rTop: 0.06 }),
              );
            }
          });
          b.translate(0, 46.2, 0, () => b.cross(2.8, C.gold)); // cross tip 138.0 m
        });
      });

      // North tower at OSM Nordturm offset (4.65, -25.1) with Renaissance dome cap to ~67 m.
      b.translate(4.65, 0, -25.1, () => {
        b.box(10.5, 29, 6, C.sandstoneLight);
        b.box(9.6, 38, 9.6, C.sandstoneLight);
        b.translate(0, 38, 0, () => b.box(10.8, 1.2, 10.8, C.stoneLight));
        for (const s of [-1, 1]) {
          gothicZ(b, s * 4.8, s, 0, 12, 2.2, 10);
          gothicX(b, s * 4.8, s, 0, 12, 2.2, 10);
          gothicZ(b, s * 4.8, s, 0, 25, 2.2, 10);
          gothicX(b, s * 4.8, s, 0, 25, 2.2, 10);
        }
        b.translate(0, 39.2, 0, () => {
          b.cylinder(5.0, 10.2, 8, C.sandstoneLight);
          for (let k = 0; k < 8; k++) {
            polyFace(b, 0, 0, 5.0, 8, k, 2.0, () =>
              b.translate(0, 0, 0.06, () => b.box(1.5, 5.2, 0.24, C.glassDark)),
            );
          }
          b.translate(0, 10.2, 0, () => {
            b.cylinder(5.9, 1.0, 8, C.stoneLight);
            b.translate(0, 1.0, 0, () => {
              b.dome(5.4, 10.8, 20, C.patina, { style: 'onion' });
              b.translate(0, 10.4, 0, () => {
                b.cylinder(1.7, 3.4, 8, C.stoneLight);
                b.translate(0, 3.2, 0, () => {
                  b.dome(1.8, 1.5, 10, C.patinaDark);
                  b.translate(0, 1.1, 0, () => b.cross(1.4, C.gold));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'hofburg-vienna',
    cityId: 'vienna-innere-stadt',
    position: [-102, -178],
    yaw: 1.52,
    camYaw: 1.25,
    frontYaw: 1.25,
    scaleNote:
      'Neue Burg / Hofburg crescent on Heldenplatz (~99×55 m) with deep continuous arcades, colossal facade order and a projecting central triumphal-arch risalit with sculptural attic to ~42 m; uniform dark slate roofs.',
    references: [
      {
        title: 'Hofburg imperial palace, former Habsburg residence',
        url: 'https://en.wikipedia.org/wiki/Hofburg',
      },
      {
        title: 'OSM Hofburg / Neue Burg building parts on Heldenplatz (-102, -185)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // A pronounced Neue Burg crescent: recessed long wings curve forward to the central arch and end pavilions.
      // The rear remains nearly straight; the facade's 14 m depth variation must read from the quiz camera.
      const frontAt = (i) => [12, 10, 15, 24][Math.abs(i)];
      for (let i = -3; i <= 3; i++) {
        const x = i * 14;
        const frontZ = frontAt(i);
        const backZ = -29;
        const depth = frontZ - backZ;
        const midZ = (frontZ + backZ) * 0.5;
        b.translate(x, 0, midZ, () => {
          b.box(14.4, 1.4, depth + 0.5, C.sandstoneDark);
          b.translate(0, 1.4, 0, () => {
            b.box(14.2, 6.2, depth, C.sandstone);
            b.translate(0, 6.2, 0, () => b.box(14.0, 20.4, depth - 0.5, C.sandstoneLight));
          });
          for (const [cy, ch, cd] of [
            [7.2, 0.7, depth + 0.7],
            [18.0, 0.55, depth + 0.4],
            [27.5, 1.5, depth + 1.0],
          ])
            b.translate(0, cy, 0, () => b.box(14.8, ch, cd, C.stoneLight));
          b.translate(0, 29, 0, () => {
            b.parapet(14.5, depth + 0.4, 1.2, 0.45, C.stoneLight);
            b.hipRoof(14.2, 4.2, depth - 1.5, C.slateDark);
          });
        });
        for (const wx of [-4.25, 0, 4.25]) {
          if (i === 0) continue; // central triumphal-arch risalit added separately
          archZ(b, frontZ, 1, x + wx, 1.2, 2.6, 5.2, C.slateDark);
          winZ(b, frontZ - 0.25, 1, x + wx, 8.7, 2.35, 5.7);
          winZ(b, frontZ - 0.25, 1, x + wx, 19.7, 2.25, 5.0);
          archZ(b, backZ, -1, x + wx, 1.6, 2.25, 4.1, C.slateDark);
          winZ(b, backZ + 0.25, -1, x + wx, 8.7, 2.35, 5.7);
          winZ(b, backZ + 0.25, -1, x + wx, 19.7, 2.25, 5.0);
        }
        if (i !== 0) {
          b.translate(x, 7.0, frontZ + 0.8, () => b.box(14.4, 0.65, 2.0, C.stoneLight));
          onZ(b, frontZ - 0.22, 1, x - 6.4, 7.4, () => b.box(0.9, 19.7, 0.55, C.cream));
          onZ(b, frontZ - 0.22, 1, x + 6.4, 7.4, () => b.box(0.9, 19.7, 0.55, C.cream));
        }
      }
      for (const s of [-1, 1]) {
        for (const z of [-23, -15, -7, 1, 9]) {
          archX(b, s * 49.2, s, z, 2.0, 2.3, 4.2, C.slateDark);
          winXHelper(b, s * 49.1, s, z, 9.0, 2.3, 5.5);
          winXHelper(b, s * 49.1, s, z, 19.8, 2.2, 4.8);
        }
      }

      // The triumphal-arch centre projects beyond every wing segment, with a tall dark vault and paired giant columns.
      b.translate(0, 0, 22.8, () => {
        b.box(27.0, 34.0, 6.4, C.sandstoneLight);
        b.translate(0, 7.2, 0, () => b.box(28.0, 0.9, 7.0, C.stoneLight));
        b.translate(0, 15.8, 0, () => b.box(27.6, 0.7, 6.8, C.stoneLight));
        b.translate(0, 28.0, 0, () => b.box(28.2, 1.3, 7.2, C.stoneLight));
        b.translate(0, 34.0, 0, () => b.box(28.2, 3.4, 7.2, C.sandstoneLight));
      });
      onZ(b, 26.0, 1, 0, 0.8, () => {
        b.archWall(15.0, 18.0, 1.4, 8.4, 11.0, 4.2, C.stoneLight, { trimColor: C.cream });
        b.translate(0, 0, -0.55, () => b.box(8.4, 11.0, 0.55, C.brownDark));
        b.translate(0, 11.0, -0.35, () => b.box(7.6, 4.5, 0.4, C.glassDark));
      });
      archZ(b, 26.05, 1, 0, 20.0, 6.0, 7.5, C.glassDark);
      for (const x of [-11.0, -7.5, 7.5, 11.0]) {
        b.translate(x, 7.8, 26.4, () => b.column(0.78, 19.8, C.cream, { segments: 10 }));
        b.translate(x, 29.0, 26.4, () => b.figure(2.8, C.stoneLight));
      }
      for (const x of [-10.0, -5.0, 0, 5.0, 10.0])
        b.translate(x, 37.4, 23.2, () => b.figure(x === 0 ? 3.8 : 3.1, C.bronzeDark));
      b.translate(0, 38.0, 23.2, () => {
        b.box(5.0, 0.7, 3.0, C.stoneLight);
        b.translate(0, 0.7, 0, () => b.figure(3.0, C.bronzeDark));
      });
      // Dense ground-floor arcade and colossal pilasters are the principal facade rhythm in the reference.
      for (const x of [-42, -35, -28, -21, 21, 28, 35, 42]) {
        const i = Math.round(x / 14);
        const frontZ = frontAt(i);
        b.translate(x, 7.8, frontZ + 0.15, () => b.column(0.52, 18.8, C.cream, { segments: 8 }));
      }
    },
  },
  {
    id: 'vienna-state-opera',
    cityId: 'vienna-innere-stadt',
    position: [178.3, 172.7],
    yaw: 2.816,
    camYaw: 2.75,
    frontYaw: 2.75,
    scaleNote:
      'Neo-Renaissance opera house (~90×118 m footprint) with five-arch front loggia, side arcades, restrained dark weathered-copper auditorium roof to ~47 m and sculptural front roof pavilions (no corner domes).',
    references: [
      {
        title: 'Vienna State Opera (built 1861–1869, first major building on the Ring Road)',
        url: 'https://en.wikipedia.org/wiki/Vienna_State_Opera',
      },
      {
        title: 'OSM Wiener Staatsoper way 8097595 footprint',
        url: 'https://www.openstreetmap.org/way/8097595',
      },
    ],
    build(b) {
      // Auditorium block centred at z=8 (z=-21..37): walls to y=31, oxidised copper mansard roof to ridge 45.2 m.
      b.translate(0, 0, 8, () => {
        b.box(73, 1.6, 61, C.sandstoneDark);
        b.translate(0, 1.6, 0, () => {
          b.box(70, 29.4, 58, C.sandstoneLight); // top local 29.4 (model 31.0), planes x=±35, z=±29
          b.translate(0, 15, 0, () => b.box(71, 0.8, 59, C.stoneLight));
          b.translate(0, 28, 0, () => b.box(72.6, 1.6, 60.6, C.stoneLight)); // top local 29.6 (model 31.2)
        });
        for (const s of [-1, 1]) {
          for (let i = 0; i < 8; i++) {
            const z = -23 + i * 6.5;
            archX(b, s * 35, s, z, 3.2, 2.8, 6.5, C.slateDark);
            archX(b, s * 35, s, z, 17.2, 2.6, 7.0);
            onX(b, s * 35, s, z + 3.25, 1.6, () => b.box(1.1, 26.4, 0.55, C.stoneLight));
          }
        }
        b.translate(0, 31.2, 0, () => {
          b.mansardRoof(72, 14, 60, C.bronzeDark);
          b.translate(0, 13.8, 0, () => b.box(34, 0.8, 1.2, C.slateDark));
          // Low rooftop statues/cresting accents on ridge ends (stay below ~46.5 m).
          for (const x of [-14, 0, 14]) b.translate(x, 14.2, 0, () => b.figure(1.6, C.bronzeDark));
        });
      });

      // Rear stage house (z=-58..-20) with lower slate roof to ~38.5 m and windows on 3 outer faces.
      b.translate(0, 0, -39, () => {
        b.box(58, 1.5, 39, C.sandstoneDark);
        b.translate(0, 1.5, 0, () => {
          b.box(56, 27.5, 37, C.sandstone); // top model 29.0, planes x=±28, z=±18.5
          b.translate(0, 26, 0, () => b.box(58, 1.5, 39, C.stoneLight));
          for (const s of [-1, 1]) {
            for (let i = -2; i <= 2; i++) archX(b, s * 28, s, i * 6.5, 6, 2.6, 11);
          }
          for (let i = -3; i <= 3; i++) {
            archZ(b, -18.5, -1, i * 7.2, 4, 2.8, 12);
            archZ(b, -18.5, -1, i * 7.2, 19, 2.2, 4);
          }
        });
        b.translate(0, 29, 0, () => b.hipRoof(56, 9.5, 36, C.slate)); // ridge y = 38.5 m
      });

      // Front loggia wing on local +z (front wall face model z=55.0, loggia arcade to z=57.5).
      b.translate(0, 0, 46, () => {
        b.box(90, 1.5, 23, C.sandstoneDark); // local z -11.5..11.5, y 0..1.5
        b.translate(0, 1.5, 0, () => {
          // Recessed core wall block: local z -10..9 (model 36..55), y local 0..26.5 (model 1.5..28).
          b.translate(0, 0, -0.5, () => b.box(88, 26.5, 19, C.sandstoneLight));
          // 5 ground-floor arches + continuous end piers at front plane local z=11.5.
          for (let i = -2; i <= 2; i++) {
            const ax = i * 12;
            b.translate(ax, 0, 10.25, () =>
              b.archWall(12, 13, 2.5, 7.0, 8.0, 3.5, C.sandstoneLight, {
                trimColor: C.stoneLight,
              }),
            );
            onZ(b, 9.0, 1, ax, 0, () => {
              b.box(7.2, 7.8, 0.5, C.brownDark);
              b.translate(0, 7.8, -0.05, () => b.box(5.4, 2.8, 0.3, C.glass));
            });
          }
          for (const ex of [-36.5, 36.5])
            b.translate(ex, 0, 10.25, () => b.box(13, 13, 2.5, C.sandstoneLight));
          // Balcony slab and balustrade above arches (local y 13..15.7).
          b.translate(0, 13, 9.9, () => b.box(89, 1.0, 4.2, C.stoneLight));
          b.translate(0, 14.0, 11.7, () => {
            b.box(88, 0.3, 0.5, C.stoneLight);
            for (let i = -28; i <= 28; i++)
              b.translate(i * 1.5, 0.3, 0, () => b.box(0.35, 1.05, 0.35, C.cream));
            b.translate(0, 1.3, 0, () => b.box(88, 0.35, 0.55, C.stoneLight));
          });
          // 5 upper arched windows on wall plane local z=9.0 with paired columns on balcony.
          for (let i = -2; i <= 2; i++) archZ(b, 9.0, 1, i * 12, 15.8, 4.2, 5.6, C.glass);
          for (const cx of [-30, -18, -6, 6, 18, 30]) {
            b.translate(cx, 14.0, 10.3, () =>
              b.column(0.62, 12.5, C.cream, { segments: 10, baseColor: C.stoneLight }),
            );
          }
          // Side windows on outer left/right of front wing (model x=±44).
          for (const s of [-1, 1]) {
            for (const lz of [-5, 2]) {
              onX(b, s * 44, s, lz, 4, () => archWinLocal(b, 2.4, 5.5));
              onX(b, s * 44, s, lz, 16, () => archWinLocal(b, 2.4, 5.5));
            }
          }
          // Cornice at local y=26.5 (model 28) and attic with bronze rooftop statues.
          b.translate(0, 26.5, 0.5, () => {
            b.box(90, 1.6, 23, C.stoneLight); // top model y=29.6, spans local z -11..12
            b.translate(0, 1.6, 3.5, () => {
              b.box(56, 3.4, 12, C.sandstoneLight); // model y 29.6..33.0
              for (const sx of [-20, -10, 0, 10, 20])
                b.translate(sx, 3.4, 5.4, () => {
                  b.box(2.2, 0.6, 2.2, C.stoneLight);
                  b.translate(0, 0.6, 0, () => b.figure(2.8, C.bronzeDark));
                });
              b.translate(0, 3.4, 5.4, () => b.parapet(56, 12, 1.0, 0.4, C.stoneLight));
            });
          });
        });
      });

      // Flat corner pavilions carry the large bronze equestrian/sculptural groups visible above the loggia.
      for (const px of [-38, 38]) {
        b.translate(px, 0, 48, () => {
          b.box(13, 33, 15, C.sandstoneLight);
          for (const s of [-1, 1]) {
            winZ(b, s * 7.5, s, 0, 8, 2.4, 6);
            winZ(b, s * 7.5, s, 0, 20, 2.4, 6);
            winXHelper(b, s * 6.5, s, 0, 8, 2.4, 6);
            winXHelper(b, s * 6.5, s, 0, 20, 2.4, 6);
          }
          b.translate(0, 33, 0, () => {
            b.box(14, 1.0, 16, C.stoneLight);
            b.translate(0, 1.0, 0, () => {
              b.box(10.5, 2.8, 11, C.sandstoneLight);
              b.translate(0, 2.8, 0, () => b.box(11.4, 0.7, 11.8, C.stoneLight));
              for (const sx of [-2.4, 2.4])
                b.translate(sx, 3.5, 0.5, () => {
                  b.box(3.2, 1.0, 4.5, C.sandstoneLight);
                  b.translate(0, 1.0, 0, () => b.figure(4.4, C.bronzeDark));
                });
            });
          });
        });
      }
    },
  },
  {
    id: 'peterskirche-vienna',
    cityId: 'vienna-innere-stadt',
    position: [244.1, -516.1],
    yaw: -0.8948,
    camYaw: -0.75,
    frontYaw: -0.75,
    scaleNote:
      'Compact Baroque church (~30×48 m overall footprint) with ribbed central oval dome (~58 m), upper facade window and clock, and two bell towers with stepped green copper caps (~45 m).',
    references: [
      {
        title: 'Peterskirche, Vienna (Baroque parish church)',
        url: 'https://en.wikipedia.org/wiki/Peterskirche,_Vienna',
      },
      {
        title: 'OSM Peterskirche way 23329490 and parts (main height 61 m, side towers 45 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Elliptical oval nave centred at z=-2, rx=13.5, rz=19.6 (walls to y=25).
      const cx = 0,
        cz = -2,
        rx = 13.5,
        rz = 19.6;
      b.translate(cx, 0, cz, () => b.scale(1, 1, rz / rx, () => b.cylinder(rx, 25, 32, C.sandstoneLight)));
      b.translate(cx, 24, cz, () =>
        b.scale(1, 1, rz / rx, () => b.cylinder(rx + 0.8, 1.3, 32, C.stoneLight)),
      );
      // Low copper roof ring on nave around drum base.
      b.translate(cx, 25.2, cz, () => b.scale(1, 1, 1.18, () => b.dome(13.6, 5.5, 32, C.patinaDark)));
      // Oval pilasters and arched windows all around sides and back (skip front sector covered by facade).
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        if (Math.sin(a) > 0.55) continue; // front facade sector
        const nx = Math.cos(a) / rx,
          nz = Math.sin(a) / rz;
        const rot = Math.atan2(nx, nz);
        // Pilaster
        b.translate(cx + (rx - 0.15) * Math.cos(a), 0, cz + (rz - 0.15) * Math.sin(a), () =>
          b.rotateY(rot, () => b.box(1.3, 23.5, 1.3, C.cream)),
        );
        // Arched window between pilasters
        const am = a + Math.PI / 20;
        radialArch(b, cx, cz, rx - 0.05, rz - 0.05, am, 5.5, 2.4, 9.5, C.stoneLight, C.glassDark);
        radialArch(b, cx, cz, rx - 0.05, rz - 0.05, am, 17.0, 2.0, 4.2, C.stoneLight, C.glassDark);
      }

      // Central oval drum and Baroque dome with lantern and cross (to ~58.4 m).
      b.translate(0, 25.6, 0, () => {
        b.scale(1, 1, 1.15, () => b.cylinder(11.4, 1.2, 32, C.stoneLight)); // base plinth ring on roof
        b.translate(0, 1.2, 0, () => {
          b.scale(1, 1, 1.15, () => b.cylinder(10.5, 9.8, 32, C.sandstoneLight));
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            b.translate(Math.cos(a) * 11.0, 0, Math.sin(a) * 11.0 * 1.15, () =>
              b.column(0.58, 9.8, C.cream, { segments: 8 }),
            );
            radialArch(
              b,
              0,
              0,
              10.35,
              10.35 * 1.15,
              a + Math.PI / 16,
              1.8,
              1.8,
              4.6,
              C.stoneLight,
              C.glassDark,
            );
          }
          b.translate(0, 9.8, 0, () => {
            b.scale(1, 1, 1.15, () => b.cylinder(11.6, 1.3, 32, C.stoneLight));
            b.translate(0, 1.3, 0, () => {
              b.scale(1, 1, 1.15, () => {
                b.dome(10.8, 12.2, 32, C.patina);
                domeRibs(b, 10.8, 12.2, 16, C.patinaDark);
              });
              // Lantern on dome apex (dome top y ≈ 25.6 + 1.2 + 9.8 + 1.3 + 12.2 = 50.1).
              b.translate(0, 11.6, 0, () => {
                b.cylinder(2.8, 1.0, 12, C.stoneLight);
                b.translate(0, 1.0, 0, () => {
                  b.cylinder(2.3, 3.0, 12, C.cream);
                  b.translate(0, 2.8, 0, () => b.cylinder(2.8, 0.7, 12, C.stoneLight));
                  b.translate(0, 3.5, 0, () => {
                    b.dome(2.6, 2.2, 12, C.patina);
                    b.translate(0, 2.0, 0, () => b.cross(1.8, C.gold)); // tip ~57.8 m
                  });
                });
              });
            });
          });
        });
      });

      // Ornate curved Baroque front facade on local +z (centre bay front plane z=24.4).
      b.translate(0, 0, 19.5, () => b.box(26, 23, 9, C.sandstoneLight)); // backing block z 15..24
      // Centre, intermediate and outer bays with distinct depths for curved Baroque rhythm.
      b.translate(0, 0, 23.2, () => b.box(11.5, 26.5, 2.4, C.sandstoneLight)); // front face 24.4
      for (const s of [-1, 1]) {
        b.translate(s * 7.4, 0, 22.5, () => b.box(4.5, 25.0, 1.8, C.sandstoneLight)); // front face 23.4
        b.translate(s * 10.6, 0, 21.7, () => b.box(2.6, 24.0, 1.4, C.sandstoneLight)); // front face 22.4
        // Pilasters on facade front planes (warm cream against sandstone walls).
        b.translate(s * 4.9, 0.8, 24.25, () => b.box(0.85, 25.6, 0.55, C.cream));
        b.translate(s * 3.6, 0.8, 24.25, () => b.box(0.8, 11.5, 0.5, C.cream));
        b.translate(s * 8.8, 0.8, 23.25, () => b.box(0.9, 24.0, 0.5, C.cream));
        // Volute scroll shoulders (stepped curved boxes) under entablature wings.
        b.translate(s * 6.4, 22.4, 23.7, () => b.box(1.6, 4.1, 1.2, C.cream));
        b.translate(s * 7.4, 24.0, 23.5, () => b.box(1.5, 2.5, 1.2, C.cream));
        b.translate(s * 8.3, 25.0, 23.4, () => b.box(1.2, 1.5, 1.2, C.cream));
        b.translate(s * 6.4, 23.2, 24.32, () =>
          discOnZ(b, 0, 0, 0.85, { frame: C.cream, face: C.sandstoneDark, depth: 0.3 }),
        );
      }
      // Curved entablature and clock attic: the reference has no large pediment or cross over the upper facade.
      b.translate(0, 26.5, 23.4, () => b.box(17.5, 1.0, 3.8, C.stoneLight));
      b.translate(0, 27.5, 23.2, () => {
        b.box(10.5, 3.4, 2.4, C.sandstoneLight);
        b.translate(0, 3.4, 0, () => b.box(12.0, 0.55, 2.9, C.stoneLight));
      });
      // Lower horizontal string course above portal.
      b.translate(0, 11.4, 23.6, () => b.box(12.6, 0.8, 2.8, C.stoneLight));

      // Large framed portal arch (recessed door behind arch soffit).
      onZ(b, 24.4, 1, 0, 0, () => {
        b.archWall(8.6, 11.4, 1.3, 4.8, 6.6, 2.4, C.stoneLight, { shape: 'round', trimColor: C.cream });
        b.translate(0, 0, -0.45, () => b.box(5.0, 6.4, 0.4, C.brownDark));
        b.translate(0, 6.5, -0.2, () => b.box(3.6, 2.2, 0.3, C.glassDark));
      });
      // Tall upper choir window and small clock, flanked by statue niches rather than a rose window.
      onZ(b, 24.4, 1, 0, 14.8, () => winLocal(b, 5.0, 8.0, C.stoneLight, C.glassDark, false));
      b.translate(0, 28.0, 25.0, () =>
        discOnZ(b, 0, 0, 1.55, { frame: C.gold, face: C.cream, depth: 0.35, hands: true }),
      );
      b.translate(0, 11.6, 24.4, () => b.pediment(11.5, 2.8, 1.5, C.sandstoneLight, { trimColor: C.cream }));
      for (const s of [-1, 1]) {
        for (const ny of [5.2, 17.2]) {
          b.translate(s * 8.1, ny, 23.65, () => {
            b.box(2.0, 3.8, 0.35, C.sandstoneDark);
            b.translate(0, 0.3, 0.35, () => b.figure(2.7, C.cream));
          });
        }
      }
      // Twin bell towers flanking facade at OSM offsets (±10.8, 19.6), onion cupolas to ~45 m.
      for (const tx of [-10.8, 10.8]) {
        b.translate(tx, 0, 19.6, () => {
          b.box(7.6, 29, 7.6, C.sandstoneLight);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 3.45, 0, sz * 3.45, () => b.box(1.1, 29, 1.1, C.cream));
          for (const s of [-1, 1]) {
            archZ(b, s * 3.8, s, 0, 4.5, 2.0, 4.8, C.glassDark);
            archZ(b, s * 3.8, s, 0, 17, 2.2, 5.5, C.glassDark);
            archX(b, s * 3.8, s, 0, 4.5, 2.0, 4.8, C.glassDark);
            archX(b, s * 3.8, s, 0, 17, 2.2, 5.5, C.glassDark);
          }
          b.translate(0, 29, 0, () => {
            b.box(8.8, 1.1, 8.8, C.stoneLight);
            b.translate(0, 1.1, 0, () => {
              b.cylinder(3.6, 3.2, 8, C.stoneLight);
              b.translate(0, 3.2, 0, () => {
                // Stepped, almost rectangular copper helmets are characteristic of Peterskirche's towers.
                b.cylinder(4.3, 2.5, 8, C.patinaDark, { rTop: 3.5 });
                b.translate(0, 2.5, 0, () => {
                  b.cylinder(3.5, 2.5, 8, C.patina, { rTop: 2.5 });
                  b.translate(0, 2.5, 0, () => {
                    b.cylinder(2.5, 2.0, 8, C.patinaDark, { rTop: 1.35 });
                    b.translate(0, 2.0, 0, () => {
                      b.cylinder(1.1, 2.8, 10, C.gold, { rTop: 0.75 });
                      b.translate(0, 2.6, 0, () => b.cross(1.6, C.gold)); // top ≈ 44.5 m
                    });
                  });
                });
              });
            });
          });
        });
      }
    },
  },
  {
    id: 'karlskirche-vienna',
    cityId: 'vienna-innere-stadt',
    position: [383.9, 725.7],
    yaw: 0.4614,
    camYaw: 3.6,
    frontYaw: 3.6,
    scaleNote:
      'Baroque domed church (~73 m dome and lantern cross) with Greek temple portico on local -z, lantern-topped spiral relief columns (~54 m) and curved-gable side pavilions with small copper caps.',
    references: [
      {
        title: 'Karlskirche (Greek temple portico, Trajan-inspired columns by Mattielli, Baroque dome)',
        url: 'https://en.wikipedia.org/wiki/Karlskirche',
      },
      {
        title: 'OSM Karlskirche way 8097149 and height parts (73–76 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Main body behind portico (front wall z=-18, back wall z=22, sides x=±16).
      b.box(32, 28, 40, C.sandstoneLight);
      b.translate(0, 0, 2, () => {
        b.box(34, 1.4, 42, C.sandstoneDark);
        b.translate(0, 27.2, 0, () => b.box(34.4, 1.4, 42.4, C.stoneLight));
      });
      for (let i = -2; i <= 2; i++) {
        archZ(b, 22, 1, i * 6, 8, 2.6, 11);
        archZ(b, 22, 1, i * 6, 21.2, 2.2, 4.2);
      }
      // Side chapels at x=±22.5 with sculpted Baroque gables and modest copper caps, not tall onion-domed towers.
      for (const s of [-1, 1]) {
        b.translate(s * 22.5, 0, 3, () => {
          b.box(15, 28, 25, C.sandstone); // x span 15..30, z span -9.5..15.5
          b.translate(0, 27, 0, () => b.box(16, 1.2, 26, C.stoneLight));
          for (let i = -1; i <= 1; i++) {
            archX(b, s * 7.5, s, i * 7.2, 6, 2.6, 10);
            archX(b, s * 7.5, s, i * 7.2, 18.5, 2.2, 5);
          }
          for (const zs of [-1, 1]) {
            archZ(b, zs * 12.5, zs, -s * 2, 6, 2.4, 9);
            archZ(b, zs * 12.5, zs, s * 3.2, 18.5, 2.2, 5);
          }
          // Stepped/voluted front gable behind the relief column.
          b.translate(0, 28.2, -10.8, () => {
            for (let tier = 0; tier < 4; tier++)
              b.translate(0, tier * 1.25, 0, () => b.box(14.5 - tier * 3.0, 1.35, 1.2, C.sandstoneLight));
            b.translate(0, 1.0, -0.7, () => discOnZ(b, 0, 0, 1.2, { frame: C.cream, face: C.sandstoneDark }));
          });
          b.translate(0, 28.2, 0, () => {
            b.cylinder(4.2, 3.0, 8, C.sandstoneLight);
            for (let k = 0; k < 8; k++) {
              polyFace(b, 0, 0, 4.2, 8, k, 0.7, () =>
                b.translate(0, 0, 0.05, () => b.box(1.2, 1.8, 0.3, C.glassDark)),
              );
            }
            b.translate(0, 3.0, 0, () => {
              b.cylinder(4.8, 0.7, 12, C.stoneLight);
              b.translate(0, 0.7, 0, () => {
                b.dome(4.4, 4.2, 16, C.patina, { style: 'onion' });
                b.translate(0, 4.0, 0, () => {
                  b.cylinder(0.75, 2.4, 8, C.patinaDark, { rTop: 0.35 });
                  b.translate(0, 2.2, 0, () => b.cross(1.6, C.gold)); // ~39.7 m
                });
              });
            });
          });
        });
      }

      // Elliptical Baroque dome on tall colonnaded drum at (0,0) rising to cross tip ~73 m.
      b.translate(0, 28, 0, () => {
        b.cylinder(16.8, 3.2, 32, C.sandstoneLight); // drum plinth y 28..31.2 (embedded in cornice 28.6..30.0)
      });
      b.translate(0, 31.2, 0, () => {
        b.scale(1.06, 1, 1, () => b.cylinder(15.5, 10.8, 32, C.sandstoneLight));
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          b.translate(Math.cos(a) * 16.3, 0, Math.sin(a) * 15.45, () =>
            b.column(0.72, 10.8, C.cream, { segments: 8 }),
          );
          radialArch(
            b,
            0,
            0,
            15.5 * 1.06 - 0.1,
            15.45,
            a + Math.PI / 16,
            1.8,
            2.2,
            5.2,
            C.stoneLight,
            C.glassDark,
          );
        }
        b.translate(0, 10.8, 0, () => {
          b.scale(1.06, 1, 1, () => b.cylinder(16.8, 1.3, 32, C.stoneLight));
          b.translate(0, 1.3, 0, () => {
            b.scale(1.06, 1, 1, () => {
              b.dome(15.6, 16.2, 32, C.patina);
              domeRibs(b, 15.6, 16.2, 16, C.patinaDark);
              for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI) / 4;
                b.translate(Math.cos(a) * 14.9, 2.8, Math.sin(a) * 14.9, () =>
                  b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () =>
                    discOnZ(b, 0, 0, 1.25, { frame: C.stoneLight, face: C.glassDark, depth: 0.35 }),
                  ),
                );
              }
            });
            // Lantern and cupola to cross tip ~73 m: current y = 31.2 + 10.8 + 1.3 = 43.3; dome top 59.5.
            b.translate(0, 15.6, 0, () => {
              b.cylinder(3.7, 1.2, 16, C.stoneLight);
              b.translate(0, 1.2, 0, () => {
                b.cylinder(3.1, 5.2, 16, C.cream);
                for (let k = 0; k < 8; k++) {
                  const a = (k * Math.PI) / 4;
                  b.translate(Math.cos(a) * 3.1, 1.0, Math.sin(a) * 3.1, () =>
                    b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => b.box(1.2, 3.4, 0.25, C.glassDark)),
                  );
                }
                b.translate(0, 5.2, 0, () => {
                  b.cylinder(3.7, 0.7, 16, C.stoneLight);
                  b.translate(0, 0.7, 0, () => {
                    b.dome(3.3, 2.3, 16, C.patina);
                    b.translate(0, 2.3, 0, () => {
                      b.cylinder(1.1, 1.6, 8, C.gold);
                      b.translate(0, 1.4, 0, () => b.cross(3.0, C.gold));
                    });
                  });
                });
              });
            });
          });
        });
      });

      // Greek temple portico on local -z (attached to body front z=-18, extending to z=-38).
      b.translate(0, 0, -27.5, () => b.box(32, 2.4, 21, C.sandstoneDark)); // podium top 2.4, z -38..-17
      b.translate(0, 0, -38.4, () => b.box(33.2, 0.8, 1.4, C.sandstone));
      b.translate(0, 0, -37.6, () => b.box(32.6, 1.6, 1.4, C.sandstone));
      for (const cx of [-13.75, -8.25, -2.75, 2.75, 8.25, 13.75]) {
        b.translate(cx, 2.4, -34, () =>
          b.column(1.05, 21.6, C.cream, { segments: 12, baseColor: C.stoneLight }),
        );
      }
      for (const cx of [-12.5, -4.2, 4.2, 12.5]) {
        b.translate(cx, 2.4, -24, () =>
          b.column(1.0, 21.6, C.cream, { segments: 10, baseColor: C.stoneLight }),
        );
      }
      b.translate(0, 24.0, -27.5, () => {
        b.box(33, 2.4, 21, C.stoneLight); // architrave seated on column capitals, top 26.4
        b.translate(0, 2.4, -0.5, () =>
          b.pediment(33, 7.2, 20, C.sandstoneLight, { trimColor: C.stoneLight }),
        );
      });

      // Two Trajan-inspired spiral relief columns flanking portico at (±20.8, -28), statues to ~51 m.
      for (const tx of [-20.8, 20.8]) {
        b.translate(tx, 0, -28, () => {
          b.box(7.6, 1.4, 7.6, C.sandstoneDark);
          b.translate(0, 1.4, 0, () => {
            b.box(6.4, 8.2, 6.4, C.sandstoneLight);
            for (const s of [-1, 1]) {
              onZ(b, s * 3.2, s, 0, 2.4, () =>
                b.translate(0, 0, 0.05, () => b.box(3.4, 5.2, 0.3, C.sandstone)),
              );
              onX(b, s * 3.2, s, 0, 2.4, () =>
                b.translate(0, 0, 0.05, () => b.box(3.4, 5.2, 0.3, C.sandstone)),
              );
            }
            b.translate(0, 8.2, 0, () => b.box(7.2, 1.0, 7.2, C.stoneLight));
          });
          // Shaft y=10.6..44.0 with continuous helical relief frieze (6 turns).
          b.translate(0, 10.6, 0, () => {
            b.cylinder(2.35, 33.4, 16, C.sandstoneLight);
            const turns = 5,
              perTurn = 20,
              steps = turns * perTurn;
            for (let i = 0; i < steps; i++) {
              const t0 = i / steps,
                t1 = (i + 1) / steps;
              const a0 = t0 * turns * Math.PI * 2,
                a1 = t1 * turns * Math.PI * 2;
              const r = 2.36;
              b.beam(
                [Math.cos(a0) * r, 1.1 + t0 * 31.2, Math.sin(a0) * r],
                [Math.cos(a1) * r, 1.1 + t1 * 31.2, Math.sin(a1) * r],
                0.72,
                C.sandstoneDark,
              );
            }
            b.translate(0, 33.4, 0, () => {
              b.cylinder(2.95, 1.2, 16, C.stoneLight);
              b.translate(0, 1.2, 0, () => {
                b.box(5.8, 1.0, 5.8, C.stoneLight);
                // Tempietto lanterns, rather than statues, crown both Karlskirche relief columns.
                b.translate(0, 1.0, 0, () => {
                  b.cylinder(2.15, 3.2, 8, C.sandstoneLight);
                  for (let k = 0; k < 8; k++) {
                    const a = (k * Math.PI) / 4;
                    b.translate(Math.cos(a) * 2.25, 0, Math.sin(a) * 2.25, () =>
                      b.column(0.22, 3.2, C.cream, { segments: 6 }),
                    );
                    polyFace(b, 0, 0, 2.15, 8, k, 0.6, () =>
                      b.translate(0, 0, 0.04, () => b.box(0.85, 2.0, 0.2, C.glassDark)),
                    );
                  }
                  b.translate(0, 3.2, 0, () => {
                    b.cylinder(2.5, 0.5, 12, C.stoneLight);
                    b.translate(0, 0.5, 0, () => {
                      b.dome(2.25, 1.5, 12, C.patina);
                      b.translate(0, 1.4, 0, () => b.cross(1.4, C.gold)); // lantern cross ~53.7 m
                    });
                  });
                });
              });
            });
          });
        });
      }
    },
  },
  {
    id: 'kunsthistorisches-museum',
    cityId: 'vienna-innere-stadt',
    position: [-377.7, 102.5],
    yaw: 0.73,
    camYaw: 4.0,
    frontYaw: 4.0,
    scaleNote:
      'Sandstone Renaissance Revival museum block (~168×74 m along OSM envelope) with tall square central risalit, dark octagonal dome and bronze finial to ~62.1 m; two small roof lanterns flank the dome, while corner pavilions have low slate roofs.',
    references: [
      {
        title: 'Kunsthistorisches Museum (sandstone Renaissance Revival facades, octagonal domes 60 m high)',
        url: 'https://en.wikipedia.org/wiki/Kunsthistorisches_Museum',
      },
      { title: 'OSM building part at (-377.7, 102.5) height 61 m', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Grand long block aligned with OSM envelope: x ±84, z from -17.5 to +56.5 (centre z=19.5).
      // Front main facade faces local -z (Maria-Theresien-Platz, zPlane = -17.5).
      b.translate(0, 0, 19.5, () => {
        b.box(169, 6, 75, C.sandstone); // rusticated ground storey y 0..6, planes x=±84.5, z=±37.5
        for (const ry of [1.5, 3.1, 4.7])
          b.translate(0, ry, 0, () => b.box(169.2, 0.2, 75.2, C.sandstoneDark));
        b.translate(0, 6, 0, () => b.box(168, 20, 74, C.sandstoneLight)); // upper walls 6..26, planes x=±84, z=±37
        b.translate(0, 5.8, 0, () => b.box(169.4, 0.8, 75.4, C.stoneLight));
        b.translate(0, 17.5, 0, () => b.box(168.8, 0.7, 74.8, C.stoneLight));
        b.translate(0, 26, 0, () => b.box(170, 1.6, 76, C.stoneLight)); // cornice top y=27.6

        // All four facades: pilasters and two tiers of arched/framed windows.
        for (let i = -12; i <= 12; i++) {
          const u = i * 6.5; // front local z = -17.5 (inside translate -> z=-37 relative to 19.5)
          if (Math.abs(u) < 20) continue; // risalit zone
          // Planes relative to translate(0,0,19.5): outer ground box depth 75 -> ±37.5, upper 74 -> ±37.
          archZ(b, -37.5, -1, u, 1.2, 2.4, 3.0, C.slateDark);
          archZ(b, -37, -1, u, 8.2, 2.8, 6.4);
          winZ(b, -37, -1, u, 19.2, 2.5, 4.4);
          archZ(b, 37.5, 1, u, 1.2, 2.4, 3.0, C.slateDark);
          archZ(b, 37, 1, u, 8.2, 2.8, 6.4);
          winZ(b, 37, 1, u, 19.2, 2.5, 4.4);
          for (const s of [-1, 1]) {
            onZ(b, s * 37, s, u + 3.25, 6, () => {
              if (Math.abs(u + 3.25) >= 20 && Math.abs(u + 3.25) <= 80) b.box(1.2, 20, 0.5, C.cream);
            });
          }
        }
        for (let i = -4; i <= 4; i++) {
          const u = i * 7.4;
          for (const s of [-1, 1]) {
            archX(b, s * 84.5, s, u, 1.2, 2.4, 3.0, C.slateDark);
            archX(b, s * 84, s, u, 8.2, 2.8, 6.4);
            winXHelper(b, s * 84, s, u, 19.2, 2.5, 4.4);
            if (i < 4) onX(b, s * 84, s, u + 3.7, 6, () => b.box(1.2, 20, 0.5, C.cream));
          }
        }
        // Corner pilasters on all four corners.
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 83.4, 6, sz * 36.4, () => b.box(2.2, 20, 2.2, C.stoneLight));

        // Slate roof and balustrade on terrace.
        b.translate(0, 27.6, 0, () => {
          b.parapet(169, 75, 1.4, 0.5, C.stoneLight);
          b.hipRoof(164, 6.5, 70, C.slate);
          for (const dx of [-56, -42, 42, 56]) {
            slopeDormer(
              b,
              (x, z) => hipRoofSurfaceY(164, 6.5, 70, x, z),
              dx,
              -22,
              3.4,
              3.4,
              -1,
              C.sandstoneLight,
              C.slateDark,
            );
            slopeDormer(
              b,
              (x, z) => hipRoofSurfaceY(164, 6.5, 70, x, z),
              dx,
              22,
              3.4,
              3.4,
              1,
              C.sandstoneLight,
              C.slateDark,
            );
          }
        });
      });

      // Central risalit with triangular pediment on FRONT (local -z, front plane z=-20.45).
      b.translate(0, 0, -18.2, () => {
        b.box(38, 28.5, 4.5, C.sandstoneLight); // front face local -2.25 -> z=-20.45
        b.translate(0, 5.8, 0, () => b.box(39, 0.8, 5.2, C.stoneLight));
        b.translate(0, 27.2, 0, () => b.box(39.4, 1.3, 5.4, C.stoneLight));
      });
      onZ(b, -20.45, -1, 0, 0, () => {
        b.archWall(13, 13.5, 1.5, 7.6, 8.5, 3.8, C.stoneLight, { trimColor: C.cream });
        b.translate(0, 0, -0.55, () => b.box(7.6, 8.3, 0.5, C.brownDark));
        b.translate(0, 8.5, -0.2, () => b.box(5.6, 3.0, 0.3, C.glass));
      });
      for (const px of [-16, -9.6, -3.2, 3.2, 9.6, 16]) {
        onZ(b, -20.45, -1, px, 6.2, () => b.box(1.5, 20.8, 0.7, C.cream));
      }
      for (const wx of [-12.8, 12.8]) {
        archZ(b, -20.45, -1, wx, 2.0, 3.0, 6.0, C.glassDark);
        archZ(b, -20.45, -1, wx, 16.0, 2.6, 5.6, C.glassDark);
      }
      archZ(b, -20.45, -1, 0, 15.6, 4.4, 6.4, C.glassDark); // central window above portal
      // The domed central tower continues as a tall square attic; there is no triangular front pediment.
      b.translate(0, 28.5, -18.2, () => {
        b.box(33, 8.8, 5.0, C.sandstoneLight);
        b.translate(0, 8.8, 0, () => b.box(34.2, 1.0, 5.8, C.stoneLight));
      });
      for (const wx of [-10.5, 0, 10.5]) archZ(b, -20.75, -1, wx, 29.8, 3.2, 5.5, C.glassDark);
      for (const px of [-15.2, -5.2, 5.2, 15.2])
        onZ(b, -20.75, -1, px, 28.8, () => b.box(1.1, 8.0, 0.55, C.cream));

      // Back risalit with triangular pediment on local +z (front/back plane z=+59.45).
      b.translate(0, 0, 57.2, () => {
        b.box(38, 28, 4.5, C.sandstoneLight);
        b.translate(0, 26.7, 0, () => b.box(39.4, 1.3, 5.4, C.stoneLight));
      });
      onZ(b, 59.45, 1, 0, 0, () => {
        b.archWall(12, 13, 1.5, 7.2, 8.2, 3.6, C.stoneLight, { trimColor: C.cream });
        b.translate(0, 0, -0.5, () => b.box(7.2, 8.0, 0.5, C.brownDark));
        b.translate(0, 8.2, -0.2, () => b.box(5.2, 2.6, 0.3, C.glass));
      });
      for (const wx of [-13, -6.5, 6.5, 13]) {
        archZ(b, 59.45, 1, wx, 2.0, 2.8, 5.5);
        archZ(b, 59.45, 1, wx, 16.0, 2.6, 5.5);
      }
      for (const px of [-16, -9.6, -3.2, 3.2, 9.6, 16])
        onZ(b, 59.45, 1, px, 6.2, () => b.box(1.5, 20.2, 0.7, C.cream));
      archZ(b, 59.45, 1, 0, 15.6, 4.4, 6.4);
      b.translate(0, 28.0, 57.2, () =>
        b.pediment(38, 6.0, 4.4, C.sandstoneLight, { trimColor: C.stoneLight }),
      );

      // Central octagonal drum with columns & arched windows around 360°, dark ribbed metal dome to ~62.2 m.
      b.translate(0, 27.6, 0, () => {
        b.box(33, 3.6, 33, C.sandstoneLight); // pedestal on roof terrace to y=31.2 (merges into hip roof)
        b.translate(0, 3.6, 0, () => {
          b.cylinder(16.8, 10.4, 16, C.sandstoneLight); // drum y 31.2..41.6
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            b.translate(Math.cos(a) * 16.9, 0, Math.sin(a) * 16.9, () =>
              b.column(0.65, 10.4, C.cream, { segments: 8 }),
            );
            radialArch(b, 0, 0, 16.42, 16.42, a + Math.PI / 16, 2.0, 2.4, 4.8, C.stoneLight, C.glassDark);
          }
          b.translate(0, 10.4, 0, () => {
            b.cylinder(17.8, 1.1, 24, C.stoneLight); // cornice y 41.6..42.7
            b.translate(0, 1.1, 0, () => {
              b.dome(16.4, 10.2, 32, C.slateDark); // dome y 42.7..52.9
              domeRibs(b, 16.4, 10.2, 16, C.slateLight);
              b.translate(0, 9.6, 0, () => {
                b.cylinder(3.6, 1.1, 16, C.stoneLight); // y 52.3..53.4
                b.translate(0, 1.1, 0, () => {
                  b.cylinder(3.0, 3.0, 16, C.cream); // 53.4..56.4
                  for (let k = 0; k < 8; k++) {
                    const a = (k * Math.PI) / 4;
                    b.translate(Math.cos(a) * 3.0, 0.5, Math.sin(a) * 3.0, () =>
                      b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () =>
                        b.box(1.1, 2.0, 0.25, C.glassDark),
                      ),
                    );
                  }
                  b.translate(0, 3.0, 0, () => {
                    b.cylinder(3.5, 0.6, 16, C.stoneLight);
                    b.translate(0, 0.6, 0, () => {
                      b.dome(3.2, 2.2, 16, C.slateDark); // to y ≈ 59.2
                      b.translate(0, 2.0, 0, () => {
                        b.cylinder(0.8, 1.0, 8, C.gold);
                        b.translate(0, 0.8, 0, () => b.figure(2.4, C.bronzeDark)); // finial top ≈ 62.2 m
                      });
                    });
                  });
                });
              });
            });
          });
        });
      });

      // Four projecting corner pavilions have low slate caps and balustrades, not oversized verdigris domes.
      for (const [px, pz, extX] of [
        [-76, -9.5, -1],
        [76, -9.5, 1],
        [-76, 48.5, -1],
        [76, 48.5, 1],
      ]) {
        b.translate(px, 0, pz, () => {
          b.box(18, 27, 18, C.sandstoneLight); // overlaps main block, outer x=±85
          b.box(18.8, 6, 18.8, C.sandstone);
          b.translate(0, 26, 0, () => b.box(19.6, 1.2, 19.6, C.stoneLight)); // top 27.2
          for (const s of [-1, 1]) {
            for (const u of [-4.5, 4.5]) {
              archZ(b, s * 9, s, u, 2, 2.4, 4.5);
              archZ(b, s * 9, s, u, 9, 2.4, 6);
              winZ(b, s * 9, s, u, 18.5, 2.2, 4.2);
              archX(b, s * 9, s, u, 2, 2.4, 4.5);
              archX(b, s * 9, s, u, 9, 2.4, 6);
              winXHelper(b, s * 9, s, u, 18.5, 2.2, 4.2);
            }
          }
          void extX;
          b.translate(0, 27.2, 0, () => {
            b.parapet(19.0, 19.0, 1.1, 0.45, C.stoneLight);
            b.hipRoof(17.8, 3.8, 17.8, C.slateDark);
            for (const sx of [-1, 1])
              for (const sz of [-1, 1])
                b.translate(sx * 8.0, 1.1, sz * 8.0, () => b.figure(1.6, C.stoneLight));
          });
        });
      }

      // Pair of small open roof lanterns immediately flanking the central dome in the reference view.
      for (const px of [-28, 28]) {
        b.translate(px, 30.5, -5.5, () => {
          b.cylinder(4.1, 4.4, 8, C.sandstoneLight);
          for (let k = 0; k < 8; k++) {
            polyFace(b, 0, 0, 4.1, 8, k, 0.7, () => archWinLocal(b, 1.4, 2.5, C.cream, C.glassDark));
            const a = (k * Math.PI) / 4;
            b.translate(Math.cos(a) * 4.15, 0, Math.sin(a) * 4.15, () =>
              b.column(0.25, 4.4, C.cream, { segments: 6 }),
            );
          }
          b.translate(0, 4.4, 0, () => {
            b.cylinder(4.5, 0.6, 12, C.stoneLight);
            b.translate(0, 0.6, 0, () => {
              b.dome(4.0, 3.2, 16, C.slateDark);
              b.translate(0, 3.0, 0, () => b.cylinder(0.3, 1.8, 8, C.gold, { rTop: 0.06 }));
            });
          });
        });
      }
    },
  },
];
