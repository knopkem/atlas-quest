/**
 * Curated architectural model specifications for munich-centre.
 * Authored in real metres, Y-up, local origin at ground-level placement origin (ground y = 0).
 * Geometry is aligned to the placement yaw from content/expansion-placements.json and checked
 * against cached Munich OSM footprints (local x = east, local z = south before model yaw).
 */
import { C, clock4, rose, steppedGable } from './common.mjs';

/** Pointed Gothic window on a local +z wall plane at z = 0 (base at local y = 0). */
function lancet(b, w, h, trim = C.stoneLight, glass = C.glassDark) {
  b.translate(0, 0, 0.05, () => b.box(w, h, 0.24, glass));
  b.translate(0, -0.08, 0.16, () =>
    b.archWall(w + 0.8, h + 0.5, 0.32, w, Math.max(0.6, h - w * 0.85), w * 0.8, trim, {
      shape: 'pointed',
      segments: 8,
    }),
  );
  b.translate(0, -0.3, 0.18, () => b.box(w + 0.95, 0.34, 0.48, trim));
  b.translate(0, 0.1, 0.22, () => b.box(0.15, h * 0.8, 0.12, trim));
}

/** Place a lancet on an arbitrary vertical wall: (x,y,z) is base centre, rotY turns local +z outward. */
function lancetAt(b, x, y, z, w, h, rotY = 0, trim = C.stoneLight, glass = C.glassDark) {
  b.translate(x, y, z, () => b.rotateY(rotY, () => lancet(b, w, h, trim, glass)));
}

/** Front-facing triangular gable prism: width along x, height along y, depth along z, ridge along z. */
function frontGable(b, widthX, height, depthZ, color, gableColor = color) {
  b.prismGable(depthZ, height, widthX, color, { axis: 'z', gableColor });
}

/** Ribs following the exact onion profile used by ModelBuilder.dome(..., { style: 'onion' }). */
function onionRibs(b, radius, height, count, color) {
  const pts = [
    [radius * 0.9, 0],
    [radius * 1.0, height * 0.16],
    [radius * 0.96, height * 0.36],
    [radius * 0.72, height * 0.58],
    [radius * 0.32, height * 0.8],
    [radius * 0.07, height * 0.94],
    [0.05, height],
  ];
  const profile = [];
  for (let i = 0; i < pts.length - 1; i++) {
    for (const t of [0, 0.5]) {
      profile.push([pts[i][0] * (1 - t) + pts[i + 1][0] * t, pts[i][1] * (1 - t) + pts[i + 1][1] * t]);
    }
  }
  profile.push(pts[pts.length - 1]);
  for (let k = 0; k < count; k++) {
    const a = (k / count) * Math.PI * 2;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i],
        [r1, y1] = profile[i + 1];
      b.beam([(r0 + 0.05) * ca, y0, (r0 + 0.05) * sa], [(r1 + 0.05) * ca, y1, (r1 + 0.05) * sa], 0.28, color);
    }
  }
}

/** One of Munich Frauenkirche's twin towers (shaft + octagonal belfry + onion dome + lantern + cross). */
function frauenkircheTower(b, x, z) {
  b.translate(x, 0, z, () => {
    // Monumental red-brick square shaft up to 59 m with dark brick pilasters and string courses.
    b.box(15.6, 59, 15.6, C.brick);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.translate(sx * 7.25, 0, sz * 7.25, () => b.box(1.5, 59.4, 1.5, C.brickDark));
      }
    }
    for (const y of [18, 38]) {
      b.translate(0, y, 0, () => b.box(16.3, 0.75, 16.3, C.brickDark));
    }
    b.translate(0, 57.8, 0, () => b.box(17.2, 1.8, 17.2, C.brickDark));

    // Tall narrow lancet pairs and upper belfry windows on all four shaft faces.
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        for (const wx of [-2.6, 2.6]) {
          lancetAt(b, wx, 3.5, 7.8, 1.6, 8.0, 0, C.brickDark, C.glassDark);
          lancetAt(b, wx, 22.0, 7.8, 1.6, 8.5, 0, C.brickDark, C.glassDark);
        }
        lancetAt(b, 0, 41.0, 7.8, 3.4, 11.5, 0, C.brickDark, C.glassDark);
      });
    }

    // Octagonal Renaissance upper storey with tall sound openings and small corner turrets.
    b.translate(0, 59.2, 0, () => b.cylinder(8.8, 13, 8, C.brick, { capTop: false }));
    const apothem = 8.8 * Math.cos(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) * Math.PI) / 4;
      b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => {
        b.translate(0, 62, apothem - 0.06, () => {
          b.box(4.1, 9.2, 0.3, C.brickDark);
          b.box(3.3, 8.4, 0.42, C.glassDark);
        });
      });
      const va = (k * Math.PI) / 4;
      b.translate(Math.cos(va) * 9.1, 71.6, Math.sin(va) * 9.1, () =>
        b.cylinder(0.68, 4.3, 6, C.patinaDark, { rTop: 0.08 }),
      );
    }
    b.translate(0, 72, 0, () => b.cylinder(9.7, 1.6, 8, C.patinaDark));

    // Bulbous verdigris copper Renaissance onion dome with ribs.
    b.translate(0, 73.2, 0, () => {
      b.dome(9.2, 15.6, 24, C.patinaDark, { style: 'onion' });
      onionRibs(b, 9.2, 15.6, 8, C.bronzeDark);
    });

    // Lantern cap, finial orb and golden cross (top at ~98.6 m).
    b.translate(0, 88.0, 0, () => {
      b.cylinder(1.95, 3.6, 8, C.patinaDark);
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => b.translate(0, 0.9, 1.78, () => b.box(0.8, 1.9, 0.25, C.dark)));
      }
      b.translate(0, 3.5, 0, () => b.cylinder(2.3, 3.0, 8, C.patinaDark, { rTop: 0.25 }));
      b.translate(0, 6.4, 0, () => {
        b.cylinder(0.45, 0.6, 8, C.gold);
        b.translate(0, 0.5, 0, () => b.cross(3.7, C.gold));
      });
    });
  });
}

/** Ornate neo-Gothic clock tower of Munich's Neues Rathaus (in facade-aligned sub-frame). */
function rathausClockTower(b, cx, cz) {
  b.translate(cx, 0, cz, () => {
    // Square shaft from ground to 48 m with corner buttresses and string courses.
    b.box(14.5, 48, 14.5, C.sandstoneLight);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.translate(sx * 6.9, 0, sz * 6.9, () => b.box(1.5, 52, 1.5, C.stoneLight));
        b.translate(sx * 6.9, 52, sz * 6.9, () => b.cylinder(0.95, 4.5, 6, C.stoneLight, { rTop: 0.1 }));
      }
    }
    for (const y of [9.5, 18.5, 28.5, 38.5, 46.8]) {
      b.translate(0, y, 0, () => b.box(15.3, 0.75, 15.3, C.stoneLight));
    }

    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        // Monumental pointed entrance portal on ground level.
        b.translate(0, 1.2, 7.25, () =>
          b.archWall(8.2, 9.5, 0.65, 4.6, 5.2, 3.4, C.stoneLight, {
            shape: 'pointed',
            trimColor: C.cream,
          }),
        );
        b.translate(0, 1.2, 7.3, () => b.box(4.4, 6.6, 0.24, C.brownDark));
        for (const y of [12, 21.5, 31.5]) {
          lancetAt(b, -2.4, y, 7.26, 2.0, 6.0, 0, C.stoneLight, C.glassDark);
          lancetAt(b, 2.4, y, 7.26, 2.0, 6.0, 0, C.stoneLight, C.glassDark);
        }
        lancetAt(b, 0, 40.2, 7.26, 3.4, 5.4, 0, C.stoneLight, C.glassDark);
      });
    }

    // Clock stage (48–58 m) with four large clock dials and ornate corner pinnacles.
    b.translate(0, 48, 0, () => {
      b.box(15.6, 10, 15.6, C.stoneLight);
      b.translate(0, 0, 0, () => clock4(b, 5.2, 7.85, 3.45, C.gold, C.cream));
      b.translate(0, 9.6, 0, () => b.box(16.5, 1.0, 16.5, C.stoneLight));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 7.5, 10.2, sz * 7.5, () =>
            b.cylinder(1.05, 6.2, 6, C.sandstoneLight, { rTop: 0.08 }),
          );
        }
      }
    });

    // Glockenspiel stage (58–68 m): two tiers of open pointed arcades with figurines on balconies.
    b.translate(0, 58, 0, () => {
      b.box(12.2, 10, 12.2, C.shadow);
      for (const y of [0, 4.8]) {
        b.translate(0, y, 0, () => b.box(13.6, 0.65, 13.6, C.stoneLight));
      }
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => {
          for (const y of [0.65, 5.45]) {
            b.translate(0, y, 5.65, () =>
              b.archWall(13.2, 4.2, 0.95, 2.6, 2.4, 1.35, C.sandstoneLight, {
                shape: 'pointed',
                segments: 8,
              }),
            );
            for (const fx of [-3.8, 0, 3.8]) {
              b.translate(fx, y, 6.15, () => b.figure(2.5, y < 1 ? C.stoneLight : C.sandstoneDark));
            }
          }
        });
      }
    });

    // Upper octagonal lantern and steep spire roof with the Münchner Kindl finial reaching ~80 m.
    b.translate(0, 68, 0, () => {
      b.box(13.4, 1.2, 13.4, C.stoneLight);
      b.translate(0, 1.0, 0, () => b.cylinder(5.4, 3.4, 8, C.sandstoneLight));
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => b.translate(0, 1.6, 4.85, () => b.box(1.6, 2.2, 0.3, C.glassDark)));
      }
      b.translate(0, 4.1, 0, () => b.cylinder(5.9, 19, 8, C.slateDark, { rTop: 0.18 }));
      b.translate(0, 22.8, 0, () => b.cross(3, C.goldDark));
    });
  });
}

export default [
  {
    id: 'frauenkirche-munich',
    cityId: 'munich-centre',
    position: [-96.36, -46.4],
    yaw: 0.092,
    camYaw: 0.842,
    frontYaw: -1.48,
    scaleNote:
      'Late-Gothic red-brick hall church (Dom zu Unserer Lieben Frau) with ~72 m nave (plus polygonal east choir apse, ~107 m overall local x span), ~42–45 m width and steep dark slate roof; twin symmetric west towers at local x≈-35, z≈±11.8 to 59 m square brick shaft, octagonal belfry and Renaissance onion domes with lantern caps and crosses to ~98.6 m (real 98.57 m / 98.45 m). Unlike Dresden Frauenkirche (stone Baroque church with a single huge central stone dome), this is brick Gothic with two separate onion-domed west towers.',
    references: [
      {
        title: 'Frauenkirche, Munich — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Frauenkirche,_Munich',
      },
    ],
    build(b) {
      // Main hall (local +x runs east along nave; west twin-tower front at local x≈-35).
      b.translate(8, 0, 1.5, () => {
        b.box(74, 1.4, 44, C.brickDark);
        b.box(72, 36, 42, C.brick);
        b.translate(0, 14.5, 0, () => b.box(72.4, 0.7, 42.4, C.brickDark));
        b.translate(0, 34.8, 0, () => b.box(73.0, 1.2, 43.0, C.brickDark));

        // Steep dark tiled gable roof (ridge at y = 57 m).
        b.translate(0, 36, 0, () =>
          b.prismGable(74, 21, 43.4, C.slateDark, { axis: 'x', gableColor: C.brickDark }),
        );
        b.translate(0, 56.85, 0, () => b.box(73.6, 0.45, 0.7, C.slate));

        // Roof dormers along both slopes.
        for (let i = 0; i < 9; i++) {
          const dx = -25 + i * 6.6;
          for (const side of [-1, 1]) {
            b.translate(dx, 40.2, side * 13.8, () => {
              b.box(3.0, 4.6, 3.2, C.brickDark);
              b.translate(0, 4.6, 0, () => frontGable(b, 3.4, 2.4, 3.6, C.slateDark, C.slateDark));
              b.translate(0, 1.0, side * 1.55, () => b.box(1.5, 2.6, 0.3, C.glassDark));
            });
          }
        }
      });

      // Buttress piers and tall pointed nave windows on both long brick flanks (north z≈-19.5, south z≈+22.5).
      for (let i = 0; i <= 8; i++) {
        const bx = -24 + i * 8.2;
        for (const side of [-1, 1]) {
          const wz = 1.5 + side * 21.4;
          b.translate(bx, 0, wz, () => {
            b.box(1.7, 33, 2.4, C.brickDark);
            b.translate(0, 33, 0, () => b.cylinder(1.05, 3.6, 4, C.brickDark, { rTop: 0.1 }));
          });
          if (i < 8) {
            const wx = bx + 4.1;
            lancetAt(
              b,
              wx,
              12.5,
              1.5 + side * 21.0,
              3.6,
              15.5,
              side > 0 ? 0 : Math.PI,
              C.brickDark,
              C.glassDark,
            );
            lancetAt(
              b,
              wx,
              2.2,
              1.5 + side * 21.0,
              2.8,
              7.2,
              side > 0 ? 0 : Math.PI,
              C.brickDark,
              C.glassDark,
            );
          }
        }
      }

      // Polygonal east choir apse with tall choir windows and dark conical roof.
      b.translate(45, 0, 1.5, () =>
        b.rotateY(Math.PI / 8, () => {
          b.cylinder(17.5, 30, 8, C.brick);
          b.cylinder(18.2, 1.4, 8, C.brickDark);
          b.translate(0, 30, 0, () => b.cylinder(18.5, 19.5, 8, C.slateDark, { rTop: 0.35 }));
          b.translate(0, 49.2, 0, () => b.cross(2.8, C.gold));
          for (let k = 0; k < 8; k++) {
            const fa = ((k + 0.5) * Math.PI) / 4;
            b.translate(Math.cos(fa) * 16.12, 11.5, Math.sin(fa) * 16.12, () =>
              b.rotateY(Math.atan2(Math.cos(fa), Math.sin(fa)), () =>
                lancet(b, 2.6, 14.5, C.brickDark, C.glassDark),
              ),
            );
            const va = (k * Math.PI) / 4;
            b.translate(Math.cos(va) * 16.2, 0, Math.sin(va) * 16.2, () =>
              b.box(1.4, 30.5, 1.4, C.brickDark),
            );
          }
        }),
      );

      // West front block between the towers with rose window, portal and stepped gable.
      b.translate(-34.6, 0, 0.5, () => b.box(12.4, 36, 24, C.brick));
      b.translate(-40.7, 22.5, 0.5, () =>
        b.rotateY(-Math.PI / 2, () => rose(b, 0, 0, 3.5, C.brickDark, C.glassDark)),
      );
      lancetAt(b, -40.8, 1.2, 0.5, 4.8, 10.5, -Math.PI / 2, C.brickDark, C.brownDark);
      b.translate(-39.4, 36, 0.5, () =>
        b.rotateY(-Math.PI / 2, () => {
          steppedGable(b, 22.5, 10.5, 5.4, C.brick);
          b.translate(0, 10.5, 0, () => b.cross(2.6, C.gold));
        }),
      );

      // Symmetric west twin towers at local z = ±11.8 (matching OSM tower parts).
      frauenkircheTower(b, -34.8, -11.8);
      frauenkircheTower(b, -34.8, 11.8);
    },
  },
  {
    id: 'new-town-hall-munich',
    cityId: 'munich-centre',
    position: [82.26, 44.53],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: -0.31,
    scaleNote:
      'Neues Rathaus neo-Gothic facade ~98 m wide along Marienplatz (sub-frame rotated -0.31 rad inside model so local front +z faces south onto Marienplatz, matching OSM outer facade line); steep slate roofs, pointed dormers, stepped/pointed gables, bay windows, ruler statues and corner spire turrets; ornate clock tower with clock stage, double-decker Glockenspiel arcades and Münchner Kindl finial to 80 m. Placement origin is Wikidata P625 point inside the block, so tower sits at sub-frame x≈-13.5 (matching OSM tower position relative to placement).',
    references: [
      {
        title: 'New Town Hall (Munich) — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/New_Town_Hall_(Munich)',
      },
    ],
    build(b) {
      // Align facade sub-frame with the Marienplatz front (-0.31 rad: local +z faces SSW toward Marienplatz).
      b.rotateY(-0.31, () => {
        const wall = C.sandstoneLight,
          trim = C.stoneLight,
          accent = C.sandstone,
          roof = C.slateDark;

        // Courtyard complex: front Marienplatz wing (98 m wide) plus side and rear wings.
        b.translate(7, 0, 26.5, () => {
          b.box(100, 1.2, 32, trim);
          b.box(98, 27, 30, wall);
          for (const y of [8.6, 16.6, 23.8]) b.translate(0, y, 0, () => b.box(98.6, 0.65, 30.6, trim));
          b.translate(0, 27.2, 0, () => b.box(99.4, 1.4, 31.2, trim));
          b.translate(0, 28.2, 0, () =>
            b.prismGable(99, 15.5, 30.4, roof, { axis: 'x', gableColor: accent }),
          );
          b.translate(0, 43.6, 0, () => b.box(99, 0.5, 0.6, C.slate));
        });
        // Rear and side wings around the inner courtyard (Prunkhof).
        for (const [x, z, w, d] of [
          [7, -33, 94, 22],
          [-35, -5, 16, 34],
          [48, -5, 16, 34],
        ]) {
          b.translate(x, 0, z, () => {
            b.box(w, 24, d, accent);
            b.translate(0, 24, 0, () =>
              w > d ? b.hipRoof(w + 1, 11, d + 1, roof) : b.hipRoofZ(w + 1, 11, d + 1, roof),
            );
            b.translate(0, 23.4, 0, () => b.box(w + 0.6, 0.8, d + 0.6, trim));
          });
        }

        // Richly ornamented Marienplatz facade bays along front plane z = 41.5 (x from -42 to +56).
        const towerX = -13.5;
        for (let i = 0; i < 26; i++) {
          const x = -40.2 + i * 3.78;
          if (Math.abs(x - towerX) < 8.6) continue;
          // Ground-floor pointed arcade windows and portals.
          lancetAt(b, x, 2.0, 41.52, 1.9, 5.4, 0, trim, C.glassDark);
          // Two main upper storeys of paired Gothic lancets.
          lancetAt(b, x, 10.2, 41.52, 2.1, 5.2, 0, trim, C.glassDark);
          lancetAt(b, x, 18.0, 41.52, 2.1, 4.8, 0, trim, C.glassDark);
          // Third-tier attic lancet and pier pilaster between bays.
          lancetAt(b, x, 24.7, 41.52, 1.4, 2.3, 0, trim, C.glassDark);
          b.translate(x + 1.89, 1.2, 41.62, () => b.box(0.65, 26.6, 0.5, trim));
          // Statues of Bavarian rulers on niche pedestals along the middle frieze.
          if (i % 2 === 0) {
            b.translate(x + 1.89, 16.8, 41.8, () => {
              b.box(0.9, 0.5, 0.9, trim);
              b.translate(0, 0.5, 0, () => b.figure(2.4, C.cream));
            });
          }
        }

        // Projecting bay-window stacks (Erker) and steep decorative gables along the front roofline.
        for (const bx of [-33.5, -26.5, -0.5, 7.5, 15.5, 23.5, 31.5]) {
          b.translate(bx, 8.6, 41.6, () => {
            b.box(3.9, 18.4, 1.8, trim);
            b.translate(0, 0, 0, () => b.box(4.4, 0.8, 2.2, accent));
            for (const wy of [1.6, 9.2]) {
              b.translate(0, wy, 0.92, () => b.box(2.6, 5.2, 0.25, C.glassDark));
              b.translate(0, wy + 5.2, 0.9, () => frontGable(b, 3.2, 1.3, 0.6, trim, trim));
            }
            b.translate(0, 18.4, 0, () => frontGable(b, 4.4, 5.5, 2.2, roof, trim));
            b.translate(0, 23.9, 0, () => b.cylinder(0.22, 1.6, 6, C.gold, { rTop: 0.05 }));
          });
        }
        for (const gx of [-37.5, -21, -6.5, 12, 28, 44]) {
          b.translate(gx, 28.3, 40.2, () => {
            frontGable(b, 7.4, 8.6, 3.6, accent, wall);
            b.translate(0, 8.6, 0, () => b.cross(1.6, trim));
            b.translate(0, 2.2, 1.75, () => b.box(2.2, 3.4, 0.25, C.glassDark));
          });
        }
        // Roof dormers between the tall front gables.
        for (let i = 0; i < 18; i++) {
          const dx = -38 + i * 5.2;
          if (Math.abs(dx - towerX) < 8) continue;
          b.translate(dx, 31.5, 37.4, () => {
            b.box(2.5, 3.6, 3.0, accent);
            b.translate(0, 3.6, 0, () => frontGable(b, 2.8, 2.3, 3.2, roof, roof));
            b.translate(0, 0.8, 1.5, () => b.box(1.3, 2.2, 0.24, C.glassDark));
          });
        }
        // Merlons / balustrade along front parapet.
        for (let mx = -41; mx <= 55; mx += 2.4) {
          if (Math.abs(mx - towerX) < 8.2) continue;
          b.translate(mx, 28.6, 41.7, () => b.box(1.2, 1.5, 0.6, trim));
        }

        // Back facade windows (courtyard/rear side) and end-wall lancets for all-around completeness.
        for (let i = 0; i < 16; i++) {
          const x = -36 + i * 5.6;
          lancetAt(b, x, 9.5, -44.02, 2.2, 6.2, Math.PI, trim, C.glassDark);
          lancetAt(b, x, 17.0, -44.02, 2.0, 4.5, Math.PI, trim, C.glassDark);
        }

        // Flanking corner turrets on the Marienplatz ends with pointed spires and finials.
        for (const tx of [-41.5, 55.0]) {
          b.translate(tx, 0, 40.5, () => {
            b.box(6.4, 36.5, 6.4, wall);
            for (const y of [12, 22, 31]) b.translate(0, y, 0, () => b.box(6.9, 0.6, 6.9, trim));
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(rot, () => {
                lancetAt(b, 0, 24, 3.22, 1.8, 5.4, 0, trim, C.glassDark);
                lancetAt(b, 0, 9, 3.22, 1.8, 6.0, 0, trim, C.glassDark);
              });
            }
            b.translate(0, 36.5, 0, () => b.box(7.3, 0.9, 7.3, trim));
            b.translate(0, 37.4, 0, () => b.cylinder(4.5, 13.2, 8, roof, { rTop: 0.1 }));
            b.translate(0, 50.4, 0, () => b.cross(1.9, C.gold));
          });
        }
        // Slender stair turrets flanking the main clock tower.
        for (const tx of [towerX - 9.2, towerX + 9.2]) {
          b.translate(tx, 20, 41.2, () => {
            b.cylinder(2.2, 22, 8, wall);
            b.translate(0, 22, 0, () => b.cylinder(2.6, 1.0, 8, trim));
            b.translate(0, 23, 0, () => b.cylinder(2.5, 8.5, 8, roof, { rTop: 0.08 }));
            b.translate(0, 31.5, 0, () => b.cross(1.3, C.gold));
          });
        }

        // Central clock tower integrated into the facade, projecting slightly onto Marienplatz.
        rathausClockTower(b, towerX, 37.5);
      });
    },
  },
];
