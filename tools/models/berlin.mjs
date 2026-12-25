/** Curated architectural model specifications for berlin-mitte. Authored in metres, Y-up. */
import { C, discOnZ } from './common.mjs';

/** Framed window row flush on one wall plane; extent is the wall's half-width/half-depth. */
function facadeWindows(
  b,
  { count, spacing, y, winW, winH, side = 'front', extent, frame = C.stoneLight, glass = C.glassDark },
) {
  for (let i = 0; i < count; i++) {
    const pos = (i - (count - 1) / 2) * spacing;
    const at = (normal, dy, thick, h, w, col) => {
      if (side === 'front') b.translate(pos, y + dy, normal, () => b.box(w, h, thick, col));
      else if (side === 'back') b.translate(pos, y + dy, -normal, () => b.box(w, h, thick, col));
      else if (side === 'right') b.translate(normal, y + dy, pos, () => b.box(thick, h, w, col));
      else b.translate(-normal, y + dy, pos, () => b.box(thick, h, w, col));
    };
    at(extent - 0.04, -0.2, 0.3, winH + 0.4, winW + 0.5, frame);
    at(extent + 0.02, 0, 0.26, winH, winW, glass);
  }
}

function bayCount(len, spacing) {
  return Math.max(1, Math.floor((len - 4) / spacing) + 1);
}

/** All four walls of a centred box (w along x, d along z) get framed window rows. */
function windowsAllSides(b, w, d, opts) {
  for (const side of ['front', 'back']) {
    facadeWindows(b, { ...opts, count: bayCount(w, opts.spacing), side, extent: d / 2 });
  }
  for (const side of ['left', 'right']) {
    facadeWindows(b, { ...opts, count: bayCount(d, opts.spacing), side, extent: w / 2 });
  }
}

/** Pilaster strips strictly between window bays (spacingX/spacingZ match windowsAllSides). */
function pilastersAll(b, w, d, y, h, spacingX, spacingZ, color = C.stoneLight, pw = 1.1) {
  const nx = bayCount(w, spacingX);
  for (let i = 0; i < nx - 1; i++) {
    const x = (i - (nx - 1) / 2) * spacingX + spacingX / 2;
    for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) {
      b.translate(x, y, z, () => b.box(pw, h, 0.6, color));
    }
  }
  const nz = bayCount(d, spacingZ);
  for (let i = 0; i < nz - 1; i++) {
    const z = (i - (nz - 1) / 2) * spacingZ + spacingZ / 2;
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) {
      b.translate(x, y, z, () => b.box(0.6, h, pw, color));
    }
  }
}

/** Corner quoin/pilaster strips on all 4 corners of a box. */
function cornerStrips(b, w, d, y, h, col = C.stoneLight, s = 1.5) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.translate(sx * (w / 2 - s / 2 + 0.12), y, sz * (d / 2 - s / 2 + 0.12), () => b.box(s, h, s, col));
    }
}

/** Place geometry on a polygonal drum face: `a` is angle in XZ (cos a, sin a). */
function radial(b, r, y, a, fn) {
  b.rotateY(Math.PI / 2 - a, () => b.translate(0, y, r, fn));
}

/** Recessed round-headed opening with a stone arch, sill and simple mullions. */
function archPanel(b, w, h, glass = C.glassDark, frame = C.stoneLight, mullions = true) {
  const spring = Math.max(0.8, h - w * 0.5);
  b.translate(0, 0, -0.06, () => b.box(w, h, 0.24, glass));
  b.translate(0, 0, 0.14, () =>
    b.archWall(w + 1.0, h + 0.45, 0.48, w, spring, w * 0.5, frame, { trimColor: C.sandstoneDark }),
  );
  b.translate(0, -0.28, 0.15, () => b.box(w + 0.9, 0.3, 0.58, frame));
  if (mullions) {
    b.translate(0, 0, 0.13, () => b.box(0.14, spring, 0.14, frame));
    for (const yy of [spring * 0.38, spring * 0.72])
      b.translate(0, yy, 0.13, () => b.box(w, 0.14, 0.14, frame));
  }
}

/** Steel/copper meridian ribs following a hemisphere dome surface. */
function domeRibs(b, radius, height, baseY, count, col, thickness = 0.45, thetaMax = 1.34) {
  const steps = 7;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    for (let j = 0; j < steps; j++) {
      const t0 = 0.03 + (thetaMax - 0.03) * (j / steps);
      const t1 = 0.03 + (thetaMax - 0.03) * ((j + 1) / steps);
      const r0 = radius * Math.cos(t0) + 0.04,
        r1 = radius * Math.cos(t1) + 0.04;
      const y0 = baseY + height * Math.sin(t0),
        y1 = baseY + height * Math.sin(t1);
      b.beam([r0 * ca, y0, r0 * sa], [r1 * ca, y1, r1 * sa], thickness, col);
    }
  }
}

export default [
  {
    id: 'brandenburg-gate',
    cityId: 'berlin-mitte',
    position: { x: -832.1, z: 136.2 },
    yaw: Math.PI / 2,
    height: 26,
    expectedHeight: 26,
    footprint: [70, 17],
    quizCamera: { yaw: 1.44, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 12 },
    explorerCamera: { yaw: 1.25, zoomIndex: 2, targetHeight: 12 },
    references: [
      {
        title:
          'Brandenburg Gate (built 1788–1791 by Langhans, quadriga by Schadow, 5 passages, Doric columns)',
        url: 'https://en.wikipedia.org/wiki/Brandenburg_Gate',
      },
      {
        title: 'OSM Brandenburger Tor footprint centre (-832.1, 136.2)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Neoclassical Doric gate ~70 m wide incl. low colonnaded side wings (local +x N–S length, local +z east toward Pariser Platz), 26 m to quadriga eagle.',
    build(b) {
      // Stylobate platform.
      b.box(60, 0.4, 14, C.sandstoneLight);
      const colTop = 14.0;
      const xs = [-24, -14.8, -5, 5, 14.8, 24];
      // 6 Doric columns on each long face (+z east, -z west) -> 5 passages.
      for (const z of [-4.4, 4.4]) {
        for (const x of xs) {
          b.translate(x, 0.4, z, () =>
            b.column(1.35, colTop - 0.4, C.sandstoneLight, { segments: 14, baseColor: C.sandstoneLight }),
          );
        }
      }
      // Solid end cella walls and cross cella piers between passages.
      for (const x of [-27.2, 27.2])
        b.translate(x, 0.4, 0, () => b.box(3.4, colTop - 0.4, 11.2, C.sandstone));
      for (const x of [-19.4, -9.9, 9.9, 19.4])
        b.translate(x, 0.4, 0, () => b.box(1.5, colTop - 0.4, 5.4, C.sandstone));

      // Architrave, Doric triglyph frieze with metopes, overhanging cornice.
      b.translate(0, colTop, 0, () => {
        b.box(58.8, 1.3, 12.8, C.sandstoneLight);
        b.translate(0, 1.3, 0, () => {
          b.box(58.4, 1.4, 12.4, C.sandstone);
          // Triglyph blocks + metope panels on front, back and both ends.
          for (let i = -15; i <= 15; i++) {
            for (const z of [-6.22, 6.22])
              b.translate(i * 1.88, 0.05, z, () => b.box(0.62, 1.3, 0.24, C.sandstoneDark));
          }
          for (const s of [-1, 1]) {
            b.rotateY((s * Math.PI) / 2, () => {
              for (let k = -2; k <= 2; k++)
                b.translate(k * 2.2, 0.05, 29.22, () => b.box(0.62, 1.3, 0.24, C.sandstoneDark));
            });
          }
          b.translate(0, 1.4, 0, () => b.box(60.4, 0.8, 14.2, C.stoneLight));
        });
      });

      // Stepped attic: low outer courses and a raised central quadriga plinth with a dense relief frieze.
      b.translate(0, 17.5, 0, () => {
        b.box(57.2, 1.0, 11.2, C.sandstoneLight);
        b.translate(0, 1.0, 0, () => {
          b.box(46, 0.65, 11.0, C.sandstoneLight);
          b.translate(0, 0.65, 0, () => {
            b.box(25, 0.65, 10.8, C.sandstoneLight);
            for (let i = -4; i <= 4; i++) {
              for (const z of [-5.43, 5.43]) {
                b.translate(i * 2.65, 0.05, z, () => b.box(2.25, 0.52, 0.18, C.sandstoneDark));
                b.translate(i * 2.65, 0.16, z + Math.sign(z) * 0.1, () =>
                  b.box(1.45, 0.25, 0.12, C.sandstone),
                );
              }
            }
          });
        });
      });

      // Quadriga: 4 bronze horses side by side facing local +z (east), chariot, Victoria + wreath staff.
      b.translate(0, 19.8, 0.4, () => {
        const horseZ = 1.3;
        for (const hx of [-4.05, -1.35, 1.35, 4.05]) {
          b.translate(hx, 0, horseZ, () => {
            for (const lx of [-0.4, 0.4])
              for (const lz of [-1.0, 1.05])
                b.translate(lx, 0, lz, () => b.box(0.32, 1.95, 0.32, C.bronzeDark));
            b.translate(0, 1.72, 0, () => b.box(1.18, 1.3, 2.95, C.bronzeDark));
            b.translate(0, 1.9, 1.22, () => b.box(1.22, 1.32, 0.82, C.bronzeDark));
            b.beam([0, 2.7, 1.1], [0, 4.25, 1.72], 0.84, C.bronzeDark);
            b.translate(0, 4.25, 1.95, () => b.rotateX(0.38, () => b.box(0.62, 0.68, 1.32, C.bronzeDark)));
            for (const ex of [-0.18, 0.18])
              b.translate(ex, 4.55, 1.6, () => b.box(0.14, 0.38, 0.14, C.bronzeDark));
            b.beam([0, 2.75, -1.42], [0, 1.1, -2.2], 0.32, C.bronzeDark);
            b.translate(0, 2.95, 1.05, () => b.box(1.28, 0.22, 0.3, C.goldDark));
          });
        }
        // Yoke crossbar and pole tying horses to chariot.
        b.translate(0, 2.85, 0.7, () => b.box(10.4, 0.24, 0.24, C.bronzeDark));
        b.beam([0, 1.5, -1.9], [0, 2.45, 3.4], 0.24, C.bronzeDark);

        // Chariot behind the horses with large spoked wheels resting on attic.
        b.translate(0, 0, -2.8, () => {
          b.beam([-2.15, 1.3, 0], [2.15, 1.3, 0], 0.28, C.bronzeDark);
          for (const wx of [-1.95, 1.95]) {
            b.translate(wx, 1.32, 0, () =>
              b.rotateZ(Math.PI / 2, () => {
                b.lathe(
                  [
                    [1.04, -0.14],
                    [1.32, -0.14],
                    [1.32, 0.14],
                    [1.04, 0.14],
                    [1.04, -0.14],
                  ],
                  16,
                  C.bronzeDark,
                );
                b.translate(0, -0.2, 0, () => b.cylinder(0.3, 0.4, 8, C.goldDark));
                for (let s = 0; s < 8; s++) {
                  const a = (s * Math.PI) / 4;
                  b.beam([0, 0, 0], [Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1], 0.14, C.bronzeDark);
                }
              }),
            );
          }
          b.translate(0, 1.35, 0, () => b.box(3.6, 0.3, 2.3, C.bronzeDark));
          b.translate(0, 1.62, 0, () => {
            b.box(3.5, 1.33, 1.95, C.bronzeDark);
            b.translate(0, 1.28, 0, () => b.box(3.65, 0.2, 2.1, C.bronzeDark));
          });
          // Victoria figure, staff, golden wreath with cross and eagle standard.
          b.translate(0, 1.65, 0, () => b.figure(3.85, C.bronzeDark));
          b.translate(0.95, 1.65, 0.25, () => {
            b.box(0.16, 3.85, 0.16, C.gold);
            b.translate(0, 3.8, 0, () => {
              b.rotateX(Math.PI / 2, () =>
                b.lathe(
                  [
                    [0.55, -0.08],
                    [0.74, -0.08],
                    [0.74, 0.08],
                    [0.55, 0.08],
                    [0.55, -0.08],
                  ],
                  16,
                  C.gold,
                ),
              );
              b.translate(0, -0.38, 0, () => b.cross(0.76, C.bronzeDark));
              // Small eagle wings crowning the wreath.
              b.box(1.15, 0.2, 0.2, C.gold);
              b.translate(0, 0.2, 0, () => b.box(0.26, 0.28, 0.2, C.gold));
            });
          });
        });
      });

      // Low open colonnaded side wings, well below the gate entablature (not tall guardhouse blocks).
      for (const side of [-1, 1]) {
        b.translate(side * 29.8, 0, 0, () => {
          b.box(10.8, 0.4, 16.8, C.sandstoneLight);
          b.translate(0, 0.4, 0, () => {
            // Rear cella wall and four columns on each open long face.
            b.translate(0, 0, -1.2, () => b.box(8.8, 7.8, 4.0, C.sandstone));
            for (const z of [-6.0, 6.0]) {
              for (const x of [-3.9, -1.3, 1.3, 3.9])
                b.translate(x, 0, z, () =>
                  b.column(0.72, 7.8, C.sandstoneLight, { segments: 12, baseColor: C.sandstoneLight }),
                );
            }
            // Shallow relief panels on the exposed end wall.
            for (const xSide of [-1, 1])
              b.translate(xSide * 4.46, 2.0, -1.2, () => b.box(0.18, 3.4, 3.8, C.sandstoneLight));
            b.translate(0, 7.8, 0, () => {
              b.box(10.8, 0.8, 16.4, C.sandstoneLight);
              b.translate(0, 0.8, 0, () => {
                b.box(11.2, 0.45, 16.8, C.stoneLight);
                b.translate(0, 0.45, 0, () => b.hipRoof(10.8, 1.5, 16.4, C.slateDark));
              });
            });
          });
        });
      }
    },
  },
  {
    id: 'reichstag-berlin',
    cityId: 'berlin-mitte',
    position: { x: -940.2, z: -121.7 },
    yaw: -Math.PI / 2,
    height: 47.35,
    expectedHeight: 47.5,
    footprint: [128, 96],
    quizCamera: { yaw: -1.46, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 8 },
    explorerCamera: { yaw: -1.2, zoomIndex: 0, targetHeight: 20 },
    references: [
      {
        title:
          'Reichstag building (Neo-Renaissance 1884–1894 by Paul Wallot, four corner towers, Foster glass dome)',
        url: 'https://en.wikipedia.org/wiki/Reichstag_building',
      },
      {
        title: 'OSM corner tower and dome footprint (dome centre -940.7, -121.3)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Parliament block ~128×92 m oriented N–S (local x long N–S axis), west portico facing Platz der Republik (local +z), glass cupola to ~47.5 m.',
    build(b) {
      // Terrace and long Neo-Renaissance body (x along long axis, west portico on local +z).
      b.box(126, 2.5, 90, C.sandstoneDark);
      b.translate(0, 2.5, 0, () => {
        b.box(120, 21, 84, C.sandstone);
        // Two window tiers + pilasters on all 4 facades.
        windowsAllSides(b, 120, 84, { spacing: 6.2, y: 3.2, winW: 2.2, winH: 5.2 });
        windowsAllSides(b, 120, 84, { spacing: 6.2, y: 11.8, winW: 2.4, winH: 6.2 });
        pilastersAll(b, 120, 84, 0.2, 20.6, 6.2, 6.2, C.sandstoneLight, 1.2);
        b.translate(0, 10.2, 0, () => b.box(121, 0.7, 85, C.sandstoneLight));
        b.translate(0, 21, 0, () => b.box(122, 1.4, 86, C.stoneLight));

        // Low slate wing roofs behind the balustraded parapets; the reference has no tall mansard masses.
        b.translate(0, 22.4, 0, () => {
          b.translate(0, 0, 30, () => b.hipRoof(84, 2.4, 24, C.slateDark));
          b.translate(0, 0, -30, () => b.hipRoof(84, 2.4, 24, C.slateDark));
          b.translate(47, 0, 0, () => b.hipRoof(26, 2.4, 44, C.slateDark));
          b.translate(-47, 0, 0, () => b.hipRoof(26, 2.4, 44, C.slateDark));
          b.translate(0, 0, 0, () => b.box(54, 2.6, 54, C.slate));
          b.translate(0, 2.6, 0, () => b.parapet(54.5, 54.5, 1.1, 0.8, C.stoneLight));
          b.parapet(121.5, 85.5, 0.9, 0.5, C.sandstoneLight);
          for (const z of [-42.2, 42.2]) {
            for (const x of [-44, -33, -22, -11, 11, 22, 33, 44])
              b.translate(x, 0.9, z, () => {
                b.box(1.2, 0.7, 1.2, C.stoneLight);
                b.translate(0, 0.7, 0, () => b.figure(1.65, C.stoneLight));
              });
          }
        });
      });

      // Four flat-roofed corner pavilions with open arched upper stages, sculpture and flagpoles.
      for (const [tx, tz] of [
        [-56.5, -34.5],
        [56.5, -34.5],
        [-56.5, 34.5],
        [56.5, 34.5],
      ]) {
        b.translate(tx, 0, tz, () => {
          b.box(15, 28.5, 15, C.sandstone);
          windowsAllSides(b, 15, 15, { spacing: 4.4, y: 4.5, winW: 2.2, winH: 6 });
          windowsAllSides(b, 15, 15, { spacing: 4.4, y: 16.5, winW: 2.2, winH: 7.5 });
          cornerStrips(b, 15, 15, 0, 28.5, C.sandstoneLight, 1.8);
          b.translate(0, 28.5, 0, () => {
            b.box(16.4, 0.8, 16.4, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              b.box(8.2, 6.2, 8.2, C.sandstoneDark);
              for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                b.rotateY(rot, () => {
                  b.translate(0, 0, 6.35, () =>
                    b.archWall(14.2, 6.2, 1.0, 7.2, 3.8, 1.8, C.sandstoneLight, {
                      trimColor: C.stoneLight,
                    }),
                  );
                  for (const x of [-5.8, 5.8])
                    b.translate(x, 0, 6.65, () => b.column(0.48, 6.2, C.stoneLight, { segments: 8 }));
                });
              }
              b.translate(0, 6.2, 0, () => {
                b.box(16.6, 1.0, 16.6, C.stoneLight);
                b.translate(0, 1.0, 0, () => b.parapet(15.8, 15.8, 0.7, 0.45, C.sandstoneLight));
                for (const cx of [-6.8, 6.8])
                  for (const cz of [-6.8, 6.8])
                    b.translate(cx, 1.0, cz, () => {
                      b.box(1.25, 1.0, 1.25, C.stoneLight);
                      b.translate(0, 1.0, 0, () => b.figure(1.8, C.stoneLight));
                    });
                b.translate(0, 1.0, 0, () => b.cylinder(0.13, 7.0, 6, C.slateDark));
              });
            });
          });
        });
      }

      // West portico on local +z with 6 columns, inscription frieze band and pediment.
      b.translate(0, 0, 44, () => {
        for (let i = 0; i < 5; i++)
          b.translate(0, 0, 6.8 + i * 1.15, () => b.box(53 + i * 1.2, 2.5 - i * 0.45, 1.35, C.sandstone));
        b.box(52, 2.5, 14, C.sandstoneDark);
        // Portico back wall merging with facade.
        b.translate(0, 2.5, -2, () => {
          b.box(46, 20, 8, C.sandstone);
          for (const x of [-14, -7, 0, 7, 14]) {
            b.translate(x, 3.5, 4.05, () => b.box(3.4, 11.5, 0.3, C.glassDark));
            b.translate(x, 3.3, 4.12, () => b.box(4.0, 0.5, 0.36, C.stoneLight));
          }
        });
        for (const x of [-19.5, -11.7, -3.9, 3.9, 11.7, 19.5])
          b.translate(x, 2.5, 3.2, () =>
            b.column(1.65, 20, C.sandstoneLight, { segments: 14, baseColor: C.stoneLight }),
          );
        b.translate(0, 22.5, 0, () => {
          b.box(50, 2.4, 13.5, C.sandstoneLight);
          // Inscription frieze band ("DEM DEUTSCHEN VOLKE" abstracted bronze lettering blocks).
          b.translate(0, 0.6, 6.78, () => b.box(32, 1.2, 0.12, C.sandstoneDark));
          for (let k = -14; k <= 14; k++)
            b.translate(k * 1.05, 0.85, 6.9, () => b.box(0.55, 0.7, 0.12, C.bronzeDark));
          b.translate(0, 2.4, 0, () => {
            b.pediment(50.5, 6.6, 13.5, C.sandstone, { trimColor: C.stoneLight });
            for (let i = -5; i <= 5; i++) {
              const h = 1.0 + (5 - Math.abs(i)) * 0.22;
              b.translate(i * 3.25, 0.85, 6.83, () => b.figure(h, C.stoneLight));
            }
          });
        });
      });

      // Sculpted pedestals flanking the central pediment and cupola.
      for (const sx of [-1, 1])
        b.translate(sx * 25.5, 24.9, 34.5, () => {
          b.box(5.2, 3.0, 5.2, C.sandstoneLight);
          b.translate(0, 3.0, 0, () => {
            b.figure(3.1, C.stoneLight);
            for (const x of [-1.4, 1.4]) b.translate(x, 0, 0.4, () => b.figure(2.1, C.stoneLight));
          });
        });

      // Central glass cupola on roof terrace (base terrace top at y = 2.5 + 22.4 + 2.6 = 27.5).
      b.translate(0, 27.5, 0, () => {
        b.box(38, 1.4, 38, C.sandstoneLight);
        b.translate(0, 1.4, 0, () => {
          // Dark steel base ring and glass drum wall with vertical mullions.
          b.cylinder(17.6, 1.2, 32, C.slateDark);
          b.translate(0, 1.2, 0, () => {
            b.cylinder(16.8, 4.6, 32, C.paleBlue, { capTop: false });
            for (let i = 0; i < 24; i++) {
              const a = (i * Math.PI * 2) / 24;
              b.rotateY(a, () => b.translate(0, -0.2, 16.75, () => b.box(0.34, 5.0, 0.34, C.slateDark)));
            }
            b.translate(0, 4.6, 0, () => {
              b.cylinder(17.5, 1.0, 32, C.slateDark);
              b.translate(0, 1.0, 0, () => {
                b.dome(16.6, 11.5, 32, C.paleBlue, { style: 'hemisphere' });
                domeRibs(b, 16.6, 11.5, 0, 24, C.slateDark, 0.34, 1.35);
                for (const t of [0.25, 0.48, 0.72, 0.96, 1.18]) {
                  const r = 16.6 * Math.cos(t) + 0.08;
                  const y = 11.5 * Math.sin(t);
                  b.translate(0, y, 0, () =>
                    b.lathe(
                      [
                        [r, -0.09],
                        [r, 0.09],
                      ],
                      32,
                      C.slateLight,
                    ),
                  );
                }
                // Dark circular oculus at apex with steel ring collar.
                b.translate(0, 10.62, 0, () => {
                  b.cylinder(4.5, 0.7, 24, C.slateDark);
                  b.translate(0, 0.68, 0, () => b.cylinder(3.35, 0.35, 24, C.dark));
                });
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'berlin-cathedral',
    cityId: 'berlin-mitte',
    position: { x: 748, z: -178 },
    yaw: -Math.PI / 2,
    height: 101.65,
    expectedHeight: 102,
    footprint: [90, 86],
    quizCamera: { yaw: -1.38, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 3, targetHeight: 30 },
    explorerCamera: { yaw: -1.05, zoomIndex: 0, targetHeight: 44 },
    references: [
      {
        title:
          'Berlin Cathedral (built 1894–1905 by Julius Raschdorff; 114 m long, 73 m wide, 116 m high dimensions)',
        url: 'https://en.wikipedia.org/wiki/Berlin_Cathedral',
      },
      {
        title: 'OSM Berliner Dom footprint centre near (746.2, -176.4)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Monumental neo-Renaissance sandstone cathedral (~76×76 m core, ~94 m incl. portals) with dark verdigris main dome and 4 corner cupolas to ~102 m.',
    build(b) {
      // Stepped stone terrace.
      b.box(90, 2.2, 86, C.sandstoneDark);
      b.translate(0, 2.2, 0, () => b.box(84, 2.8, 80, C.sandstone));
      const baseY = 5.0;

      // Main cathedral body with pilasters, framed windows and pedimented fronts on all 4 sides.
      b.translate(0, baseY, 0, () => {
        b.box(70, 30, 70, C.sandstoneLight);
        windowsAllSides(b, 70, 70, { spacing: 7.8, y: 5.5, winW: 3.0, winH: 10.5, frame: C.stoneLight });
        windowsAllSides(b, 70, 70, { spacing: 7.8, y: 19.5, winW: 2.8, winH: 6.5, frame: C.stoneLight });
        pilastersAll(b, 70, 70, 0.2, 29.6, 7.8, 7.8, C.sandstone, 1.5);
        b.translate(0, 17.2, 0, () => b.box(71.4, 0.8, 71.4, C.sandstone));
        b.translate(0, 30, 0, () => b.box(73, 1.6, 73, C.stoneLight));
      });

      // Side and east fronts retain projecting classical porticoes.
      for (const rot of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
        b.rotateY(rot, () => {
          b.translate(0, 0, 35, () => {
            // Portico steps and platform attached to facade.
            b.box(42, baseY, 12, C.sandstoneDark);
            // Portico back wall flush against main wall with arched portal openings.
            b.translate(0, baseY, -0.5, () => {
              b.box(36, 24, 5, C.sandstone);
              for (const x of [-10, 0, 10]) b.translate(x, 1.5, 2.55, () => b.box(4.6, 13, 0.3, C.slateDark));
            });
            for (const x of [-15, -9, -3, 3, 9, 15])
              b.translate(x, baseY, 2.6, () =>
                b.column(1.3, 22, C.sandstoneLight, { segments: 12, baseColor: C.stoneLight }),
              );
            b.translate(0, baseY + 22, 0.4, () => {
              b.box(40, 2.4, 10.5, C.stoneLight);
              b.translate(0, 2.4, 0, () =>
                b.pediment(40, 6.6, 10.5, C.sandstoneLight, { trimColor: C.stoneLight }),
              );
            });
          });
        });
      }

      // West front: a great round-headed mosaic portal, not another triangular temple portico.
      b.translate(0, 0, 35, () => {
        b.box(62, baseY, 10, C.sandstoneDark);
        b.translate(0, baseY, 0, () => {
          b.box(24, 27, 5.2, C.sandstone);
          b.translate(0, 1.0, 2.66, () => archPanel(b, 13.0, 21.5, C.brownDark, C.sandstoneLight, false));
          // Gilded mosaic field in the upper arch with a row of pale sacred figures.
          b.translate(0, 14.2, 2.96, () => {
            b.box(9.8, 5.0, 0.18, C.goldDark);
            for (const x of [-3.6, -1.8, 0, 1.8, 3.6])
              b.translate(x, 0.45, 0.13, () => b.figure(3.1, C.ochrePale));
          });
          b.translate(0, 1.0, 3.08, () => {
            b.box(5.2, 7.2, 0.28, C.brownDark);
            b.box(0.22, 7.2, 0.34, C.goldDark);
          });
          for (const sx of [-1, 1]) {
            b.translate(sx * 9.0, 0.8, 3.4, () => {
              b.box(2.2, 2.2, 2.2, C.sandstoneLight);
              b.translate(0, 2.2, 0, () => b.figure(4.2, C.bronzeDark));
            });
            b.translate(sx * 10.7, 21.5, 2.9, () => b.figure(3.0, C.bronzeDark));
          }
        });
        // Lower side bays with rectangular upper lights and pedimented ground-floor portals.
        for (const sx of [-1, 1]) {
          b.translate(sx * 23, baseY, 0.2, () => {
            for (const x of [-5.0, 5.0]) {
              b.translate(x, 12.5, 2.45, () => {
                b.box(4.2, 7.0, 0.32, C.stoneLight);
                b.box(3.1, 5.9, 0.38, C.glassDark);
                b.translate(0, 7.0, 0, () => b.pediment(4.8, 1.5, 0.8, C.sandstoneLight));
              });
              b.translate(x, 1.0, 2.45, () => {
                b.box(4.0, 7.4, 0.32, C.stoneLight);
                b.box(2.9, 6.4, 0.38, C.glassDark);
                b.translate(0, 7.4, 0, () => b.pediment(5.0, 2.2, 1.0, C.sandstoneLight));
              });
            }
          });
        }
      });

      // Four corner towers with clock-stage masonry, open belfries and patina cupolas.
      for (const [cx, cz] of [
        [-29, -29],
        [29, -29],
        [-29, 29],
        [29, 29],
      ]) {
        b.translate(cx, 0, cz, () => {
          b.box(16, 35, 16, C.sandstone);
          windowsAllSides(b, 16, 16, { spacing: 4.8, y: 7, winW: 2.4, winH: 8 });
          windowsAllSides(b, 16, 16, { spacing: 4.8, y: 22, winW: 2.6, winH: 8.5 });
          cornerStrips(b, 16, 16, 0, 35, C.sandstoneLight, 1.7);
          // Circular ornamental panels below the open belfry.
          b.translate(0, 35, 0, () => {
            b.box(15.2, 4.5, 15.2, C.sandstoneLight);
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
              b.rotateY(rot, () =>
                discOnZ(b, 7.66, 2.1, 1.55, {
                  frame: C.stoneLight,
                  face: C.sandstoneDark,
                  depth: 0.3,
                  spokes: 8,
                }),
              );
          });
          b.translate(0, 39.5, 0, () => {
            b.cylinder(5.0, 9.5, 12, C.sandstoneDark);
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(rot, () => {
                b.translate(0, 0, 6.1, () =>
                  b.archWall(13.2, 9.5, 1.0, 5.6, 5.6, 2.8, C.sandstoneLight, {
                    trimColor: C.stoneLight,
                  }),
                );
                for (const x of [-5.4, 5.4])
                  b.translate(x, 0, 6.35, () => b.column(0.48, 9.3, C.stoneLight, { segments: 8 }));
              });
            }
            b.translate(0, 9.5, 0, () => {
              b.cylinder(8.3, 1.0, 20, C.stoneLight);
              for (let i = 0; i < 8; i++) {
                const a = (i * Math.PI * 2) / 8;
                radial(b, 7.1, 1.0, a, () => b.figure(2.5, C.stoneLight));
              }
              b.translate(0, 1.0, 0, () => {
                b.dome(7.0, 7.6, 24, C.patinaDark, { style: 'hemisphere' });
                domeRibs(b, 7.0, 7.6, 0, 12, C.slate, 0.32, 1.3);
                b.translate(0, 6.9, 0, () => {
                  b.cylinder(1.2, 2.4, 10, C.stoneLight);
                  b.translate(0, 2.4, 0, () => {
                    b.dome(1.4, 1.2, 12, C.patinaDark);
                    b.translate(0, 1.1, 0, () => b.cross(2.2, C.gold));
                  });
                });
              });
            });
          });
        });
      }

      // Central tall columned drum + large dark verdigris dome with slate ribs + lantern and cross.
      b.translate(0, baseY + 31.6, 0, () => {
        b.box(44, 4.6, 44, C.sandstone);
        b.translate(0, 4.6, 0, () => {
          b.cylinder(21.6, 2.6, 32, C.stoneLight);
          b.translate(0, 2.6, 0, () => {
            // Inner drum wall with arched windows between columns.
            b.cylinder(17.5, 22.2, 32, C.sandstoneLight);
            for (let i = 0; i < 20; i++) {
              const a = ((i + 0.5) * Math.PI * 2) / 20;
              radial(b, 17.48, 4.0, a, () => archPanel(b, 2.5, 13.5, C.glassDark, C.sandstone, true));
            }
            for (let i = 0; i < 20; i++) {
              const a = (i * Math.PI * 2) / 20;
              b.rotateY(a, () =>
                b.translate(0, 0, 20.0, () => b.column(0.92, 21.8, C.sandstoneLight, { segments: 10 })),
              );
            }
            b.translate(0, 21.8, 0, () => {
              b.cylinder(22.3, 1.8, 32, C.stoneLight);
              for (let i = 0; i < 8; i++) {
                const a = ((i + 0.5) * Math.PI * 2) / 8;
                radial(b, 20.7, 1.8, a, () => {
                  b.box(2.0, 1.0, 2.0, C.sandstoneLight);
                  b.translate(0, 1.0, 0, () => b.figure(3.8, C.bronzeDark));
                });
              }
              b.translate(0, 1.8, 0, () => {
                b.cylinder(23.0, 0.8, 32, C.stoneLight);
                b.translate(0, 0.8, 0, () => {
                  b.cylinder(17.8, 2.8, 32, C.sandstone);
                  b.translate(0, 2.8, 0, () => {
                    const domeBase = 0;
                    b.dome(17.5, 22.2, 32, C.patinaDark, { style: 'hemisphere' });
                    domeRibs(b, 17.5, 22.2, domeBase, 16, C.slate, 0.55, 1.2);
                    // Lantern colonnade embedded into dome crown.
                    b.translate(0, 19.9, 0, () => {
                      b.cylinder(4.3, 1.2, 16, C.stoneLight);
                      b.translate(0, 1.2, 0, () => {
                        b.cylinder(2.6, 4.4, 12, C.sandstoneLight);
                        for (let i = 0; i < 8; i++) {
                          const a = (i * Math.PI * 2) / 8;
                          b.rotateY(a, () =>
                            b.translate(0, 0, 3.4, () => b.column(0.36, 4.2, C.stoneLight, { segments: 8 })),
                          );
                        }
                        b.translate(0, 4.4, 0, () => {
                          b.cylinder(4.4, 0.8, 16, C.stoneLight);
                          b.translate(0, 0.8, 0, () => {
                            b.dome(3.8, 2.0, 16, C.patinaDark, { style: 'hemisphere' });
                            b.translate(0, 1.85, 0, () => b.cross(2.5, C.gold));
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
      });
    },
  },
  {
    id: 'french-cathedral-berlin',
    cityId: 'berlin-mitte',
    position: { x: 159.9, z: 345.1 },
    yaw: 0.25,
    height: 52.15,
    expectedHeight: 52,
    footprint: [36, 25],
    quizCamera: { yaw: -1.02, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 0.1, zoomIndex: 1, targetHeight: 23 },
    references: [
      {
        title: 'French Cathedral, Berlin (Französischer Dom; earliest parts 1701, rebuilt after WWII)',
        url: 'https://en.wikipedia.org/wiki/French_Cathedral,_Berlin',
      },
      {
        title: 'OSM tower part (161.6, 345.2, height 40 m upper part) and way 28248283',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote: 'Huguenot church hall with multi-stage domed bell tower on Gendarmenmarkt to ~52 m.',
    build(b) {
      // Church hall offset so domed tower sits near local origin per OSM tower parts (~+3, 0).
      b.translate(-9, 0, 0, () => {
        b.box(26, 1.2, 23, C.sandstoneDark);
        b.translate(0, 1.2, 0, () => {
          b.box(24, 15.8, 21, C.sandstoneLight);
          windowsAllSides(b, 24, 21, { spacing: 5.4, y: 4.6, winW: 2.4, winH: 7.5 });
          pilastersAll(b, 24, 21, 0.2, 15.4, 5.4, 5.4, C.sandstone, 1.1);
          b.translate(0, 15.8, 0, () => {
            b.box(25.6, 1.2, 22.6, C.stoneLight);
            b.translate(0, 1.2, 0, () => b.hipRoof(25, 6.4, 22, C.tileRed));
          });
        });
      });

      // Domed tower at local (3, 0), with the temple front on its outward local +x face.
      b.translate(3, 0, 0, () => {
        b.box(18, 1.2, 18, C.sandstoneDark);
        b.translate(0, 1.2, 0, () => {
          b.box(16, 16.0, 16, C.sandstone);
          windowsAllSides(b, 16, 16, { spacing: 5.2, y: 4.2, winW: 2.4, winH: 7.5 });
          cornerStrips(b, 16, 16, 0, 16.0, C.sandstoneLight, 1.8);
          b.translate(0, 16.0, 0, () => {
            b.box(17.6, 1.2, 17.6, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              b.box(13.6, 5.6, 13.6, C.sandstoneLight);
              windowsAllSides(b, 13.6, 13.6, { spacing: 4.6, y: 1.0, winW: 1.7, winH: 3.4 });
              cornerStrips(b, 13.6, 13.6, 0, 5.6, C.stoneLight, 1.4);
              b.translate(0, 5.6, 0, () => {
                b.cylinder(8.0, 1.2, 24, C.stoneLight);
                b.translate(0, 1.2, 0, () => {
                  // Round colonnaded drum.
                  b.cylinder(5.3, 10.6, 24, C.sandstone);
                  for (let i = 0; i < 16; i++) {
                    const a = (i * Math.PI * 2) / 16;
                    b.rotateY(a, () =>
                      b.translate(0, 0, 6.8, () => b.column(0.5, 10.4, C.sandstoneLight, { segments: 8 })),
                    );
                    if (i % 2 === 0)
                      radial(b, 5.28, 2.0, a + Math.PI / 16, () =>
                        archPanel(b, 1.35, 6.2, C.glassDark, C.sandstoneLight, true),
                      );
                  }
                  b.translate(0, 10.6, 0, () => {
                    b.cylinder(7.9, 1.0, 24, C.stoneLight);
                    // Balustrade and circular oculus storey between the colonnade and dome.
                    for (let i = 0; i < 24; i++) {
                      const a = (i * Math.PI * 2) / 24;
                      radial(b, 7.25, 1.0, a, () => b.box(0.28, 0.85, 0.28, C.stoneLight));
                    }
                    b.translate(0, 1.0, 0, () => {
                      b.cylinder(5.8, 4.3, 24, C.sandstoneLight);
                      for (let i = 0; i < 12; i++) {
                        const a = (i * Math.PI * 2) / 12;
                        radial(b, 5.84, 1.15, a, () =>
                          discOnZ(b, 0, 0, 0.72, {
                            frame: C.stoneLight,
                            face: C.glassDark,
                            depth: 0.26,
                          }),
                        );
                      }
                      b.translate(0, 4.3, 0, () => {
                        b.cylinder(6.9, 0.8, 24, C.stoneLight);
                        b.translate(0, 0.8, 0, () => {
                          const domeH = 6.2;
                          b.dome(6.7, domeH, 24, C.patinaDark, { style: 'onion' });
                          domeRibs(b, 6.7, domeH, 0, 16, C.slateDark, 0.28, 1.35);
                          // Gilded oval medallions around the dark copper dome.
                          for (let i = 0; i < 12; i++) {
                            const a = (i * Math.PI * 2) / 12;
                            radial(b, 6.56, 1.9, a, () =>
                              discOnZ(b, 0, 0, 0.58, {
                                frame: C.gold,
                                face: C.goldDark,
                                depth: 0.18,
                              }),
                            );
                          }
                          // The reference is crowned by a gilded figure, not a cross or second dome.
                          b.translate(0, 6.0, 0, () => {
                            b.cylinder(0.75, 0.6, 10, C.goldDark);
                            b.cylinder(0.08, 4.25, 6, C.gold);
                            b.translate(0, 0.6, 0, () => b.figure(3.0, C.gold));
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
        // Six-column Corinthian front, arched entrance, pediment relief and broad entry steps.
        b.translate(8, 0, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            for (let i = 0; i < 5; i++)
              b.translate(0, 0, 1.2 + i * 0.65, () => b.box(23 + i * 0.5, 1.2 - i * 0.24, 1.0, C.sandstone));
            for (const x of [-8.75, -5.25, -1.75, 1.75, 5.25, 8.75])
              b.translate(x, 1.2, 1.15, () =>
                b.column(0.72, 15.0, C.sandstoneLight, { segments: 12, baseColor: C.stoneLight }),
              );
            b.translate(0, 1.2, 0.1, () => archPanel(b, 3.4, 7.4, C.brownDark, C.sandstoneLight, false));
            for (const x of [-6.6, -3.4, 3.4, 6.6]) {
              b.translate(x, 2.0, 0.08, () => {
                b.box(2.5, 6.2, 0.3, C.stoneLight);
                b.box(1.7, 5.4, 0.34, C.glassDark);
                b.translate(0, 6.2, 0, () => b.pediment(3.0, 1.3, 0.65, C.sandstoneLight));
              });
            }
            for (const x of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5])
              b.translate(x, 11.5, 0.08, () => {
                b.box(2.1, 2.5, 0.3, C.stoneLight);
                b.box(1.4, 1.8, 0.34, C.glassDark);
              });
            b.translate(0, 16.2, 0.7, () => {
              b.box(23.5, 1.6, 4.0, C.stoneLight);
              b.translate(0, 1.6, 0, () => {
                b.pediment(24, 6.2, 4.4, C.sandstoneLight, { trimColor: C.stoneLight });
                for (let i = -4; i <= 4; i++)
                  b.translate(i * 1.8, 1.0, 2.26, () =>
                    b.figure(1.0 + (4 - Math.abs(i)) * 0.28, C.sandstone),
                  );
              });
            });
          }),
        );
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 6.2, 24.0, sz * 6.2, () => {
              b.box(1.5, 0.8, 1.5, C.stoneLight);
              b.translate(0, 0.8, 0, () => b.figure(2.4, C.stoneLight));
            });
      });
    },
  },
  {
    id: 'konzerthaus-berlin',
    cityId: 'berlin-mitte',
    position: { x: 125.5, z: 435.8 },
    yaw: -Math.PI / 2,
    height: 31.85,
    expectedHeight: 32,
    footprint: [72, 58],
    quizCamera: { yaw: -1.18, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 13 },
    explorerCamera: { yaw: -1.5, zoomIndex: 1, targetHeight: 13 },
    references: [
      {
        title:
          'Konzerthaus Berlin (built 1818–1821 as Schauspielhaus; Schinkel neoclassical design on Gendarmenmarkt)',
        url: 'https://en.wikipedia.org/wiki/Konzerthaus_Berlin',
      },
      {
        title: 'OSM Konzerthaus Berlin way 217512230 footprint centre (125.5, 435.8)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Schinkel Greek Revival concert hall ~72 m wide incl. lateral wings along local x, Ionic portico facing local +z (west), Apollo ridge group to ~32 m.',
    build(b) {
      // Central hall block centred at z = -3 (front wall at local z = +22).
      b.translate(0, 0, -3, () => {
        b.box(43, 1.4, 51, C.sandstoneDark);
        b.translate(0, 1.4, 0, () => {
          b.box(42, 19.6, 50, C.cream);
          windowsAllSides(b, 42, 50, { spacing: 5.6, y: 3.2, winW: 2.2, winH: 3.8, frame: C.stoneLight });
          windowsAllSides(b, 42, 50, { spacing: 5.6, y: 9.2, winW: 2.5, winH: 7.6, frame: C.stoneLight });
          pilastersAll(b, 42, 50, 0.2, 19.2, 5.6, 5.6, C.sandstoneLight, 1.2);
          b.translate(0, 10.8, 0, () => b.box(42.8, 0.6, 50.8, C.stoneLight));
          b.translate(0, 19.6, 0, () => {
            b.box(43.6, 1.2, 51.6, C.stoneLight);
            b.translate(0, 1.2, 0, () => b.hipRoof(43, 5.4, 51, C.slate));
          });
        });
      });

      // Flanking lateral wings attached flush to hall sides (x = ±21).
      for (const side of [-1, 1]) {
        b.translate(side * 28, 0, -3, () => {
          b.box(14.6, 1.4, 46.6, C.sandstoneDark);
          b.translate(0, 1.4, 0, () => {
            b.box(14, 14.2, 46, C.sandstoneLight);
            windowsAllSides(b, 14, 46, { spacing: 5.6, y: 4.5, winW: 2.2, winH: 6.2, frame: C.stoneLight });
            pilastersAll(b, 14, 46, 0.2, 14.0, 5.6, 5.6, C.stoneLight, 1.0);
            b.translate(0, 14.2, 0, () => {
              b.box(15.2, 1.0, 47.2, C.stoneLight);
              b.translate(0, 1.0, 0, () => {
                b.box(14.8, 0.35, 46.8, C.slateLight);
                b.parapet(15.0, 47.0, 0.85, 0.42, C.stoneLight);
                for (const z of [-20, 0, 20])
                  b.translate(0, 0.85, z, () => {
                    b.box(1.4, 0.7, 1.4, C.stoneLight);
                    b.translate(0, 0.7, 0, () => b.figure(2.1, C.stoneLight));
                  });
              });
            });
          });
        });
      }

      // Central Ionic portico on local +z front (6 columns, clean entablature + triangular pediment).
      b.translate(0, 0, 18, () => {
        for (let i = 0; i < 5; i++)
          b.translate(0, 0, 7.8 + i * 0.65, () =>
            b.box(47 + i * 0.8, 2.5 - i * 0.45, 0.85, C.sandstoneLight),
          );
        b.box(46, 2.5, 15, C.sandstoneLight);
        // Portico rear wall against hall front (hall front at local z = 22 -> local 4 here).
        b.translate(0, 2.5, 3.6, () => {
          b.box(42, 17.2, 3.2, C.cream);
          for (const x of [-14, -7, 0, 7, 14]) {
            b.translate(x, 2.5, 1.62, () => b.box(3.2, 10.5, 0.3, C.glassDark));
          }
        });
        for (const x of [-17.5, -10.5, -3.5, 3.5, 10.5, 17.5])
          b.translate(x, 2.5, 8.6, () =>
            b.column(1.32, 17.2, C.cream, { segments: 12, baseColor: C.stoneLight }),
          );
        b.translate(0, 19.7, 4.4, () => {
          b.box(45, 2.1, 12.4, C.stoneLight);
          b.translate(0, 2.1, 0, () => b.pediment(45, 3.4, 12.4, C.cream, { trimColor: C.stoneLight }));
          // Pediment relief bars on front triangle face (inside triangle slope).
          const frontZ = 6.2 + 0.05;
          for (const [ry, rw] of [
            [0.9, 24],
            [1.7, 15],
            [2.5, 7],
          ])
            b.translate(0, ry, frontZ, () => b.box(rw, 0.55, 0.18, C.sandstone));
          // Acroterion statues on pediment corners and apex plinths.
          for (const x of [-20.5, 20.5]) b.translate(x, 0.6, 0, () => b.figure(3.2, C.stoneLight));
        });
      });

      // The reference has a second, higher pediment above a clerestory band, behind the portico pediment.
      b.translate(0, 20.5, 14, () => {
        b.box(40, 5.0, 14, C.cream);
        for (const z of [-7.03, 7.03]) {
          for (let i = -6; i <= 6; i++)
            b.translate(i * 2.65, 0.65, z, () => {
              b.box(1.85, 1.8, 0.26, C.stoneLight);
              b.box(1.25, 1.35, 0.3, C.glassDark);
            });
        }
        b.translate(0, 5.0, 0, () => {
          b.pediment(40.5, 2.8, 14.4, C.cream, { trimColor: C.stoneLight });
          for (let i = -5; i <= 5; i++)
            b.translate(i * 2.5, 0.8, 7.25, () => b.figure(0.8 + (5 - Math.abs(i)) * 0.13, C.sandstoneLight));
        });
      });

      // Rooftop Apollo / chariot sculptural group on the upper ridge pedestal.
      b.translate(0, 26.2, 14, () => {
        b.box(12.5, 1.9, 5.2, C.stoneLight);
        b.translate(0, 1.9, 0, () => {
          // Chariot horses + Apollo figure (stone marble colour).
          for (const hx of [-3.5, -1.2, 1.2, 3.5]) {
            b.translate(hx, 0, 1.0, () => {
              for (const lx of [-0.24, 0.24])
                for (const lz of [-0.5, 0.5])
                  b.translate(lx, 0, lz, () => b.box(0.22, 1.2, 0.22, C.stoneLight));
              b.translate(0, 1.08, 0, () => b.box(0.74, 0.8, 1.75, C.stoneLight));
              b.beam([0, 1.65, 0.68], [0, 2.55, 1.05], 0.46, C.stoneLight);
              b.translate(0, 2.42, 1.18, () => b.box(0.36, 0.42, 0.72, C.stoneLight));
            });
          }
          b.translate(0, 0, -1.15, () => {
            b.box(2.6, 1.2, 1.4, C.stoneLight);
            b.translate(0, 1.2, 0, () => b.figure(3.0, C.stoneLight));
          });
        });
      });
    },
  },
  {
    id: 'st-hedwig-cathedral-berlin',
    cityId: 'berlin-mitte',
    position: { x: 328, z: 191.8 },
    yaw: 0,
    height: 44,
    expectedHeight: 44,
    footprint: [41, 51],
    quizCamera: { yaw: 0.35, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 19 },
    explorerCamera: { yaw: -0.4, zoomIndex: 1, targetHeight: 19 },
    references: [
      {
        title:
          "St. Hedwig's Cathedral (erected 1747–1773 by Knobelsdorff in Baroque style, modelled on Roman Pantheon form)",
        url: 'https://en.wikipedia.org/wiki/St._Hedwig%27s_Cathedral',
      },
      {
        title: 'OSM St. Hedwigs-Kathedrale footprint centre (327.9, 191.8), ~39 m diameter rotunda',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Pantheon-inspired ~34 m rotunda with a shallow relief-fronted portico, broad green copper dome and simple cross at ~44 m.',
    build(b) {
      // Circular stepped podium and rusticated drum.
      b.cylinder(20.4, 1.2, 32, C.sandstoneDark);
      b.translate(0, 1.2, 0, () => b.cylinder(19.2, 1.2, 32, C.sandstone));
      b.translate(0, 2.4, 0, () => {
        b.cylinder(16.8, 21.0, 32, C.sandstone);
        for (let y = 0.8; y < 20.5; y += 1.45)
          b.translate(0, y, 0, () => b.cylinder(16.86, 0.12, 32, C.sandstoneDark, { capTop: false }));
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI * 2) / 16;
          radial(b, 16.83, 0, a, () => b.box(1.05, 21.0, 0.5, C.sandstoneLight));
          radial(b, 16.89, 3.0, a + Math.PI / 16, () =>
            archPanel(b, 1.75, 13.5, C.glassDark, C.sandstoneLight, true),
          );
        }
        b.translate(0, 21.0, 0, () => {
          b.cylinder(18.0, 1.3, 32, C.sandstoneLight);
          b.translate(0, 1.3, 0, () => {
            // Broad, low copper dome with subtle standing seams and no lantern.
            b.dome(16.6, 15.3, 32, C.patinaDark, { style: 'hemisphere' });
            domeRibs(b, 16.6, 15.3, 0, 32, C.patina, 0.12, 1.48);
            b.cylinder(16.75, 0.3, 32, C.patinaDark);
            b.translate(0, 14.95, 0, () => {
              b.cylinder(3.0, 0.35, 24, C.patinaDark);
              b.translate(0, 0.35, 0, () => b.cross(4.0, C.gold));
            });
          });
        });
      });

      // Shallow integrated front: three glazed arches alternating with two blind arches.
      b.translate(0, 0, 17.0, () => {
        b.box(29, 2.4, 8.0, C.sandstone);
        for (let i = 0; i < 4; i++)
          b.translate(0, 0, 4.0 + i * 0.65, () => b.box(28 + i * 0.5, 1.8 - i * 0.42, 0.85, C.sandstoneDark));
        b.translate(0, 2.4, 0, () => {
          b.box(28, 15.4, 2.8, C.sandstoneLight);
          for (const x of [-13, -7.8, -2.6, 2.6, 7.8, 13])
            b.translate(x, 0, 1.25, () =>
              b.column(0.55, 15.4, C.sandstoneLight, { segments: 12, baseColor: C.sandstone }),
            );
          for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) {
            const glazed = Math.abs(x) < 0.1 || Math.abs(x) > 9;
            b.translate(x, 0.8, 1.46, () =>
              archPanel(b, 3.0, 8.8, glazed ? C.glassDark : C.sandstone, C.sandstoneLight, glazed),
            );
            // Framed relief panels above every arch.
            b.translate(x, 10.2, 1.46, () => {
              b.box(4.1, 3.9, 0.24, C.sandstone);
              b.box(3.55, 3.35, 0.28, C.sandstoneLight);
              b.translate(0, 0.25, 0.2, () => b.figure(2.65, C.sandstoneDark));
            });
          }
          b.translate(0, 15.4, 0, () => {
            b.box(29.2, 2.0, 3.6, C.sandstoneLight);
            // Gilded inscription rhythm across the entablature.
            for (let i = -13; i <= 13; i++)
              b.translate(i * 0.95, 0.75, 1.86, () =>
                b.box(0.5, 0.55, 0.12, i % 3 === 0 ? C.gold : C.sandstoneDark),
              );
            b.translate(0, 2.0, 0, () => {
              b.pediment(29.2, 4.6, 3.6, C.sandstoneLight, { trimColor: C.sandstone });
              for (let i = -6; i <= 6; i++)
                b.translate(i * 1.65, 0.85, 1.86, () =>
                  b.figure(0.9 + (6 - Math.abs(i)) * 0.25, C.sandstoneDark),
                );
            });
          });
        });
      });
    },
  },
];
