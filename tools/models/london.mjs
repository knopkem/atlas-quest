/** Curated architectural model specifications for london-westminster. Authored in metres, Y-up. */
import { C, clock4, rose, toLocal } from './common.mjs';

const SIDES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Run fn with outward normal along local +z and wall plane at z = dist. */
function wallFace(b, rot, dist, fn) {
  b.rotateY(rot, () => fn(dist));
}

/** Pointed Gothic lancet on wall plane z = e (outward normal +z). Total top = y + h + head. */
function gothicWin(
  b,
  x,
  y,
  e,
  w,
  h,
  { surround = C.stoneLight, glass = C.glass, cap = C.stoneLight, head = 1.2, mullion = true } = {},
) {
  b.translate(x, y, e + 0.02, () => {
    b.box(w + 0.6, h, 0.24, surround);
    b.translate(0, h, 0, () => b.prismGable(0.24, head, w + 0.6, surround, { axis: 'z' }));
  });
  b.translate(x, y + 0.25, e + 0.14, () => {
    b.box(w, h - 0.25, 0.12, glass);
    b.translate(0, h - 0.25, 0, () =>
      b.prismGable(0.12, Math.max(0.4, head - 0.25), w, glass, { axis: 'z' }),
    );
  });
  b.translate(x, y - 0.28, e + 0.08, () => b.box(w + 0.95, 0.3, 0.4, cap));
  if (mullion && w >= 1.7) {
    b.translate(x - 0.1, y + 0.25, e + 0.2, () => b.box(0.2, h * 0.78, 0.1, surround));
  }
}

/** Classical framed window on wall plane z = e (outward normal +z). Cornice top = y + h + 0.85. */
function classicalWin(b, x, y, e, w, h, { frame = C.cream, glass = C.glass, trim = C.stoneLight } = {}) {
  b.translate(x, y, e + 0.02, () => b.box(w + 0.7, h + 0.5, 0.22, frame));
  b.translate(x, y + 0.22, e + 0.13, () => b.box(w, h, 0.12, glass));
  b.translate(x, y - 0.3, e + 0.12, () => b.box(w + 1.05, 0.3, 0.5, trim));
  b.translate(x, y + h + 0.5, e + 0.1, () => b.box(w + 0.95, 0.35, 0.4, trim));
}

/** Pale blue clock glass, gilded rim and twelve applied hour markers on all four tower faces. */
function detailedClock4(b, y, extent, radius) {
  clock4(b, y, extent, radius, C.goldDark, C.paleBlue);
  for (const rot of SIDES) {
    b.rotateY(rot, () => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.translate(Math.sin(a) * radius * 0.79, y + Math.cos(a) * radius * 0.79, extent + 0.58, () =>
          b.rotateZ(-a, () => b.box(0.13, radius * 0.12, 0.12, C.dark)),
        );
      }
      // A second concentric dark track reads through the pale glass at diorama scale.
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2;
        const a1 = ((i + 1) / 24) * Math.PI * 2;
        b.beam(
          [Math.sin(a0) * radius * 0.62, y + Math.cos(a0) * radius * 0.62, extent + 0.59],
          [Math.sin(a1) * radius * 0.62, y + Math.cos(a1) * radius * 0.62, extent + 0.59],
          0.09,
          C.glassDark,
        );
      }
    });
  }
}

/** Gothic pinnacle standing on support surface at y. Tip at y + h. */
function pinnacle(b, x, y, z, r, h, col = C.stoneLight) {
  b.translate(x, y, z, () => {
    b.box(r * 2, h * 0.32, r * 2, col);
    b.translate(0, h * 0.32, 0, () => b.cylinder(r * 0.96, h * 0.68, 6, col, { rTop: 0.05 }));
  });
}

/** Sloped lean-to roof slab along x of length L on the s = +1 or -1 side from (|z|=zIn, y=yIn) to (|z|=zOut, y=yOut). */
function leanToRoof(b, L, zIn, yIn, zOut, yOut, s, col = C.slate) {
  const dz = zOut - zIn;
  const dy = yIn - yOut;
  const len = Math.hypot(dz, dy);
  const alpha = Math.atan2(dy, dz);
  b.translate(0, (yIn + yOut) / 2 - 0.15, (s * (zIn + zOut)) / 2, () =>
    b.rotateX(s * alpha, () => b.box(L, 0.8, len + 0.4, col)),
  );
}

/** Flying buttress station at x on both sides of a clerestory wall half-depth zIn, outer piers at zOut. */
function flyingButtressStation(b, x, zIn, zOut, pierTopY, wallAttachY, col = C.stoneLight) {
  for (const s of [-1, 1]) {
    b.translate(x, 0, s * zOut, () => {
      b.box(1.3, pierTopY, 2.1, col);
      b.translate(0, pierTopY, 0, () => b.box(1.5, 0.9, 2.3, C.stoneLight));
      pinnacle(b, 0, pierTopY + 0.9, 0, 0.75, 4.2, C.stoneLight);
    });
    b.beam([x, pierTopY - 1.2, s * (zOut - 0.3)], [x, wallAttachY, s * (zIn - 0.2)], 0.85, C.stoneLight);
  }
}

/** Custom cantilevered observation wheel with clean non-crossing A-frame legs and level glass pods. */
function buildLondonEye(b) {
  const hubY = 72.5;
  const R = 60;
  const stone = C.stoneLight;
  const rimCol = C.stoneLight;

  // Wide stone pier/plinth down to y=-2 so legs and platform are firmly grounded.
  b.translate(0, -2, 11, () => {
    b.box(74, 2.2, 62, C.sandstoneDark);
    b.translate(0, 2.2, 0, () => b.box(70, 1.3, 58, C.stoneLight));
  });
  const deckY = 1.5; // top of pier plinth

  // Twin outer rims, inner ring, cross ties and spokes in local X-Y plane.
  const segs = 64;
  const ringPt = (i, r, z) => {
    const a = (i / segs) * Math.PI * 2;
    return [Math.cos(a) * r, hubY + Math.sin(a) * r, z];
  };
  for (const zOff of [-1.7, 1.7]) {
    for (let i = 0; i < segs; i++) {
      b.beam(ringPt(i, R, zOff), ringPt(i + 1, R, zOff), 0.9, rimCol);
      b.beam(ringPt(i, R - 3.2, zOff), ringPt(i + 1, R - 3.2, zOff), 0.45, C.slateLight);
    }
  }
  for (let i = 0; i < segs; i += 2) {
    b.beam(ringPt(i, R, -1.7), ringPt(i, R, 1.7), 0.45, rimCol);
    b.beam(ringPt(i, R - 3.2, -1.7), ringPt(i + 1, R, -1.7), 0.3, C.slateLight);
  }

  // Thin cable spokes and 32 upright glass capsules mounted just outside the 120 m rim.
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2 + Math.PI / 64;
    const cx = Math.cos(a) * R;
    const cy = hubY + Math.sin(a) * R;
    const podR = R + 1.7;
    const px = Math.cos(a) * podR;
    const py = hubY + Math.sin(a) * podR;
    for (const zOff of [-1.2, 1.2]) {
      b.beam([0, hubY, zOff * 2.2], [cx, cy, zOff], 0.22, rimCol);
    }
    b.beam([cx, cy, 0], [px, py, 0], 0.42, C.slateLight);
    b.translate(px, py, 0, () => {
      b.translate(0, -1.2, 0, () => b.box(1.9, 2.2, 4.8, C.slateLight));
      b.translate(0, -2.9, 0, () => b.box(4.1, 3.2, 5.2, C.paleBlue));
      b.translate(0, -1.7, 0, () => b.box(4.25, 1.1, 5.35, C.glassLight));
      b.translate(0, 0.25, 0, () => b.box(3.3, 0.35, 4.3, stone));
    });
  }

  // Hub axle along z.
  b.translate(0, hubY, -4.5, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(3.4, 10.5, 20, stone);
    });
  });
  // Support bearing block at hub on land side (+z).
  b.translate(0, hubY - 2.2, 3.2, () => b.box(7.5, 4.4, 4.5, C.slateLight));

  // Clean A-frame legs converging onto the hub bearing without crossing.
  const mainFoot = [
    [-14, deckY, 21],
    [14, deckY, 21],
  ];
  const mainTop = [
    [-2.4, hubY - 0.5, 3.4],
    [2.4, hubY - 0.5, 3.4],
  ];
  for (let k = 0; k < 2; k++) {
    const f = mainFoot[k];
    const t = mainTop[k];
    b.beam(f, t, 3.0, stone);
    // The two main legs form the land-side A; much thinner rear backstays stabilize the cantilevered hub.
    const s = k === 0 ? -1 : 1;
    b.beam([s * 18, deckY, -14], [s * 1.2, hubY - 0.8, -2.5], 0.52, C.slateLight);
    // Concrete anchor blocks on plinth under feet and cable anchors.
    b.translate(f[0], deckY - 0.6, f[2], () => b.box(5.2, 2.4, 6.0, C.sandstone));
    b.translate(s * 18, deckY - 0.6, -14, () => b.box(3.2, 1.8, 3.2, C.sandstone));
  }

  // Cantilevered boarding platform deck beside wheel on plinth.
  b.translate(0, deckY, 15, () => {
    b.box(38, 1.4, 13, C.sandstoneLight);
    b.translate(0, 1.4, 0, () => {
      b.box(41, 0.5, 15, C.cream);
      b.parapet(40.4, 14.4, 1.1, 0.35, C.slateLight);
    });
  });
  // Slim canopy between the legs over boarding deck (fits cleanly inside leg span, below wheel rim).
  for (const cx of [-6.2, 6.2]) {
    for (const cz of [11.5, 17.5]) {
      b.translate(cx, deckY + 1.9, cz, () => b.cylinder(0.38, 5.8, 8, C.stoneLight));
    }
  }
  b.translate(0, deckY + 7.7, 14.5, () => {
    b.box(16, 0.65, 8.5, C.stoneLight);
    b.translate(0, 0.65, 0, () => b.hipRoof(15.4, 1.2, 8, C.slateLight));
  });

  // Curved/stepped modern glass terminal pavilion at ground level behind legs (+z).
  const pavParts = [
    { x: -19, z: 31.5, rot: -0.24, w: 17, h: 8.2 },
    { x: 0, z: 33.5, rot: 0, w: 20, h: 9.6 },
    { x: 19, z: 31.5, rot: 0.24, w: 17, h: 8.2 },
  ];
  for (const p of pavParts) {
    b.translate(p.x, deckY, p.z, () =>
      b.rotateY(p.rot, () => {
        b.box(p.w, 1.2, 11, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.box(p.w - 0.6, p.h, 10.4, C.glassLight);
          for (const mx of [-p.w / 3, 0, p.w / 3]) {
            b.translate(mx - 0.2, 0, 5.0, () => b.box(0.4, p.h, 0.4, C.stoneLight));
          }
          b.translate(0, p.h, 0, () => {
            b.box(p.w + 1.4, 0.8, 12.2, C.stoneLight);
            b.translate(0, 0.8, -0.5, () => b.box(p.w - 2, 0.9, 9.5, C.slateLight));
          });
        });
      }),
    );
  }
}

export default [
  {
    id: 'big-ben-elizabeth-tower',
    cityId: 'london-westminster',
    position: [-25.82, 350.14],
    yaw: -0.1109,
    camYaw: 0.51,
    frontYaw: 0.51,
    scaleNote:
      'Elizabeth Tower to 96 m (verified Wikipedia height), square 12 m base (verified), 6.9 m pale-blue clock dials (verified), traceried belfry and grey ornate spire.',
    references: [
      {
        title:
          'Big Ben / Elizabeth Tower (96 m tall, 12 m square base, 6.9 m clock dials, completed 1859, renamed 2012)',
        url: 'https://en.wikipedia.org/wiki/Big_Ben',
      },
      { title: 'OSM Elizabeth Tower way 123557148 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      const honey = C.ochreLight;
      const trim = C.sandstoneLight;
      // Stepped plinth and base on ground.
      b.box(14.2, 1.6, 14.2, C.sandstoneDark);
      b.translate(0, 1.6, 0, () => b.box(13.2, 1.4, 13.2, C.sandstone));

      // 12 m square Gothic shaft from y=3 to y=55.
      b.translate(0, 3, 0, () => {
        b.box(12, 52, 12, honey);
        // Corner buttress piers and string courses.
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 5.7, 0, sz * 5.7, () => b.box(1.25, 52, 1.25, C.sandstone));
        for (const sy of [12.8, 24.8, 36.8, 49.5]) {
          b.translate(0, sy, 0, () => b.box(12.5, 0.55, 12.5, trim));
        }
        // Vertical Gothic ribs + 4 tiers of lancet panelling on all 4 faces.
        for (const rot of SIDES) {
          wallFace(b, rot, 6, (e) => {
            for (const rx of [-4.2, -1.45, 1.45, 4.2]) {
              b.translate(rx - 0.2, 0, e - 0.05, () => b.box(0.4, 51.4, 0.3, C.cream));
            }
            for (const ty of [3.5, 15.5, 27.5, 39.0]) {
              for (const wx of [-2.85, 0, 2.85]) {
                gothicWin(b, wx, ty, e, 1.45, 6.6, {
                  surround: trim,
                  glass: C.glassDark,
                  head: 1.0,
                  mullion: false,
                });
              }
            }
          });
        }
      });

      // Gallery cornice below clock stage (y=55..56.5) and clock stage (56.5..72.5).
      b.translate(0, 55, 0, () => {
        b.box(13.8, 1.5, 13.8, trim);
        b.translate(0, 1.5, 0, () => {
          b.box(12.8, 16, 12.8, C.sandstone);
          for (const rot of SIDES) {
            wallFace(b, rot, 6.4, (e) => {
              for (const cx of [-5.5, 5.5])
                b.translate(cx - 0.65, 0, e - 0.05, () => b.box(1.3, 16, 0.35, C.cream));
              // Tracery panels flanking clock dial.
              for (const tx of [-5.0, 5.0]) {
                for (const ty of [2.2, 11.2])
                  gothicWin(b, tx, ty, e, 1.1, 2.4, { head: 0.7, mullion: false });
              }
            });
          }
          // Four large 6.9 m pale-blue clock dials (radius 3.45) with gilded rims and applied hour tracks.
          detailedClock4(b, 8, 6.43, 3.45);
          b.translate(0, 16, 0, () => {
            b.box(14.2, 1.4, 14.2, trim);
            for (const sx of [-1, 1])
              for (const sz of [-1, 1]) pinnacle(b, sx * 6.1, 1.4, sz * 6.1, 0.55, 6.0, C.cream);
          });
        });
      });

      // Ornate pointed-arch traceried frieze gallery above clocks (y=72.4..74.6).
      b.translate(0, 72.4, 0, () => {
        b.box(13.2, 1.6, 13.2, honey);
        b.translate(0, 1.6, 0, () => {
          b.box(14.4, 0.7, 14.4, trim);
          b.parapet(13.9, 13.9, 1.4, 0.6, C.cream, { merlons: true });
        });
        for (const rot of SIDES) {
          wallFace(b, rot, 6.6, (e) => {
            for (const fx of [-4.8, -2.4, 0, 2.4, 4.8]) {
              b.translate(fx, 0.15, e + 0.02, () => b.box(1.2, 1.0, 0.2, C.dark));
              b.translate(fx, 1.15, e + 0.02, () => b.prismGable(0.2, 0.38, 1.2, C.dark, { axis: 'z' }));
            }
          });
        }
      });

      // Belfry stage (y=74.1..82.3) with 4 pointed louvre windows on EVERY face.
      b.translate(0, 74.1, 0, () => {
        b.box(11.6, 8.2, 11.6, honey);
        for (const rot of SIDES) {
          wallFace(b, rot, 5.8, (e) => {
            for (const bx of [-3.6, -1.2, 1.2, 3.6]) {
              b.translate(bx, 0.5, e + 0.02, () => {
                b.archWall(2.3, 7.0, 0.5, 1.4, 4.3, 2.2, honey, {
                  shape: 'pointed',
                  segments: 8,
                  trimColor: trim,
                });
                // Dark louvre backing inside arch opening: in front of wall (e), behind arch front.
                b.translate(0, 0.15, 0.08, () => b.box(1.5, 6.4, 0.12, C.glassDark));
              });
            }
          });
        }
        // Cornice and corner pinnacles at belfry top.
        b.translate(0, 8.2, 0, () => {
          b.box(12.6, 0.8, 12.6, trim);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1]) pinnacle(b, sx * 5.3, 0.8, sz * 5.3, 0.75, 4.6, C.cream);
          // Steep pyramidal slate spire from y=83.0 to y=93.8.
          b.translate(0, 0.8, 0, () => {
            b.pyramid(11.8, 10.8, 11.8, C.slateLight);
            // Four small dormer gables embedded in the 4 spire slopes near base.
            for (const rot of SIDES) {
              b.rotateY(rot, () => {
                b.translate(0, 1.0, 4.15, () => {
                  b.box(2.1, 2.9, 2.0, C.slateLight);
                  b.translate(0, 2.9, 0, () => b.prismGable(2.0, 1.2, 2.3, C.slate, { axis: 'z' }));
                  b.translate(0, 0.5, 1.02, () => b.box(1.0, 1.6, 0.2, C.glassDark));
                });
              });
            }
            // Gold finial orb + cross reaching ~96 m.
            b.translate(0, 10.3, 0, () => {
              b.cylinder(0.75, 1.1, 10, C.gold);
              b.translate(0, 1.0, 0, () => b.cross(2.2, C.gold));
            });
          });
        });
      });
    },
  },
  {
    id: 'palace-of-westminster',
    cityId: 'london-westminster',
    position: [-77.5, 477.2],
    // Local +x runs from north (Big Ben end) to south (Victoria Tower); local -z is the Thames riverfront.
    yaw: Math.atan2(-(614.3 - 350.1), -80.2 - -25.8),
    camYaw: 0.85,
    frontYaw: 0.85,
    scaleNote:
      'Gothic Revival riverfront palace (~260 m length along measured axis from Big Ben to Victoria Tower) with three-tier bay rhythm, pinnacled river pavilions, Central Tower and Victoria Tower at measured position (-80.2, 614.3).',
    references: [
      {
        title: 'Palace of Westminster (meeting place of the UK Parliament)',
        url: 'https://en.wikipedia.org/wiki/Palace_of_Westminster',
      },
      {
        title: 'OSM palace axis between Elizabeth Tower (-25.8, 350.1) and Victoria Tower (-80.2, 614.3)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const honey = C.sandstoneLight;
      const warm = C.ochreLight;
      const trim = C.stoneLight;

      // Long uniform riverfront range: local x from -120 to +124 (clear of standalone Big Ben at x≈-135).
      // River facade faces local -z (z = -51.5), inner courtyard facade at z = -30.5.
      b.translate(2, -1, -41, () => {
        b.box(246, 4.5, 25, C.sandstoneDark); // plinth y=-1..3.5, z=-53.5..-28.5
        b.translate(0, 4.5, 0, () => {
          const wallH = 22.5; // walls to local y=27 (world y=26)
          b.box(244, wallH, 21, honey);
          // Horizontal honey/stone string courses between window tiers.
          for (const cy of [0.2, 9.6, 19.3]) {
            b.translate(0, cy, 0, () => b.box(244.5, 0.55, 21.7, warm));
          }
          b.translate(0, wallH - 0.6, 0, () => b.box(245.5, 1.1, 22.6, trim));
          // Steep dark slate pitched roof with stone gables (ridge at y=36.5 above ground).
          b.translate(0, wallH, 0, () => {
            b.prismGable(244, 10, 21.2, C.slate, { axis: 'x', gableColor: honey });
          });
          // 41 bays of buttresses, pointed two-tier windows and parapet pinnacles on BOTH sides.
          const bays = 40;
          const span = 240;
          for (let i = 0; i <= bays; i++) {
            const bx = -span / 2 + (i * span) / bays;
            for (const sideRot of [0, Math.PI]) {
              wallFace(b, sideRot, 10.5, (e) => {
                b.translate(bx - 0.55, 0, e - 0.15, () => b.box(1.1, wallH + 2.6, 1.5, C.sandstone));
                b.translate(bx, wallH + 2.6, e + 0.1, () => pinnacle(b, 0, 0, 0, 0.68, 4.6, trim));
              });
            }
          }
          for (let i = 0; i < bays; i++) {
            const wx = -span / 2 + ((i + 0.5) * span) / bays;
            for (const sideRot of [0, Math.PI]) {
              wallFace(b, sideRot, 10.5, (e) => {
                gothicWin(b, wx, 1.4, e, 2.5, 6.4, { surround: C.cream, head: 1.2 });
                gothicWin(b, wx, 10.8, e, 2.5, 6.4, { surround: C.cream, head: 1.2 });
                gothicWin(b, wx, 18.4, e, 1.45, 2.4, { surround: C.cream, head: 0.7, mullion: false });
              });
            }
          }
          // Ridge cresting finials along roof ridge (embedded at ridge line).
          for (let rx = -118; rx <= 118; rx += 6) {
            b.translate(rx, wallH + 9.6, 0, () => b.box(0.45, 1.5, 0.45, C.slateDark));
          }
        });
      });

      // River terrace parapet along z = -54.5 with piers (connects visually to river front).
      b.translate(2, 0, -54.2, () => {
        b.box(244, 2.2, 1.0, C.sandstone);
        for (let x = -120; x <= 124; x += 12) b.translate(x, 0, 0, () => b.box(1.4, 3.2, 1.4, trim));
      });

      // Intermediate flanking square turrets breaking up the long river roofline.
      for (const tx of [-76, 46, 90]) {
        b.translate(tx, 0, -41, () => {
          b.box(11, 33, 11, honey);
          for (const cy of [13.0, 25.2]) b.translate(0, cy, 0, () => b.box(11.6, 0.6, 11.6, trim));
          for (const rot of SIDES) {
            wallFace(b, rot, 5.5, (e) => {
              gothicWin(b, -2.1, 15.0, e, 1.7, 8.0, { surround: C.cream });
              gothicWin(b, 2.1, 15.0, e, 1.7, 8.0, { surround: C.cream });
              gothicWin(b, -2.1, 4.5, e, 1.6, 6.5, { surround: C.cream, head: 1.2 });
              gothicWin(b, 2.1, 4.5, e, 1.6, 6.5, { surround: C.cream, head: 1.2 });
            });
          }
          b.translate(0, 33, 0, () => {
            b.box(12.4, 1.2, 12.4, trim);
            b.parapet(12, 12, 1.4, 0.7, honey, { merlons: true });
            b.translate(0, 1.2, 0, () => {
              b.box(10.6, 0.45, 10.6, C.slateLight);
              // River pavilions have clusters of slender stone pinnacles rather than large defensive pyramid roofs.
              for (const sx of [-1, 1])
                for (const sz of [-1, 1]) pinnacle(b, sx * 4.4, 0.4, sz * 4.4, 0.72, 8.2, C.cream);
              for (const [px, pz] of [
                [0, -4.4],
                [0, 4.4],
                [-4.4, 0],
                [4.4, 0],
              ])
                pinnacle(b, px, 0.4, pz, 0.48, 5.8, trim);
              b.translate(0, 0.4, 0, () => {
                b.cylinder(1.25, 3.0, 8, honey);
                b.translate(0, 3.0, 0, () => b.cylinder(1.1, 4.0, 8, C.sandstone, { rTop: 0.06 }));
                b.translate(0, 6.8, 0, () => b.cylinder(0.22, 1.4, 8, C.goldDark, { rTop: 0.04 }));
              });
            });
          });
        });
      }

      // North courtyard / inland range (local z -28..-8, x -118..-24) — detailed on inland & courtyard faces.
      const inlandWing = (cx, len, zc, depth) => {
        b.translate(cx, 0, zc, () => {
          b.box(len + 2, 3.5, depth + 2, C.sandstoneDark);
          b.translate(0, 3.5, 0, () => {
            b.box(len, 17.5, depth, honey);
            b.translate(0, 17.5, 0, () =>
              b.prismGable(len, 8, depth, C.slate, { axis: 'x', gableColor: honey }),
            );
            b.translate(0, 17.0, 0, () => b.box(len + 0.8, 0.8, depth + 1.2, trim));
            const n = Math.floor(len / 6.5);
            for (let i = 0; i <= n; i++) {
              const bx = -len / 2 + (i * len) / n;
              for (const s of [-1, 1]) {
                b.translate(bx, 0, s * (depth / 2), () => b.box(1.1, 19, 1.2, C.sandstone));
              }
            }
            for (let i = 0; i < n; i++) {
              const wx = -len / 2 + ((i + 0.5) * len) / n;
              for (const rot of [0, Math.PI]) {
                wallFace(b, rot, depth / 2, (e) => {
                  gothicWin(b, wx, 2.5, e, 2.2, 5.2, { surround: C.cream, head: 1.0 });
                  gothicWin(b, wx, 9.6, e, 2.2, 5.2, { surround: C.cream, head: 1.0 });
                });
              }
            }
            // End gable windows on ±x faces so no wing end is blank.
            for (const rot of [Math.PI / 2, -Math.PI / 2]) {
              wallFace(b, rot, len / 2, (e) => {
                for (const ez of [-5, 0, 5]) {
                  gothicWin(b, ez, 2.5, e, 2.0, 5.0, { surround: C.cream, head: 1.0 });
                  gothicWin(b, ez, 9.6, e, 2.0, 5.0, { surround: C.cream, head: 1.0 });
                }
              });
            }
          });
        });
      };
      inlandWing(-71, 94, -18, 20);
      inlandWing(72, 96, -17, 22);
      // South inner wing linking toward Victoria Tower base — fully detailed on all 4 faces.
      b.translate(108, 0, 6, () => {
        b.box(26, 3.5, 26, C.sandstoneDark);
        b.translate(0, 3.5, 0, () => {
          b.box(24, 17, 24, honey);
          b.translate(0, 17, 0, () => b.prismGable(24, 8, 24, C.slate, { axis: 'x', gableColor: honey }));
          b.translate(0, 16.3, 0, () => b.box(24.8, 0.8, 24.8, trim));
          for (const rot of SIDES) {
            wallFace(b, rot, 12, (e) => {
              for (const wx of [-7, 0, 7]) {
                gothicWin(b, wx, 2.2, e, 2.2, 5.0, { surround: C.cream, head: 1.0 });
                gothicWin(b, wx, 9.4, e, 2.2, 5.0, { surround: C.cream, head: 1.0 });
              }
              for (const bx of [-10.5, -3.5, 3.5, 10.5])
                b.translate(bx - 0.5, 0, e - 0.15, () => b.box(1.0, 17.6, 1.2, C.sandstone));
            });
          }
        });
      });

      // Westminster Hall (iconic medieval hall on inland side, OSM x -76..+6, z -2..+27).
      b.translate(-35, 0, 12.5, () => {
        b.box(84, 4, 31, C.sandstoneDark);
        b.translate(0, 4, 0, () => {
          b.box(81, 22, 28, C.sandstone);
          b.translate(0, 22, 0, () =>
            b.prismGable(81.5, 12, 28.5, C.slate, { axis: 'x', gableColor: honey }),
          );
          for (const cy of [1.2, 20.2]) b.translate(0, cy, 0, () => b.box(81.6, 0.6, 28.6, trim));
          const bays = 11;
          for (let i = 0; i <= bays; i++) {
            const bx = -38 + (i * 76) / bays;
            for (const rot of [0, Math.PI]) {
              wallFace(b, rot, 14, (e) => {
                b.translate(bx - 0.8, 0, e - 0.2, () => b.box(1.6, 24.5, 2.0, honey));
                b.translate(bx, 24.5, e + 0.3, () => pinnacle(b, 0, 0, 0, 0.9, 5.5, trim));
              });
            }
          }
          for (let i = 0; i < bays; i++) {
            const wx = -38 + ((i + 0.5) * 76) / bays;
            for (const rot of [0, Math.PI]) {
              wallFace(b, rot, 14, (e) => {
                gothicWin(b, wx, 6.5, e, 3.4, 10.5, { surround: C.cream, head: 1.8 });
              });
            }
          }
          // Gable end lancets on ±x ends of Westminster Hall.
          for (const rot of [Math.PI / 2, -Math.PI / 2]) {
            wallFace(b, rot, 40.5, (e) => {
              for (const wx of [-7, 0, 7]) gothicWin(b, wx, 8, e, 3.2, 11, { surround: C.cream, head: 1.8 });
            });
          }
        });
      });

      // St Stephen's Porch / entrance tower detail at inland central-south approach.
      b.translate(10, 0, 18, () => {
        b.box(14, 32, 14, honey);
        for (const rot of SIDES) {
          wallFace(b, rot, 7, (e) => {
            gothicWin(b, 0, 6, e, 4.2, 9, { surround: C.cream, head: 2 });
            gothicWin(b, -3, 19, e, 1.8, 7, { surround: C.cream });
            gothicWin(b, 3, 19, e, 1.8, 7, { surround: C.cream });
          });
        }
        b.translate(0, 32, 0, () => {
          b.box(15, 1.2, 15, trim);
          b.parapet(14.5, 14.5, 1.5, 0.7, honey, { merlons: true });
          for (const sx of [-1, 1])
            for (const sz of [-1, 1]) pinnacle(b, sx * 6.5, 1.2, sz * 6.5, 1.0, 6, C.cream);
        });
      });

      // Central Tower (octagonal spire mid-plan at OSM measured position, tip ~79 m).
      b.translate(10.4, 0, -43.5, () => {
        b.box(18, 40, 18, honey);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 8.6, 0, sz * 8.6, () => b.box(1.8, 41.5, 1.8, C.sandstone));
        for (const rot of SIDES) {
          wallFace(b, rot, 9, (e) => {
            for (const wx of [-4, 0, 4])
              gothicWin(b, wx, 31.0, e, 2.2, 6.2, { surround: C.cream, head: 1.2 });
          });
        }
        // Octagonal drum from y=40 to y=50.5.
        b.translate(0, 40, 0, () => {
          b.cylinder(7.8, 10.5, 8, honey);
          for (let k = 0; k < 8; k++) {
            const phi = k * (Math.PI / 4) + Math.PI / 8;
            b.rotateY(Math.PI / 2 - phi, () => {
              gothicWin(b, 0, 1.6, 7.8 * Math.cos(Math.PI / 8), 2.2, 6.5, { surround: C.cream, head: 1.1 });
            });
          }
          b.translate(0, 10.5, 0, () => {
            b.cylinder(8.7, 1.3, 8, trim);
            for (let k = 0; k < 8; k++) {
              const a = k * (Math.PI / 4);
              pinnacle(b, Math.cos(a) * 7.4, 0, Math.sin(a) * 7.4, 0.8, 5.2, C.cream);
            }
            // Tall octagonal spire from y=51.8 with stone ribs to tip ~79 m.
            b.translate(0, 1.3, 0, () => {
              b.cylinder(7.5, 23.5, 8, C.sandstone, { rTop: 0.22 });
              for (let k = 0; k < 8; k++) {
                const a = k * (Math.PI / 4);
                b.beam(
                  [Math.cos(a) * 7.55, 0, Math.sin(a) * 7.55],
                  [Math.cos(a) * 0.22, 23.5, Math.sin(a) * 0.22],
                  0.5,
                  trim,
                );
              }
              b.translate(0, 23.0, 0, () => {
                b.cylinder(0.85, 2.3, 8, trim);
                b.translate(0, 2.1, 0, () => b.cross(2.0, C.gold));
              });
            });
          });
        });
      });

      // Victoria Tower at measured south anchor local (134.8, -24.9) — height to ~98 m flagpole.
      b.translate(134.8, 0, -24.9, () => {
        b.box(27, 4.5, 27, C.sandstoneDark);
        b.translate(0, 3, 0, () => {
          // Plinth storey to y=12 and main 23 m shaft to y=82.
          b.box(25, 9, 25, C.sandstone);
          b.translate(0, 9, 0, () => b.box(23, 70, 23, honey));
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 10.9, 0, sz * 10.9, () => b.box(2.3, 80, 2.3, C.stoneLight));
          for (const cy of [6, 21, 36, 51, 66, 79])
            b.translate(0, cy, 0, () => b.box(23.7, 0.65, 23.7, trim));
          for (const rot of SIDES) {
            wallFace(b, rot, 11.5, (e) => {
              // Tall portal on ground plinth storey (y=3..12 local relative -> use local shaft coords below).
              for (const tx of [-6, -2, 2, 6]) {
                for (const ty of [10, 24, 38, 52]) {
                  gothicWin(b, tx, ty, e, 1.9, 8.5, { surround: C.cream, head: 1.3 });
                }
                gothicWin(b, tx, 63.5, e, 1.9, 12, { surround: C.cream, head: 1.4 });
              }
            });
          }
          // Sovereign's Entrance pointed portal on river face (-z is local rot PI from +z).
          wallFace(b, Math.PI, 12.5, (e) => {
            b.translate(0, 0.5, e + 0.05, () => {
              b.archWall(11, 8.2, 0.6, 6.2, 4.4, 3.2, trim, { shape: 'pointed', trimColor: C.cream });
              b.translate(0, 0.1, 0.12, () => b.box(6.4, 7.2, 0.12, C.glassDark));
            });
          });
          // Flat lead roof behind crenellated parapet (no pyramid on Victoria Tower!).
          b.translate(0, 79, 0, () => {
            b.box(25.6, 1.6, 25.6, trim);
            b.translate(0, 1.6, 0, () => {
              b.box(22.6, 0.8, 22.6, C.slateLight);
              b.parapet(25, 25, 2.2, 1.0, honey, { merlons: true });
              for (const sx of [-1, 1])
                for (const sz of [-1, 1])
                  b.translate(sx * 10.8, 0, sz * 10.8, () => {
                    b.cylinder(1.85, 9.0, 8, honey);
                    b.translate(0, 9.0, 0, () => {
                      b.cylinder(2.2, 0.8, 8, trim);
                      b.translate(0, 0.8, 0, () => b.cylinder(2.0, 4.0, 8, C.slate, { rTop: 0.12 }));
                    });
                  });
              // Flagpole with Union pennant to y≈98 m.
              b.translate(0, 0.8, 0, () => {
                b.cylinder(0.34, 13.0, 8, trim, { rTop: 0.16 });
                b.translate(0.2, 10.8, 0, () => b.box(3.4, 1.7, 0.16, C.tileRed));
                b.translate(0, 12.9, 0, () => b.box(0.45, 0.5, 0.45, C.gold));
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'westminster-abbey',
    cityId: 'london-westminster',
    position: [-220.67, 494.55],
    yaw: 3.05,
    // West front is local +x; camera 3/4 shows west facade (twin towers + rose) and south flank.
    camYaw: 4.49,
    frontYaw: 4.49,
    scaleNote:
      'Pale-stone Gothic abbey (~125 m nave core) with great multi-light west window, asymmetric clock/rose tower medallions and twin western towers (~69 m) at measured OSM tower positions (-292.6, 497.8) and (-290.7, 477.7).',
    references: [
      {
        title: 'Westminster Abbey (coronation church since 1066, Gothic abbey in City of Westminster)',
        url: 'https://en.wikipedia.org/wiki/Westminster_Abbey',
      },
      {
        title: 'OSM Abbey twin west tower parts near (-292.6, 497.8) and (-290.7, 477.7)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const stone = C.stoneLight;
      const pale = C.cream;

      // Cruciform plinths grounded at y=0..2.2.
      b.translate(10, 0, 0, () => b.box(136, 2.2, 39, C.sandstoneDark));
      b.translate(-4.5, 0, 0, () => b.box(25, 2.2, 69, C.sandstoneDark));

      // Shared nave/choir cross-section builder centred at (cx, 0, 0) with length L along x.
      const vessel = (cx, L, bays) => {
        b.translate(cx, 2.2, 0, () => {
          // Lower aisle + core block to y=16.7, upper clerestory block to y=32.2.
          b.box(L, 14.5, 36, stone);
          b.translate(0, 14.5, 0, () => b.box(L, 15.5, 21, stone));
          // Lean-to aisle roofs from clerestory wall (|z|=10.5, local y=21.2) down to aisle eaves (|z|=18.4, y=14.6).
          leanToRoof(b, L, 10.5, 21.2, 18.4, 14.6, 1, C.slate);
          leanToRoof(b, L, 10.5, 21.2, 18.4, 14.6, -1, C.slate);
          // Aisle eaves parapet and clerestory cornice.
          b.translate(0, 14.5, 0, () => {
            for (const s of [-1, 1]) b.translate(0, 0, s * 17.8, () => b.box(L, 1.5, 0.75, pale));
          });
          b.translate(0, 29.5, 0, () => b.box(L + 0.4, 0.7, 21.8, pale));
          // Steep high dark slate roof (ridge at y = 2.2 + 30 + 13 = 45.2).
          b.translate(0, 30, 0, () => b.prismGable(L, 13, 21, C.slate, { axis: 'x', gableColor: stone }));

          // Windows and flying buttresses on both side elevations (+z and -z); interior bay stations only
          // so piers never land inside adjoining west-front or transept blocks.
          for (let i = 1; i < bays; i++) {
            const px = -L / 2 + (i * L) / bays;
            b.translate(px, 0, 0, () => flyingButtressStation(b, 0, 10.5, 18.6, 19.2, 25.8, stone));
          }
          for (let i = 0; i < bays; i++) {
            const wx = -L / 2 + ((i + 0.5) * L) / bays;
            for (const rot of [0, Math.PI]) {
              wallFace(b, rot, 18, (e) => {
                gothicWin(b, wx, 2.0, e, 2.4, 8.2, { surround: pale, head: 1.4 });
              });
              wallFace(b, rot, 10.5, (e) => {
                gothicWin(b, wx, 22.8, e, 2.5, 5.4, { surround: pale, head: 1.1 });
              });
            }
          }
        });
      };
      // Nave (x 5..65) and choir (x -57..-14).
      vessel(35, 60, 11);
      vessel(-35.5, 43, 8);

      // Transepts centred at crossing x=-4.5 (walls to y=32, roof ridge to y=45).
      b.translate(-4.5, 2.2, 0, () => {
        b.box(22, 29.8, 68, stone);
        for (const cy of [6, 20, 29.2]) b.translate(0, cy, 0, () => b.box(22.6, 0.6, 68.6, pale));
        b.translate(0, 29.8, 0, () =>
          b.prismGable(68.5, 13, 22.5, C.slate, { axis: 'z', gableColor: stone }),
        );
        // Side walls of transept arms at x = ±11.
        for (const side of [-1, 1]) {
          const rot = side === 1 ? Math.PI / 2 : -Math.PI / 2;
          wallFace(b, rot, 11, (e) => {
            for (const az of [-25, -17, 17, 25]) {
              gothicWin(b, az, 4.5, e, 2.8, 12, { surround: pale, head: 1.6 });
              b.translate(az + 3.4, 0, e - 0.2, () => b.box(1.1, 30, 1.4, stone));
            }
          });
        }
      });
      // North and south transept gable ends with rose windows, lancets, portal and pinnacles.
      const transeptEnd = () => {
        rose(b, 0.05, 23.5, 4.6, pale, C.glass);
        for (const wx of [-6.2, 0, 6.2]) gothicWin(b, wx, 3.5, 0, 2.8, 11, { surround: pale, head: 1.6 });
        for (const px of [-10.6, -3.6, 3.6, 10.6]) {
          b.translate(px, 0, 0.2, () => {
            b.box(1.4, 33.5, 1.7, stone);
            pinnacle(b, 0, 33.5, 0, 0.85, 6.0, pale);
          });
        }
        b.translate(0, 42.4, -0.3, () => b.cross(2.4, pale));
      };
      b.translate(-4.5, 0, 34, transeptEnd);
      b.translate(-4.5, 0, -34, () => b.rotateY(Math.PI, transeptEnd));

      // Polygonal chevet / east apse at x = -56 (octagonal, flat faces at multiples of 45 deg).
      b.translate(-56, 2.2, 0, () => {
        b.rotateY(Math.PI / 8, () => {
          b.cylinder(11.5, 29.8, 8, stone);
          b.translate(0, 29.1, 0, () => b.cylinder(12.0, 0.7, 8, pale));
          b.translate(0, 29.8, 0, () => b.cylinder(12.0, 11.4, 8, C.slate, { rTop: 0.25 }));
          b.translate(0, 40.8, 0, () => b.cross(2.0, pale));
        });
        b.rotateY(Math.PI / 8, () => b.translate(0, 15.1, 0, () => b.cylinder(11.85, 0.6, 8, pale)));
        for (let m = -1; m <= 1; m++) {
          const phi = Math.PI + m * (Math.PI / 4);
          b.rotateY(Math.PI / 2 - phi, () => {
            for (const wx of [-2.1, 2.1]) {
              gothicWin(b, wx, 3.8, 10.63, 2.1, 9.0, { surround: pale, head: 1.3 });
              gothicWin(b, wx, 17.2, 10.63, 2.1, 9.0, { surround: pale, head: 1.3 });
            }
          });
        }
      });

      // West front facade between towers: large rose window, pointed main portal, gable.
      b.translate(68.75, 2.2, 0, () => {
        b.box(11.5, 33.8, 12.4, stone);
        b.translate(0, 33.8, 0, () =>
          b.prismGable(11.5, 10, 12.4, C.slate, { axis: 'x', gableColor: stone }),
        );
        b.translate(0, 33.2, 0, () => b.box(12, 0.7, 13, pale));
        // West face at local x = +5.75: a huge multi-light pointed window, not a central rose.
        wallFace(b, Math.PI / 2, 5.75, (e) => {
          gothicWin(b, 0, 13.2, e, 8.2, 12.8, {
            surround: pale,
            glass: C.glassDark,
            head: 3.2,
            mullion: false,
          });
          for (const mx of [-3.2, -1.6, 0, 1.6, 3.2])
            b.translate(mx, 13.5, e + 0.25, () => b.box(0.22, 12.6, 0.14, pale));
          for (const ty of [17.7, 22.1]) b.translate(0, ty, e + 0.27, () => b.box(8.1, 0.24, 0.14, pale));
          // Dense sculpture gallery between the west portal and great window.
          for (let i = -6; i <= 6; i++) {
            b.translate(i * 0.67, 10.4, e + 0.2, () => {
              b.box(0.52, 2.1, 0.25, C.sandstoneDark);
              b.translate(0, 0.15, 0.18, () => b.figure(1.55, pale));
            });
          }
          // Pointed main portal using archWall + recessed dark bronze doors.
          b.translate(0, 0.2, e + 0.2, () => {
            b.archWall(6.6, 9.8, 1.1, 4.0, 5.4, 3.7, stone, { shape: 'pointed', trimColor: pale });
            b.translate(0, 0.05, -0.2, () => b.box(4.2, 8.8, 0.3, C.glassDark));
            b.translate(0, 0.05, -0.02, () => b.box(3.6, 6.4, 0.2, C.bronzeDark));
          });
          for (const wx of [-4.9, 4.9])
            gothicWin(b, wx, 2.5, e, 1.1, 7.6, { surround: pale, head: 1.0, mullion: false });
          for (const wx of [-4.9, 4.9])
            gothicWin(b, wx, 15.0, e, 1.15, 8.0, { surround: pale, head: 1.2, mullion: false });
        });
        // Cross on west gable apex (y = 2.2 + 33.8 + 10 = 46).
        b.translate(5.75, 43.3, 0, () => b.cross(2.4, pale));
      });

      // Twin western Gothic towers symmetrically flanking west facade at measured positions (~68.5 m).
      for (const tz of [-10.2, 10.2]) {
        b.translate(71.3, 0, tz, () => {
          b.box(13, 2.5, 13, C.sandstoneDark);
          b.translate(0, 2.5, 0, () => {
            b.box(11.6, 46, 11.6, stone);
            for (const sx of [-1, 1])
              for (const sz of [-1, 1]) b.translate(sx * 5.3, 0, sz * 5.3, () => b.box(1.5, 46.5, 1.5, pale));
            for (const cy of [16.5, 28.5, 40.5, 45.6])
              b.translate(0, cy, 0, () => b.box(12.1, 0.5, 12.1, pale));
            for (const rot of SIDES) {
              wallFace(b, rot, 5.8, (e) => {
                for (const ty of [5.2, 17.2, 29.2]) {
                  gothicWin(b, -2.2, ty, e, 1.6, 7.4, { surround: pale, head: 1.1, mullion: false });
                  gothicWin(b, 2.2, ty, e, 1.6, 7.4, { surround: pale, head: 1.1, mullion: false });
                }
              });
            }
            // The west towers are not identical: one carries a dark clock, the other a pale circular rose medallion.
            for (const rot of SIDES) {
              wallFace(b, rot, 5.8, (e) => {
                if (tz < 0) {
                  rose(b, e + 0.05, 41.0, 1.8, C.goldDark, C.glassDark);
                  b.beam([0, 41.0, e + 0.64], [0, 42.1, e + 0.64], 0.12, C.gold);
                  b.beam([0, 41.0, e + 0.66], [0.75, 40.65, e + 0.66], 0.14, C.gold);
                } else {
                  rose(b, e + 0.05, 41.0, 1.8, pale, C.cream);
                }
              });
            }
            // Belfry stage 49..61.5 with tall pointed belfry lancets on all 4 sides.
            b.translate(0, 46, 0, () => {
              b.box(12.8, 1.0, 12.8, pale);
              b.translate(0, 1.0, 0, () => {
                b.box(12.2, 11.5, 12.2, stone);
                for (const rot of SIDES) {
                  wallFace(b, rot, 6.1, (e) => {
                    for (const bx of [-2.6, 2.6]) {
                      gothicWin(b, bx, 1.9, e, 2.2, 7.2, {
                        surround: C.cream,
                        glass: C.glassDark,
                        head: 1.1,
                      });
                      for (const ly of [3.2, 5.0, 6.8]) {
                        b.translate(bx, ly, e + 0.2, () => b.box(2.0, 0.22, 0.12, C.slateDark));
                      }
                    }
                  });
                }
                // Cornice, crenellated parapet and 4 corner pinnacles to y≈68.5 m.
                b.translate(0, 11.5, 0, () => {
                  b.box(13.6, 1.3, 13.6, pale);
                  b.translate(0, 1.3, 0, () => {
                    b.box(11.8, 0.6, 11.8, C.slateLight);
                    b.parapet(13.4, 13.4, 1.8, 0.85, stone, { merlons: true });
                    for (const sx of [-1, 1])
                      for (const sz of [-1, 1]) pinnacle(b, sx * 5.6, 0, sz * 5.6, 0.66, 5.7, stone);
                  });
                });
              });
            });
          });
        });
      }

      // Modest low central crossing lantern/turret on roof (Westminster Abbey has no tall central spire).
      b.translate(-4.5, 0, 0, () => {
        b.rotateY(Math.PI / 8, () => {
          b.cylinder(5.0, 2.2, 8, pale); // embedded into crossing roofs at y=43.5..45.7
          b.translate(0, 1.5, 0, () => b.cylinder(4.2, 5.6, 8, stone));
        });
        for (let k = 0; k < 8; k++) {
          const phi = k * (Math.PI / 4) + Math.PI / 8;
          b.rotateY(Math.PI / 2 - phi, () => {
            b.translate(0, 47.0, 4.2 * Math.cos(Math.PI / 8) - 0.02, () =>
              b.box(1.4, 2.8, 0.24, C.glassDark),
            );
          });
        }
        b.rotateY(Math.PI / 8, () => {
          b.translate(0, 50.1, 0, () => {
            b.cylinder(4.8, 0.9, 8, pale);
            b.translate(0, 0.9, 0, () => b.cylinder(4.6, 4.0, 8, C.slate, { rTop: 0.25 }));
            b.translate(0, 4.7, 0, () => b.cross(1.6, C.gold));
          });
        });
      });
    },
  },
  {
    id: 'london-eye',
    cityId: 'london-westminster',
    position: [313.1, 56.5],
    yaw: 1.4435,
    // Slightly angled 3/4 view from boarding/legs (+z local) side so wheel reads 3D.
    camYaw: 1.88,
    frontYaw: 1.88,
    scaleNote:
      'Cantilevered observation wheel ~135 m structure height with exact 120 m rim diameter (verified Wikipedia figures), external upright capsules, cable spokes, A-frame legs and rear backstays.',
    references: [
      {
        title:
          'London Eye (135 m tall structure, 120 m wheel diameter, cantilevered observation wheel on South Bank)',
        url: 'https://en.wikipedia.org/wiki/London_Eye',
      },
      {
        title: 'OSM London Eye footprint centre (313.1, 56.5) and wheel diameter ~135 m bbox',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      buildLondonEye(b);
    },
  },
  {
    id: 'nelsons-column',
    cityId: 'london-westminster',
    position: [-258.1, -434.4],
    yaw: 0.3,
    camYaw: 0.85,
    frontYaw: 0.85,
    scaleNote:
      'Monument to 51.59 m (verified 2006 survey in Wikipedia), 5.2 m pale-stone Nelson statue, bronze Corinthian capital, fluted Dartmoor granite column, relief-panel pedestal and four lower bronze lions.',
    references: [
      {
        title: "Nelson's Column (169 ft 3 in = 51.59 m total height, 5.2 m statue, built 1840–1843)",
        url: 'https://en.wikipedia.org/wiki/Nelson%27s_Column',
      },
      { title: 'OSM Nelson’s Column way 150920358 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Stepped square stone base.
      b.box(20, 1.2, 20, C.sandstoneDark);
      b.translate(0, 1.2, 0, () => b.box(17, 1.2, 17, C.sandstone));
      b.translate(0, 2.4, 0, () => b.box(14.5, 1.2, 14.5, C.sandstoneLight));

      // Pedestal body with bronze relief panels on all 4 faces and corner pilasters.
      b.translate(0, 3.6, 0, () => {
        b.box(10.8, 9.0, 10.8, C.stoneLight);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) b.translate(sx * 5.1, 0, sz * 5.1, () => b.box(1.2, 9.0, 1.2, C.cream));
        for (const rot of SIDES) {
          b.rotateY(rot, () => {
            // Dark bronze relief panel attached to plinth face (z=5.4).
            b.translate(0, 1.3, 5.42, () => {
              b.box(6.6, 6.4, 0.32, C.bronzeDark);
              // Lighter bronze sculpted figure bars and relief bands proud of panel face.
              for (let i = 0; i < 6; i++) {
                const fx = -2.3 + i * 0.92;
                const fh = 2.2 + (i % 3) * 0.45;
                b.translate(fx - 0.22, 0.8 + (i % 2) * 0.3, 0.3, () => b.box(0.44, fh, 0.18, C.tanDark));
                b.translate(fx - 0.18, 3.5 + (i % 2) * 0.25, 0.3, () => b.box(0.36, 0.36, 0.16, C.goldDark));
              }
              b.translate(0, 5.3, 0.3, () => b.box(5.6, 0.35, 0.16, C.tanDark));
            });
          });
        }
        // Moulded cornice terrace (top at local y = 10.6 -> world y = 14.2).
        b.translate(0, 9.0, 0, () => {
          b.box(12.4, 0.7, 12.4, C.stoneLight);
          b.translate(0, 0.7, 0, () => b.box(13.6, 0.7, 13.6, C.sandstone));
        });

        // Four large recumbent bronze lions stand on the broad lower plinth, not on the upper cornice.
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * 5.9, 0.1, sz * 5.9, () =>
              b.scale(1.22, 1.22, 1.22, () =>
                b.rotateY(Math.atan2(sx, sz), () => {
                  // Low bronze plinth pad on terrace ledge.
                  b.box(2.2, 0.3, 4.3, C.bronzeDark);
                  b.translate(0, 0.3, 0, () => {
                    // Recumbent body and haunches.
                    b.box(1.7, 1.35, 3.3, C.bronzeDark);
                    b.translate(0, 0.05, -1.0, () => b.box(1.88, 1.45, 1.25, C.bronzeDark));
                    // Mane, raised head and snout.
                    b.translate(0, 0.25, 1.05, () => b.box(1.62, 1.5, 1.3, C.bronzeDark));
                    b.translate(0, 0.65, 1.88, () => {
                      b.box(1.06, 0.95, 1.0, C.bronzeDark);
                      b.translate(0, -0.2, 0.62, () => b.box(0.72, 0.5, 0.42, C.bronzeDark));
                    });
                    // Front paws extended forward and tail along haunch.
                    for (const px of [-0.52, 0.52])
                      b.translate(px, 0, 1.85, () => b.box(0.5, 0.44, 1.55, C.bronzeDark));
                    b.translate(-0.92, 0.55, -1.15, () => b.box(0.26, 0.26, 2.0, C.bronzeDark));
                  });
                }),
              ),
            );
          }
        }
      });

      // Corinthian granite column from y=14.2 to capital abacus top at y=45.5.
      b.translate(0, 14.2, 0, () => {
        b.box(7.4, 1.0, 7.4, C.sandstoneLight);
        b.translate(0, 1.0, 0, () => b.cylinder(3.45, 0.9, 24, C.stoneLight));
        b.translate(0, 1.9, 0, () => {
          // Tapered granite shaft (y=16.1..42.5 absolute) with continuous vertical flute shadows.
          b.cylinder(2.48, 26.4, 32, C.stoneLight, { rTop: 2.12 });
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            b.beam(
              [Math.cos(a) * 2.49, 0.2, Math.sin(a) * 2.49],
              [Math.cos(a) * 2.13, 26.15, Math.sin(a) * 2.13],
              0.14,
              C.greyMid,
            );
          }
          b.translate(0, 26.4, 0, () => {
            // Dark bronze Corinthian capital: necking, acanthus bell, volutes and broad abacus.
            b.cylinder(2.32, 0.5, 24, C.bronzeDark);
            b.translate(0, 0.5, 0, () => {
              b.cylinder(2.2, 1.8, 16, C.bronzeDark, { rTop: 3.05 });
              for (let k = 0; k < 8; k++) {
                const a = (k / 8) * Math.PI * 2;
                b.translate(Math.cos(a) * 2.45, 0.3, Math.sin(a) * 2.45, () =>
                  b.box(0.85, 1.1, 0.85, C.patinaDark),
                );
              }
              for (const sx of [-1, 1])
                for (const sz of [-1, 1])
                  b.translate(sx * 2.35, 1.55, sz * 2.35, () => b.box(1.05, 0.7, 1.05, C.bronzeDark));
              b.translate(0, 2.3, 0, () => {
                b.box(6.8, 0.7, 6.8, C.slateDark); // abacus top at 14.2+1.9+26.4+0.5+2.3+0.7 = 46.0
                b.translate(0, 0.7, 0, () => b.box(4.4, 0.5, 4.4, C.stoneLight)); // statue plinth top = 46.5
              });
            });
          });
        });
      });

      // Admiral Nelson's pale stone statue (5.2 m, bicorne and long coat) stands above the dark bronze capital.
      b.translate(0, 46.5, 0, () => {
        const statue = C.stoneLight;
        b.box(1.1, 1.6, 0.85, statue); // legs
        b.translate(0, 1.35, 0, () => b.box(1.8, 2.2, 1.18, statue)); // long coat torso
        b.translate(0, 3.2, 0, () => {
          b.box(2.2, 0.72, 1.18, statue); // shoulders
          b.translate(0.85, -0.85, 0.15, () => b.box(0.45, 1.0, 0.5, statue)); // sword arm
          b.translate(0, 0.72, 0, () => b.cylinder(0.42, 0.85, 8, statue)); // head
          b.translate(0, 1.5, 0, () => b.box(1.45, 0.38, 0.72, statue)); // bicorne hat -> total top 51.58 m
        });
      });
    },
  },
  {
    id: 'national-gallery-london',
    cityId: 'london-westminster',
    position: [-312, -580],
    yaw: -1.57,
    // Main south-facing portico facade is local +x (toward Trafalgar Square); frontYaw≈0 views from south.
    camYaw: 0.36,
    frontYaw: 0.36,
    scaleNote:
      'Neoclassical Trafalgar Square gallery (~116×66 m main facade) with raised columned central portico/pediment, flat-roofed flanking portico pavilions with statuary and one ribbed central dome (~43 m).',
    references: [
      {
        title: 'National Gallery (founded 1824, Trafalgar Square)',
        url: 'https://en.wikipedia.org/wiki/National_Gallery',
      },
      {
        title: 'OSM National Gallery way 4372002 footprint near (-312, -580)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const wallCol = C.sandstoneLight;
      // Plinth: width along x (depth) 44, length along z (facade) 114. Front wall at x=+21.
      b.box(44, 4.2, 114, C.sandstoneDark);

      b.translate(0, 4.2, 0, () => {
        // Ground rusticated storey 4.2..10.2 and upper storey 10.2..21.0.
        b.box(42, 6.0, 112, C.sandstone);
        b.translate(0, 6.0, 0, () => b.box(42, 10.8, 112, wallCol));
        b.translate(0, 16.8, 0, () => b.box(44.6, 1.6, 114.6, C.stoneLight)); // main cornice at y=21.0..22.6
        b.translate(0, 5.85, 0, () => b.box(42.5, 0.35, 112.5, C.stoneLight)); // ground string course

        // Low main hip roof behind parapet (ridge along z at y=22.6+3.5 = 26.1, below pediment apex 29.1).
        b.translate(0, 18.4, 0, () => {
          b.parapet(43.4, 113.4, 1.5, 0.7, C.stoneLight);
          b.hipRoofZ(42.5, 4.5, 112, C.greyMid);
        });

        // Windows and pilasters on ALL 4 facades (two tiers, framed windows, never on roofs).
        // Front (+x, local rot +PI/2, wall at x=21 -> inside wallFace dist = 21): central portico and pavilions
        // cover z in [-16.5,16.5] and z around ±40; put windows in linking bays z = ±21.5, ±26.5 and on pavilions below.
        for (const rot of [Math.PI / 2, -Math.PI / 2]) {
          wallFace(b, rot, 21, (e) => {
            const isFront = rot > 0;
            const zs = isFront
              ? [-26, -21, 21, 26]
              : [-49, -43, -37, -31, -25, -19, -13, -7, 7, 13, 19, 25, 31, 37, 43, 49];
            for (const z of zs) {
              classicalWin(b, z, 1.6, e, 2.3, 3.0);
              classicalWin(b, z, 7.8, e, 2.5, 6.4); // top 7.8+6.4+0.85 = 15.05 (relative) < wallTop 16.8
            }
            // Pilasters between windows on back and linking bays.
            if (!isFront) {
              for (const p of [
                -52, -46, -40, -34, -28, -22, -16, -10, -4, 4, 10, 16, 22, 28, 34, 40, 46, 52,
              ]) {
                b.translate(p - 0.45, 6.0, e - 0.08, () => b.box(0.9, 10.8, 0.42, C.cream));
              }
            }
          });
        }
        // End facades at z = ±56 (wallFace rot 0 and PI with dist = 56 -> local span along x is 42).
        for (const rot of [0, Math.PI]) {
          wallFace(b, rot, 56, (e) => {
            for (const x of [-16.5, -11, -5.5, 0, 5.5, 11, 16.5]) {
              classicalWin(b, x, 1.6, e, 2.3, 3.0);
              classicalWin(b, x, 7.8, e, 2.5, 6.4);
            }
            for (const p of [-19.25, -13.75, -8.25, -2.75, 2.75, 8.25, 13.75, 19.25]) {
              b.translate(p - 0.45, 6.0, e - 0.08, () => b.box(0.9, 10.8, 0.42, C.cream));
            }
          });
        }

        // Rustication bands on ground storey corners.
        for (const cy of [1.8, 3.8]) b.translate(0, cy, 0, () => b.box(42.3, 0.22, 112.3, C.sandstoneDark));
      });

      // Front steps on ground in front of central portico (all bases at y=0, never floating).
      const stepStack = (cxStart, widthZ, heightTop) => {
        for (let s = 0; s < 4; s++) {
          const h = ((s + 1) / 4) * heightTop;
          b.translate(cxStart + (3 - s) * 1.35, 0, 0, () =>
            b.box(1.5, h, widthZ - s * 0.3, C.sandstoneLight),
          );
        }
      };

      // Central octastyle portico on local +x front facade.
      // Platform top at y=4.2 spanning x=20..33; columns at x=29.4, y=4.2..19.0.
      b.translate(26.5, 0, 0, () => b.box(13, 4.2, 33.5, C.stoneLight));
      stepStack(33.0, 34.5, 4.2);
      for (const cz of [-15.75, -11.25, -6.75, -2.25, 2.25, 6.75, 11.25, 15.75]) {
        b.translate(29.4, 4.2, cz, () =>
          b.column(0.85, 14.8, C.cream, { segments: 12, baseColor: C.stoneLight }),
        );
        // Pilaster behind each column on main wall face x=21.
        b.translate(21.0, 4.2, cz - 0.75, () => b.box(0.6, 14.8, 1.5, C.cream));
      }
      // Entablature + cornice on columns (y=19.0..22.1).
      b.translate(26.3, 19.0, 0, () => {
        b.box(11.6, 2.4, 33.5, wallCol);
        b.translate(0, 2.4, 0, () => b.box(12.8, 0.7, 35.4, C.stoneLight));
      });
      // Triangular pediment proud in front of facade (width along z = 33, projection along x = 11, apex y=29.1).
      b.translate(26.4, 22.1, 0, () => {
        b.rotateY(Math.PI / 2, () => b.pediment(33, 7.0, 11, wallCol, { trimColor: C.stoneLight }));
      });
      // Pediment tympanum relief accent (small stone roundel on pediment face, attached to gable).
      b.translate(31.92, 24.6, 0, () =>
        b.rotateY(Math.PI / 2, () => b.rotateX(Math.PI / 2, () => b.cylinder(1.1, 0.25, 16, C.sandstone))),
      );

      // Two flanking portico pavilions at left/right ends of front facade (centres z = ±40), connected to body.
      for (const zc of [-40, 40]) {
        b.translate(0, 0, zc, () => {
          // Stylobate on ground from x=18.5 to 29.6 and grounded front steps.
          b.translate(24.05, 0, 0, () => b.box(11.1, 4.2, 23, C.stoneLight));
          for (let s = 0; s < 4; s++) {
            const h = ((s + 1) / 4) * 4.2;
            b.translate(30.0 + (3 - s) * 1.3, 0, 0, () => b.box(1.5, h, 23 - s * 0.3, C.sandstoneLight));
          }
          // Projecting pavilion body behind columns from y=0 to 21 (front wall at x=26.6).
          b.translate(22.3, 0, 0, () => {
            b.box(8.6, 21.0, 22, wallCol);
            // Framed windows between columns on pavilion front and on outer side returns.
            wallFace(b, Math.PI / 2, 4.3, (e) => {
              for (const wz of [-5, 0, 5]) {
                classicalWin(b, wz, 1.8, e, 2.1, 2.5);
                classicalWin(b, wz, 8.2, e, 2.3, 6.4);
              }
            });
            wallFace(b, zc > 0 ? 0 : Math.PI, 11, (e) => {
              for (const wx of [-2.1, 2.1]) {
                classicalWin(b, wx, 1.8, e, 1.8, 2.5);
                classicalWin(b, wx, 8.2, e, 1.9, 6.2);
              }
            });
          });
          // 4 small portico columns from stylobate (y=4.2) to entablature (y=18.8), standing clear of wall x=26.6.
          for (const czOff of [-7.5, -2.5, 2.5, 7.5]) {
            b.translate(27.8, 4.2, czOff, () => b.column(0.85, 14.6, C.cream, { baseColor: C.stoneLight }));
          }
          // Flat entablature and attic on the flanking porticos; the reference has no side pediments or domes.
          b.translate(23.4, 18.8, 0, () => b.box(11.2, 2.2, 23.5, wallCol));
          b.translate(23.5, 21.0, 0, () => b.box(12.4, 1.4, 24.5, C.stoneLight));
          b.translate(22.0, 22.4, 0, () => {
            b.box(10.0, 1.0, 21.0, wallCol);
            b.parapet(11.0, 23.0, 1.0, 0.5, C.stoneLight);
            for (const sz of [-8, 0, 8]) {
              b.translate(3.0, 1.0, sz, () => {
                b.box(1.8, 1.0, 1.8, C.stoneLight);
                b.translate(0, 1.0, 0, () => b.figure(2.3, C.stoneLight));
              });
            }
          });
        });
      }
      // Central dome on columned drum directly behind central portico (centre x=+6, total height ≈ 42.9 m).
      b.translate(6, 20.8, 0, () => b.box(24, 2.7, 26, wallCol)); // solid attic base to y=23.5
      b.translate(6, 23.5, 0, () => {
        b.cylinder(10.0, 1.0, 24, C.stoneLight);
        b.translate(0, 1.0, 0, () => {
          b.cylinder(7.8, 6.6, 24, wallCol);
          // 16 peristyle columns on drum + drum windows between them.
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            b.translate(Math.cos(a) * 8.9, 0, Math.sin(a) * 8.9, () =>
              b.column(0.46, 6.6, C.cream, { baseColor: C.stoneLight }),
            );
            const wa = a + Math.PI / 16;
            b.rotateY(Math.PI / 2 - wa, () => {
              b.translate(0, 1.4, 7.78, () => b.box(1.3, 3.6, 0.24, C.glass));
            });
          }
          b.translate(0, 6.6, 0, () => {
            b.cylinder(10.2, 1.2, 24, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              // Single grey ribbed dome to apex at y=32.3+6.0 = 38.3 absolute.
              b.dome(9.5, 6.0, 32, C.greyMid);
              for (let k = 0; k < 24; k++) {
                const a = (k / 24) * Math.PI * 2;
                for (let j = 0; j < 7; j++) {
                  const t0 = 0.04 + (j / 7) * 1.3;
                  const t1 = 0.04 + ((j + 1) / 7) * 1.3;
                  b.beam(
                    [
                      Math.cos(a) * 9.55 * Math.cos(t0),
                      6.0 * Math.sin(t0),
                      Math.sin(a) * 9.55 * Math.cos(t0),
                    ],
                    [
                      Math.cos(a) * 9.55 * Math.cos(t1),
                      6.0 * Math.sin(t1),
                      Math.sin(a) * 9.55 * Math.cos(t1),
                    ],
                    0.18,
                    C.slateDark,
                  );
                }
              }
              b.translate(0, 5.6, 0, () => {
                b.cylinder(2.3, 0.6, 12, C.stoneLight);
                b.translate(0, 0.6, 0, () => {
                  b.cylinder(1.7, 2.1, 12, C.cream);
                  for (let k = 0; k < 8; k++) {
                    const a = (k / 8) * Math.PI * 2;
                    b.rotateY(a, () => b.translate(0, 0.35, 1.68, () => b.box(0.55, 1.35, 0.2, C.glassDark)));
                  }
                  b.translate(0, 2.1, 0, () => {
                    b.cylinder(2.2, 1.3, 12, C.slateLight, { rTop: 0.35 });
                    b.translate(0, 1.2, 0, () => b.pyramid(1.0, 0.8, 1.0, C.stoneLight));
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
