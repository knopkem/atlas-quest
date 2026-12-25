/** Curated architectural model specifications for paris-ile-louvre. Authored in metres, Y-up. */
import { C, clock4, discOnZ, hipRoofSurfaceY, toLocal } from './common.mjs';

/** Framed rectangular window with sill and lintel, base at local y, outward normal local +z before rotY. */
function winFramed(b, x, y, z, w, h, rotY = 0, frame = C.stoneLight, glass = C.glass) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, -0.22, 0.05, () => b.box(w + 0.55, h + 0.55, 0.2, frame));
      b.translate(0, 0, 0.17, () => b.box(w, h, 0.14, glass));
      b.translate(0, -0.32, 0.12, () => b.box(w + 0.85, 0.26, 0.42, frame));
      b.translate(0, h + 0.2, 0.12, () => b.box(w + 0.85, 0.3, 0.4, frame));
    }),
  );
}

/** Pointed Gothic lancet window with stone surround, pointed head, mullions and sill. */
function lancetWindow(
  b,
  x,
  y,
  z,
  w,
  h,
  rotY = 0,
  glass = C.glass,
  frame = C.stoneLight,
  mullions = 1,
  mullionColor = C.slateDark,
) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, -0.2, 0.04, () => b.box(w + 0.6, h + 0.2, 0.2, frame));
      b.translate(0, h, 0.04, () => b.prismGable(0.22, w * 0.62, w + 0.6, frame, { axis: 'z' }));
      b.translate(0, 0.05, 0.16, () => b.box(w, h - 0.05, 0.12, glass));
      b.translate(0, h, 0.16, () => b.prismGable(0.14, w * 0.62 - 0.12, w, glass, { axis: 'z' }));
      for (let m = 1; m <= mullions; m++) {
        const mx = -w / 2 + (w * m) / (mullions + 1);
        b.translate(mx, 0.1, 0.23, () => b.box(0.14, h + w * 0.32, 0.08, mullionColor));
      }
      b.translate(0, -0.32, 0.12, () => b.box(w + 0.9, 0.28, 0.42, frame));
    }),
  );
}

/** Deep Gothic portal with stepped pointed archivolts and a recessed door leaf (no open hole through the wall). */
function gothicPortal(b, x, y, z, w, springY, archRise, rotY = 0, frame = C.stoneLight, door = C.brownDark) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, 0, -0.42, () => b.box(w + 2.4, springY + archRise + 1.0, 0.7, C.sandstoneDark));
      b.translate(0, 0, 0.35, () =>
        b.archWall(w + 2.4, springY + archRise + 0.8, 1.1, w + 1.0, springY + 0.5, archRise, frame, {
          shape: 'pointed',
          segments: 12,
          trimColor: C.sandstoneLight,
        }),
      );
      b.translate(0, 0, 0.65, () =>
        b.archWall(w + 1.0, springY + archRise + 0.4, 0.9, w, springY, archRise - 0.3, C.stoneLight, {
          shape: 'pointed',
          segments: 12,
        }),
      );
      // Dark door leaf sits 0.23 m in front of backing plate and recessed inside archivolts.
      b.translate(0, 0, 0.05, () => b.box(w, springY + archRise, 0.22, door));
    }),
  );
}

/** Framed rose window with thick ring, glass and N radial spokes, centred at (x, y) on wall plane z facing +z. */
function roseDisc(b, x, y, z, rotY, radius, frame = C.stoneLight, glass = C.copperBlue, spokes = 12) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      discOnZ(b, 0, 0, radius, { frame, face: glass, depth: 0.52, spokes });
    }),
  );
}

/** Embedded Gothic dormer on a hip roof: caller supplies roof-base-relative surface height sy at dormer centre. */
function roofDormer(b, x, roofBaseY, sy, z, rotY, wallCol = C.sandstoneLight, roofCol = C.slate) {
  b.translate(x, roofBaseY + sy - 1.7, z, () =>
    b.rotateY(rotY, () => {
      b.box(2.6, 4.2, 2.8, wallCol);
      b.translate(0, 4.15, 0, () =>
        b.prismGable(3.1, 1.7, 3.1, roofCol, { axis: 'z', gableColor: C.stoneLight }),
      );
      winFramed(b, 0, 0.7, 1.4, 1.5, 2.2, 0, C.stoneLight, C.glassDark);
    }),
  );
}

/** Surface height above a ModelBuilder mansard roof, used to seat dormers on its two slopes. */
function mansardSurfaceY(w, h, d, x, z) {
  const lowerH = h * 0.68;
  const insetX = Math.min(w * 0.12, 4.5);
  const insetZ = Math.min(d * 0.2, 4.5);
  const x1 = w / 2 - insetX;
  const z1 = d / 2 - insetZ;
  const ax = Math.abs(x),
    az = Math.abs(z);
  if (ax <= x1 && az <= z1) return lowerH + hipRoofSurfaceY(x1 * 2, h - lowerH, z1 * 2, x, z);
  const skirt = Math.max((ax - x1) / insetX, (az - z1) / insetZ);
  return lowerH * (1 - Math.min(1, Math.max(0, skirt)));
}

/** Louvre glazing with the dense triangular/diamond metal lattice visible in the photograph. */
function louvreGlassPyramid(b, halfBase, height) {
  b.pyramid(halfBase * 2, height, halfBase * 2, C.skyBlue);
  const n = halfBase > 10 ? 12 : 6;
  for (let side = 0; side < 4; side++) {
    b.rotateY((side * Math.PI) / 2, () => {
      const point = (i, j) => {
        const remaining = n - j;
        const t = j / n;
        const r = halfBase * (1 - t);
        const u = remaining === 0 ? 0 : -1 + (2 * i) / remaining;
        return [u * r, height * t, r];
      };
      for (let j = 0; j < n; j++) {
        const row = n - j;
        for (let i = 0; i <= row; i++) {
          if (i < row) b.beam(point(i, j), point(i + 1, j), 0.11, C.slateDark);
          if (i < row) b.beam(point(i, j), point(i, j + 1), 0.11, C.slateDark);
          if (i > 0) b.beam(point(i, j), point(i - 1, j + 1), 0.11, C.slateDark);
        }
      }
    });
  }
  b.box(0.8, 0.7, 0.8, C.slateDark);
}

/** Deep recessed Gothic stained-glass window: true pointed archWall opening in front of recessed jewel glass + mullions. */
function traceryWindow(b, x, y, z, w, h, rotY, glass = C.glass, frameCol = C.slateDark, mullions = 2) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      // Jewel glass plate flush on wall face (front at z = 0.07).
      b.translate(0, 0, 0.01, () => b.box(w, h, 0.12, glass));
      // Dark stone pointed Gothic frame (depth 0.56, front at z = 0.50 -> glass recessed 0.43 m behind frame face).
      b.translate(0, 0, 0.22, () =>
        b.archWall(w + 1.4, h + 0.7, 0.56, w, h - w * 0.62, w * 0.52, frameCol, {
          shape: 'pointed',
          segments: 12,
        }),
      );
      b.translate(0, h + 0.6, 0.22, () => b.prismGable(0.58, w * 0.72, w + 1.4, frameCol, { axis: 'z' }));
      // Dark mullion bars inside opening dividing lancet into narrow lights (visible proud of glass, recessed in frame).
      for (let m = 1; m <= mullions; m++) {
        const mx = -w / 2 + (w * m) / (mullions + 1);
        b.translate(mx, 0.02, 0.14, () => b.box(0.28, h - w * 0.05, 0.22, C.dark));
      }
      // Transom bar and small quatrefoil ring accent in pointed head.
      b.translate(0, h * 0.42, 0.14, () => b.box(w, 0.24, 0.22, C.dark));
      b.translate(0, h - w * 0.32, 0.14, () =>
        b.rotateX(Math.PI / 2, () => b.cylinder(w * 0.2, 0.2, 10, C.dark)),
      );
      // Stone sill ledge supporting window.
      b.translate(0, -0.32, 0.22, () => b.box(w + 1.2, 0.34, 0.65, C.stoneLight));
    }),
  );
}

export default [
  {
    id: 'notre-dame-paris',
    cityId: 'paris-ile-louvre',
    position: [332.5, 438.0],
    // Local +z runs from twin west towers toward the cathedral apse (computed from measured centres).
    yaw: Math.atan2(353.69 - 307.7, 456.15 - 419.65),
    camYaw: 3.48,
    frontYaw: 3.62,
    scaleNote:
      'French Gothic cathedral ~120 m nave with twin flat-topped square west towers to 69 m (OSM height tag 69 m) placed at measured OSM tower positions.',
    references: [
      {
        title: 'Notre-Dame de Paris (medieval French Gothic cathedral on Île de la Cité)',
        url: 'https://en.wikipedia.org/wiki/Notre-Dame_de_Paris',
      },
      {
        title: 'OSM Notre-Dame tower parts at (301.4, 432.3) and (314.0, 407.0), height 69 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      const t1 = toLocal(301.4, 432.3, spec.position[0], spec.position[1], spec.yaw);
      const t2 = toLocal(314.0, 407.0, spec.position[0], spec.position[1], spec.yaw);
      const midX = (t1[0] + t2[0]) * 0.5;
      const midZ = (t1[1] + t2[1]) * 0.5;
      // Rotate locally so cathedral group local X connects the two measured tower centres and +z points to the apse.
      const aGroup = Math.atan2(-(t2[1] - t1[1]), t2[0] - t1[0]);
      const towerHalfSpan = Math.hypot(t2[0] - t1[0], t2[1] - t1[1]) * 0.5;
      const tw = 14.5;
      const westHalfD = 7.25;
      const fullWestW = towerHalfSpan * 2 + tw; // outer tower edge to outer tower edge, no gaps

      b.translate(midX, 0, midZ, () =>
        b.rotateY(aGroup, () => {
          // Continuous west front block spanning full outer-tower-edge to outer-tower-edge.
          b.box(fullWestW, 42.5, westHalfD * 2, C.sandstoneLight);
          b.box(fullWestW + 1.2, 3.5, westHalfD * 2 + 1.2, C.sandstoneDark);
          // String courses across west front and back.
          for (const y of [18.5, 34.8, 42.5]) {
            b.translate(0, y, 0, () => b.box(fullWestW + 0.9, 0.9, westHalfD * 2 + 0.9, C.stoneLight));
          }

          // West facade (local -z toward Parvis): portals, Gallery of Kings, 12-spoke rose and arcade band.
          b.translate(0, 0, -westHalfD - 0.02, () =>
            b.rotateY(Math.PI, () => {
              for (const [px, pw] of [
                [-11.4, 4.6],
                [0, 5.6],
                [11.4, 4.6],
              ]) {
                gothicPortal(b, px, 0.1, 0, pw, 7.2, 4.2, 0, C.stoneLight, C.brownDark);
                b.translate(px, 14.8, 0.45, () => b.pediment(pw + 2.4, 2.6, 1.6, C.stoneLight));
              }
              // Gallery of Kings colonnette band.
              for (let i = -14; i <= 14; i++) {
                b.translate(i * 1.32, 18.9, 0.12, () =>
                  b.box(0.62, 2.5, 0.35, i % 2 === 0 ? C.sandstoneDark : C.stoneLight),
                );
              }
              b.translate(0, 21.6, 0.1, () => b.box(39.5, 0.5, 0.5, C.stoneLight));
              // Large central rose window (radius ~5.7 m, 12 spokes).
              roseDisc(b, 0, 28.6, 0, 0, 5.7, C.stoneLight, C.copperBlue, 12);
              b.translate(0, 21.9, 0.15, () => b.box(13.5, 0.6, 0.45, C.stoneLight));
              // Pointed gallery above rose below tower terrace balustrade.
              for (let i = -6; i <= 6; i++) {
                lancetWindow(b, i * 2.7, 36.0, 0, 1.5, 4.2, 0, C.sandstoneDark, C.stoneLight, 0);
              }
            }),
          );

          // Balustrade along west block top.
          b.translate(0, 43.4, 0, () =>
            b.parapet(fullWestW + 0.6, westHalfD * 2 + 0.6, 1.8, 0.55, C.stoneLight),
          );

          // Twin flat-topped square west towers (no spires) to ~69 m.
          for (const sx of [-1, 1]) {
            b.translate(sx * towerHalfSpan, 0, 0, () => {
              b.box(tw, 50.5, tw, C.sandstoneLight);
              // Corner buttress piers and shaft string courses on all 4 sides.
              for (const cx of [-1, 1])
                for (const cz of [-1, 1])
                  b.translate(cx * (tw / 2 - 0.3), 0, cz * (tw / 2 - 0.3), () =>
                    b.box(1.7, 50.5, 1.7, C.stoneLight),
                  );
              for (const y of [18.5, 34.8, 50.5]) {
                b.translate(0, y, 0, () => b.box(tw + 1.0, 0.9, tw + 1.0, C.stoneLight));
              }
              // Tower shaft narrow lancet windows on outer/side faces above west block level (44..50).
              for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                b.rotateY(rot, () => {
                  lancetWindow(b, 0, 44.6, tw / 2, 2.4, 4.4, 0, C.glassDark, C.stoneLight, 0);
                });
              }
              // Belfry stage with large paired pointed belfry openings on ALL 4 tower faces.
              b.translate(0, 51.4, 0, () => {
                b.box(tw, 11.4, tw, C.sandstoneLight);
                for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                  b.rotateY(rot, () => {
                    lancetWindow(b, -2.7, 1.4, tw / 2, 2.6, 7.6, 0, C.glassDark, C.stoneLight, 1);
                    lancetWindow(b, 2.7, 1.4, tw / 2, 2.6, 7.6, 0, C.glassDark, C.stoneLight, 1);
                    // Central dividing pier.
                    b.translate(0, 0, tw / 2 + 0.18, () => b.box(1.1, 11.2, 0.5, C.stoneLight));
                  });
                }
              });
              // Top cornice and flat stone balustrade terrace reaching ~69 m.
              b.translate(0, 62.8, 0, () => b.box(tw + 1.8, 1.2, tw + 1.8, C.stoneLight));
              b.translate(0, 64.0, 0, () => {
                b.box(tw - 1.4, 0.5, tw - 1.4, C.slate);
                b.parapet(tw + 1.0, tw + 1.0, 2.4, 0.65, C.sandstoneLight);
                // Corner pinnacle finials rising to 69 m.
                for (const cx of [-1, 1])
                  for (const cz of [-1, 1])
                    b.translate(cx * (tw / 2), 0, cz * (tw / 2), () => {
                      b.box(1.4, 2.8, 1.4, C.stoneLight);
                      b.translate(0, 2.8, 0, () => b.cylinder(0.85, 2.2, 6, C.stoneLight, { rTop: 0.08 }));
                    });
              });
            });
          }

          // Nave and double aisle walls from west block (z=5) to choir (z=86).
          const bodyStart = 5;
          const bodyEnd = 86;
          const bodyLen = bodyEnd - bodyStart;
          const bodyMidZ = (bodyStart + bodyEnd) * 0.5;
          b.translate(0, 0, bodyMidZ, () => {
            // Central clerestory vessel and lower side aisles.
            b.box(16, 36, bodyLen, C.sandstoneLight);
            for (const sx of [-1, 1])
              b.translate(sx * 12.5, 0, 0, () => b.box(11, 19.5, bodyLen, C.sandstone));
            // Cornices on aisle and clerestory walls.
            for (const sx of [-1, 1]) {
              b.translate(sx * 12.5, 19.5, 0, () => b.box(11.6, 0.8, bodyLen, C.stoneLight));
              b.translate(sx * 8, 35.4, 0, () => b.box(1.0, 0.8, bodyLen, C.stoneLight));
            }
          });
          // Steep slate pitched nave roof from west front to apse start.
          b.translate(0, 36, bodyMidZ, () =>
            b.prismGable(bodyLen, 14, 16.8, C.slate, { axis: 'z', gableColor: C.sandstoneLight }),
          );

          // Lancets and buttresses with flying-buttress struts along BOTH nave flanks.
          const bayCount = 11;
          const bayStep = bodyLen / bayCount;
          for (let i = 0; i < bayCount; i++) {
            const wz = bodyStart + bayStep * (i + 0.5);
            for (const sx of [-1, 1]) {
              const sideRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
              // Clerestory tall lancets (clerestory half-width 8).
              lancetWindow(b, sx * 8, 22.0, wz, 3.2, 9.6, sideRot, C.glassDark, C.stoneLight, 1);
              // Lower aisle windows (outer aisle half-width 18).
              lancetWindow(b, sx * 18, 5.2, wz, 2.8, 8.4, sideRot, C.glassDark, C.stoneLight, 1);
            }
          }
          for (let i = 0; i <= bayCount; i++) {
            const bz = bodyStart + bayStep * i;
            if (Math.abs(bz - 60.5) < 7.5) continue; // skip transept crossing zone
            for (const sx of [-1, 1]) {
              b.translate(sx * 18.5, 0, bz, () => {
                b.box(1.6, 22.5, 1.9, C.sandstoneLight);
                b.translate(0, 22.5, 0, () => b.cylinder(0.8, 3.6, 6, C.stoneLight, { rTop: 0.08 }));
              });
              // Flying buttress flyer connecting outer pier to clerestory wall.
              b.beam([sx * 18.3, 21.2, bz], [sx * 8.0, 29.5, bz], 0.95, C.sandstoneLight);
              b.beam([sx * 18.3, 19.0, bz], [sx * 8.0, 27.0, bz], 0.75, C.stoneLight);
            }
          }

          // Transept cross arms with gables, rose windows and portals on both arm ends.
          const trZ = 60.5;
          b.translate(0, 0, trZ, () => {
            b.box(48, 32, 16, C.sandstoneLight);
            for (const sx of [-1, 1]) {
              b.translate(sx * 16.4, 32, 0, () =>
                b.prismGable(16.6, 12.5, 16.8, C.slate, { axis: 'x', gableColor: C.sandstoneLight }),
              );
              // Transept arm facades facing ±x.
              b.rotateY(sx * (Math.PI / 2), () => {
                b.translate(0, 0, 24.02, () => {
                  gothicPortal(b, 0, 0.2, 0, 4.4, 6.5, 3.6, 0, C.stoneLight, C.brownDark);
                  roseDisc(b, 0, 21.5, 0, 0, 4.2, C.stoneLight, C.copperBlue, 12);
                  b.translate(0, 32, 0.1, () => b.box(17.2, 0.9, 0.6, C.stoneLight));
                });
              });
              // Transept arm flank windows on front/back faces.
              for (const sz of [-1, 1]) {
                lancetWindow(
                  b,
                  sx * 17.5,
                  15,
                  sz * 8,
                  2.6,
                  10,
                  sz > 0 ? 0 : Math.PI,
                  C.glassDark,
                  C.stoneLight,
                  1,
                );
              }
            }
          });

          // Octagonal crossing base + slender dark flèche spire at the measured OSM flèche bay (~z=60.5) with gold cross.
          b.translate(0, 45.5, trZ, () => {
            b.cylinder(5.4, 9.5, 8, C.slateDark, { rTop: 4.4 });
            b.translate(0, 9.0, 0, () => b.cylinder(4.7, 0.9, 8, C.slateLight));
            // Corner lucarne pinnacles around the flèche base.
            for (let k = 0; k < 4; k++) {
              const a = (k * Math.PI) / 2 + Math.PI / 4;
              b.translate(Math.cos(a) * 4.0, 9.9, Math.sin(a) * 4.0, () =>
                b.cylinder(0.7, 4.2, 6, C.slateDark, { rTop: 0.08 }),
              );
            }
            // Slender tapered slate spire from y=55 to y=86.5, then gold cross to ~90 m.
            b.translate(0, 9.9, 0, () => b.cylinder(3.4, 30.6, 8, C.slateDark, { rTop: 0.16 }));
            b.translate(0, 40.4, 0, () => b.cross(3.2, C.gold));
          });

          // Polygonal chevet apse at east end with lower radiating chapel walls and tall choir windows.
          b.translate(0, 0, bodyEnd, () => {
            b.cylinder(16.5, 19.5, 12, C.sandstone);
            b.translate(0, 19.5, 0, () => b.cylinder(17.0, 4.5, 12, C.slate, { rTop: 9.0 }));
            b.cylinder(8.3, 35.5, 12, C.sandstoneLight);
            b.translate(0, 35.5, 0, () => b.cylinder(9.0, 13.5, 12, C.slate, { rTop: 0.3 }));
            // Choir and radiating chapel windows on outward (+z and ±x) faces only.
            for (let k = -3; k <= 3; k++) {
              const a = (k * Math.PI) / 6; // around local +z axis
              const nx = Math.sin(a),
                nz = Math.cos(a);
              b.translate(nx * 8.15, 18.5, nz * 8.15, () => {
                b.rotateY(a, () => lancetWindow(b, 0, 0, 0, 2.2, 11, 0, C.glassDark, C.stoneLight, 1));
              });
              b.translate(nx * 16.3, 4.5, nz * 16.3, () => {
                b.rotateY(a, () => lancetWindow(b, 0, 0, 0, 2.0, 9.0, 0, C.glassDark, C.stoneLight, 0));
              });
            }
            // Rear buttress pinnacles around apse.
            for (let k = -3; k <= 4; k++) {
              const a = ((k + 0.5) * Math.PI) / 7.2;
              b.translate(Math.sin(a) * 17.2, 0, Math.cos(a) * 17.2, () =>
                b.cylinder(0.85, 23, 6, C.stoneLight, { rTop: 0.08 }),
              );
            }
          });
        }),
      );
    },
  },
  {
    id: 'sainte-chapelle',
    cityId: 'paris-ile-louvre',
    position: [1.0, 178.3],
    yaw: 0,
    camYaw: -2.42,
    frontYaw: -2.28,
    scaleNote:
      'Two-storey Rayonnant Gothic royal chapel (~20×40 m upper chapel, steep slate roof to ~56 m) with tall stained-glass lancets and slender central flèche spire to ~72 m.',
    references: [
      {
        title: 'Sainte-Chapelle (royal chapel built 1238–1248 on Île de la Cité)',
        url: 'https://en.wikipedia.org/wiki/Sainte-Chapelle',
      },
      {
        title: 'OSM Sainte-Chapelle relation 3344870 outer footprint and part heights',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Align with OSM chapel ridge: origin at measured flèche (6.82, 4.96), local -z west rose facade, +z apse.
      b.translate(6.82, 0, 4.96, () =>
        b.rotateY(1.032, () => {
          // Lower stone palace hall (y 0..12) with blind arcades on all sides.
          b.translate(0, 0, -3.5, () => b.box(20.2, 12, 33, C.sandstoneDark));
          b.translate(0, 11.4, -3.5, () => b.box(20.8, 0.8, 33.6, C.stoneLight));
          b.translate(0, 0, -3.5, () => {
            for (let i = -3; i <= 3; i++) {
              const zp = i * 4.4;
              for (const sx of [-1, 1])
                lancetWindow(
                  b,
                  sx * 10.05,
                  2.2,
                  zp,
                  2.4,
                  6.2,
                  sx * (Math.PI / 2),
                  C.brownDark,
                  C.sandstoneLight,
                  0,
                );
            }
          });
          // Lower hall front/back ground arcades.
          for (const sx of [-6.2, 0, 6.2]) {
            lancetWindow(b, sx, 1.8, -20.0, 3.0, 7.4, Math.PI, C.brownDark, C.sandstoneLight, 0);
          }

          // Polygonal apse lower base (centred at z=12, facets facing outward).
          b.translate(0, 0, 12, () => {
            b.rotateY(Math.PI / 8, () => b.cylinder(10.0, 12, 8, C.sandstoneDark));
            b.rotateY(Math.PI / 8, () =>
              b.translate(0, 11.4, 0, () => b.cylinder(10.4, 0.8, 8, C.stoneLight)),
            );
          });

          // Upper Rayonnant chapel body (y 12..43): thick stone piers + jewel glass in deep dark-stone Gothic frames.
          b.translate(0, 12, -3.5, () => b.box(19, 31, 33, C.sandstoneDark));
          b.translate(0, 12, 12, () => b.rotateY(Math.PI / 8, () => b.cylinder(9.4, 31, 8, C.sandstoneDark)));

          const bayZs = [-17.2, -12.8, -8.4, -4.0, 0.4, 4.8, 9.2];
          // Thick light-stone piers between bays (~1.4 m wide) on both long walls.
          for (let i = 0; i <= bayZs.length; i++) {
            const zp = -19.4 + i * 4.4;
            for (const sx of [-1, 1]) {
              b.translate(sx * 9.65, 12, zp, () => {
                b.box(1.4, 31.2, 1.5, C.stoneLight);
                b.translate(0, 31.2, 0, () => b.cylinder(0.75, 2.8, 6, C.stoneLight, { rTop: 0.08 }));
              });
            }
          }
          // Tall stained-glass windows with 3 narrow lights (2 thin dark mullions) in deep dark-stone Gothic frames.
          for (let i = 0; i < bayZs.length; i++) {
            const glass = i % 3 === 1 ? C.glassLight : C.glass;
            for (const sx of [-1, 1]) {
              traceryWindow(
                b,
                sx * 9.5,
                14.8,
                bayZs[i],
                3.1,
                22.2,
                sx * (Math.PI / 2),
                glass,
                C.slateDark,
                2,
              );
            }
          }
          // Apse tall stained-glass windows on exposed rear facets.
          for (const a of [-Math.PI * 0.25, 0, Math.PI * 0.25]) {
            b.translate(Math.sin(a) * 8.72, 14.8, 12 + Math.cos(a) * 8.72, () =>
              traceryWindow(b, 0, 0, 0, 2.9, 22.2, a, C.glassLight, C.slateDark, 2),
            );
          }

          // Cornice and pierced eave parapet with small trefoil pinnacles along both eaves.
          b.translate(0, 43, -3.5, () => {
            b.box(20.6, 1.0, 34.4, C.stoneLight);
            for (let i = -4; i <= 4; i++) {
              for (const sx of [-1, 1])
                b.translate(sx * 10.0, 1.0, i * 4.1, () => {
                  b.box(0.75, 1.4, 0.75, C.stoneLight);
                  b.translate(0, 1.4, 0, () => b.cylinder(0.5, 1.3, 6, C.stoneLight, { rTop: 0.06 }));
                });
            }
          });

          // Steep dark slate roof and octagonal apse cap.
          b.translate(0, 43.6, -3.5, () =>
            b.prismGable(33.8, 12.6, 20.0, C.slate, { axis: 'z', gableColor: C.sandstone }),
          );
          b.translate(0, 43.6, 12, () => b.cylinder(10.4, 11.4, 8, C.slate, { rTop: 0.4 }));
          b.translate(0, 55.2, 3.0, () => b.box(3.6, 1.6, 5.0, C.slate));

          // Ridge cresting posts along the main ridge.
          for (let z = -18.5; z <= 9; z += 2.3) {
            b.translate(0, 55.9, z, () => {
              b.box(0.34, 1.35, 0.34, C.slateDark);
              b.translate(0, 1.35, 0, () => b.cylinder(0.28, 0.4, 6, C.gold, { rTop: 0.05 }));
            });
          }

          // West front facade (local -z): 3 pointed portals, large rose above cornice, triangular gable above cornice.
          b.translate(0, 0, -20.0, () =>
            b.rotateY(Math.PI, () => {
              for (const px of [-6.2, 0, 6.2])
                gothicPortal(b, px, 0.1, 0.05, px === 0 ? 3.8 : 3.0, 5.4, 3.0, 0, C.stoneLight, C.brownDark);
              b.translate(0, 12.2, 0.1, () => b.box(20.4, 1.1, 0.7, C.stoneLight));
              roseDisc(b, 0, 29.2, 0.05, 0, 4.6, C.stoneLight, C.copperBlue, 12);
              // Small lancet band between portal gallery and rose, plus blind lancets above rose.
              for (const lx of [-6.4, 6.4])
                lancetWindow(b, lx, 17.0, 0.05, 2.0, 6.0, 0, C.glass, C.stoneLight, 1);
              for (const lx of [-3.2, 0, 3.2])
                lancetWindow(b, lx, 35.6, 0.05, 1.5, 4.6, 0, C.glassDark, C.stoneLight, 0);
            }),
          );
          // Stone triangular gable above west cornice (proud of roof gable face).
          b.translate(0, 43.9, -20.2, () => {
            b.prismGable(2.4, 9.6, 20.4, C.stoneLight, { axis: 'z', gableColor: C.sandstoneLight });
            b.translate(0, 9.4, 0, () => b.cross(2.4, C.gold));
          });
          for (const sx of [-9.6, 9.6])
            b.translate(sx, 44.0, -20.4, () => b.cylinder(0.7, 5.2, 6, C.stoneLight, { rTop: 0.08 }));

          // Slender central flèche spire rising from mid-roof on an octagonal base to ~72 m.
          b.translate(0, 50.0, 0, () => {
            b.cylinder(3.5, 9.5, 8, C.sandstoneLight);
            for (let k = 0; k < 8; k++) {
              const a = (k * Math.PI) / 4;
              b.translate(Math.sin(a) * 3.25, 5.6, Math.cos(a) * 3.25, () =>
                b.rotateY(a, () => b.box(0.9, 2.6, 0.3, C.glassDark)),
              );
            }
            b.translate(0, 9.5, 0, () => b.cylinder(3.9, 0.8, 8, C.stoneLight));
            b.translate(0, 10.3, 0, () => {
              b.cylinder(3.0, 9.2, 8, C.slateDark, { rTop: 0.14 });
              // Small gold mid-spire collar.
              b.translate(0, 4.2, 0, () => b.cylinder(1.85, 0.35, 8, C.gold, { rTop: 1.6 }));
              b.translate(0, 9.1, 0, () => b.cross(2.2, C.gold));
            });
          });
        }),
      );
    },
  },
  {
    id: 'conciergerie',
    cityId: 'paris-ile-louvre',
    position: [-72, 102],
    yaw: 0.56,
    camYaw: 3.52,
    frontYaw: 3.7,
    scaleNote:
      'Medieval royal river facade (~62×38 m stone body) with regular Renaissance window bays, dense dormers and chimneys, three round conical-roof towers and the western clock tower with open lantern to ~54 m.',
    references: [
      {
        title: 'Conciergerie (former courthouse and prison on west of Île de la Cité)',
        url: 'https://en.wikipedia.org/wiki/Conciergerie',
      },
      {
        title: 'OSM building footprints around Conciergerie / Cour d’assise (-69.5, 104.2)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const W = 62,
        D = 36;
      // Continuous stone fortress body on a river-embankment plinth.
      b.box(64, 4, 38, C.sandstoneDark);
      b.translate(0, 4, 0, () => b.box(W, 21, D, C.sandstone));

      // Stone string courses and cornice bands wrapping all four sides.
      for (const y of [4, 8.2, 14.2, 19.6, 24.4]) {
        b.translate(0, y, 0, () => b.box(W + 0.7, 0.55, D + 0.7, C.stoneLight));
      }

      // Four regular storeys of rectangular stone-mullioned windows, not a two-storey Gothic fortress grid.
      const winRows = [
        [5.0, 1.65, 2.4],
        [9.0, 1.85, 4.0],
        [15.0, 1.9, 4.2],
        [20.5, 1.8, 2.8],
      ];
      for (const [wy, ww, wh] of winRows) {
        for (let i = -5; i <= 5; i++) {
          const x = i * 5.0;
          for (const sz of [-1, 1]) {
            if (sz > 0 && [-17, 3.5, 24].some((tx) => Math.abs(x - tx) < 6.5)) continue;
            winFramed(b, x, wy, sz * (D / 2), ww, wh, sz > 0 ? 0 : Math.PI, C.stoneLight, C.glassDark);
          }
        }
        for (let j = -2; j <= 2; j++) {
          const z = j * 6.0;
          for (const sx of [-1, 1])
            winFramed(b, sx * (W / 2), wy, z, ww, wh, sx * (Math.PI / 2), C.stoneLight, C.glassDark);
        }
      }

      // Low stone eaves balustrade; the river facade in the reference is not crenellated.
      b.translate(0, 25, 0, () => {
        b.parapet(W + 0.6, D + 0.6, 0.9, 0.55, C.sandstoneLight);
      });

      // Steep slate mansard with the dense ornate lucarnes and tall pale chimney stacks of the river elevation.
      const roofBaseY = 25;
      const roofW = 61,
        roofH = 12.5,
        roofD = 36;
      b.translate(0, roofBaseY, 0, () => b.mansardRoof(roofW, roofH, roofD, C.slateDark));
      for (let i = -5; i <= 5; i++) {
        const dx = i * 5.1;
        for (const sz of [1, -1]) {
          const dz = sz * 15.6;
          const sy = mansardSurfaceY(roofW, roofH, roofD, dx, dz);
          roofDormer(b, dx, roofBaseY, sy, dz, sz > 0 ? 0 : Math.PI, C.sandstoneLight, C.slateDark);
        }
        if (i % 2 !== 0) {
          b.translate(dx + 1.8, roofBaseY + 9.0, -4.0, () => {
            b.box(0.95, 5.2, 1.25, C.stoneLight);
            b.translate(0, 5.2, 0, () => b.box(1.25, 0.45, 1.55, C.sandstoneLight));
          });
        }
      }

      // Three round river-front towers to the right of the western clock tower, as in the reference photograph.
      for (const tx of [17, -3.5, -24]) {
        const tz = 18.2;
        b.translate(tx, 0, tz, () => {
          b.cylinder(6.8, 27.5, 16, C.sandstone);
          for (const y of [6, 14, 21.5]) {
            b.translate(0, y, 0, () => b.cylinder(7.05, 0.55, 16, C.stoneLight));
          }
          b.translate(0, 26.6, 0, () => b.cylinder(7.6, 1.5, 16, C.stoneLight));
          // Narrow arched tower windows on outward-facing sides (all angles facing away from body interior).
          for (const a of [-Math.PI * 0.48, -Math.PI * 0.16, Math.PI * 0.16, Math.PI * 0.48]) {
            for (const wy of [8.0, 16.0, 22.8]) {
              b.translate(Math.sin(a) * 6.6, wy, Math.cos(a) * 6.6, () =>
                b.rotateY(a, () => b.box(1.3, 3.6, 0.35, C.glassDark)),
              );
            }
          }
          // Conical slate roof and finial.
          b.translate(0, 28.1, 0, () => {
            b.cylinder(7.5, 11.5, 16, C.slate, { rTop: 0.2 });
            b.translate(0, 11.3, 0, () => {
              b.cylinder(0.28, 2.8, 8, C.goldDark, { rTop: 0.08 });
              b.translate(0, 1.8, 0, () => b.box(1.3, 0.18, 0.18, C.gold));
            });
          });
        });
      }

      // Square Tour de l’Horloge at the western end of the river facade.
      b.translate(28.5, 0, 12.5, () => {
        b.box(11.5, 4.5, 11.5, C.sandstoneDark);
        b.box(10.8, 32.0, 10.8, C.sandstone);
        // Corner quoins and string courses.
        for (const cx of [-1, 1])
          for (const cz of [-1, 1])
            b.translate(cx * 5.1, 0, cz * 5.1, () => b.box(1.3, 36.5, 1.3, C.sandstoneLight));
        for (const y of [12, 21, 35.6]) b.translate(0, y, 0, () => b.box(11.6, 0.7, 11.6, C.stoneLight));
        // Clock faces on all 4 walls of square shaft (centre y = 28.5 inside 0..36.5 shaft).
        clock4(b, 28.5, 5.43, 2.35, C.gold, C.cream);
        // Tall lancet window below clock on front and side faces.
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          b.rotateY(rot, () => {
            lancetWindow(b, 0, 15.5, 5.4, 1.8, 6.2, 0, C.glassDark, C.stoneLight, 0);
          });
        }
        b.translate(0, 36.5, 0, () => b.parapet(11.4, 11.4, 0.9, 0.5, C.stoneLight));
        b.translate(0, 37.4, 0, () => b.mansardRoof(11.8, 6.0, 11.8, C.slateDark));
        // Open Renaissance lantern above the broad slate cap, with its own small pyramidal crown and finial.
        b.translate(0, 43.0, 0, () => {
          b.box(4.8, 0.6, 4.8, C.stoneLight);
          b.translate(0, 0.6, 0, () => {
            b.box(3.2, 5.2, 3.2, C.slateDark);
            for (const sx of [-1, 1])
              for (const sz of [-1, 1])
                b.translate(sx * 1.8, 0, sz * 1.8, () => b.column(0.3, 5.2, C.stoneLight, { segments: 8 }));
            b.translate(0, 5.2, 0, () => {
              b.box(4.6, 0.55, 4.6, C.stoneLight);
              b.translate(0, 0.55, 0, () => {
                b.pyramid(4.4, 2.4, 4.4, C.slateDark);
                b.translate(0, 2.2, 0, () => {
                  b.cylinder(0.22, 2.4, 8, C.goldDark, { rTop: 0.06 });
                  b.translate(0, 1.6, 0, () => b.box(1.2, 0.16, 0.16, C.gold));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'louvre-pyramid',
    cityId: 'paris-ile-louvre',
    position: [-669.3, -446.1],
    yaw: -0.3638,
    camYaw: 3.0,
    frontYaw: 3.0,
    scaleNote:
      'Main glass-and-metal Louvre Pyramid (35.4 m base, 21.65 m height per OSM tags) with dense diamond glazing lattice and three smaller companion pyramids.',
    references: [
      {
        title: 'Louvre Pyramid (glass-and-metal entrance way designed by I. M. Pei, Cour Napoléon)',
        url: 'https://en.wikipedia.org/wiki/Louvre_Pyramid',
      },
      {
        title: 'OSM Pyramide du Louvre way 375076234 (37×37 m footprint, height 21.65 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Dark granite basin terrace pad (all grounded at y=0).
      b.box(58, 0.4, 58, C.slateDark);
      b.box(55, 0.25, 55, C.stoneLight);
      b.box(52, 0.3, 52, C.slate);
      // Reflecting water rectangles around main pyramid (framed by dark granite kerbs).
      for (const [wx, wz, ww, wd] of [
        [0, -20.5, 34, 4.2],
        [0, 20.5, 34, 4.2],
        [-20.5, 0, 4.2, 34],
        [20.5, 0, 4.2, 34],
      ]) {
        b.translate(wx, 0.7, wz, () => b.box(ww, 0.12, wd, C.glassLight));
      }
      // Raised granite plinth for main pyramid, then glass pyramid reaching 21.65 m total height.
      b.translate(0, 0.7, 0, () => b.box(38.2, 0.55, 38.2, C.slateDark));
      b.translate(0, 0.7, 0, () => louvreGlassPyramid(b, 17.7, 20.95, C.skyBlue, C.slateDark));

      // Three companion pyramids on matching low granite plinths attached to the basin terrace.
      for (const [px, pz] of [
        [-22, -21],
        [22, -21],
        [-22, 21],
      ]) {
        b.translate(px, 0.65, pz, () => b.box(11.4, 0.5, 11.4, C.slateDark));
        b.translate(px, 1.15, pz, () => louvreGlassPyramid(b, 5.1, 6.1, C.skyBlue, C.slateDark));
      }
    },
  },
  {
    id: 'centre-pompidou',
    cityId: 'paris-ile-louvre',
    position: [542.1, -393.4],
    yaw: -1.9143,
    camYaw: -1.7,
    frontYaw: -1.91,
    scaleNote:
      'High-tech modernist cultural centre block (~64×46 m, ~42 m high) with white exoskeleton, rear colour-coded service pipes and a continuous clear diagonal escalator with red undercarriage across the main facade.',
    references: [
      {
        title: 'Centre Pompidou (high-tech architecture by Rogers, Piano and Franchini, opened 1977)',
        url: 'https://en.wikipedia.org/wiki/Centre_Pompidou',
      },
      {
        title: 'OSM Centre Georges Pompidou way footprint and height 42 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      b.box(64, 3, 44, C.greyMid);
      b.box(62.5, 0.4, 42.5, C.stoneLight);

      // Six glazed floor bands wrapping all sides, separated by white floor slabs and white trusses.
      const bandCols = [C.glass, C.glass, C.glassLight, C.glass, C.glass, C.glass];
      for (let f = 0; f < 6; f++) {
        const y = 3.4 + f * 5.65;
        b.translate(0, y, 0, () => {
          b.box(60.6, 0.9, 40.6, C.white); // floor slab
          b.translate(0, 0.9, 0, () => b.box(59.4, 3.75, 39.4, bandCols[f])); // glazing recessed inside slab overhang
          b.translate(0, 4.65, 0, () => b.box(60.4, 0.7, 40.4, C.white)); // truss top chord / fascia
        });
      }
      // Roof slab and internal core mass (sits on last band at y = 3.4 + 5*5.65 + 5.35 = 37.0).
      b.translate(0, 36.9, 0, () => b.box(60, 1.2, 40, C.stoneLight));

      // White external structural columns and cross-bracing trusses on all 4 facades.
      for (let i = -5; i <= 5; i++) {
        const x = i * 5.4;
        for (const sz of [-1, 1]) {
          b.translate(x, 3.4, sz * 20.0, () => b.box(0.7, 33.6, 0.6, C.white));
        }
      }
      for (let j = -3; j <= 3; j++) {
        const z = j * 5.6;
        for (const sx of [-1, 1]) b.translate(sx * 30.1, 3.4, z, () => b.box(0.6, 33.6, 0.7, C.white));
      }
      // White horizontal truss chords with diagonal struts on front and back.
      for (let f = 0; f < 5; f++) {
        const y0 = 4.6 + f * 5.65;
        for (const sz of [-1, 1]) {
          for (let i = -5; i < 5; i++) {
            const x0 = i * 5.4,
              x1 = (i + 1) * 5.4;
            b.beam([x0, y0, sz * 20.35], [x1, y0 + 3.8, sz * 20.35], 0.32, C.white);
            b.beam([x1, y0, sz * 20.35], [x0, y0 + 3.8, sz * 20.35], 0.28, C.white);
          }
        }
      }

      // Side facades: vertical service ducts and pipe columns attached to side walls with brackets.
      for (const sx of [-1, 1]) {
        for (let j = -3; j <= 3; j++) {
          const z = j * 5.0 + 1.5;
          const col = j % 2 === 0 ? C.copperBlue : C.patina;
          b.translate(sx * 31.0, 3.4, z, () => {
            b.cylinder(0.65, 32.5, 8, col);
            for (let f = 0; f < 5; f++) b.translate(0, f * 6 + 1, 0, () => b.box(0.9, 0.4, 1.8, C.greyMid));
          });
        }
      }

      // Rear -z service elevation: colour-coded pipes, leaving the west +z facade to the white structure and escalator.
      const pipeCols = [
        [-27.5, C.copperBlue, 0.95],
        [-24.8, C.copperBlue, 0.95],
        [-22.1, C.copperBright, 0.65],
        [-19.6, C.copperBlue, 0.85],
        [-16.9, C.patina, 0.7],
        [-14.3, C.patinaLight, 0.7],
        [14.8, C.gold, 0.7],
        [17.4, C.gold, 0.7],
        [20.0, C.rust, 0.85],
        [22.8, C.rust, 0.85],
        [25.6, C.gold, 0.65],
        [28.0, C.rust, 0.7],
      ];
      for (const [px, col, pr] of pipeCols) {
        b.translate(px, 3.4, -21.3, () => {
          b.cylinder(pr, 32.5, 10, col);
          // Wall support brackets connecting pipe back to facade slabs at every floor.
          for (let f = 0; f < 6; f++) {
            b.translate(0, f * 5.65 + 0.3, 0.9, () => b.box(pr * 1.3, 0.45, 1.8, C.slateDark));
          }
          // Top elbow back into roof fascia.
          b.translate(0, 31.5, 0.8, () => b.box(pr * 1.4, pr * 1.4, 2.2, col));
        });
      }

      // The reference's signature caterpillar: one continuous left-to-right diagonal, not a central zig-zag.
      const escalator = [
        [-27.0, 4.6],
        [-18.0, 10.0],
        [-9.0, 15.4],
        [0.0, 20.8],
        [9.0, 26.2],
        [18.0, 31.6],
        [27.0, 36.4],
      ];
      for (let k = 0; k < escalator.length - 1; k++) {
        const [x0, y0] = escalator[k],
          [x1, y1] = escalator[k + 1];
        b.beam([x0, y0, 22.1], [x1, y1, 22.1], 2.8, C.paleBlue);
        b.beam([x0, y0 - 1.35, 22.0], [x1, y1 - 1.35, 22.0], 1.05, C.rust);
        b.beam([x0, y0 + 0.55, 23.45], [x1, y1 + 0.55, 23.45], 0.25, C.stoneLight);
        b.beam([x0, y0 + 0.55, 20.75], [x1, y1 + 0.55, 20.75], 0.25, C.stoneLight);
        b.translate(x1, y1 - 1.5, 21.3, () => b.box(3.2, 0.8, 3.6, C.white));
        b.beam([x1, y1 - 1.8, 21.4], [x1, y1 - 1.8, 19.8], 0.65, C.white);
      }

      // Flat roof with regular skylight strips and rooftop ventilation ducts.
      b.translate(0, 38.1, 0, () => {
        b.parapet(62, 42, 0.9, 0.5, C.greyMid);
        for (let i = -3; i <= 3; i++) {
          b.translate(i * 7.6, 0, -2.0, () => {
            b.box(3.8, 0.5, 25, C.white);
            b.translate(0, 0.5, 0, () => b.box(3.1, 1.1, 24.2, C.glass));
          });
        }
        for (let i = -2; i <= 2; i++) {
          b.translate(i * 10, 0, -16.5, () => {
            b.cylinder(1.2, 2.2, 10, C.greyMid);
            b.translate(0, 2.2, 0, () => b.cylinder(1.5, 0.5, 10, C.copperBlue));
          });
        }
        for (const z of [13.8, 17.0]) {
          b.beam([-28, 1.2, z], [28, 1.2, z], 1.35, C.copperBlue);
          for (const x of [-22, 0, 22]) b.translate(x, 0, z, () => b.box(1.8, 2.0, 1.8, C.copperBlue));
        }
        b.translate(-21, 1.0, 12.0, () => b.box(6.0, 3.0, 4.0, C.rust));
      });
    },
  },
  {
    id: 'hotel-de-ville-paris',
    cityId: 'paris-ile-louvre',
    position: [550.7, 63.8],
    yaw: 1.57,
    camYaw: 1.4,
    frontYaw: 1.57,
    scaleNote:
      'Renaissance Revival town hall (~80×40 m main facade) with steep slate mansards, four tall roof pavilions, dense dormers/chimneys and a narrow dark open belfry above the central clock to ~61 m.',
    references: [
      {
        title: 'Hôtel de Ville, Paris (rebuilt 1874–1882 after 1871 fire following original design)',
        url: 'https://en.wikipedia.org/wiki/H%C3%B4tel_de_Ville,_Paris',
      },
      { title: 'OSM Hôtel de Ville footprint centre (550.7, 63.8)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      const wallTop = 25.5;

      // Stone plinth ~4 m with rusticated courses and small ground openings on all 4 sides.
      b.box(82, 4, 36.6, C.sandstoneDark);
      for (const y of [1.2, 2.5]) b.translate(0, y, 0, () => b.box(82.3, 0.22, 36.9, C.sandstone));
      b.translate(0, 3.85, 0, () => b.box(82.6, 0.4, 37.2, C.sandstone));
      for (let i = -9; i <= 9; i++) {
        if (Math.abs(i) % 6 === 0 || i === 0) continue;
        const x = i * 4.1;
        winFramed(b, x, 0.7, 18.3, 1.9, 2.2, 0, C.sandstone, C.brownDark);
        winFramed(b, x, 0.7, -18.3, 1.9, 2.2, Math.PI, C.sandstone, C.brownDark);
      }
      for (let j = -3; j <= 3; j++) {
        const z = j * 4.5;
        winFramed(b, 41.0, 0.7, z, 1.9, 2.2, Math.PI / 2, C.sandstone, C.brownDark);
        winFramed(b, -41.0, 0.7, z, 1.9, 2.2, -Math.PI / 2, C.sandstone, C.brownDark);
      }

      // Main facade body width 80, depth 34 from plinth to wallTop — stone, never blank cream.
      b.translate(0, 4, 0, () => b.box(80, wallTop - 4, 34, C.sandstoneLight));

      // Three projecting risalit pavilions at x = -32, 0, +32 with ~0.6 m facade relief (built below).

      // Cornice bands wrapping main body on all sides (two storeys + eaves cornice).
      for (const y of [13.0, wallTop - 0.8]) {
        b.translate(0, y, 0, () => b.box(80.8, 0.7, 34.8, C.stoneLight));
      }
      b.translate(0, wallTop - 0.25, 0, () => b.box(81.6, 0.8, 35.6, C.stoneLight));

      // Two storeys of framed windows + pilasters on front, back and end walls.
      const addBayWindows = (x, z, rot, halfD, bayW = 2.4) => {
        winFramed(b, x, 5.8, z, bayW, 5.4, rot, C.stoneLight, C.glass);
        winFramed(b, x, 14.8, z, bayW, 7.2, rot, C.stoneLight, C.glass);
        b.translate(x, 14.3, z, () => b.rotateY(rot, () => b.box(bayW + 0.9, 0.28, 0.5, C.stoneLight)));
      };
      // Gallery bays between pavilions (pavilions span [-39.5,-24.5], [-8.5,8.5], [24.5,39.5]).
      const galleryXs = [-21.3, -15.8, -11.2, 11.2, 15.8, 21.3];
      for (const x of galleryXs) {
        addBayWindows(x, 17.0, 0, 17);
        addBayWindows(x, -17.0, Math.PI, 17);
      }
      for (const x of [-23.0, -18.5, -13.5, -9.5, 9.5, 13.5, 18.5, 23.0]) {
        b.translate(x, 4.2, 17.0, () => b.box(0.7, 20.4, 0.45, C.stoneLight));
        b.translate(x, 4.2, -17.0, () => b.box(0.7, 20.4, 0.45, C.stoneLight));
      }
      // End walls (x = ±40): 5 bays × 2 storeys with pilasters — fully detailed.
      for (let j = -2; j <= 2; j++) {
        const z = j * 5.8;
        addBayWindows(40.0, z, Math.PI / 2, 40);
        addBayWindows(-40.0, z, -Math.PI / 2, 40);
      }
      for (let j = -3; j <= 3; j++) {
        const z = j * 5.8 + 2.9;
        b.translate(40.0, 4.2, z, () => b.box(0.45, 20.4, 0.7, C.stoneLight));
        b.translate(-40.0, 4.2, z, () => b.box(0.45, 20.4, 0.7, C.stoneLight));
      }

      // End pavilions at x = ±32 (width 15, depth 35.2) with their own hipped slate roofs and embedded dormers.
      for (const px of [-32, 32]) {
        b.translate(px, 0, 0, () => {
          b.translate(0, 4, 0, () => b.box(15, wallTop - 4, 35.2, C.sandstoneLight));
          b.translate(0, 13.0, 0, () => b.box(15.5, 0.7, 35.7, C.stoneLight));
          b.translate(0, wallTop - 0.8, 0, () => b.box(15.8, 0.9, 36.0, C.stoneLight));
          // Pavilion windows front & back (3 columns).
          for (const wx of [-4.4, 0, 4.4]) {
            addBayWindows(wx, 17.6, 0, 17.6, 2.3);
            addBayWindows(wx, -17.6, Math.PI, 17.6, 2.3);
          }
          for (const qx of [-6.9, -2.2, 2.2, 6.9]) {
            b.translate(qx, 4.2, 17.6, () => b.box(0.65, 20.2, 0.4, C.stoneLight));
            b.translate(qx, 4.2, -17.6, () => b.box(0.65, 20.2, 0.4, C.stoneLight));
          }
          // Corner stone urns sitting on cornice.
          for (const ux of [-6.8, 6.8])
            for (const uz of [-17.4, 17.4])
              b.translate(ux, wallTop + 0.1, uz, () => b.cylinder(0.5, 1.4, 8, C.stoneLight, { rTop: 0.3 }));
          // Tall mansard roof on each end pavilion.
          const rw = 15.6,
            rh = 11.5,
            rd = 35.6;
          b.translate(0, wallTop + 0.1, 0, () => b.mansardRoof(rw, rh, rd, C.slateDark));
          for (const dx of [-3.2, 3.2]) {
            for (const sz of [1, -1]) {
              const dz = sz * 14.2;
              const sy = mansardSurfaceY(rw, rh, rd, dx, dz);
              roofDormer(b, dx, wallTop + 0.1, sy, dz, sz > 0 ? 0 : Math.PI, C.sandstoneLight, C.slateDark);
            }
          }
          for (const z of [-10, 10])
            b.translate(0, wallTop + 8.0, z, () => {
              b.box(1.3, 6.0, 1.6, C.stoneLight);
              b.translate(0, 6.0, 0, () => b.box(1.7, 0.5, 2.0, C.sandstoneLight));
            });
        });
      }

      // Main steep slate mansard across the body with two rows of embedded dormers.
      const roofBaseY = wallTop + 0.1;
      b.translate(0, roofBaseY, 0, () => b.mansardRoof(80, 14, 36, C.slateDark));
      const dormerRows = [
        { dz: 12.8, xs: [-21, -16, 16, 21] },
        { dz: 8.2, xs: [-19.5, -12.5, 12.5, 19.5] },
      ];
      for (const row of dormerRows) {
        for (const dx of row.xs) {
          for (const sz of [1, -1]) {
            const dz = sz * row.dz;
            const sy = mansardSurfaceY(80, 14, 36, dx, dz);
            roofDormer(b, dx, roofBaseY, sy, dz, sz > 0 ? 0 : Math.PI, C.sandstoneLight, C.slate);
          }
        }
      }

      // Two inner tall pavilions break the long facade exactly as in the reference's four-mansard rhythm.
      for (const px of [-17.5, 17.5]) {
        b.translate(px, 0, 0, () => {
          b.translate(0, 4, 0, () => b.box(11.5, 24, 35.4, C.sandstoneLight));
          b.translate(0, 13.0, 0, () => b.box(12.0, 0.7, 35.9, C.stoneLight));
          b.translate(0, 27.2, 0, () => b.box(12.4, 0.8, 36.0, C.stoneLight));
          for (const wx of [-3.2, 0, 3.2]) {
            addBayWindows(wx, 17.75, 0, 17.75, 1.9);
            addBayWindows(wx, -17.75, Math.PI, 17.75, 1.9);
          }
          const rw = 12.4,
            rh = 13.0,
            rd = 35.8;
          b.translate(0, 28.0, 0, () => b.mansardRoof(rw, rh, rd, C.slateDark));
          for (const sz of [-1, 1]) {
            const dz = sz * 14.0;
            const sy = mansardSurfaceY(rw, rh, rd, 0, dz);
            roofDormer(b, 0, 28.0, sy, dz, sz > 0 ? 0 : Math.PI, C.sandstoneLight, C.slateDark);
          }
          for (const z of [-10.5, 10.5])
            b.translate(0, 36.0, z, () => {
              b.box(1.1, 6.2, 1.5, C.stoneLight);
              b.translate(0, 6.2, 0, () => b.box(1.5, 0.45, 1.9, C.sandstoneLight));
            });
        });
      }

      // Central pavilion: taller risalit body, pilasters, grand windows, pediments on front and back.
      b.translate(0, 0, 0, () => {
        b.translate(0, 4, 0, () => b.box(17, 24, 35.2, C.sandstoneLight)); // wall top y = 28
        b.translate(0, 13.0, 0, () => b.box(17.5, 0.7, 35.7, C.stoneLight));
        b.translate(0, 27.1, 0, () => b.box(18.0, 0.9, 36.0, C.stoneLight));
        for (const wx of [-5.0, 5.0]) {
          addBayWindows(wx, 17.6, 0, 17.6, 2.8);
          addBayWindows(wx, -17.6, Math.PI, 17.6, 2.8);
        }
        // Above central entrance portal: upper window only (no lower window hidden behind portal archivolts).
        winFramed(b, 0, 14.8, 17.6, 2.8, 7.2, 0, C.stoneLight, C.glass);
        winFramed(b, 0, 14.8, -17.6, 2.8, 7.2, Math.PI, C.stoneLight, C.glass);
        // Broad round Renaissance entrance arches, not Gothic portals.
        for (const [pz, rot] of [
          [17.65, 0],
          [-17.65, Math.PI],
        ]) {
          b.translate(0, 0.4, pz, () =>
            b.rotateY(rot, () => {
              b.archWall(8.4, 10.0, 1.2, 4.6, 6.2, 2.3, C.stoneLight, {
                shape: 'round',
                trimColor: C.cream,
              });
              b.translate(0, 0, -0.35, () => b.box(4.6, 6.2, 0.4, C.brownDark));
            }),
          );
        }
        for (const qx of [-7.8, -2.5, 2.5, 7.8]) {
          b.translate(qx, 4.2, 17.6, () => b.box(0.8, 22.8, 0.45, C.stoneLight));
          b.translate(qx, 4.2, -17.6, () => b.box(0.8, 22.8, 0.45, C.stoneLight));
        }
        // Low slate roof on central risalit and triangular pediments on front and back (proud on facade).
        b.translate(0, 28.0, 0, () => b.hipRoof(17.4, 4.2, 35.4, C.slate));
        b.translate(0, 28.0, 15.9, () =>
          b.pediment(17.2, 5.0, 3.6, C.sandstoneLight, { trimColor: C.stoneLight }),
        );
        b.translate(0, 28.0, -15.9, () =>
          b.rotateY(Math.PI, () => b.pediment(17.2, 5.0, 3.6, C.sandstoneLight, { trimColor: C.stoneLight })),
        );
        // Stone attic pedestal blocks supporting central clock tower visually from y=28.
        b.translate(0, 28.0, 0, () => b.box(13.4, 1.6, 13.4, C.sandstone));
      });

      // Sculpted stone clock pedestal and narrow dark open belfry, rather than a broad white second tower.
      b.translate(0, 28.5, 0, () => {
        b.box(11, 9.0, 11, C.sandstoneLight);
        for (const cx of [-1, 1])
          for (const cz of [-1, 1])
            b.translate(cx * 5.1, 0, cz * 5.1, () => b.box(1.0, 9.0, 1.0, C.stoneLight));
        clock4(b, 4.8, 5.53, 2.2, C.gold, C.cream);
        b.translate(0, 9.0, 0, () => b.box(12.0, 0.9, 12.0, C.stoneLight));
        b.translate(0, 9.9, 0, () => {
          b.box(8.0, 3.2, 8.0, C.sandstoneLight);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1]) b.translate(sx * 3.7, 3.2, sz * 3.7, () => b.figure(2.2, C.stoneLight));
          b.translate(0, 3.2, 0, () => {
            b.cylinder(3.2, 10.0, 8, C.slateDark);
            for (let k = 0; k < 8; k++) {
              const a = (k * Math.PI) / 4;
              b.translate(Math.cos(a) * 3.15, 0.6, Math.sin(a) * 3.15, () =>
                b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => b.box(1.25, 4.8, 0.3, C.dark)),
              );
              b.translate(Math.cos(a + Math.PI / 8) * 3.25, 0, Math.sin(a + Math.PI / 8) * 3.25, () =>
                b.column(0.25, 10.0, C.slateLight, { segments: 6, baseColor: C.slateDark }),
              );
            }
            b.translate(0, 10.0, 0, () => {
              b.cylinder(3.6, 0.6, 12, C.slateLight);
              b.translate(0, 0.6, 0, () => {
                b.dome(3.2, 3.4, 16, C.slateDark, { style: 'onion' });
                b.translate(0, 3.1, 0, () => {
                  b.cylinder(1.2, 3.0, 8, C.slateDark, { rTop: 0.35 });
                  b.translate(0, 2.8, 0, () => {
                    b.cylinder(0.22, 2.2, 8, C.goldDark, { rTop: 0.06 });
                    b.translate(0.7, 1.5, 0, () => {
                      b.box(0.65, 0.75, 0.12, C.copperBlue);
                      b.translate(0.65, 0, 0, () => b.box(0.65, 0.75, 0.12, C.white));
                      b.translate(1.3, 0, 0, () => b.box(0.65, 0.75, 0.12, C.rust));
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
