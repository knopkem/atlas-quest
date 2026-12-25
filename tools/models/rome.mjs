/** Curated architectural model specifications for rome-historic-centre. Authored in metres, Y-up. */
import { C } from './common.mjs';

/**
 * Horizontal elliptical ring band using a scaled lathe on the unit circle.
 * Draws outer wall (y0..y1) and top annulus (outer radius 1 -> innerFrac) with clean outward normals.
 */
function ellipseBand(b, cx, cz, rx, rz, innerFrac, y0, y1, color, segs = 64, opts = {}) {
  const profile = [
    [1, y0],
    [1, y1],
    [innerFrac, y1],
  ];
  b.translate(cx, 0, cz, () => b.scale(rx, 1, rz, () => b.lathe(profile, segs, color, opts)));
}

/** Framed rectangular window on local +z face of a facade (centre x, base y, plane z). */
function winZ(b, x, y, z, w, h, frame = C.cream, glass = C.glassDark) {
  b.translate(x, y - 0.3, z, () => b.box(w + 0.7, h + 0.6, 0.28, frame));
  b.translate(x, y, z + 0.1, () => b.box(w, h, 0.24, glass));
  b.translate(x, y - 0.6, z + 0.14, () => b.box(w + 1.1, 0.32, 0.42, frame));
}

/** Framed rectangular window on local +x face (plane x, centre z, base y). */
function winX(b, x, y, z, w, h, frame = C.cream, glass = C.glassDark) {
  b.translate(x, y - 0.3, z, () => b.box(0.28, h + 0.6, w + 0.7, frame));
  b.translate(x + 0.1, y, z, () => b.box(0.24, h, w, glass));
  b.translate(x + 0.14, y - 0.6, z, () => b.box(0.42, 0.32, w + 1.1, frame));
}

/** Solid sloped balustrade/parapet segment between (x0,y0) and (x1,y1) on plane z. */
function slopeRailZ(b, x0, y0, x1, y1, z, w, drop, col) {
  const a = [x0, y0 - drop, z - w / 2];
  const bpt = [x1, y1 - drop, z - w / 2];
  const c = [x1, y1, z - w / 2];
  const d = [x0, y0, z - w / 2];
  const a2 = [x0, y0 - drop, z + w / 2];
  const b2 = [x1, y1 - drop, z + w / 2];
  const c2 = [x1, y1, z + w / 2];
  const d2 = [x0, y0, z + w / 2];
  b.quad(a, bpt, c, d, col);
  b.quad(b2, a2, d2, c2, col);
  b.quad(d, c, c2, d2, col);
  b.quad(a2, b2, bpt, a, col);
  b.quad(a, d, d2, a2, col);
  b.quad(bpt, b2, c2, c, col);
}

/** Square obelisk from baseY up to baseY + h, with pyramidion and cross. */
function obelisk(b, x, baseY, z, side, h, col = C.stoneLight, crossH = 2.0) {
  b.translate(x, baseY, z, () => {
    b.box(side * 1.65, 1.2, side * 1.65, C.sandstoneLight);
    b.translate(0, 1.2, 0, () => b.box(side * 1.3, 1.0, side * 1.3, col));
    b.translate(0, 2.2, 0, () => {
      b.rotateY(Math.PI / 4, () => b.cylinder(side * 0.72, h - 2.2, 4, col, { rTop: side * 0.38 }));
      b.translate(0, h - 2.2, 0, () =>
        b.rotateY(Math.PI / 4, () => b.pyramid(side * 0.76, 1.4, side * 0.76, col)),
      );
    });
    b.translate(0, h + 0.5, 0, () => b.cross(crossH, C.gold));
  });
}

/** Column with simple square plinth sitting on ground/plinth at local y=0. */
function classicColumn(b, x, y, z, r, h, col = C.sandstoneLight) {
  b.translate(x, y, z, () => b.column(r, h, col, { segments: 10, baseColor: C.stoneLight }));
}

export default [
  {
    id: 'colosseum',
    cityId: 'rome-historic-centre',
    position: [1591.02, 838.63],
    yaw: -0.3915,
    camYaw: 0.85,
    frontYaw: 0.75,
    scaleNote:
      'Elliptical Flavian amphitheatre 189 x 156 m outer ring, arena 83 x 48 m; three arched travertine storeys plus attic reaching ~48 m, tiered interior cavea around open arena.',
    references: [{ title: 'Colosseum', url: 'https://en.wikipedia.org/wiki/Colosseum' }],
    build(b) {
      const cx = 21,
        cz = -11,
        rx = 94.5,
        rz = 78;
      const n = 80;
      const da = (Math.PI * 2) / n;
      const stone = C.sandstoneLight;

      // Ground apron and arena floor.
      b.translate(cx, 0, cz, () => b.scale(rx + 4, 1, rz + 4, () => b.cylinder(1, 0.7, 80, C.stoneLight)));
      b.translate(cx, 0, cz, () => b.scale(42.5, 1, 24, () => b.cylinder(1, 2.0, 64, C.ochrePale)));
      // Hypogeum excavation hint: recessed-toned block and low foundation walls on arena floor.
      b.translate(cx, 2.0, cz, () => {
        b.box(38, 0.15, 22, C.sandstone);
        for (let k = -3; k <= 3; k++) {
          b.translate(0, 0, k * 3.1, () => b.box(36, 1.3, 0.9, C.sandstoneDark));
        }
        b.box(1.1, 1.3, 21, C.sandstoneDark);
        b.translate(12, 0, 0, () => b.box(1.1, 1.3, 21, C.sandstoneDark));
        b.translate(-12, 0, 0, () => b.box(1.1, 1.3, 21, C.sandstoneDark));
      });

      // Podium wall around arena (solid closed lathe loop, inner + outer faces).
      b.translate(cx, 0, cz, () =>
        b.scale(42.5, 1, 24, () =>
          b.lathe(
            [
              [1.02, 1.2],
              [1.12, 1.2],
              [1.12, 5.4],
              [1.02, 5.4],
              [1.02, 1.2],
            ],
            64,
            C.stoneLight,
          ),
        ),
      );

      // Stepped cavea seating tiers between podium and inner arcade wall (edge-to-edge top rings).
      const tiers = 7;
      for (let k = 0; k < tiers; k++) {
        const t0 = k / tiers,
          t1 = (k + 1) / tiers;
        const rxOut = 44.5 + (rx * 0.78 - 44.5) * t1;
        const rzOut = 25.2 + (rz * 0.78 - 25.2) * t1;
        const yTop = 5.4 + 16.4 * t1;
        const yBase = k === 0 ? 0.7 : 5.4 + 16.4 * t0 - 0.05;
        const innerFrac = k === 0 ? 0.94 : ((44.5 + (rx * 0.78 - 44.5) * t0) / rxOut) * 0.995;
        b.translate(cx, 0, cz, () =>
          b.scale(rxOut, 1, rzOut, () =>
            b.lathe(
              [
                [innerFrac, yBase],
                [1, yBase],
                [1, yTop],
                [innerFrac, yTop],
              ],
              64,
              k % 2 === 0 ? C.sandstone : C.sandstoneLight,
            ),
          ),
        );
      }

      // Inner ambulatory wall (behind top of cavea) with dark arched niches.
      ellipseBand(b, cx, cz, rx * 0.775, rz * 0.775, 0.965, 0.7, 21.5, C.sandstone, 64);
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const px = cx + rx * 0.768 * Math.cos(a),
          pz = cz + rz * 0.768 * Math.sin(a);
        const rot = Math.atan2(-Math.cos(a) / rx, -Math.sin(a) / rz);
        b.translate(px, 4, pz, () => b.rotateY(rot, () => b.box(2.4, 9, 0.8, C.shadow)));
      }

      // 80-bay radial outer arcades on three storeys plus attic storey.
      const storeys = [
        { y: 0.7, h: 11.5, spring: 6.6 },
        { y: 12.2, h: 11.5, spring: 6.4 },
        { y: 23.7, h: 11.5, spring: 6.4 },
      ];
      for (let i = 0; i < n; i++) {
        const a0 = i * da,
          a1 = (i + 1) * da,
          am = a0 + da / 2;
        const x0 = cx + rx * Math.cos(a0),
          z0 = cz + rz * Math.sin(a0);
        const x1 = cx + rx * Math.cos(a1),
          z1 = cz + rz * Math.sin(a1);
        const mx = (x0 + x1) / 2,
          mz = (z0 + z1) / 2;
        const chord = Math.hypot(x1 - x0, z1 - z0);
        let nx = Math.cos(am) / rx,
          nz = Math.sin(am) / rz;
        const nl = Math.hypot(nx, nz);
        nx /= nl;
        nz /= nl;
        const rot = Math.atan2(nx, nz);
        const depth = 3.8;
        const wx = mx - nx * (depth / 2 - 0.5),
          wz = mz - nz * (depth / 2 - 0.5);

        for (const st of storeys) {
          b.translate(wx, st.y, wz, () =>
            b.rotateY(rot, () =>
              b.archWall(chord * 1.08, st.h, depth, 4.2, st.spring, 2.1, stone, {
                segments: 4,
              }),
            ),
          );
        }
        // Attic storey with pilaster rhythm and small square windows.
        b.translate(wx, 35.2, wz, () =>
          b.rotateY(rot, () => {
            b.box(chord * 1.08, 12.6, 3.4, C.stoneLight);
            b.box(1.2, 12.6, 3.7, stone);
            b.translate(-chord * 0.4, 0, 0, () => b.box(1.1, 12.6, 3.65, stone));
            if (i % 2 === 0) b.translate(0, 4.6, 1.65, () => b.box(1.7, 2.5, 0.35, C.shadow));
          }),
        );
      }

      // Continuous cornice bands at storey divisions and crowning attic cornice.
      for (const [y0, y1, rf] of [
        [11.9, 12.6, 1.022],
        [23.4, 24.1, 1.022],
        [34.9, 35.6, 1.022],
        [47.4, 48.4, 1.03],
      ]) {
        b.translate(cx, 0, cz, () =>
          b.scale(rx, 1, rz, () =>
            b.lathe(
              [
                [rf, y0],
                [rf, y1],
                [0.95, y1],
              ],
              80,
              C.cream,
            ),
          ),
        );
      }
    },
  },
  {
    id: 'roman-forum',
    cityId: 'rome-historic-centre',
    position: [1009.84, 624.92],
    yaw: 0,
    camYaw: 0.65,
    frontYaw: 0.75,
    scaleNote:
      'Compact ~170 x 130 m representative ensemble of the Roman Forum valley using real relative positions of Curia Julia, Septimius Severus arch, Basilica Julia, temple podiums and colonnade ruins.',
    references: [{ title: 'Roman Forum', url: 'https://en.wikipedia.org/wiki/Roman_Forum' }],
    build(b) {
      // Forum piazza paving and Via Sacra (grounded slabs at y=0).
      b.translate(-8, 0, -4, () => b.box(128, 0.6, 78, C.stoneLight));
      b.translate(18, 0, -6, () => b.rotateY(0.35, () => b.box(150, 0.75, 9, C.sandstoneLight)));

      // Curia Julia: brick hall with pitched roof, buttress pilasters and bronze doors.
      b.translate(4, 0, -49, () => {
        b.box(21, 21, 28, C.brick);
        b.translate(0, 21, 0, () => b.prismGable(28, 6, 22, C.tileRed, { axis: 'z' }));
        b.translate(0, 20.2, 0, () => b.box(22.4, 1.2, 29.2, C.stoneLight));
        for (const sx of [-10.6, 10.6]) {
          for (const zz of [-11, -4, 4, 11]) {
            b.translate(sx, 0, zz, () => b.box(1.4, 20.5, 1.8, C.terracotta));
          }
        }
        // Bronze doors on both short ends.
        b.translate(0, 0, 14.05, () => b.box(6, 11, 0.4, C.bronzeDark));
        b.translate(0, 14, 14.05, () => b.box(4, 4, 0.3, C.glassDark));
        b.translate(0, 0, -14.05, () => b.box(6, 11, 0.4, C.bronzeDark));
      });

      // Triple-bay Arch of Septimius Severus at NW end of forum piazza.
      b.translate(-47, 0, -40, () => {
        b.box(29, 1.2, 9, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.archWall(11, 16.5, 7, 5.4, 9.2, 2.7, C.sandstoneLight, { segments: 8, trimColor: C.cream });
          b.translate(-9.5, 0, 0, () =>
            b.archWall(8, 16.5, 7, 3.8, 6.6, 1.9, C.sandstoneLight, { segments: 8 }),
          );
          b.translate(9.5, 0, 0, () =>
            b.archWall(8, 16.5, 7, 3.8, 6.6, 1.9, C.sandstoneLight, { segments: 8 }),
          );
          // Relieved attic and inscription band.
          b.translate(0, 16.5, 0, () => {
            b.box(28.5, 6.8, 6.8, C.stoneLight);
            b.box(29.5, 0.8, 7.6, C.cream);
            b.translate(0, 1.2, 3.35, () => b.box(14, 2.4, 0.25, C.sandstone));
          });
          // Pedestals and columns on facades.
          for (const sx of [-12.4, -6.2, 6.2, 12.4]) {
            for (const sz of [-3.6, 3.6]) {
              b.translate(sx, 0, sz, () => {
                b.box(2.2, 3.4, 2.2, C.stoneLight);
                b.translate(0, 3.4, 0, () => b.cylinder(0.65, 12.5, 10, C.cream));
                b.translate(0, 15.9, 0, () => b.box(1.9, 1.2, 1.9, C.stoneLight));
              });
            }
          }
        });
      });

      // Basilica Julia colonnaded hall ruins (SW side): podium, foundation walls, standing colonnade.
      b.translate(-36, 0, 29, () => {
        b.box(56, 1.4, 22, C.sandstone);
        b.translate(0, 1.4, 0, () => {
          b.translate(0, 0, -9.8, () => b.box(54, 2.2, 1.4, C.sandstoneDark));
          b.translate(0, 0, 9.8, () => b.box(54, 1.8, 1.4, C.sandstoneDark));
          b.translate(-26.5, 0, 0, () => b.box(1.4, 2.0, 20, C.sandstoneDark));
          b.translate(26.5, 0, 0, () => b.box(1.4, 2.0, 20, C.sandstoneDark));
          // Central nave low stylobates and partial restored colonnade on north aisle.
          b.translate(0, 0, -3.5, () => b.box(48, 1.0, 1.2, C.stoneLight));
          b.translate(0, 0, 3.5, () => b.box(48, 1.0, 1.2, C.stoneLight));
          for (let k = -4; k <= 4; k++) {
            b.translate(k * 5.2, 0, -7.2, () => {
              const ch = Math.abs(k) <= 2 ? 9.5 : 3.2 + ((k + 5) % 3);
              b.cylinder(0.68, ch, 10, C.sandstoneLight);
            });
            b.translate(k * 5.2, 0, 7.2, () => b.cylinder(0.68, 2.4 + ((k + 6) % 3), 10, C.sandstoneLight));
          }
          // Architrave beam across the three central standing columns.
          b.translate(0, 9.5, -7.2, () => b.box(16.5, 1.4, 1.9, C.stoneLight));
        });
      });

      // Column of Phocas on stepped pedestal with statue.
      b.translate(-25, 0, -11, () => {
        b.box(6, 1.0, 6, C.stoneLight);
        b.translate(0, 1.0, 0, () => {
          b.box(4, 1.2, 4, C.cream);
          b.translate(0, 2.2, 0, () => b.box(3.1, 3.2, 3.1, C.stoneLight));
          b.translate(0, 5.4, 0, () => {
            b.cylinder(0.82, 10.5, 12, C.cream);
            b.translate(0, 10.5, 0, () => b.box(2.2, 0.8, 2.2, C.stoneLight));
            b.translate(0, 11.3, 0, () => b.figure(2.6, C.bronzeDark));
          });
        });
      });

      // Temple of Saturn: tall podium with 8 surviving columns and entablature (front faces +x).
      b.translate(-68, 0, -12, () =>
        b.rotateY(Math.PI / 2, () => {
          b.box(15, 6.5, 22, C.sandstone);
          b.translate(0, 6.5, 0, () => {
            b.box(16, 0.8, 23, C.stoneLight);
            // Front steps cut down podium to ground at local -x edge.
            b.translate(-8.6, -6.5, 0, () => {
              b.box(2.6, 2.2, 14, C.stoneLight);
              b.translate(-1.8, 0, 0, () => b.box(1.6, 1.1, 14, C.stoneLight));
            });
            for (let i = 0; i < 8; i++) {
              classicColumn(b, -6.2, 0.8, -9.1 + i * 2.6, 0.75, 11.5, C.cream);
            }
            b.translate(-6.2, 12.3, 0, () => {
              b.box(2.5, 2.0, 21, C.stoneLight);
              b.translate(0, 2.0, 0, () => b.box(3, 0.5, 21.8, C.cream));
            });
            // Low cella ruin walls behind portico.
            b.translate(3.5, 0.8, 0, () => b.box(6, 3.4, 17, C.sandstoneDark));
          });
        }),
      );

      // Temple of Vespasian: three tall fluted columns with corner entablature.
      b.translate(-64, 0, 14, () => {
        b.box(12, 5.5, 13, C.sandstone);
        b.translate(0, 5.5, 0, () => {
          b.box(13, 0.7, 14, C.stoneLight);
          for (const px of [-4.2, 0, 4.2]) {
            classicColumn(b, px, 0.7, 4.6, 0.85, 13.2, C.cream);
          }
          b.translate(0, 13.9, 4.6, () => {
            b.box(12.5, 2.4, 2.6, C.stoneLight);
            b.translate(0, 2.4, 0, () => b.box(13.2, 0.5, 3, C.cream));
          });
        });
      });

      // Temple of Castor and Pollux: three iconic Corinthian columns on high podium.
      b.translate(24, 0, 9, () => {
        b.box(17, 7, 13, C.sandstone);
        b.translate(0, 7, 0, () => {
          b.box(18, 0.8, 14, C.stoneLight);
          for (const px of [-4.6, 0, 4.6]) classicColumn(b, px, 0.8, 3.4, 0.88, 14, C.stoneLight);
          b.translate(0, 14.8, 3.4, () => {
            b.box(13.4, 2.2, 2.6, C.cream);
            b.translate(0, 2.2, 0, () => b.box(14, 1.2, 2.8, C.stoneLight));
          });
          // Low ruin cella walls behind columns.
          b.translate(0, 0.8, -3.4, () => b.box(14, 2.6, 1.6, C.sandstoneDark));
        });
      });

      // Basilica of Maxentius: three monumental coffered barrel-vault bays on NE flank.
      b.translate(44, 0, -42, () => {
        b.box(52, 1.4, 18, C.stoneLight);
        for (let k = -1; k <= 1; k++) {
          b.translate(k * 16.4, 1.4, 0, () => {
            b.archWall(16.4, 25, 12, 10.4, 14, 5.2, C.sandstone, {
              segments: 10,
              trimColor: C.sandstoneDark,
            });
          });
        }
        b.translate(0, 26.4, 0, () => b.box(52.5, 1.4, 12.6, C.stoneLight));
      });

      // Temple of Divus Julius: podium, partial columns and central altar/apsidal niche.
      b.translate(62, 0, 20, () => {
        b.box(20, 4.2, 17, C.sandstone);
        b.translate(0, 4.2, 0, () => {
          b.box(21, 0.6, 18, C.stoneLight);
          for (const px of [-7.2, -2.4, 2.4, 7.2]) {
            b.translate(px, 0.6, 6.2, () =>
              b.cylinder(0.72, px > 4 || px < -4 ? 8.5 : 5.5, 10, C.sandstoneLight),
            );
          }
          b.translate(0, 0.6, -3.5, () => {
            b.box(13, 9.5, 6, C.brick);
            b.translate(0, 9.5, 0, () => b.cylinder(5.5, 1.8, 16, C.sandstoneLight));
            b.translate(0, 1.5, 3.05, () => b.box(5, 5.5, 0.4, C.shadow));
          });
        });
      });

      // Small single-bay Arch of Titus type monument near east end (clear of other blocks).
      b.translate(82, 0, -12, () =>
        b.rotateY(Math.PI / 2, () => {
          b.box(15, 1.0, 8, C.stoneLight);
          b.translate(0, 1.0, 0, () => {
            b.archWall(14, 16, 6.5, 5.8, 9, 2.9, C.sandstoneLight, { segments: 8, trimColor: C.cream });
            b.translate(0, 16, 0, () => {
              b.box(14.4, 5.5, 6.5, C.stoneLight);
              b.translate(0, 1.6, 3.2, () => b.box(8, 2.4, 0.25, C.sandstone));
            });
          });
        }),
      );

      // Scattered low ruin column stumps and foundation walls on the open piazza.
      const stumps = [
        [-14, 12, 4.5],
        [-8, 14, 2.8],
        [-2, 13, 5.6],
        [5, 16, 3.4],
        [-12, 4, 2.2],
        [10, -8, 4.0],
        [16, -14, 2.4],
        [-30, -20, 3.2],
      ];
      for (const [sx, sz, sh] of stumps) {
        b.translate(sx, 0.6, sz, () => {
          b.box(2.6, 0.8, 2.6, C.stoneLight);
          b.translate(0, 0.8, 0, () => b.cylinder(0.75, sh, 10, C.sandstoneLight));
        });
      }
    },
  },
  {
    id: 'pantheon-rome',
    cityId: 'rome-historic-centre',
    position: [326.51, -87.96],
    yaw: Math.PI,
    camYaw: 2.6,
    frontYaw: 2.75,
    scaleNote:
      'Hadrianic Pantheon: cylindrical rotunda outer diameter ~55 m, concrete dome crown ~43 m with stepped rings and oculus; 33 m wide octastyle granite portico ~20 m tall facing Piazza della Rotonda.',
    references: [{ title: 'Pantheon, Rome', url: 'https://en.wikipedia.org/wiki/Pantheon,_Rome' }],
    build(b) {
      const rcx = 9.14,
        rcz = -5.6;
      const R = 27.6;

      // Rotunda plinth and portico stepped platform.
      b.translate(rcx, 0, rcz, () => b.cylinder(R + 0.9, 0.8, 56, C.stoneLight));
      b.translate(rcx, 0, 33.5, () => {
        b.box(36, 0.9, 23, C.stoneLight);
        b.translate(0, 0, 12.6, () => b.box(36.5, 0.6, 2.6, C.stoneLight));
        b.translate(0, 0, 14.3, () => b.box(37, 0.3, 1.6, C.stoneLight));
      });

      // Rotunda drum wall, cornices, pilasters and niche windows.
      b.translate(rcx, 0, rcz, () => {
        b.cylinder(R, 29, 56, C.sandstoneLight);
        b.translate(0, 13.2, 0, () => b.cylinder(R + 0.6, 0.9, 56, C.stoneLight));
        b.translate(0, 28.2, 0, () => b.cylinder(R + 0.7, 0.9, 56, C.stoneLight));
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const px = (R - 0.1) * Math.cos(a),
            pz = (R - 0.1) * Math.sin(a);
          const rot = Math.atan2(Math.cos(a), Math.sin(a));
          b.translate(px, 0.8, pz, () => b.rotateY(rot, () => b.box(1.8, 12.4, 0.8, C.stoneLight)));
          const wx = (R - 0.05) * Math.cos(a + 0.19),
            wz = (R - 0.05) * Math.sin(a + 0.19);
          b.translate(wx, 15.5, wz, () =>
            b.rotateY(Math.atan2(Math.cos(a + 0.19), Math.sin(a + 0.19)), () =>
              b.box(2.2, 4.8, 0.4, C.shadow),
            ),
          );
        }
      });

      // Seven stepped rings around base of dome (stacked solid cylinders, zero gaps).
      for (let k = 0; k < 7; k++) {
        const rk = 26.8 - k * 0.72;
        b.translate(rcx, 29.0 + k * 0.85, rcz, () =>
          b.cylinder(rk, 0.85, 56, k % 2 ? C.stoneLight : C.sandstoneLight),
        );
      }
      // Dome cap with real open oculus and recessed dark interior disc.
      b.translate(rcx, 0, rcz, () => {
        b.lathe(
          [
            [21.9, 34.85],
            [21.2, 36.6],
            [19.8, 38.3],
            [17.6, 39.9],
            [14.6, 41.3],
            [10.8, 42.3],
            [6.8, 42.85],
            [3.8, 43.0],
            [3.5, 43.0],
            [3.5, 41.5],
          ],
          56,
          C.sandstoneLight,
        );
        // Bronze ocular compression ring.
        b.lathe(
          [
            [3.4, 42.9],
            [4.4, 42.9],
            [4.4, 43.4],
            [3.4, 43.4],
            [3.4, 42.9],
          ],
          40,
          C.bronzeDark,
        );
        // Deep shadow seen through the oculus (below rim so opening reads from above).
        b.translate(0, 41.4, 0, () => b.cylinder(3.55, 0.35, 32, C.dark));
      });

      // Transitional block between portico and rotunda (with intermediate pediment relief).
      b.translate(rcx, 0, 19.5, () => {
        b.box(34, 30.6, 10, C.sandstoneLight);
        b.translate(0, 30.6, 0, () => b.box(35, 1.1, 11, C.stoneLight));
      });
      b.translate(rcx, 23.0, 24.6, () => {
        b.pediment(29, 4.2, 1.2, C.stoneLight, { trimColor: C.stoneLight });
      });

      // Portico Corinthian columns: 8 in front row, 4 + 4 in deeper rows (16 total).
      const xs8 = [];
      for (let i = 0; i < 8; i++) xs8.push(rcx + (i - 3.5) * 4.55);
      for (const zRow of [40.6, 32.6, 25.2]) {
        const cols = zRow === 40.6 ? xs8 : [xs8[0], xs8[2], xs8[5], xs8[7]];
        for (const cxCol of cols) {
          classicColumn(b, cxCol, 0.9, zRow, 0.78, 12.6, zRow === 40.6 ? C.stoneLight : C.sandstoneLight);
        }
      }
      // Portico entablature, roof and pediment (front faces local +z = Piazza della Rotonda).
      b.translate(rcx, 13.5, 33.2, () => {
        b.box(35, 2.5, 23, C.sandstoneLight);
        b.translate(0, 2.5, 0, () => b.box(35.8, 0.6, 23.6, C.cream));
        // Inscription frieze hint on front architrave.
        b.translate(0, 0.7, 11.52, () => b.box(24, 1.1, 0.2, C.sandstoneDark));
      });
      b.translate(rcx, 16.6, 41.4, () => {
        b.pediment(35.2, 7.4, 4.6, C.stoneLight, { trimColor: C.cream });
      });
      b.translate(rcx, 16.6, 31.8, () => b.prismGable(18.5, 6.1, 33.5, C.greyLight, { axis: 'z' }));

      // Deep portico porch shadow and bronze main door on rotunda face.
      b.translate(rcx, 0.9, 21.95, () => {
        b.box(8.2, 13.5, 0.5, C.bronzeDark);
        b.translate(0, 13.5, 0, () => b.box(9.8, 1.2, 0.8, C.stoneLight));
      });
    },
  },
  {
    id: 'trevi-fountain',
    cityId: 'rome-historic-centre',
    position: [853.65, -346.04],
    yaw: 0,
    camYaw: 0.42,
    frontYaw: 0.15,
    scaleNote:
      'Trevi Fountain against Palazzo Poli: ~49 m wide palace facade ~26 m high (crest ~30 m) with central triumphal arch niche, giant Corinthian columns, sculptural rock cliff and ~50 m wide semicircular basin.',
    references: [{ title: 'Trevi Fountain', url: 'https://en.wikipedia.org/wiki/Trevi_Fountain' }],
    build(b) {
      const fx = -2.5;

      // Stone piazza apron under palace and basin.
      b.translate(fx, 0, -4, () => b.box(58, 0.5, 44, C.stoneLight));

      // Palazzo Poli palace body behind fountain (front plane at z = -13).
      b.translate(fx, 0, -18.5, () => {
        b.box(54, 7.5, 11, C.sandstone);
        b.translate(0, 7.5, 0, () => b.box(54, 13, 11, C.sandstoneLight));
        b.translate(0, 20.5, 0, () => b.box(54.8, 1.4, 11.8, C.cream));
        b.translate(0, 21.9, 0, () => b.box(54, 3.7, 11, C.sandstoneLight));
        b.translate(0, 25.6, 0, () => b.box(54.8, 0.7, 11.8, C.cream));
        // Terracotta hip roof recessed behind attic parapet.
        b.translate(0, 25.6, -0.4, () => b.hipRoof(50, 2.6, 9, C.tileRed));
      });

      // Flanking palace bay windows (two upper storeys + ground mezzanines).
      for (const dx of [-24, -19.5, -15, 15, 19.5, 24]) {
        winZ(b, fx + dx, 10.2, -12.95, 1.8, 3.2);
        winZ(b, fx + dx, 15.6, -12.95, 1.8, 3.0);
        winZ(b, fx + dx, 3.0, -12.95, 1.5, 2.2, C.stoneLight);
      }

      // Two side niches with statues (Abundance and Salubrity) and relief panels above.
      for (const side of [-1, 1]) {
        const nx = fx + side * 17.5;
        b.translate(nx, 1.2, -12.55, () =>
          b.archWall(8.4, 11.8, 1.4, 4.4, 7.2, 2.2, C.stoneLight, { segments: 8, trimColor: C.cream }),
        );
        b.translate(nx, 1.4, -12.95, () => b.box(4.3, 9.2, 0.3, C.shadow));
        b.translate(nx, 2.2, -11.85, () => {
          b.box(2.6, 1.0, 2.0, C.stoneLight);
          b.translate(0, 1.0, 0, () => b.figure(5.6, C.cream));
        });
        // Relief panel above side niche.
        b.translate(nx, 15.2, -12.85, () => {
          b.box(6.4, 4.4, 0.5, C.cream);
          b.box(5.2, 3.2, 0.3, C.sandstoneLight);
        });
      }

      // Central giant Corinthian order on pedestals (4 columns) + entablature + arch niche.
      for (const off of [-10.5, -6.5, 6.5, 10.5]) {
        b.translate(fx + off, 0.5, -11.4, () => {
          b.box(2.8, 2.2, 2.8, C.stoneLight);
          classicColumn(b, 0, 2.2, 0, 0.82, 14.8, C.cream);
        });
      }
      // Central triumphal arch surround proud of facade.
      b.translate(fx, 0.5, -11.85, () =>
        b.archWall(11.5, 19.3, 2.3, 7.4, 10.6, 3.7, C.cream, { segments: 12, trimColor: C.sandstoneLight }),
      );
      // Dark interior of great niche (in front of wall plane, behind arch curve).
      b.translate(fx, 0.5, -12.85, () => b.box(7.3, 14.2, 0.4, C.shadow));
      // Oceanus statue on shell chariot inside central niche.
      b.translate(fx, 0.5, -11.6, () => {
        b.box(5.6, 2.6, 2.4, C.sandstoneLight);
        b.translate(0, 2.6, 0, () => {
          b.box(5.0, 0.9, 2.6, C.stoneLight);
          b.translate(0, 0.9, 0, () => b.figure(7.4, C.cream));
        });
      });

      // Central entablature, attic crest block and papal coat of arms with cross keys.
      b.translate(fx, 17.0, -11.4, () => b.box(25.6, 2.8, 3.8, C.cream));
      b.translate(fx, 19.8, -12.2, () => {
        b.box(26, 5.8, 3.2, C.sandstoneLight);
        b.pediment(16, 3.4, 3.0, C.stoneLight, { trimColor: C.cream });
      });
      // Papal crest sculpture cluster at top centre.
      b.translate(fx, 25.6, -11.4, () => {
        b.box(6.4, 3.2, 2.2, C.stoneLight);
        b.translate(0, 3.2, 0, () => {
          b.box(3.4, 2.4, 1.2, C.goldDark);
          b.box(4.4, 0.7, 1.4, C.cream);
          b.translate(0, 2.4, 0, () => b.cross(2.2, C.gold));
        });
      });
      // Four allegorical rooftop statues on attic pedestals.
      for (const off of [-13.5, -8.2, 8.2, 13.5]) {
        b.translate(fx + off, 25.6, -12.0, () => {
          b.box(2.4, 1.2, 2.4, C.stoneLight);
          b.translate(0, 1.2, 0, () => b.figure(3.9, C.cream));
        });
      }

      // Travertine rock cliff in front of facade (grounded cluster of stone masses).
      const rocks = [
        [-19, -6, 7, 5.5, 7],
        [-14, -5, 6.5, 6.5, 8],
        [-9, -4, 7, 5.2, 8],
        [-4, -3, 8, 4.8, 9],
        [0, -2.5, 9, 4.2, 9],
        [4, -3, 8, 5.0, 9],
        [9, -4, 7, 5.6, 8],
        [14, -5, 6.5, 6.2, 8],
        [19, -6, 7, 5.2, 7],
        [-16, -10, 8, 4.5, 5],
        [-10, -10, 8, 5.5, 5],
        [-4, -9.5, 8, 4.2, 5],
        [4, -9.5, 8, 4.4, 5],
        [10, -10, 8, 5.2, 5],
        [16, -10, 8, 4.5, 5],
      ];
      rocks.forEach(([rxOff, rzPos, w, h, d], i) => {
        b.translate(fx + rxOff, 0.5, rzPos, () =>
          b.rotateY(((i % 3) - 1) * 0.16, () => b.box(w, h, d, i % 2 ? C.sandstone : C.sandstoneLight)),
        );
      });
      // Higher rocky crest directly beneath Oceanus niche.
      b.translate(fx, 0.5, -8.5, () => b.box(12, 3.2, 6, C.sandstoneLight));

      // Two sea-horse and triton sculptural groups flanking central cascade.
      for (const side of [-1, 1]) {
        b.translate(fx + side * 10.5, 0.5, -3.2, () => {
          // Horse body and neck rearing out of rocks (grounded on rock mass).
          b.box(4.6, 2.4, 3.6, C.stoneLight);
          b.translate(0, 2.4, 0, () => {
            b.box(3.8, 1.7, 1.9, C.cream);
            b.translate(side * 1.3, 1.2, 0, () =>
              b.rotateZ(-side * 0.35, () => b.box(1.5, 2.6, 1.4, C.cream)),
            );
            // Triton figure beside horse.
            b.translate(-side * 1.4, 0, 1.1, () => b.figure(4.4, C.cream));
          });
        });
      }

      // Semicircular basin with stone rim, closed ends and blue-green water surface.
      const bz = -9.5,
        br = 24.5;
      b.translate(fx, 0, bz, () => {
        b.lathe(
          [
            [br, 0.5],
            [br + 1.5, 0.5],
            [br + 1.5, 1.85],
            [br - 0.15, 1.85],
            [br - 0.15, 1.55],
            [br, 1.55],
            [br, 0.5],
          ],
          44,
          C.stoneLight,
          { arc: Math.PI, startAngle: 0 },
        );
        // Basin floor under water.
        b.lathe(
          [
            [0, 0.5],
            [br + 0.2, 0.5],
            [br + 0.2, 0.65],
          ],
          44,
          C.stoneLight,
          { arc: Math.PI, startAngle: 0 },
        );
        // Water fan (triangles from centre along +z semicircle).
        const wr = br + 0.05;
        for (let i = 0; i < 44; i++) {
          const a0 = (i / 44) * Math.PI,
            a1 = ((i + 1) / 44) * Math.PI;
          b.tri(
            [0, 1.12, 0],
            [wr * Math.cos(a1), 1.12, wr * Math.sin(a1)],
            [wr * Math.cos(a0), 1.12, wr * Math.sin(a0)],
            '#5fa8a0',
          );
        }
      });
      // Basin straight end walls tying rim back into rocks.
      for (const s of [-1, 1]) {
        b.translate(fx + s * (br + 0.75), 0.5, bz - 1.4, () => b.box(1.5, 1.35, 3.0, C.stoneLight));
      }
    },
  },
  {
    id: 'spanish-steps',
    cityId: 'rome-historic-centre',
    position: [815.06, -913.66],
    yaw: 0.4507,
    camYaw: -0.85,
    frontYaw: -1.05,
    scaleNote:
      'Spanish Steps ~90 m fan/curved stair run climbing ~17 m from Piazza di Spagna to Trinità dei Monti terrace; church facade and twin bell towers with spires reaching ~59 m above the piazza.',
    references: [{ title: 'Spanish Steps', url: 'https://en.wikipedia.org/wiki/Spanish_Steps' }],
    build(b) {
      const treadCol = C.sandstoneLight,
        railCol = C.stoneLight;

      // Lower broad fan flight: 24 solid steps from x=-52 (y=0) to x=-24 (y=7.2), fanning 38->44 m.
      for (let i = 0; i < 24; i++) {
        const x0 = -52 + (i * 28) / 24;
        const w = 38 + (6 * i) / 23;
        b.translate(x0 + 0.6, 0, 0, () => b.box(1.26, (i + 1) * 0.3, w, treadCol));
      }
      // Sloped outer rails of lower flight.
      for (const s of [-1, 1]) {
        slopeRailZ(b, -52, 1.4, -24, 8.5, s * 21.4, 1.2, 1.4, railCol);
      }

      // Mid landing with rounded corner balconies (classic Spanish Steps silhouette).
      b.translate(-18, 0, 0, () => b.box(12, 7.2, 45, treadCol));
      for (const s of [-1, 1]) {
        b.translate(-18, 0, s * 20.5, () => {
          b.cylinder(6.5, 7.2, 20, treadCol);
          b.translate(0, 7.2, 0, () => {
            // Curved balustrade ring around outer half of balcony.
            b.lathe(
              [
                [5.5, 0],
                [6.6, 0],
                [6.6, 1.25],
                [5.5, 1.25],
                [5.5, 0],
              ],
              20,
              railCol,
              { arc: Math.PI, startAngle: s > 0 ? 0 : Math.PI },
            );
          });
        });
        // Landing straight side parapets.
        b.translate(-18, 7.2, s * 22.0, () => b.box(12, 1.25, 1.1, railCol));
      }

      // Upper butterfly section: central flight + two outward-curving wing flights (x=-12..+26).
      for (let i = 0; i < 28; i++) {
        const t0 = i / 28,
          t1 = (i + 1) / 28,
          tm = (i + 0.5) / 28;
        const x0 = -12 + t0 * 38,
          x1 = -12 + t1 * 38;
        const run = x1 - x0 + 0.08;
        const xm = (x0 + x1) / 2;
        const yTop = 7.2 + t1 * 9.3;
        const yBase = 7.2 + t0 * 9.3 - 0.35;
        // Central straight flight (grounded solid step blocks down to terrace fill).
        b.translate(xm, 0, 0, () => b.box(run, yTop, 13.2, treadCol));
        // Two curved side wings via quadratic Bezier centreline in z.
        const zAt = (t) => (1 - t) * (1 - t) * 13.2 + 2 * (1 - t) * t * 19.5 + t * t * 10.8;
        const zc = zAt(tm);
        for (const s of [-1, 1]) {
          const zcPrev = zAt(Math.max(0, t0 - 0.04)),
            zcNext = zAt(Math.min(1, t1 + 0.04));
          const slopeZ = (zcNext - zcPrev) / (0.08 * 38);
          const rot = Math.atan2(-s * slopeZ, 1);
          // Solid sub-terrace bridge eliminates ground-level trenches between central and wing flights.
          b.translate(xm, 0, s * (zc * 0.5), () => b.box(run + 0.4, yTop - 1.0, zc + 2, treadCol));
          b.translate(xm, 0, s * zc, () =>
            b.rotateY(rot, () => {
              // Solid masonry core from ground (or lower landing) up to tread height: nothing floats.
              b.box(run + 1.3, yTop, 8.6, treadCol);
              // Outer balustrade block on every step edge.
              b.translate(0, yTop, s * 3.9, () => b.box(run + 1.4, 1.2, 0.85, railCol));
            }),
          );
          void yBase;
        }
      }

      // Top terrace and church parvis (solid hill mass from y=0 so all upper structures are supported).
      b.translate(33, 0, 0, () => b.box(16, 16.5, 40, treadCol));
      b.translate(63, 0, 0, () => b.box(44, 18.0, 39, C.sandstoneLight));
      // Terrace balustrades and three steps from top landing up to church parvis.
      for (const s of [-1, 1]) {
        b.translate(32.5, 16.5, s * 19.4, () => b.box(15, 1.3, 1.1, railCol));
        b.translate(63, 18.0, s * 19.0, () => b.box(42, 1.2, 1.0, railCol));
      }
      for (let k = 0; k < 3; k++) {
        b.translate(37.6 + k * 1.1, 16.5, 0, () => b.box(1.2, 0.5 * (k + 1), 20, treadCol));
      }

      // Sallustian Obelisk on the top terrace between stair head and church facade.
      obelisk(b, 32.5, 16.5, 0, 1.5, 10.5, C.stoneLight, 2.0);

      // Trinità dei Monti church body on parvis (facade faces local -x towards the steps).
      b.translate(62, 18, 0, () => {
        // Aisle block and taller clerestory nave.
        b.box(38, 10, 35, C.sandstoneLight);
        b.translate(0, 10, 0, () => b.box(38, 9, 27, C.cream));
        // Terracotta pitched roof (ridge along local x of church nave).
        b.translate(0, 19, 0, () => b.prismGable(38.5, 5.0, 28.5, C.tileRed));
        // Side aisle windows and cornice.
        for (const wx of [-12, -4, 4, 12]) {
          b.translate(wx, 3.5, 17.45, () => b.box(2.2, 4.5, 0.3, C.glassDark));
          b.translate(wx, 3.5, -17.45, () => b.box(2.2, 4.5, 0.3, C.glassDark));
          b.translate(wx, 11.5, 13.55, () => b.box(2.0, 4.2, 0.3, C.glassDark));
          b.translate(wx, 11.5, -13.55, () => b.box(2.0, 4.2, 0.3, C.glassDark));
        }
        b.translate(0, 9.5, 0, () => b.box(39, 0.8, 36, C.stoneLight));
      });

      // Church facade front at local x ~ 40.5 (normal -x).
      b.translate(41.5, 18, 0, () => {
        b.box(3.0, 20, 35, C.cream);
        b.translate(0, 20, 0, () => {
          b.box(4.2, 1.4, 36.5, C.stoneLight);
          b.translate(0, 1.4, 0, () => b.prismGable(4.2, 5.2, 34.5, C.stoneLight));
        });
        // Pilasters and portal on front face (x = -1.5).
        for (const pz of [-15, -9.5, -4.5, 4.5, 9.5, 15]) {
          b.translate(-1.55, 0, pz, () => b.box(0.6, 19.8, 1.6, C.stoneLight));
        }
        b.translate(-1.6, 0, 0, () => {
          b.box(0.5, 8.5, 5.2, C.brownDark);
          b.translate(-0.2, 8.5, 0, () => b.box(0.8, 1.2, 6.8, C.stoneLight));
          b.translate(-0.1, 11.5, 0, () => b.box(0.35, 4.8, 4.2, C.glassDark));
          b.translate(-0.2, 16.2, 0, () => b.box(0.6, 0.8, 5.4, C.stoneLight));
        });
      });

      // Twin bell towers flanking facade (grounded solid shafts from y=0, belfry, cupola and cross).
      for (const s of [-1, 1]) {
        b.translate(45.5, 0, s * 15.5, () => {
          b.box(9.5, 18, 9.5, C.sandstoneLight);
          b.translate(0, 18, 0, () => b.box(8.5, 22, 8.5, C.cream));
          b.translate(0, 40, 0, () => b.box(9.8, 1.2, 9.8, C.stoneLight));
          b.translate(0, 41.2, 0, () => {
            b.box(7.2, 8.8, 7.2, C.cream);
            for (let r = 0; r < 4; r++) {
              b.rotateY((r * Math.PI) / 2, () => {
                b.translate(0, 1.4, 3.55, () => b.box(2.8, 5.4, 0.3, C.shadow));
                b.translate(0, 6.8, 3.6, () => b.box(3.4, 0.6, 0.4, C.stoneLight));
              });
            }
          });
          b.translate(0, 50, 0, () => {
            b.box(8.4, 1.1, 8.4, C.stoneLight);
            b.translate(0, 1.1, 0, () => {
              b.cylinder(3.6, 1.4, 12, C.cream);
              b.translate(0, 1.4, 0, () => {
                b.dome(3.7, 3.6, 16, C.greyLight);
                b.translate(0, 3.4, 0, () => {
                  b.cylinder(1.1, 2.2, 10, C.stoneLight);
                  b.translate(0, 2.2, 0, () => b.cross(2.4, C.gold));
                });
              });
            });
          });
        });
      }

      // Fontana della Barcaccia boat fountain hint at foot of steps in Piazza di Spagna.
      b.translate(-61, 0, 0, () => {
        b.scale(1, 1, 0.62, () => {
          b.cylinder(6.2, 1.1, 24, C.stoneLight);
          b.translate(0, 1.1, 0, () => b.cylinder(5.2, 0.12, 24, C.patinaLight));
        });
      });
    },
  },
  {
    id: 'st-peters-basilica',
    cityId: 'rome-historic-centre',
    position: [-1613.55, -489.03],
    yaw: 1.5777,
    camYaw: 1.3,
    frontYaw: 1.45,
    maxExtent: 520,
    scaleNote:
      "St Peter's Basilica: 216 m nave/apse length, 115 m wide facade ~45.5 m to attic cornice; Michelangelo's central dome with 16 ribs and lantern reaching ~136.5 m to cross, flanked by two minor cupolas and Bernini colonnade hints.",
    references: [
      { title: "St. Peter's Basilica", url: 'https://en.wikipedia.org/wiki/St._Peter%27s_Basilica' },
    ],
    build(b) {
      // Align inner symmetric nave axis with OSM facade/aprise line relative to placement position.
      b.translate(-6, 0, 0, () => {
        const stone = C.stoneLight,
          travertine = C.sandstoneLight;

        // Nave central body (from crossing z=-13 to facade z=+115).
        b.translate(0, 0, 51, () => {
          b.box(64, 36, 128, travertine);
          b.translate(0, 36, 0, () => {
            b.box(34, 5, 124, travertine);
            b.translate(0, 5, 0, () => b.prismGable(122, 3.8, 35, C.greyLight, { axis: 'z' }));
          });
        });
        // Side aisles along nave.
        for (const s of [-1, 1]) {
          b.translate(s * 37, 0, 52, () => {
            b.box(15, 25, 120, travertine);
            b.translate(0, 25, 0, () => b.box(16, 1.1, 121, stone));
          });
          // Aisle and clerestory windows + pilasters along outer walls.
          for (let k = 0; k < 9; k++) {
            const wz = 2 + k * 12.5;
            b.translate(s * 44.5, 9, wz, () => b.box(0.4, 8.5, 3.4, C.glassDark));
            b.translate(s * 32.05, 24, wz, () => b.box(0.4, 9, 3.2, C.glassDark));
            b.translate(s * 44.3, 0, wz - 5.5, () => b.box(0.9, 25, 2.0, stone));
          }
        }

        // Transept crossing arms and rounded end apses.
        b.translate(0, 0, -13, () => b.box(132, 36, 56, travertine));
        for (const s of [-1, 1]) {
          b.translate(s * 57, 0, -13, () => {
            b.cylinder(25, 35, 32, travertine);
            b.translate(0, 35, 0, () => b.dome(24.5, 7, 32, C.greyLight));
            b.translate(0, 34.2, 0, () => b.cylinder(25.8, 1.1, 32, stone));
          });
        }
        // Choir and western apse (min z ~ -93).
        b.translate(0, 0, -47, () => b.box(44, 34, 46, travertine));
        b.translate(0, 0, -70, () => {
          b.cylinder(23, 33, 32, travertine);
          b.translate(0, 33, 0, () => b.dome(22.5, 9, 32, C.greyLight));
        });

        // Wide travertine facade (115 m wide, front plane z = +125) and attic storey.
        b.translate(0, 0, 118, () => {
          b.box(114, 35.2, 14, travertine);
          b.translate(0, 35.2, 0, () => {
            b.box(116, 1.6, 15.6, C.cream);
            b.translate(0, 1.6, -0.5, () => b.box(114, 9.4, 13, travertine));
            b.translate(0, 11.0, -0.5, () => b.box(116, 1.2, 14.5, stone));
          });
          // Central pediment crowning the facade bay.
          b.translate(0, 48.0, 2.2, () => {
            b.pediment(38, 5.4, 8.2, stone, { trimColor: C.cream });
          });
          // Giant columns along front (h tuned to meet lower entablature).
          for (const cxCol of [-50, -38, -26, -16, -8.5, 8.5, 16, 26, 38, 50]) {
            classicColumn(b, cxCol, 0, 7.3, 1.4, 35.4, stone);
          }
          // Central portal and architrave.
          b.translate(0, 0, 7.1, () => {
            b.box(10.5, 14.5, 0.5, stone);
            b.translate(0, 0, 0.2, () => b.box(8, 13, 0.4, C.bronzeDark));
          });
          // Blessing loggia above main door.
          b.translate(0, 15.2, 8.4, () => {
            b.box(15, 1.3, 3.6, stone);
            b.translate(0, 1.3, -1.2, () => b.box(7, 10, 0.4, C.glassDark));
            for (const px of [-6, -2, 2, 6]) classicColumn(b, px, 1.3, 0.9, 0.45, 8.5, C.cream);
            b.translate(0, 9.8, 0, () => b.box(14.5, 1.6, 3.2, stone));
          });
          // Side doors and upper windows.
          for (const dx of [-41, -28, 28, 41]) {
            winZ(b, dx, 1.0, 7.05, 4.6, 8.5, stone, C.brownDark);
            winZ(b, dx, 20.0, 7.05, 4.2, 6.0, stone, C.glassDark);
            winZ(b, dx, 29.0, 7.05, 3.6, 4.2, stone, C.glassDark);
          }
          // Attic pilaster rhythm and attic windows.
          for (let k = -8; k <= 8; k++) {
            if (Math.abs(k) < 3) continue;
            b.translate(k * 6.4, 36.8, 6.2, () => b.box(1.2, 9.2, 0.6, stone));
          }
          for (const dx of [-44.8, -32, -19.2, 19.2, 32, 44.8]) {
            b.translate(dx, 40.0, 6.1, () => b.box(2.2, 3.0, 0.3, C.shadow));
          }
          // Facade skyline statues (plus Christ above central pediment).
          for (const sx of [-53, -45.5, -32, -25, -17.5, 17.5, 25, 32, 45.5, 53]) {
            b.translate(sx, 48.0, 4.5, () => {
              b.box(2.2, 0.9, 2.2, stone);
              b.translate(0, 0.9, 0, () => b.figure(4.0, stone));
            });
          }
          b.translate(0, 53.2, 4.5, () => b.figure(4.6, stone));
        });

        // Michelangelo's great central dome above crossing (centre local z = -13).
        b.translate(0, 0, -13, () => {
          // Crossing drum support block (grounded, overlaps crossing roofs).
          b.translate(0, 36, 0, () => b.box(52, 6, 52, travertine));
          // Drum with 16 paired pilasters and arched windows.
          b.cylinder(23.8, 31, 48, stone);
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            for (const da of [-0.045, 0.045]) {
              const aa = a + da;
              b.translate(23.9 * Math.cos(aa), 40.5, 23.9 * Math.sin(aa), () =>
                b.rotateY(Math.atan2(Math.cos(aa), Math.sin(aa)), () => b.box(1.7, 27.5, 2.0, C.cream)),
              );
            }
            const aw = a + Math.PI / 16;
            b.translate(23.75 * Math.cos(aw), 47, 23.75 * Math.sin(aw), () =>
              b.rotateY(Math.atan2(Math.cos(aw), Math.sin(aw)), () => b.box(2.7, 9, 0.5, C.glassDark)),
            );
          }
          // Drum entablature ring at y = 68..71.
          b.translate(0, 68, 0, () => {
            b.cylinder(26.2, 2.4, 48, C.cream);
            b.translate(0, 2.4, 0, () => b.cylinder(25.0, 0.6, 48, stone));
          });

          // Ribbed ovoid cupola profile from y=71 to lantern base y=110.5.
          const prof = [
            [24.5, 71],
            [24.3, 77],
            [23.2, 84],
            [21.0, 91],
            [18.0, 97.5],
            [14.2, 103.2],
            [10.2, 107.5],
            [7.6, 110.5],
          ];
          b.lathe(prof, 48, C.greyLight);
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            for (let k = 0; k < prof.length - 1; k++) {
              const [r0, y0] = prof[k],
                [r1, y1] = prof[k + 1];
              b.beam(
                [(r0 + 0.25) * Math.cos(a), y0, (r0 + 0.25) * Math.sin(a)],
                [(r1 + 0.25) * Math.cos(a), y1, (r1 + 0.25) * Math.sin(a)],
                1.0,
                C.cream,
              );
            }
          }

          // Lantern tempietto, cupola, golden orb and cross reaching 136.5 m.
          b.translate(0, 110.5, 0, () => {
            b.cylinder(9.4, 1.8, 32, C.cream);
            b.translate(0, 1.8, 0, () => {
              b.cylinder(5.8, 8.4, 24, travertine);
              for (let k = 0; k < 16; k++) {
                const a = (k / 16) * Math.PI * 2;
                b.translate(7.4 * Math.cos(a), 0, 7.4 * Math.sin(a), () => b.cylinder(0.45, 8.4, 8, C.cream));
                if (k % 2 === 0) {
                  const aw = a + Math.PI / 16;
                  b.translate(5.8 * Math.cos(aw), 2.2, 5.8 * Math.sin(aw), () =>
                    b.rotateY(Math.atan2(Math.cos(aw), Math.sin(aw)), () =>
                      b.box(1.6, 4.6, 0.3, C.glassDark),
                    ),
                  );
                }
              }
            });
            b.translate(0, 10.2, 0, () => b.cylinder(8.7, 1.8, 32, C.cream));
            b.translate(0, 12.0, 0, () =>
              b.lathe(
                [
                  [7.3, 0],
                  [6.2, 2.4],
                  [4.2, 4.8],
                  [2.0, 6.5],
                  [0.3, 7.0],
                ],
                32,
                C.greyLight,
              ),
            );
            // Gilded orb.
            b.translate(0, 18.5, 0, () =>
              b.lathe(
                [
                  [0.6, 0],
                  [1.55, 0.8],
                  [1.55, 1.7],
                  [0.6, 2.6],
                ],
                16,
                C.gold,
              ),
            );
            b.translate(0, 20.5, 0, () => b.cross(5.5, C.gold));
          });
        });

        // Two minor flanking domes (Vignola cupolas) on solid chapel bases.
        for (const s of [-1, 1]) {
          b.translate(s * 42, 0, 26, () => {
            b.box(25, 28, 25, travertine);
            b.translate(0, 27, 0, () => b.box(26, 1.2, 26, stone));
            for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(r, () => winZ(b, 0, 17, 12.5, 3.0, 5.2, stone, C.glassDark));
            }
            b.translate(0, 28.2, 0, () => b.cylinder(10.5, 8.8, 32, stone));
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * Math.PI * 2;
              b.translate(10.45 * Math.cos(a), 31, 10.45 * Math.sin(a), () =>
                b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => b.box(1.5, 4.2, 0.4, C.glassDark)),
              );
            }
            b.translate(0, 37, 0, () => b.cylinder(11.4, 1.2, 32, C.cream));
            const dp = [
              [10.5, 38.2],
              [10.0, 41],
              [8.4, 44.5],
              [5.8, 48],
              [3.0, 50.5],
            ];
            b.lathe(dp, 32, C.greyLight);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              for (let k = 0; k < dp.length - 1; k++) {
                b.beam(
                  [(dp[k][0] + 0.2) * Math.cos(a), dp[k][1], (dp[k][0] + 0.2) * Math.sin(a)],
                  [(dp[k + 1][0] + 0.2) * Math.cos(a), dp[k + 1][1], (dp[k + 1][0] + 0.2) * Math.sin(a)],
                  0.65,
                  C.cream,
                );
              }
            }
            b.translate(0, 50.3, 0, () => {
              b.cylinder(2.6, 4.5, 16, travertine);
              b.translate(0, 4.5, 0, () => {
                b.cylinder(2.9, 2.2, 16, C.greyLight, { rTop: 0.3 });
                b.translate(0, 2.1, 0, () => b.cross(2.6, C.gold));
              });
            });
          });
        }

        // Bernini colonnade curved arm hints embracing Piazza San Pietro (grounded stylobate, columns, entablature).
        for (const s of [-1, 1]) {
          const P0 = [s * 53, 126],
            P1 = [s * 134, 212],
            P2 = [s * 88, 340];
          const bez = (t) => [
            (1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0],
            (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1],
          ];
          const segs = 22;
          for (let k = 0; k < segs; k++) {
            const e0 = bez(k / segs),
              e1 = bez((k + 1) / segs);
            const mx = (e0[0] + e1[0]) / 2,
              mz = (e0[1] + e1[1]) / 2;
            const dx = e1[0] - e0[0],
              dz = e1[1] - e0[1];
            const len = Math.hypot(dx, dz);
            const rot = Math.atan2(-dz, dx);
            b.translate(mx, 0, mz, () =>
              b.rotateY(rot, () => {
                b.box(len + 1.4, 0.9, 11.5, stone);
                // Two rows of three columns per segment (cylinders for low triangle cost).
                for (const px of [-len * 0.33, 0, len * 0.33]) {
                  for (const pz of [-2.8, 2.8]) {
                    b.translate(px, 0.9, pz, () => b.cylinder(0.62, 13.4, 8, travertine));
                  }
                }
                b.translate(0, 14.2, 0, () => {
                  b.box(len + 1.5, 3.2, 11.2, stone);
                  if (k % 2 === 0) {
                    b.translate(0, 3.2, 0, () => b.figure(3.1, C.cream));
                  }
                });
              }),
            );
          }
        }

        // Vatican obelisk in Piazza San Pietro on axis (local inner z = 316 -> ~194 m before facade).
        obelisk(b, 0, 0, 316, 2.6, 25.5, C.sandstone, 3.2);
      });
    },
  },
];
