/** Curated architectural model specifications for barcelona-gotic. Authored in metres, Y-up. */
import { C, discOnZ } from './common.mjs';

/** Framed rectangular window with stone surround, sill and lintel, base at local y, outward normal +z before rotY. */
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

/** Pointed Gothic lancet window with stone surround, pointed head and mullions. */
function lancetWindow(
  b,
  x,
  y,
  z,
  w,
  h,
  rotY = 0,
  glass = C.glassDark,
  frame = C.stoneLight,
  mullions = 1,
  mullionColor = C.stoneLight,
) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.translate(0, -0.2, 0.04, () => b.box(w + 0.6, h + 0.2, 0.2, frame));
      b.translate(0, h, 0.04, () => b.prismGable(0.22, w * 0.62, w + 0.6, frame, { axis: 'z' }));
      b.translate(0, 0.05, 0.16, () => b.box(w, h - 0.05, 0.12, glass));
      b.translate(0, h, 0.16, () => b.prismGable(0.14, w * 0.62 - 0.12, w, glass, { axis: 'z' }));
      for (let m = 1; m <= mullions; m++) {
        const mx = -w / 2 + (w * m) / (mullions + 1);
        b.translate(mx, 0.1, 0.23, () => b.box(0.15, h + w * 0.3, 0.08, mullionColor));
      }
      b.translate(0, -0.32, 0.12, () => b.box(w + 0.9, 0.28, 0.42, frame));
    }),
  );
}

/** Deep pointed Gothic portal with stepped archivolts and solid dark door backing (no hole through building). */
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
      b.translate(0, 0, 0.05, () => b.box(w, springY + archRise, 0.22, door));
    }),
  );
}

/** Rose window with thick stone ring, glass and 12 spokes, centred at (x, y) on wall plane z facing +z before rotY. */
function roseDisc(b, x, y, z, rotY, radius, frame = C.stoneLight, glass = C.glass, spokes = 12) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      // Extra outer archivolt ring so the stone frame reads extra thick and heavy.
      b.translate(0, 0, -0.02, () =>
        b.rotateX(Math.PI / 2, () => b.cylinder(radius * 1.16, 0.36, 24, C.sandstoneLight)),
      );
      discOnZ(b, 0.12, 0, radius, { frame, face: glass, depth: 0.5, spokes });
    }),
  );
}

/** Flowing Gothic rose tracery: nested stone petal loops rather than a generic wagon-wheel rose. */
function traceriedRose(b, x, y, z, rotY, radius) {
  roseDisc(b, x, y, z, rotY, radius, C.sandstoneLight, C.glassDark, 12);
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      for (let petal = 0; petal < 12; petal++) {
        const a = (petal / 12) * Math.PI * 2;
        const radial = [Math.cos(a), Math.sin(a)];
        const tangent = [-Math.sin(a), Math.cos(a)];
        const point = (t) => {
          const u = Math.cos(t) * radius * 0.34 + radius * 0.47;
          const v = Math.sin(t) * radius * 0.145;
          return [radial[0] * u + tangent[0] * v, radial[1] * u + tangent[1] * v, 0.76];
        };
        for (let j = 0; j < 10; j++)
          b.beam(
            point((j / 10) * Math.PI * 2),
            point(((j + 1) / 10) * Math.PI * 2),
            radius * 0.045,
            C.sandstoneLight,
          );
      }
      discOnZ(b, 0.79, 0, radius * 0.2, { frame: C.sandstoneLight, face: C.glass, depth: 0.16, spokes: 8 });
    }),
  );
}

/** Straight crenellated parapet line running along x from x0 to x1 at (y, z). */
function crenelLine(b, x0, x1, y, z, col = C.sandstoneLight) {
  const len = x1 - x0;
  const mid = (x0 + x1) * 0.5;
  b.translate(mid, y, z, () => b.box(len, 1.1, 0.6, col));
  const count = Math.max(2, Math.floor(len / 2.4));
  for (let i = 0; i <= count; i++) {
    const x = x0 + 0.6 + ((len - 1.2) * i) / count;
    b.translate(x, y + 1.1, z, () => b.box(0.95, 0.85, 0.65, col));
  }
}

/** Window flush on one of the 8 flat faces of an octagon built with rotateY(PI/8) + cylinder(r). */
function onOctFace(b, r, angleIdx, y, fn) {
  const a = angleIdx * (Math.PI / 4);
  const apothem = r * Math.cos(Math.PI / 8);
  b.translate(Math.sin(a) * (apothem + 0.01), y, Math.cos(a) * (apothem + 0.01), () => b.rotateY(a, fn));
}

/** Arched window bay with brick/stone archivolt, recessed glazing, sill and slender mullion columns. */
function archedBayWindow(
  b,
  x,
  y,
  z,
  w,
  h,
  rotY,
  brickCol = C.terracotta,
  trimCol = C.ochrePale,
  glassCol = C.glass,
) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      // Glazing panel flush on wall face (behind arch opening).
      b.translate(0, 0, 0.06, () => b.box(w, h, 0.14, glassCol));
      // Arched brick surround with trim band.
      b.translate(0, 0, 0.38, () =>
        b.archWall(w + 1.5, h + 0.6, 0.8, w, h - w * 0.55, w * 0.45, brickCol, {
          shape: 'round',
          segments: 12,
          trimColor: trimCol,
        }),
      );
      // Stone sill on wall supporting two slender mullion columns inside the arch opening.
      b.translate(0, -0.35, 0.35, () => b.box(w + 1.2, 0.38, 0.85, trimCol));
      for (const mx of [-w * 0.18, w * 0.18]) {
        b.translate(mx, 0, 0.3, () =>
          b.column(0.18, h - w * 0.55, trimCol, { segments: 8, baseColor: trimCol }),
        );
      }
    }),
  );
}

/** Parabolic arch curve point list for Gaudí entrance portals. */
function parabolicPoint(t, w, h) {
  const u = 2 * t - 1; // -1 .. 1
  return [u * (w / 2), h * Math.pow(Math.max(0, 1 - u * u), 0.82)];
}

function parabolicPortal(b, x, z, w, h) {
  b.translate(x, 0, z, () => {
    // Dark recessed doorway/gate backing attached to facade.
    b.translate(0, 0, -0.15, () => b.box(w, h * 0.96, 0.35, C.brownDark));
    // Wrought-iron vertical grille bars on dark backing (height follows parabola).
    const n = 16;
    for (let i = 1; i < n; i++) {
      const [px, py] = parabolicPoint(i / n, w, h);
      b.translate(px, 0, 0.06, () => b.box(0.13, py, 0.12, C.dark));
    }
    // Stone parabolic archivolt ring made of connected beam segments (embedded into facade along its length).
    for (let i = 0; i < n; i++) {
      const a = parabolicPoint(i / n, w, h);
      const bPt = parabolicPoint((i + 1) / n, w, h);
      b.beam([a[0], a[1], 0.18], [bPt[0], bPt[1], 0.18], 0.85, C.greyLight);
      // Inner darker bronze/stone trim line.
      const ai = [a[0] * 0.88, a[1] * 0.94, 0.32];
      const bi = [bPt[0] * 0.88, bPt[1] * 0.94, 0.32];
      b.beam(ai, bi, 0.28, C.stoneLight);
    }
    // Keystone at apex and side springer blocks on wall.
    b.translate(0, h - 0.2, 0.22, () => b.box(0.9, 0.9, 0.7, C.stoneLight));
  });
}

export default [
  {
    id: 'barcelona-cathedral',
    cityId: 'barcelona-gotic',
    position: [-79.7, -250.0],
    yaw: 2.3831,
    camYaw: 4.48,
    frontYaw: 4.06,
    scaleNote:
      'Catalan Gothic cathedral (~96×40 m) with neo-Gothic west front toward Pla de la Seu: ~90 m central openwork spire, ~58 m facade turrets, two 53 m OSM bell towers and octagonal cimborio lantern (~74 m with cross).',
    references: [
      {
        title: 'Barcelona Cathedral (constructed 13th–15th centuries, late 19th-century neo-Gothic facade)',
        url: 'https://en.wikipedia.org/wiki/Barcelona_Cathedral',
      },
      {
        title: 'OSM Barcelona Cathedral relation footprint and tower part near (-88.5, -286.9)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Local X is cathedral long axis: east choir/apseto -X, main west facade on +X facing Pla de la Seu, centred at z=20.5.
      const zc = 20.5;
      const xWest = 44; // west front facade face at x=44 (frontmost plane; facade block spans x=38..44)
      const xEast = -34;
      const aisleEnd = 43.5;
      const aisleLen = aisleEnd - xEast; // 77.5
      const aisleMidX = (xEast + aisleEnd) * 0.5;
      const naveEnd = 38; // nave clerestory stops at facade inner face so it never covers facade detail
      const naveLen = naveEnd - xEast; // 72
      const naveMidX = (xEast + naveEnd) * 0.5;

      // Lower side aisles and chapel ring (y 0..20) and upper central clerestory (y 0..28).
      for (const sz of [-1, 1]) {
        b.translate(aisleMidX, 0, zc + sz * 13, () => {
          b.box(aisleLen, 20, 10, C.sandstone);
          b.translate(0, 20, 0, () => b.prismGable(aisleLen, 3.4, 10.6, C.tileRed, { axis: 'x' }));
        });
        // Crenellated parapet along outer side aisle wall.
        crenelLine(b, xEast, aisleEnd, 20, zc + sz * 17.7, C.sandstoneLight);
      }
      b.translate(naveMidX, 0, zc, () => b.box(naveLen, 28, 16, C.sandstoneLight));

      // Steep-ish pitched terracotta roof on central nave (ridge along local X, tucked into west facade block).
      b.translate(naveMidX, 28, zc, () =>
        b.prismGable(naveLen + 0.4, 11, 17, C.tileRed, { axis: 'x', gableColor: C.sandstoneLight }),
      );

      // Tall buttresses, pinnacles, flying struts and pointed windows on BOTH side walls.
      const bays = 10;
      const step = aisleLen / bays;
      for (let i = 0; i < bays; i++) {
        const wx = xEast + step * (i + 0.5);
        for (const sz of [-1, 1]) {
          const rot = sz > 0 ? 0 : Math.PI;
          // Outer aisle lancet windows (wall z = 2.5 and 38.5).
          lancetWindow(b, wx, 5.2, zc + sz * 18.0, 2.6, 9.6, rot, C.glassDark, C.stoneLight, 1);
          // Clerestory pointed windows (only within clerestory length x ∈ [-34, 38]).
          if (wx < naveEnd - 3)
            lancetWindow(b, wx, 19.0, zc + sz * 8.0, 2.5, 6.4, rot, C.glassDark, C.stoneLight, 1);
        }
      }
      for (let i = 0; i <= bays; i++) {
        const bx = xEast + step * i;
        for (const sz of [-1, 1]) {
          b.translate(bx, 0, zc + sz * 18.3, () => {
            b.box(1.5, 21.2, 1.9, C.sandstoneLight);
            b.translate(0, 21.2, 0, () => b.cylinder(0.78, 3.6, 6, C.stoneLight, { rTop: 0.08 }));
          });
          // Clerestory buttress shaft and flying buttress strut (skip where clerestory has ended).
          if (bx < naveEnd - 0.5) {
            b.translate(bx, 19.5, zc + sz * 8.2, () => b.box(1.1, 8.0, 1.1, C.sandstoneLight));
            b.beam([bx, 21.0, zc + sz * 18.0], [bx, 26.5, zc + sz * 8.2], 0.85, C.sandstoneLight);
          }
        }
      }

      // Polygonal choir apse at east end (-x) with lower ambulatory chapels and tall choir windows.
      b.translate(xEast, 0, zc, () => {
        b.rotateY(Math.PI / 8, () => b.cylinder(17.6, 20, 8, C.sandstone));
        b.rotateY(Math.PI / 8, () =>
          b.translate(0, 20, 0, () => b.cylinder(18.2, 5, 8, C.tileRed, { rTop: 8.8 })),
        );
        b.rotateY(Math.PI / 8, () => b.cylinder(8.4, 28, 8, C.sandstoneLight));
        b.rotateY(Math.PI / 8, () =>
          b.translate(0, 28, 0, () => b.cylinder(9.1, 11.4, 8, C.tileRed, { rTop: 0.3 })),
        );
        for (const [idx, a] of [
          [-1, -Math.PI / 4],
          [0, -Math.PI / 2],
          [-1, -3 * (Math.PI / 4)],
        ]) {
          void idx;
          const apR = 17.6 * Math.cos(Math.PI / 8);
          b.translate(Math.sin(a) * apR, 5.0, Math.cos(a) * apR, () =>
            b.rotateY(a, () => lancetWindow(b, 0, 0, 0, 4.0, 9.5, 0, C.glassDark, C.stoneLight, 2)),
          );
          const upR = 8.4 * Math.cos(Math.PI / 8);
          b.translate(Math.sin(a) * upR, 16.5, Math.cos(a) * upR, () =>
            b.rotateY(a, () => lancetWindow(b, 0, 0, 0, 3.0, 7.4, 0, C.glassDark, C.stoneLight, 1)),
          );
        }
        // Rear apse buttress piers with pinnacle caps on rear facets.
        for (const a of [
          -Math.PI / 2 - Math.PI / 8,
          -Math.PI / 2 + Math.PI / 8,
          -Math.PI / 2 - Math.PI / 4,
          -Math.PI / 2 + Math.PI / 4,
        ]) {
          b.translate(Math.sin(a) * 17.4, 0, Math.cos(a) * 17.4, () =>
            b.cylinder(1.0, 23.5, 6, C.stoneLight, { rTop: 0.1 }),
          );
        }
      });

      // Neo-Gothic west front facade on local +x (facing Pla de la Seu) with deep portals, rose and triangular gable.
      b.translate(xWest, 0, zc, () =>
        b.rotateY(Math.PI / 2, () => {
          // Facade block (faces +z in this rotated frame, outward toward Pla de la Seu).
          b.translate(0, 0, -3, () => b.box(28, 36, 6, C.sandstoneLight));
          b.translate(0, 0, -3, () => b.box(29, 3, 6.6, C.sandstoneDark));
          b.translate(0, 35.4, -3, () => b.box(29.2, 1.0, 6.8, C.stoneLight));
          // Flanking front buttress piers.
          for (const px of [-12.8, 12.8]) {
            b.translate(px, 0, -0.2, () => {
              b.box(2.4, 37, 2.8, C.stoneLight);
              b.translate(0, 37, 0, () => b.cylinder(1.1, 4.5, 6, C.stoneLight, { rTop: 0.08 }));
            });
          }
          // Three deep portals; the central portal carries the tall, densely traceried canopy seen from Pla de la Seu.
          gothicPortal(b, 0, 0.2, 0, 5.6, 7.2, 4.4, 0, C.stoneLight, C.brownDark);
          b.translate(0, 13.8, 0.5, () => b.pediment(9.4, 8.0, 2.2, C.sandstoneLight));
          for (const px of [-8.4, 8.4]) {
            gothicPortal(b, px, 0.2, 0, 3.6, 5.0, 3.0, 0, C.stoneLight, C.brownDark);
            b.translate(px, 10.2, 0.4, () => b.pediment(6.2, 2.4, 1.6, C.sandstoneLight));
            lancetWindow(b, px, 20.0, 0.08, 3.0, 10.2, 0, C.glass, C.stoneLight, 2);
          }
          // The west front has a tall central Gothic window, not a rose: narrow lights and carved vertical tracery.
          for (let i = -9; i <= 9; i++)
            b.translate(i * 1.25, 17.8, 0.1, () => b.box(0.42, 1.7, 0.3, C.sandstoneDark));
          lancetWindow(b, 0, 22.0, 0.08, 5.2, 11.5, 0, C.glassDark, C.stoneLight, 2);
          for (const px of [-3.5, 3.5])
            b.translate(px, 20.5, 0.32, () => b.box(0.55, 15.0, 0.55, C.sandstoneLight));

          // Tall openwork central spire above the west gable: the cathedral's defining front-view silhouette (~90 m).
          b.translate(0, 36.2, -1.1, () => {
            b.prismGable(3.0, 8.0, 28.6, C.sandstoneLight, { axis: 'z', gableColor: C.sandstoneLight });
          });
          b.translate(0, 42.0, -1.1, () => {
            b.rotateY(Math.PI / 8, () => b.cylinder(6.2, 9.0, 8, C.sandstoneLight));
            for (let k = 0; k < 8; k++)
              onOctFace(b, 6.2, k, 1.0, () =>
                lancetWindow(b, 0, 0, 0, 2.1, 6.2, 0, C.glassDark, C.stoneLight, 1),
              );
            b.translate(0, 8.8, 0, () => {
              b.cylinder(6.5, 1.0, 8, C.stoneLight);
              b.translate(0, 1.0, 0, () => {
                b.cylinder(5.9, 32.0, 8, C.sandstoneLight, { rTop: 0.38 });
                for (let k = 0; k < 8; k++) {
                  const a = k * (Math.PI / 4);
                  b.beam(
                    [Math.sin(a) * 5.95, 0, Math.cos(a) * 5.95],
                    [Math.sin(a) * 0.38, 31.8, Math.cos(a) * 0.38],
                    0.5,
                    C.stoneLight,
                  );
                  const px = Math.sin(a) * 6.0;
                  const pz = Math.cos(a) * 6.0;
                  b.translate(px, -0.5, pz, () => b.cylinder(0.48, 10.0, 6, C.stoneLight, { rTop: 0.04 }));
                }
                b.translate(0, 31.4, 0, () => {
                  b.cylinder(0.85, 2.2, 8, C.stoneLight, { rTop: 0.45 });
                  b.translate(0, 2.0, 0, () => b.figure(2.8, C.bronzeDark));
                  b.translate(0, 4.5, 0, () => b.cross(1.6, C.goldDark));
                });
              });
            });
          });

          // Slender neo-Gothic facade turrets with tall stone spires, not defensive conical caps.
          for (const tx of [-15.5, 15.5]) {
            b.translate(tx, 0, -2.6, () => {
              b.box(5.4, 40, 5.4, C.sandstoneLight);
              for (const y of [11, 23, 39]) b.translate(0, y, 0, () => b.box(5.8, 0.6, 5.8, C.stoneLight));
              lancetWindow(b, 0, 25.0, 2.7, 2.0, 10.0, 0, C.glassDark, C.stoneLight, 1);
              b.translate(0, 40, 0, () => {
                b.rotateY(Math.PI / 8, () => b.cylinder(3.5, 6.0, 8, C.sandstoneLight));
                for (let k = 0; k < 8; k += 2)
                  onOctFace(b, 3.5, k, 1.0, () =>
                    lancetWindow(b, 0, 0, 0, 1.25, 4.0, 0, C.glassDark, C.stoneLight, 0),
                  );
                b.translate(0, 6.0, 0, () => b.cylinder(3.3, 10.0, 8, C.sandstoneLight, { rTop: 0.1 }));
                b.translate(0, 16.0, 0, () => b.cross(1.5, C.stoneLight));
              });
            });
          }
        }),
      );

      // Two historic 53 m Gothic bell towers at their exact OSM positions (end of transept near presbytery).
      for (const [tx, tz] of [
        [-6.91, 3.2],
        [-7.52, 38.82],
      ]) {
        b.translate(tx, 0, tz, () => {
          b.box(11.2, 37.5, 11.2, C.sandstoneLight);
          for (const cx of [-1, 1])
            for (const cz of [-1, 1])
              b.translate(cx * 5.2, 0, cz * 5.2, () => b.box(1.4, 37.5, 1.4, C.stoneLight));
          for (const y of [12, 24, 36.5]) b.translate(0, y, 0, () => b.box(11.8, 0.7, 11.8, C.stoneLight));
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            b.rotateY(rot, () => {
              lancetWindow(b, 0, 26.5, 5.6, 2.4, 7.2, 0, C.glassDark, C.stoneLight, 1);
              lancetWindow(b, 0, 12.5, 5.6, 1.8, 5.5, 0, C.glassDark, C.stoneLight, 0);
            });
          }
          // Octagonal belfry stage and pointed cap reaching ~53–54 m.
          b.translate(0, 37.5, 0, () => {
            b.rotateY(Math.PI / 8, () => b.cylinder(6.3, 1.0, 8, C.stoneLight));
            b.translate(0, 1.0, 0, () =>
              b.rotateY(Math.PI / 8, () => b.cylinder(5.5, 9.5, 8, C.sandstoneLight)),
            );
          });
          b.translate(0, 38.5, 0, () => {
            for (let k = 0; k < 8; k++)
              onOctFace(b, 5.5, k, 1.6, () =>
                lancetWindow(b, 0, 0, 0, 2.2, 5.4, 0, C.glassDark, C.stoneLight, 0),
              );
            b.translate(0, 9.5, 0, () => {
              b.rotateY(Math.PI / 8, () => b.cylinder(6.3, 1.0, 8, C.stoneLight));
              b.translate(0, 1.0, 0, () => {
                b.cylinder(5.9, 4.6, 8, C.slate, { rTop: 0.16 });
                b.translate(0, 4.5, 0, () => b.cylinder(0.35, 1.6, 8, C.goldDark, { rTop: 0.08 }));
              });
            });
          });
        });
      }

      // Distinctive octagonal cimborio lantern dome on buttressed drum over first bay behind main facade at OSM part offset.
      const [cx, cz] = [32.61, 20.45];
      b.translate(cx, 0, cz, () => {
        // Base drum embedded in nave roof, main tall octagonal drum above roof.
        b.translate(0, 26.5, 0, () => b.rotateY(Math.PI / 8, () => b.cylinder(8.8, 8.5, 8, C.sandstone)));
        b.translate(0, 33.0, 0, () =>
          b.rotateY(Math.PI / 8, () => b.cylinder(8.1, 14.5, 8, C.sandstoneLight)),
        );
        // Buttress piers on 8 corners of drum + Gothic windows on 8 faces.
        for (let k = 0; k < 8; k++) {
          const a = k * (Math.PI / 4) + Math.PI / 8;
          b.translate(Math.sin(a) * 8.3, 32.5, Math.cos(a) * 8.3, () => b.box(1.2, 15.2, 1.2, C.stoneLight));
          onOctFace(b, 8.1, k, 35.2, () =>
            lancetWindow(b, 0, 0, 0, 2.6, 8.8, 0, C.glassDark, C.stoneLight, 1),
          );
        }
        b.translate(0, 47.5, 0, () => b.rotateY(Math.PI / 8, () => b.cylinder(9.0, 1.2, 8, C.stoneLight)));
        // Pointed terracotta octagonal cimborio roof with 8 ribs, small lantern cupola and cross to ~74 m.
        b.translate(0, 48.7, 0, () => {
          b.cylinder(8.6, 15.5, 8, C.terracotta, { rTop: 0.45 });
          for (let k = 0; k < 8; k++) {
            const a = k * (Math.PI / 4);
            b.beam(
              [Math.sin(a) * 8.55, 0.1, Math.cos(a) * 8.55],
              [Math.sin(a) * 0.45, 15.4, Math.cos(a) * 0.45],
              0.45,
              C.sandstoneLight,
            );
          }
          b.translate(0, 15.0, 0, () => {
            b.rotateY(Math.PI / 8, () => b.cylinder(1.8, 4.4, 8, C.sandstoneLight));
            b.translate(0, 4.2, 0, () => {
              b.cylinder(2.1, 4.2, 8, C.terracotta, { rTop: 0.12 });
              b.translate(0, 4.0, 0, () => b.cross(3.4, C.gold));
            });
          });
        });
      });
    },
  },
  {
    id: 'santa-maria-del-mar',
    cityId: 'barcelona-gotic',
    position: [391.8, -247.8],
    yaw: 2.6223,
    camYaw: 5.2,
    frontYaw: 5.45,
    scaleNote:
      'Catalan Gothic basilica (stepped nave and side-aisle body ~77×35 m) with slender twin octagonal west towers to ~45 m, intricate rose window and deep pointed west portal; roof lantern ~45.5 m.',
    references: [
      {
        title: 'Santa Maria del Mar, Barcelona (built 1329–1383, Catalan Gothic purity of style)',
        url: 'https://en.wikipedia.org/wiki/Santa_Maria_del_Mar,_Barcelona',
      },
      {
        title: 'OSM Basílica de Santa Maria del Mar way 51260215 footprint (35×83 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Long axis along local Z: wide flat west front on -z, apse/east end on +z. Width 35 m across x.
      const zMin = -38,
        zMax = 37;
      const len = zMax - zMin; // 75
      const zMid = (zMin + zMax) * 0.5; // -0.5

      // Lower side aisles (height 21) and taller central nave (height 31) -> stepped Catalan Gothic section.
      for (const sx of [-1, 1]) {
        b.translate(sx * 12.3, 0, zMid, () => {
          b.box(10.4, 21, len, C.sandstone);
          b.translate(0, 21, 0, () => b.prismGable(len, 4.2, 10.6, C.tileRed, { axis: 'z' }));
          b.translate(0, 20.5, 0, () => b.box(10.9, 0.7, len, C.sandstoneLight));
        });
      }
      b.translate(0, 0, zMid, () => b.box(14.4, 31, len, C.sandstoneLight));
      b.translate(0, 30.3, zMid, () => b.box(15.0, 0.8, len, C.sandstone));
      b.translate(0, 31, zMid, () =>
        b.prismGable(len, 7.8, 15.2, C.tileRed, { axis: 'z', gableColor: C.sandstoneLight }),
      );

      // Heavy octagonal buttress piers with pinnacle caps between bays along BOTH side walls + tall pointed windows.
      const bays = 9;
      const step = len / bays;
      for (let i = 0; i < bays; i++) {
        const wz = zMin + step * (i + 0.5);
        for (const sx of [-1, 1]) {
          lancetWindow(
            b,
            sx * 17.5,
            5.8,
            wz,
            2.8,
            10.2,
            sx > 0 ? Math.PI / 2 : -Math.PI / 2,
            C.glassDark,
            C.sandstoneLight,
            1,
          );
          lancetWindow(
            b,
            sx * 7.2,
            22.0,
            wz,
            2.2,
            6.0,
            sx > 0 ? Math.PI / 2 : -Math.PI / 2,
            C.glassDark,
            C.sandstoneLight,
            1,
          );
        }
      }
      for (let i = 0; i <= bays; i++) {
        const bz = zMin + step * i;
        if (bz < zMin + 2 || bz > zMax - 1.5) continue;
        for (const sx of [-1, 1]) {
          b.translate(sx * 18.0, 0, bz, () =>
            b.rotateY(Math.PI / 8, () => {
              b.cylinder(1.65, 22.2, 8, C.sandstone);
              b.translate(0, 22.2, 0, () => b.cylinder(1.2, 4.2, 8, C.sandstoneLight, { rTop: 0.12 }));
            }),
          );
          // Upper flying strut and clerestory buttress.
          b.translate(sx * 7.5, 20.5, bz, () => b.box(1.1, 10.5, 1.1, C.sandstone));
          b.beam([sx * 17.6, 20.8, bz], [sx * 7.4, 28.6, bz], 0.85, C.sandstone);
        }
      }

      // East end wall detail (tall choir lancets + corner buttresses) — no blank wall.
      for (const wx of [-4.6, 0, 4.6])
        lancetWindow(b, wx, 9.0, zMax, 2.8, 14, 0, C.glassDark, C.sandstoneLight, 1);
      for (const wx of [-11.5, 11.5])
        lancetWindow(b, wx, 6.0, zMax, 2.4, 9.5, 0, C.glassDark, C.sandstoneLight, 1);
      for (const bx of [-17, -7.2, 7.2, 17])
        b.translate(bx, 0, zMax + 0.4, () => b.box(1.5, bx === -17 || bx === 17 ? 23 : 31, 1.5, C.sandstone));

      // Wide flat west front facade at local -z (front wall face at z = -39.2) with huge rose window and wide portal.
      b.translate(0, 0, -38.0, () => b.box(35.2, 32, 2.4, C.sandstone));
      b.translate(0, 31.6, -38.0, () => b.box(35.8, 1.2, 3.4, C.sandstoneLight));
      b.translate(0, 32.8, -38.0, () => b.parapet(35.2, 2.8, 1.2, 0.5, C.sandstoneLight));
      // Small low-pitched stone gable behind flat parapet tying to nave roof.
      b.translate(0, 33.0, -37.5, () =>
        b.pediment(15.2, 5.2, 2.4, C.sandstoneLight, { trimColor: C.sandstone }),
      );

      // Multi-archivolt wide pointed portal: 3 concentric pointed arch rings stepping outward in front of wall (-39.2).
      const archRings = [
        { w: 12.2, ow: 8.6, z: -39.68, h: 13.6, sy: 7.4, ar: 3.4 },
        { w: 9.8, ow: 6.4, z: -39.28, h: 13.0, sy: 7.15, ar: 3.25 },
        { w: 7.6, ow: 4.4, z: -38.88, h: 12.5, sy: 6.9, ar: 3.1 },
      ];
      for (const r of archRings) {
        b.translate(0, 0, r.z, () =>
          b.archWall(r.w, r.h, 1.0, r.ow, r.sy, r.ar, C.sandstoneLight, {
            shape: 'pointed',
            segments: 14,
            trimColor: C.sandstone,
          }),
        );
      }
      // Dark recessed wooden double doors visible inside the innermost arch opening (front at z=-39.25 vs wall -39.2).
      b.translate(0, 0, -39.05, () => {
        b.box(4.8, 10.6, 0.4, C.brownDark);
        b.translate(0, 0, -0.22, () => b.box(0.26, 9.8, 0.12, C.bronzeDark));
      });
      // Intricate flowing rose tracery and the tall ornamental canopy over the recessed portal.
      traceriedRose(b, 0, 23.4, -39.22, Math.PI, 6.3);
      b.translate(0, 13.2, -39.75, () =>
        b.rotateY(Math.PI, () => b.pediment(9.0, 4.8, 1.8, C.sandstoneLight, { trimColor: C.stoneLight })),
      );
      for (const px of [-7.1, 7.1]) {
        b.translate(px, 0, -39.55, () => {
          b.box(1.0, 33.2, 1.15, C.sandstoneLight);
          b.translate(0, 33.2, 0, () => b.cylinder(0.72, 5.5, 6, C.sandstoneLight, { rTop: 0.04 }));
        });
      }
      // Four narrow facade lights flank the portal; their tall stone mullions echo the west-front buttresses.
      for (const wx of [-14.0, -10.0, 10.0, 14.0])
        lancetWindow(b, wx, 7.0, -39.22, 2.0, 9.5, Math.PI, C.glass, C.sandstoneLight, 1);
      for (const wx of [-12.8, 12.8])
        lancetWindow(b, wx, 18.0, -39.22, 2.1, 7.5, Math.PI, C.glassDark, C.sandstoneLight, 1);

      // Slender octagonal west towers with three belfry tiers and small openwork crowns (not broad fortress drums).
      for (const [towerIndex, tx] of [-13.6, 13.6].entries()) {
        b.translate(tx, 0, -34.6, () => {
          const r = 3.65;
          b.rotateY(Math.PI / 8, () => {
            b.cylinder(r, 38.5, 8, C.sandstone);
            for (const y of [13.5, 23.5, 30.0, 38.0])
              b.translate(0, y, 0, () => b.cylinder(r + 0.25, 0.45, 8, C.sandstoneLight));
          });
          for (let k = 0; k < 8; k++) {
            const a = k * (Math.PI / 4) + Math.PI / 8;
            b.translate(Math.sin(a) * (r - 0.12), 0, Math.cos(a) * (r - 0.12), () =>
              b.rotateY(a, () => b.box(0.5, 38.2, 0.55, C.sandstoneLight)),
            );
            for (const [wy, wh] of [
              [14.5, 6.5],
              [24.5, 5.2],
              [31.0, 5.8],
            ])
              onOctFace(b, r, k, wy, () =>
                lancetWindow(b, 0, 0, 0, 1.35, wh, 0, C.glassDark, C.sandstoneLight, 0),
              );
            onOctFace(b, r, k, 4.5, () => b.box(0.45, 2.0, 0.2, C.glassDark));
          }
          b.translate(0, 38.5, 0, () => {
            b.rotateY(Math.PI / 8, () => {
              b.cylinder(3.95, 0.65, 8, C.sandstoneLight);
              b.translate(0, 0.65, 0, () => b.cylinder(3.35, 2.4, 8, C.sandstone));
              b.translate(0, 3.05, 0, () => b.cylinder(3.9, 0.55, 8, C.sandstoneLight));
            });
            for (let k = 0; k < 8; k++) {
              const a = k * (Math.PI / 4);
              b.translate(Math.sin(a) * 3.35, 3.5, Math.cos(a) * 3.35, () =>
                b.cylinder(0.32, 1.5, 6, C.sandstoneLight, { rTop: 0.03 }),
              );
            }
            if (towerIndex === 1)
              b.translate(0, 3.6, 0, () => {
                b.cylinder(0.12, 3.0, 8, C.bronzeDark, { rTop: 0.06 });
                b.translate(0, 2.4, 0, () => b.cross(1.0, C.goldDark));
              });
          });
        });
      }

      // Small octagonal lantern on roof (embedded in ridge, with windows and terracotta cap to ~45 m).
      b.translate(0, 34.0, 5.0, () => {
        b.rotateY(Math.PI / 8, () => b.cylinder(3.5, 7.4, 8, C.sandstoneLight));
        b.translate(0, 7.4, 0, () => b.rotateY(Math.PI / 8, () => b.cylinder(3.9, 0.6, 8, C.sandstoneLight)));
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2);
          b.translate(Math.sin(a) * 3.28, 3.4, Math.cos(a) * 3.28, () =>
            b.rotateY(a, () => b.box(1.2, 2.6, 0.3, C.glassDark)),
          );
        }
        b.translate(0, 8.0, 0, () => {
          b.pyramid(7.6, 2.4, 7.6, C.tileRed);
          b.translate(0, 2.2, 0, () => b.cross(1.3, C.gold));
        });
      });
    },
  },
  {
    id: 'palau-generalitat-barcelona',
    cityId: 'barcelona-gotic',
    position: [-59.9, -145.8],
    yaw: 0.844,
    camYaw: 0.62,
    frontYaw: 0.844,
    scaleNote:
      'Gothic/Renaissance palazzo block (~35×32 m, matching BLD1 block 37×41 m) with Renaissance eight-bay columned balcony facade, low concealed roof, stone balustrade and Catalan flag (~32 m).',
    references: [
      {
        title:
          'Palace of the Generalitat of Catalonia (medieval palace still functioning as a seat of government)',
        url: 'https://en.wikipedia.org/wiki/Palace_of_the_Generalitat_of_Catalonia',
      },
      {
        title: 'OSM building block footprint centre (-59.9, -145.8), 37×41 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const W = 34,
        D = 30,
        top = 20;
      b.box(W + 1, 3.5, D + 1, C.sandstoneDark);
      b.translate(0, 3.5, 0, () => b.box(W, top - 3.5, D, C.sandstone));
      for (const y of [3.5, 11.6, top - 0.6]) {
        b.translate(0, y, 0, () => b.box(W + 0.9, 0.7, D + 0.9, C.sandstoneLight));
      }
      b.translate(0, top, 0, () => b.box(W + 1.2, 1.0, D + 1.2, C.stoneLight));

      // Low concealed roof behind the Renaissance balustrade and flagpole.
      b.translate(0, top + 1.0, 0, () => {
        b.hipRoof(W - 0.4, 4.8, D - 0.4, C.slateLight);
        b.parapet(W + 0.8, D + 0.8, 0.45, 0.45, C.stoneLight);
        for (let x = -16; x <= 16; x += 0.8)
          b.translate(x, 0.45, D / 2 + 0.15, () => b.box(0.22, 1.05, 0.24, C.stoneLight));
        b.translate(0, 1.5, D / 2 + 0.15, () => b.box(W + 0.6, 0.25, 0.45, C.stoneLight));
      });

      // Gothic windows and corner details on back and both side walls (plus outer front wings) — all 4 sides detailed.
      for (let i = -3; i <= 3; i++) {
        const x = i * 4.4;
        lancetWindow(b, x, 5.0, -D / 2, 2.0, 5.2, Math.PI, C.glassDark, C.sandstoneLight, 0);
        lancetWindow(b, x, 12.8, -D / 2, 2.0, 5.0, Math.PI, C.glassDark, C.sandstoneLight, 0);
      }
      for (let j = -2; j <= 2; j++) {
        const z = j * 4.8;
        for (const sx of [-1, 1]) {
          lancetWindow(
            b,
            sx * (W / 2),
            5.0,
            z,
            2.0,
            5.2,
            sx * (Math.PI / 2),
            C.glassDark,
            C.sandstoneLight,
            0,
          );
          lancetWindow(
            b,
            sx * (W / 2),
            12.8,
            z,
            2.0,
            5.0,
            sx * (Math.PI / 2),
            C.glassDark,
            C.sandstoneLight,
            0,
          );
        }
      }
      // Crenellated corner details on back corners (small buttress turret caps attached to cornice corners).
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          b.translate(sx * (W / 2 - 0.4), 4, sz * (D / 2 - 0.4), () =>
            b.box(1.6, 17.2, 1.6, C.sandstoneLight),
          );
          b.translate(sx * (W / 2 - 0.4), top + 1.0, sz * (D / 2 - 0.4), () =>
            b.cylinder(1.0, 2.8, 6, C.sandstoneLight, { rTop: 0.12 }),
          );
        }

      // Renaissance front: eight regular bays, small ground/attic lights and tall pedimented piano-nobile windows.
      const frontBays = [-14.2, -10.15, -6.1, -2.05, 2.05, 6.1, 10.15, 14.2];
      for (const wx of frontBays) {
        if (Math.abs(wx) > 3) winFramed(b, wx, 5.0, D / 2, 1.55, 2.4, 0, C.stoneLight, C.glassDark);
        winFramed(b, wx, 11.5, D / 2, 2.0, 4.7, 0, C.stoneLight, C.glass);
        b.translate(wx, 16.6, D / 2 + 0.18, () =>
          b.pediment(3.0, 1.1, 0.65, C.sandstoneLight, { trimColor: C.stoneLight }),
        );
        winFramed(b, wx, 18.1, D / 2, 1.45, 1.0, 0, C.stoneLight, C.glassDark);
      }
      for (const px of [-16.4, -8.1, 8.1, 16.4])
        b.translate(px, 3.5, D / 2 + 0.1, () => b.box(0.85, 16.5, 0.55, C.stoneLight));

      // Single central arched entrance with paired columns on either side, supporting the statue-niche balcony.
      b.translate(0, 3.5, 15.12, () => b.box(5.4, 6.8, 0.35, C.brownDark));
      b.translate(0, 3.5, 15.55, () =>
        b.archWall(8.2, 7.2, 1.0, 4.1, 4.3, 1.8, C.sandstoneLight, { trimColor: C.stoneLight }),
      );
      for (const cx of [-4.2, -2.8, 2.8, 4.2])
        b.translate(cx, 3.5, 16.15, () =>
          b.column(0.48, 6.7, C.sandstoneLight, { segments: 12, baseColor: C.stoneLight }),
        );
      b.translate(0, 10.2, 15.9, () => b.box(11.8, 0.7, 2.8, C.stoneLight));
      for (let i = -9; i <= 9; i++)
        b.translate(i * 0.58, 10.9, 17.05, () => b.box(0.2, 0.9, 0.22, C.stoneLight));
      b.translate(0, 11.8, 17.05, () => b.box(11.2, 0.22, 0.38, C.stoneLight));
      // Central sculptural niche between the two balcony windows, as on the Plaça de Sant Jaume facade.
      b.translate(0, 11.65, 15.14, () => {
        b.box(1.8, 4.3, 0.3, C.sandstoneDark);
        b.translate(0, 0.25, 0.28, () => b.figure(3.1, C.stoneLight));
        b.translate(0, 4.1, 0.18, () => b.pediment(2.5, 1.0, 0.65, C.sandstoneLight));
      });

      // The photographed Renaissance facade has a flag above a low roof balustrade,
      // not a cathedral-like tiled cupola.
      b.translate(0, 25.2, 0, () => {
        b.box(3.2, 0.55, 3.2, C.stoneLight);
        b.translate(0, 0.55, 0, () => {
          b.cylinder(0.12, 5.8, 8, C.bronzeDark, { rTop: 0.06 });
          b.translate(1.45, 4.35, 0, () => {
            b.box(2.9, 1.45, 0.12, C.gold);
            for (const fy of [0.18, 0.72, 1.26])
              b.translate(0, fy, 0.07, () => b.box(2.9, 0.18, 0.08, C.tileRed));
          });
        });
      });
    },
  },
  {
    id: 'palau-guell',
    cityId: 'barcelona-gotic',
    position: [-260.45, 309.89],
    yaw: -0.6507,
    camYaw: -1.98,
    frontYaw: -2.18,
    scaleNote:
      'Gaudí mansion block (23×24 m footprint) with parabolic entrance arches and distinctive mosaic-clad rooftop chimneys/mushroom spires (~37 m).',
    references: [
      {
        title:
          'Palau Güell (designed by Antoni Gaudí, built 1886–1888, parabolic front arch, UNESCO World Heritage)',
        url: 'https://en.wikipedia.org/wiki/Palau_G%C3%BCell',
      },
      { title: 'OSM Palau Güell way 166565579 footprint (24×27 m)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Rotate so group +z is the Carrer Nou de la Rambla front (outer local -x) with two parabolic portals.
      b.rotateY(-Math.PI / 2, () => {
        // Grey Catalan ashlar with dense horizontal courses and a darker rusticated base, as on Carrer Nou de la Rambla.
        b.box(22.6, 4.2, 22.6, C.tanDark);
        b.translate(0, 4.2, 0, () => b.box(22, 19.3, 22, C.greyMid));
        for (let y = 6.4; y <= 22.0; y += 2.2) {
          b.translate(0, y, 0, () => b.box(22.18, 0.26, 22.18, y % 4.4 < 1 ? C.greyLight : C.stoneLight));
        }
        b.translate(0, 4.2, 0, () => b.box(22.6, 0.5, 22.6, C.greyLight));
        b.translate(0, 12.6, 0, () => b.box(22.5, 0.55, 22.5, C.greyLight));
        b.translate(0, 23.0, 0, () => b.box(22.8, 0.8, 22.8, C.stoneLight));

        // Two tall parabolic entrance portals on front facade (+z group face at z=11).
        for (const ax of [-4.7, 4.7]) parabolicPortal(b, ax, 11.0, 5.2, 10.6);
        // Deep continuous corbelled balcony above the two portals.
        b.translate(0, 11.6, 11.35, () => {
          b.box(19.2, 0.65, 1.8, C.greyLight);
          for (let i = -22; i <= 22; i++)
            b.translate(i * 0.42, 0.65, 0.7, () => b.box(0.1, 1.0, 0.1, C.dark));
          b.translate(0, 1.65, 0.7, () => b.box(18.8, 0.14, 0.2, C.dark));
        });

        // Palau Güell's identifying long projecting window gallery, with dense stone mullions and iron grilles.
        b.translate(0, 12.9, 11.45, () => {
          b.box(18.8, 8.0, 1.65, C.greyMid);
          b.translate(0, 0.65, 0.86, () => b.box(17.8, 6.45, 0.18, C.glassDark));
          for (let i = -10; i <= 10; i++) {
            const x = i * 0.84;
            b.translate(x, 0.45, 1.02, () => {
              b.box(0.18, 6.85, 0.28, C.stoneLight);
              b.translate(0, 5.9, 0.08, () => b.box(0.42, 0.42, 0.18, C.greyLight));
            });
          }
          for (const gy of [1.1, 3.0, 5.0])
            b.translate(0, gy, 1.18, () => b.box(17.9, 0.12, 0.12, C.bronzeDark));
          for (const sx of [-1, 1]) {
            b.translate(sx * 9.4, 0.7, 0, () => b.box(0.18, 6.2, 1.35, C.glassDark));
            for (const z of [-0.45, 0.25])
              b.translate(sx * 9.52, 0.6, z, () => b.box(0.18, 6.6, 0.16, C.stoneLight));
          }
          b.translate(0, 8.0, 0, () => b.box(19.4, 0.55, 2.0, C.stoneLight));
        });
        for (const wx of [-6.2, 0, 6.2]) winFramed(b, wx, 21.0, 11.0, 1.5, 1.8, 0, C.greyLight, C.glassDark);
        for (let i = -2; i <= 2; i++) {
          const x = i * 4.2;
          for (const [wy, wh] of [
            [6.2, 4.8],
            [14.2, 5.8],
          ]) {
            winFramed(b, x, wy, -11.0, 2.1, wh, Math.PI, C.greyLight, C.glassDark);
            // Wrought-iron juliet balcony rail on back windows.
            b.translate(x, wy - 0.1, -11.45, () => {
              b.box(2.7, 0.16, 0.9, C.stoneLight);
              for (let k = -3; k <= 3; k++)
                b.translate(k * 0.4, 0.16, -0.32, () => b.box(0.1, 1.0, 0.1, C.dark));
              b.translate(0, 1.16, -0.32, () => b.box(2.6, 0.14, 0.16, C.dark));
            });
          }
        }
        // Side walls windows with balconies on both flanks (group x = ±11).
        for (const sx of [-1, 1]) {
          for (let j = -2; j <= 2; j++) {
            const z = j * 4.2;
            for (const [wy, wh] of [
              [6.2, 4.8],
              [14.2, 5.8],
            ]) {
              winFramed(b, sx * 11.0, wy, z, 2.0, wh, sx * (Math.PI / 2), C.greyLight, C.glassDark);
            }
            // Balcony ledge on middle floor.
            b.translate(sx * 11.4, 13.6, z, () => {
              b.box(0.8, 0.3, 2.9, C.greyLight);
              for (let k = -3; k <= 3; k++)
                b.translate(sx * 0.28, 0.3, k * 0.42, () => b.box(0.1, 1.0, 0.1, C.dark));
              b.translate(sx * 0.28, 1.3, 0, () => b.box(0.16, 0.14, 2.8, C.dark));
            });
          }
        }

        // Stepped stone roof parapet with irregular merlons, beneath the trencadís chimney forest.
        b.translate(0, 23.8, 0, () => {
          b.box(21.8, 0.5, 21.8, C.terracotta);
          b.parapet(22.6, 22.6, 1.5, 0.5, C.greyMid);
          for (let i = -5; i <= 5; i++) {
            const p = i * 2.0;
            for (const s of [-1, 1]) {
              for (const [px, pz] of [
                [p, s * 11.05],
                [s * 11.05, p],
              ]) {
                const h = 0.75 + (Math.abs(i) % 3) * 0.28;
                b.translate(px, 1.5, pz, () => {
                  b.box(0.95, h, 0.85, C.greyLight);
                  b.translate(0, h, 0, () => b.pyramid(1.05, 0.65, 0.95, C.stoneLight));
                });
              }
            }
          }
        });

        // ~18 colourful Gaudí trencadís chimneys on proper shafts rooted IN the roof deck (base at y=24.0) with varied caps.
        const roofY = 24.0;
        const capsPalette = [C.copperBlue, C.ochrePale, C.terracotta, C.patina, C.cream, C.copperBright];
        const shaftPalette = [C.greyLight, C.ochre, C.sandstoneLight, C.terracotta, C.cream];
        const positions = [
          [-8, -8, 6.5],
          [-3.5, -8.5, 7.6],
          [1.2, -8.2, 6.2],
          [6.0, -8.4, 8.0],
          [8.6, -4.2, 6.8],
          [-8.5, -2.6, 7.4],
          [-3.6, -2.8, 9.2],
          [0.8, -2.5, 9.6],
          [4.8, -2.2, 8.6],
          [-8.2, 2.8, 6.2],
          [-3.2, 2.6, 7.8],
          [1.6, 3.0, 7.0],
          [6.4, 3.2, 7.6],
          [8.6, 7.8, 6.4],
          [3.2, 8.0, 6.8],
          [-1.8, 7.8, 7.4],
          [-7.4, 8.2, 6.0],
          [8.2, 0.2, 6.5],
        ];
        positions.forEach(([x, z, h], i) => {
          const sCol = shaftPalette[i % shaftPalette.length];
          const cCol = capsPalette[i % capsPalette.length];
          const cCol2 = capsPalette[(i + 2) % capsPalette.length];
          const r = i % 3 === 0 ? 1.15 : 1.0;
          b.translate(x, roofY, z, () => {
            // Square base plinth of shaft on roof deck (embedded 0.2 m into deck).
            b.box(r * 2.3, 0.8, r * 2.3, C.sandstoneDark);
            // Shaft (alternating square and octagonal cylinders).
            if (i % 2 === 0) b.translate(0, 0.5, 0, () => b.box(r * 1.7, h, r * 1.7, sCol));
            else b.translate(0, 0.5, 0, () => b.cylinder(r, h, 8, sCol));
            const topY = 0.5 + h - 0.3; // cap overlaps shaft top by 0.3 m -> zero gap
            // Lighter mosaic band rings on the shaft (collars hugging shaft).
            for (const by of [0.5 + h * 0.32, 0.5 + h * 0.68]) {
              b.translate(0, by, 0, () => b.cylinder(r * 1.16, 0.42, 8, C.cream));
            }
            b.translate(0, topY - 0.3, 0, () => {
              const style = i % 3;
              if (style === 0) {
                // Bulbous onion dome cap with neck collar and finial.
                b.translate(0, 0, 0, () => b.cylinder(r * 1.18, 0.45, 10, C.cream));
                b.translate(0, 0.4, 0, () => b.dome(r * 1.34, 2.4, 12, cCol, { style: 'onion' }));
                b.translate(0, 2.7, 0, () => b.cylinder(0.3, 0.6, 8, cCol2, { rTop: 0.08 }));
              } else if (style === 1) {
                // Mushroom cone cap on wide ceramic collar disc.
                b.cylinder(r * 1.42, 0.5, 12, C.cream);
                b.translate(0, 0.45, 0, () => {
                  b.cylinder(r * 1.3, 2.4, 12, cCol, { rTop: 0.26 });
                  b.translate(0, 0.8, 0, () => b.cylinder(r * 0.95, 0.36, 12, C.ochrePale));
                  b.translate(0, 2.3, 0, () => b.cylinder(0.28, 0.55, 8, C.gold, { rTop: 0.06 }));
                });
              } else {
                // Helmet hemisphere cap with mosaic band ring and little crown finial.
                b.cylinder(r * 1.18, 0.5, 10, C.ochrePale);
                b.translate(0, 0.45, 0, () => {
                  b.dome(r * 1.26, 2.2, 12, cCol);
                  b.translate(0, 0.4, 0, () => b.cylinder(r * 1.22, 0.28, 12, C.cream));
                  b.translate(0, 2.1, 0, () => b.cylinder(0.3, 0.7, 8, cCol2, { rTop: 0.1 }));
                });
              }
            });
          });
        });
      });
    },
  },
  {
    id: 'columbus-monument-barcelona',
    cityId: 'barcelona-gotic',
    position: [35.34, 644.76],
    yaw: 0,
    camYaw: 0.524,
    frontYaw: 0.524,
    scaleNote:
      '60 m monument (verified Wikipedia height 60 m) with octagonal stepped plinth, sculptured pedestal buttresses, fluted reddish column shaft, bronze Corinthian capital and pointing Columbus statue.',
    references: [
      {
        title: 'Columbus Monument, Barcelona (60 m monument built for 1888 Exposición Universal)',
        url: 'https://en.wikipedia.org/wiki/Columbus_Monument,_Barcelona',
      },
      { title: 'OSM Monument a Colom way 126451774 footprint centre', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Octagonal stepped stone plinth (all bases grounded at y=0).
      b.cylinder(11, 1.6, 8, C.sandstoneDark);
      b.translate(0, 1.6, 0, () => b.cylinder(9.6, 1.5, 8, C.sandstone));
      b.translate(0, 3.1, 0, () => b.cylinder(8.2, 2.2, 8, C.sandstoneLight));

      // 8 small bronze lion / allegorical sculpture accents attached around base on the step ledge at y=3.1.
      for (let k = 0; k < 8; k++) {
        const a = k * (Math.PI / 4);
        b.translate(Math.sin(a) * 7.3, 3.1, Math.cos(a) * 7.3, () =>
          b.rotateY(a, () => {
            if (k % 2 === 0) {
              // Stylised bronze lion: 4 legs on plinth step, body, chest and mane head.
              for (const lx of [-0.42, 0.42])
                for (const lz of [-0.65, 0.65])
                  b.translate(lx, 0, lz, () => b.box(0.3, 0.85, 0.3, C.bronzeDark));
              b.translate(0, 0.8, 0, () => {
                b.box(1.05, 0.85, 2.1, C.bronzeDark);
                b.translate(0, 0.25, 0.95, () => b.box(0.95, 0.95, 0.85, C.bronzeDark));
                b.translate(0, 0.55, 1.4, () => b.box(0.65, 0.5, 0.45, C.bronzeDark));
              });
            } else {
              b.box(1.8, 2.4, 1.8, C.sandstoneLight);
              b.translate(0, 2.4, 0, () => b.figure(3.1, C.sandstoneLight));
            }
          }),
        );
      }

      // Octagonal pedestal drum (rotated PI/8 so flat faces face cardinal directions) with 4 bronze heraldic plaques.
      b.translate(0, 5.3, 0, () => {
        b.rotateY(Math.PI / 8, () => {
          b.cylinder(6.0, 0.6, 8, C.stoneLight);
          b.translate(0, 0.6, 0, () => b.cylinder(5.5, 6.8, 8, C.sandstone));
          b.translate(0, 7.4, 0, () => b.cylinder(6.1, 0.8, 8, C.stoneLight));
        });
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2);
          const ap = 5.5 * Math.cos(Math.PI / 8);
          b.translate(Math.sin(a) * ap, 2.0, Math.cos(a) * ap, () =>
            b.rotateY(a, () => {
              b.box(3.4, 3.6, 0.28, C.bronzeDark);
              b.translate(0, 0.4, 0.28, () => b.box(2.6, 2.8, 0.14, C.patinaDark));
              // Heraldic cross relief on plaque.
              b.translate(0, 0.7, 0.42, () => b.box(0.32, 2.1, 0.1, C.goldDark));
              b.translate(0, 1.5, 0.42, () => b.box(1.4, 0.32, 0.1, C.goldDark));
            }),
          );
        }
      });

      // Sloping pedestal buttresses and upper allegorical figures break up the tall stone base.
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const s = Math.sin(a),
          c = Math.cos(a);
        b.beam([s * 7.2, 5.0, c * 7.2], [s * 3.5, 14.2, c * 3.5], 1.55, C.sandstoneLight);
        if (k % 2 === 1)
          b.translate(s * 5.7, 8.0, c * 5.7, () => b.rotateY(a, () => b.figure(3.4, C.stoneLight)));
      }

      // Column base moulding and tapered shaft to capital at ~50 m.
      b.translate(0, 13.5, 0, () => {
        b.cylinder(3.7, 1.0, 16, C.stoneLight);
        b.translate(0, 1.0, 0, () => {
          b.cylinder(3.2, 1.2, 16, C.sandstoneLight);
          b.translate(0, 1.2, 0, () => {
            b.cylinder(2.65, 34.0, 24, C.terracotta, { rTop: 2.12 }); // shaft y 15.7..49.7
            for (let k = 0; k < 24; k++) {
              const a = (k / 24) * Math.PI * 2;
              b.beam(
                [Math.sin(a) * 2.66, 0.25, Math.cos(a) * 2.66],
                [Math.sin(a) * 2.13, 33.7, Math.cos(a) * 2.13],
                0.13,
                C.ochre,
              );
            }
            b.translate(0, 34.0, 0, () => {
              // Dark bronze Corinthian capital with flared volutes, distinct from the reddish shaft.
              b.cylinder(2.45, 0.8, 16, C.bronzeDark);
              b.translate(0, 0.8, 0, () => b.cylinder(2.35, 1.8, 16, C.bronzeDark, { rTop: 3.2 }));
              for (let k = 0; k < 8; k++) {
                const a = k * (Math.PI / 4);
                b.translate(Math.sin(a) * 2.95, 0.9, Math.cos(a) * 2.95, () =>
                  b.rotateY(a, () => b.box(0.85, 1.4, 0.85, C.patinaDark)),
                );
              }
              b.translate(0, 2.6, 0, () => {
                b.cylinder(3.35, 0.8, 16, C.bronzeDark); // statue platform top at abs 53.9
                // Clearer, taller standing Columbus statue (~6 m) with raised pointing arm to ~60 m.
                b.translate(0, 0.8, 0, () => {
                  // Legs on platform.
                  b.translate(-0.62, 0, 0, () => b.box(0.85, 2.5, 1.0, C.bronzeDark));
                  b.translate(0.62, 0, 0, () => b.box(0.85, 2.5, 1.0, C.bronzeDark));
                  // Coat torso and shoulders/cape.
                  b.translate(0, 2.2, 0, () => b.box(2.45, 3.1, 1.55, C.bronzeDark));
                  b.translate(0, 4.6, 0, () => b.box(2.9, 1.0, 1.85, C.bronzeDark));
                  // Head and hat.
                  b.translate(0, 5.2, 0, () => b.cylinder(0.58, 1.05, 8, C.bronzeDark, { rTop: 0.5 }));
                  b.translate(0, 6.1, 0, () => b.cylinder(0.92, 0.2, 8, C.bronzeDark));
                  b.translate(0, 6.3, 0, () => b.cylinder(0.58, 0.35, 8, C.bronzeDark, { rTop: 0.42 }));
                  // Outstretched pointing right arm + finger pointing seaward in a clear 3/4 silhouette direction.
                  b.beam([1.15, 4.8, 0.1], [3.3, 5.8, 1.5], 0.66, C.bronzeDark);
                  b.beam([3.25, 5.8, 1.5], [4.3, 6.05, 2.15], 0.34, C.bronzeDark);
                  // Left arm bent holding scroll across chest.
                  b.beam([-1.2, 4.6, 0], [-0.3, 3.4, 0.95], 0.58, C.bronzeDark);
                  b.translate(-0.3, 3.3, 1.0, () => b.cylinder(0.28, 1.2, 8, C.bronzeDark));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'palau-de-la-musica',
    cityId: 'barcelona-gotic',
    position: [-178.38, -666.7],
    yaw: 2.313,
    camYaw: 2.08,
    frontYaw: 2.313,
    scaleNote:
      'Catalan modernista concert hall (~36×30 m core block) with brick-and-mosaic arched windows, deep ground arcade, sculptured corner balcony and open corner lantern (~38 m); shallow glazed roof skylight.',
    references: [
      {
        title: 'Palau de la Música Catalana (designed by Lluís Domènech i Montaner, built 1905–1908)',
        url: 'https://en.wikipedia.org/wiki/Palau_de_la_M%C3%BAsica_Catalana',
      },
      {
        title: 'OSM Palau de la Música Catalana way 377216661 footprint',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      const W = 34,
        D = 28,
        top = 23.5;
      b.box(W + 2, 2.5, D + 2, C.brickDark);
      b.translate(0, 2.5, 0, () => b.box(W, top - 2.5, D, C.brick));

      // Decorative mosaic ceramic tile cornice bands and pilaster strips on all 4 sides.
      for (const [y, h, col] of [
        [3.0, 0.6, C.ochrePale],
        [19.6, 0.55, C.copperBlue],
        [21.0, 0.75, C.ochreLight],
        [top - 0.4, 0.8, C.gold],
      ]) {
        b.translate(0, y, 0, () => b.box(W + 0.6, h, D + 0.6, col));
      }

      // Large concert hall arched window bays with mullion columns on front AND side facades (and rear).
      for (const wx of [-10.8, -5.4, 0, 5.4, 10.8]) {
        archedBayWindow(b, wx, 9.0, D / 2, 3.0, 9.0, 0, C.terracotta, C.ochrePale, C.glass);
        // Upper decorative mosaic roundel / small attic window above main arch.
        winFramed(b, wx, 19.0, D / 2 + 0.1, 1.8, 1.4, 0, C.ochreLight, C.copperBright);
      }
      for (const sx of [-1, 1]) {
        for (const wz of [-8.4, -2.8, 2.8, 8.4]) {
          archedBayWindow(
            b,
            sx * (W / 2),
            9.0,
            wz,
            3.0,
            9.0,
            sx * (Math.PI / 2),
            C.terracotta,
            C.ochrePale,
            C.glass,
          );
          winFramed(
            b,
            sx * (W / 2 + 0.1),
            19.0,
            wz,
            1.8,
            1.4,
            sx * (Math.PI / 2),
            C.ochreLight,
            C.copperBright,
          );
        }
      }
      for (const wx of [-10.8, -5.4, 0, 5.4, 10.8]) {
        archedBayWindow(b, wx, 9.0, -D / 2, 3.0, 9.0, Math.PI, C.terracotta, C.ochrePale, C.glass);
      }
      // Terracotta pilasters between bays on all sides.
      for (const px of [-14.5, -8.1, -2.7, 2.7, 8.1, 14.5]) {
        for (const sz of [-1, 1])
          b.translate(px, 2.5, sz * (D / 2 + 0.15), () => b.box(0.9, top - 2.5, 0.45, C.terracotta));
      }
      for (const pz of [-12.4, -5.6, 0, 5.6, 12.4]) {
        for (const sx of [-1, 1])
          b.translate(sx * (W / 2 + 0.15), 2.5, pz, () => b.box(0.45, top - 2.5, 0.9, C.terracotta));
      }

      // Deep street-level arches around the rounded corner, with dark recessed entrances and mosaic-covered piers.
      for (const ax of [-8.0, 8.0]) {
        b.translate(ax, 2.5, D / 2 + 0.02, () => b.box(7.4, 6.5, 0.3, C.brownDark));
        b.translate(ax, 2.5, D / 2 + 0.55, () =>
          b.archWall(11.2, 7.4, 1.0, 7.4, 4.1, 2.4, C.terracotta, {
            shape: 'round',
            trimColor: C.ochrePale,
          }),
        );
      }
      for (const sx of [-1, 1]) {
        for (const az of [-6.5, 6.5]) {
          b.translate(sx * (W / 2 + 0.02), 2.5, az, () =>
            b.rotateY(sx * (Math.PI / 2), () => {
              b.box(7.0, 6.3, 0.3, C.brownDark);
              b.translate(0, 0, 0.48, () =>
                b.archWall(10.0, 7.2, 0.9, 7.0, 4.0, 2.2, C.terracotta, { trimColor: C.ochrePale }),
              );
            }),
          );
        }
      }
      b.translate(0, 0, D / 2 + 1.0, () => {
        b.cylinder(2.55, 2.0, 12, C.sandstoneDark);
        b.translate(0, 2.0, 0, () => b.cylinder(2.35, 7.8, 12, C.sandstoneLight));
        for (let row = 0; row < 5; row++)
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            const col = (k + row) % 3 === 0 ? C.copperBlue : (k + row) % 3 === 1 ? C.ochrePale : C.terracotta;
            b.rotateY(a, () => b.translate(0, 2.4 + row * 1.25, 2.34, () => b.box(0.65, 0.65, 0.18, col)));
          }
      });

      // Rounded brick corner continues from the mosaic pier to the rooftop lantern, binding the two street facades.
      b.translate(0, 10.0, D / 2 + 0.3, () => {
        b.cylinder(2.6, 13.9, 12, C.brick);
        for (const y of [0.2, 5.0, 12.9]) b.translate(0, y, 0, () => b.cylinder(2.85, 0.45, 12, C.ochrePale));
        b.translate(0, 6.0, 2.52, () => {
          b.box(1.8, 4.5, 0.3, C.ochrePale);
          b.translate(0, 0.25, 0.17, () => b.box(1.25, 3.8, 0.2, C.glassDark));
        });
      });

      // Wrap-around mosaic balcony fascia and the large sculpted musical allegory at the street corner.
      b.translate(0, 9.7, D / 2 + 0.9, () => {
        b.box(W + 2.8, 0.55, 3.0, C.ochrePale);
        b.translate(0, 0.55, 1.25, () => b.box(W + 2.5, 0.25, 0.35, C.stoneLight));
        for (let i = -18; i <= 18; i++) {
          const col = i % 3 === 0 ? C.copperBlue : i % 3 === 1 ? C.patina : C.cream;
          b.translate(i * 0.95, -0.7, 1.42, () => b.box(0.78, 0.75, 0.2, col));
        }
      });
      for (const sx of [-1, 1])
        b.translate(sx * (W / 2 + 0.9), 9.7, 0, () => {
          b.box(3.0, 0.55, D + 2.8, C.ochrePale);
          for (let j = -14; j <= 14; j++) {
            const col = j % 3 === 0 ? C.patina : j % 3 === 1 ? C.cream : C.copperBlue;
            b.translate(sx * 1.42, -0.7, j * 0.95, () => b.box(0.2, 0.75, 0.78, col));
          }
        });
      b.translate(0, 10.25, D / 2 + 2.0, () => {
        b.box(4.8, 1.0, 2.4, C.stoneLight);
        b.translate(0, 1.0, 0, () => {
          b.box(3.6, 1.4, 1.8, C.sandstoneLight);
          b.translate(0, 1.2, 0, () => b.figure(5.4, C.stoneLight));
          for (const sx of [-1, 1]) {
            b.translate(sx * 1.55, 0.7, 0.15, () => b.figure(3.7, C.sandstoneLight));
            b.beam([sx * 0.5, 4.7, 0], [sx * 2.4, 6.0, -0.2], 0.45, C.stoneLight);
          }
        });
      });

      // Tiled ceramic parapet frieze with colourful mosaic tiles around all 4 sides and roof terrace deck.
      b.translate(0, top, 0, () => {
        b.box(W - 0.4, 0.6, D - 0.4, C.terracotta);
        b.box(W + 0.8, 0.5, D + 0.8, C.ochrePale);
        b.translate(0, 0.5, 0, () => b.parapet(W + 0.4, D + 0.4, 1.6, 0.55, C.terracotta));
        for (let i = -9; i <= 9; i++) {
          const col = i % 3 === 0 ? C.gold : i % 3 === 1 ? C.copperBlue : C.cream;
          for (const sz of [-1, 1])
            b.translate(i * 1.85, 0.9, sz * (D / 2 + 0.2), () => b.box(1.0, 0.75, 0.2, col));
        }
        for (let j = -7; j <= 7; j++) {
          const col = j % 3 === 0 ? C.copperBlue : j % 3 === 1 ? C.cream : C.gold;
          for (const sx of [-1, 1])
            b.translate(sx * (W / 2 + 0.2), 0.9, j * 1.8, () => b.box(0.2, 0.75, 1.0, col));
        }
      });

      // Single ornate corner lantern above the sculptured street corner: brick base, stone rings and open metal crown.
      b.translate(0, 23.9, D / 2 + 1.0, () => {
        b.cylinder(3.3, 2.2, 12, C.terracotta);
        b.translate(0, 2.2, 0, () => {
          b.cylinder(3.45, 0.45, 12, C.ochrePale);
          b.translate(0, 0.45, 0, () => {
            b.cylinder(2.7, 4.15, 12, C.terracotta, { rTop: 2.1 });
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2;
              b.rotateY(a, () => {
                b.translate(0, 0.6, 2.35, () => b.box(0.65, 2.7, 0.25, C.glassDark));
                b.translate(0.55, 0, 2.25, () => b.box(0.3, 4.2, 0.35, C.sandstoneLight));
              });
            }
            b.translate(0, 4.15, 0, () => {
              b.cylinder(2.55, 0.5, 12, C.stoneLight);
              b.translate(0, 0.5, 0, () => {
                b.cylinder(1.65, 3.3, 12, C.glassDark);
                for (let k = 0; k < 8; k++) {
                  const a = (k / 8) * Math.PI * 2;
                  b.translate(Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75, () =>
                    b.column(0.18, 3.3, C.stoneLight, { segments: 8, baseColor: C.slateLight }),
                  );
                }
                b.translate(0, 3.3, 0, () => {
                  b.cylinder(2.2, 0.4, 12, C.slateLight);
                  b.translate(0, 0.4, 0, () => {
                    b.dome(1.95, 1.35, 12, C.patinaDark);
                    b.translate(0, 1.25, 0, () => b.cylinder(0.18, 1.25, 8, C.goldDark, { rTop: 0.04 }));
                  });
                });
              });
            });
          });
        });
      });

      // Corner sculptures on pedestals cleanly attached to the roof terrace at outer corners.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          b.translate(sx * 13.6, 24.1, sz * 11.4, () => {
            b.box(1.9, 1.5, 1.9, C.sandstoneLight);
            b.translate(0, 1.5, 0, () => b.figure(2.5, C.ochreLight));
          });
        }

      // Low stained-glass skylight behind the parapet; the concert hall's inverted dome is primarily an interior feature.
      b.translate(0, 24.0, -2.5, () => {
        b.cylinder(7.8, 1.4, 16, C.glassLight);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          b.rotateY(a, () => b.translate(0, 0, 7.65, () => b.box(0.28, 1.5, 0.3, C.ochrePale)));
        }
        b.translate(0, 1.4, 0, () => {
          b.cylinder(8.1, 0.35, 16, C.ochrePale);
          b.translate(0, 0.35, 0, () => {
            b.dome(7.8, 2.0, 16, C.glassLight);
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * Math.PI * 2;
              b.beam([0.05, 1.95, 0], [Math.cos(a) * 7.75, 0.05, Math.sin(a) * 7.75], 0.2, C.cream);
            }
          });
        });
      });
    },
  },
];
