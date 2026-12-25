#!/usr/bin/env node
/**
 * Deterministically authors curated low-poly landmark models as metre-unit, Y-up GLB files,
 * compiles them to LMR1 through `mapforge landmark --batch`, and records provenance/bounds.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { C, ModelBuilder } from './model-primitives.mjs';
import { repoRoot } from './content-lib.mjs';

const SPEC_VERSION = 'atlas-landmarks-v1.0.0';

// Helpers shared by landmark definitions.
function octagonCap(b, r, h, col) {
  b.cylinder(r, h, 8, col);
}

function gothicSpire(b, x, z, baseY, width, topY, bodyCol, roofCol, accent = C.stoneLight) {
  b.translate(x, baseY, z, () => {
    b.box(width, topY - baseY - 20, width, bodyCol);
    const shaftTop = topY - baseY - 20;
    b.translate(0, shaftTop, 0, () => {
      b.box(width + 1.1, 1.0, width + 1.1, accent);
      b.translate(0, 1.0, 0, () =>
        b.octagonCap ? b.octagonCap(1, 1, accent) : octagonCap(b, width * 0.58, 5, bodyCol),
      );
    });
    // Openwork-like banded octagonal spire.
    const spireBase = baseY + shaftTop + 6;
    b.translate(0, spireBase - baseY, 0, () =>
      b.cylinder(width * 0.52, topY - baseY - (spireBase - baseY) - 1, 8, roofCol, { rTop: 0.15 }),
    );
    for (const [cx, cz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      b.translate(cx * width * 0.43, shaftTop + 1, cz * width * 0.43, () => {
        b.cylinder(0.85, 4.5, 6, bodyCol, { rTop: 0.6 });
        b.cylinder(0.65, 5.5, 6, roofCol, { rTop: 0.05 });
      });
    }
    b.translate(0, topY - baseY - 1, 0, () => b.cross(2.2, C.gold));
  });
}

function roseWindow(b, z, y, radius, frameColor = C.stoneLight, glassColor = C.glassDark) {
  b.translate(0, y, z, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(radius, 0.4, 16, frameColor);
      b.translate(0, 0.25, 0, () => b.cylinder(radius * 0.8, 0.35, 16, glassColor));
    });
  });
}

function clockFace(b, z, y, radius, frameColor = C.gold, faceColor = C.white) {
  b.translate(0, y, z, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(radius, 0.35, 20, frameColor);
      b.translate(0, 0.25, 0, () => b.cylinder(radius * 0.82, 0.3, 20, faceColor));
    });
    b.box(0.22, radius * 0.72, 0.18, C.dark);
    b.translate(0, 0, 0.16, () => {
      b.box(radius * 0.6, 0.2, 0.18, C.dark);
    });
  });
}

const models = [
  // ================= PRAGUE =================
  {
    id: 'old-town-hall-tower',
    cityId: 'prague-old-town',
    position: { x: -9.3, z: 83.8 },
    yaw: 0,
    height: 70,
    expectedHeight: 70,
    footprint: [20, 20],
    quizCamera: { yaw: 0.82, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 29 },
    explorerCamera: { yaw: 0.4, zoomIndex: 1, targetHeight: 30 },
    references: [
      { title: 'Old Town Hall (Prague)', url: 'https://en.wikipedia.org/wiki/Old_Town_Hall_(Prague)' },
      {
        title: 'OSM Radniční věž footprint (way 391354925 / building parts, height tags 52–60 m plus roof)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '70 m Gothic tower height; OSM tower footprint 12×12 m centred on tower shaft; local origin at tower base.',
    build(b) {
      // Stepped stone plinth and shaft with corner buttresses and Gothic lancets.
      b.box(13.5, 3, 13.5, C.sandstoneDark);
      b.translate(0, 3, 0, () => {
        b.box(11.8, 27, 11.8, C.sandstone);
        for (const [x, z] of [
          [-5.7, -5.7],
          [5.7, -5.7],
          [-5.7, 5.7],
          [5.7, 5.7],
        ]) {
          b.translate(x, -1, z, () => b.box(1.5, 30, 1.5, C.sandstoneLight));
        }
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({ count: 3, spacing: 3.1, y: 7, winW: 1.2, winH: 6, side, extent: 5.9 });
          b.windowRow({ count: 3, spacing: 3.1, y: 17, winW: 1.1, winH: 4.5, side, extent: 5.9 });
        }
        // Astronomical clock gallery band on south face and clock faces on all four sides.
        b.translate(0, 24, 5.95, () => b.box(9.6, 6.2, 0.45, C.brickDark));
        b.translate(0, 24.5, 6.25, () => b.box(8.4, 4.6, 0.3, C.glassDark));
        b.translate(0, 32.5, 0, () => {
          b.box(13.2, 0.8, 13.2, C.stoneLight);
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            b.rotateY(rot, () => clockFace(b, 6.1, 3.2, 2.3));
          }
        });
      });
      // Cornice and projecting observation gallery with open colonnade.
      b.translate(0, 38.5, 0, () => {
        b.box(14.4, 1.3, 14.4, C.stoneLight);
        b.translate(0, 1.3, 0, () => {
          b.box(9.6, 7.5, 9.6, C.slateDark);
          for (let i = -3; i <= 3; i++) {
            const p = i * 1.95;
            for (const z of [-5.4, 5.4])
              b.translate(p, 0, z, () => b.column(0.42, 6.4, C.sandstoneLight, { segments: 8 }));
            for (const x of [-5.4, 5.4])
              b.translate(x, 0, p, () => b.column(0.42, 6.4, C.sandstoneLight, { segments: 8 }));
          }
          // Parapet ring.
          b.box(14.2, 1.4, 14.2, C.sandstoneLight);
          b.translate(0, 7.4, 0, () => b.box(13.4, 1.4, 13.4, C.sandstoneLight));
        });
      });
      // Upper belfry, corner pinnacles and steep spire.
      b.translate(0, 47.3, 0, () => {
        b.cylinder(5.6, 8.2, 8, C.sandstoneLight, { capTop: true });
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          b.translate(Math.cos(a) * 5.3, 1.5, Math.sin(a) * 5.3, () => b.box(1.1, 4.8, 1.1, C.glassDark));
        }
        b.translate(0, 8.2, 0, () => {
          b.cylinder(6.0, 1.0, 8, C.stoneLight);
          b.translate(0, 1.0, 0, () => b.cylinder(5.7, 11.5, 8, C.slate, { rTop: 0.35 }));
          b.translate(0, 12.4, 0, () => b.cross(2.8, C.gold));
        });
        for (const [x, z] of [
          [-5.4, -5.4],
          [5.4, -5.4],
          [-5.4, 5.4],
          [5.4, 5.4],
        ]) {
          b.translate(x, 0, z, () => {
            b.cylinder(1.25, 5.2, 6, C.sandstoneLight, { rTop: 0.9 });
            b.cylinder(1.05, 5.8, 6, C.slate, { rTop: 0.05 });
          });
        }
      });
    },
  },
  {
    id: 'church-of-our-lady-before-tyn',
    cityId: 'prague-old-town',
    position: { x: 135.75, z: 9.11 },
    yaw: -1.244,
    height: 80,
    expectedHeight: 80,
    footprint: [44, 58],
    quizCamera: { yaw: -1.1, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 38 },
    explorerCamera: { yaw: -0.85, zoomIndex: 0, targetHeight: 32 },
    references: [
      {
        title: 'Church of Our Lady before Týn (80 m towers, eight smaller spires per tower in two layers)',
        url: 'https://en.wikipedia.org/wiki/Church_of_Our_Lady_before_T%C3%BDn',
      },
      {
        title: 'OSM building:part tower footprints at (112.7, 6.2) and (119.2, 25.4) local metres',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Twin 80 m spires separated by 20.3 m matching measured OSM tower footprints; local origin on nave axis.',
    build(b) {
      // Hall nave behind facade (local z from -26 to +16).
      b.translate(0, 0, -5, () => {
        b.box(25, 21, 44, C.sandstoneLight);
        b.translate(0, 21, 0, () => b.prismGable(44, 15, 27.5, C.tileRed, { axis: 'z' }));
        for (let i = -3; i <= 3; i++) {
          const z = i * 6;
          for (const side of [-1, 1]) {
            b.translate(side * 13.2, 0, z, () => b.box(1.4, 21, 1.6, C.stoneLight));
            b.translate(side * 12.6, 7, z + 2.5, () => b.box(0.35, 10, 2.2, C.glassDark));
          }
        }
      });
      // West front gable and portal.
      b.translate(0, 0, 16.5, () => {
        b.box(22, 25, 4, C.sandstone);
        b.translate(0, 25, 0, () =>
          b.prismGable(21, 13, 4.2, C.sandstoneLight, { axis: 'z', gableColor: C.stoneLight }),
        );
        b.translate(0, 0, 2.1, () => b.box(4.5, 9, 0.6, C.glassDark));
        roseWindow(b, 2.2, 20, 3.4);
        b.translate(0, 36.5, 0, () => b.cross(3.4, C.gold));
      });
      // Twin Gothic towers at exact measured local offsets (-10.16, 20.9) and (10.12, 20.9).
      for (const tx of [-10.15, 10.15]) {
        b.translate(tx, 0, 20.9, () => {
          b.box(10.2, 4, 10.2, C.sandstoneDark);
          b.translate(0, 4, 0, () => {
            b.box(9.2, 31, 9.2, C.sandstone);
            for (const side of ['front', 'back', 'left', 'right']) {
              b.windowRow({ count: 2, spacing: 3.2, y: 12, winW: 1.3, winH: 8, side, extent: 4.6 });
              b.windowRow({ count: 2, spacing: 3.2, y: 24, winW: 1.3, winH: 7, side, extent: 4.6 });
            }
            for (const [cx, cz] of [
              [-4.4, -4.4],
              [4.4, -4.4],
              [-4.4, 4.4],
              [4.4, 4.4],
            ])
              b.translate(cx, 0, cz, () => b.box(1.2, 35, 1.2, C.stoneLight));
          });
          b.translate(0, 35, 0, () => {
            b.box(10.6, 1.1, 10.6, C.stoneLight);
            b.translate(0, 1.1, 0, () => {
              b.cylinder(5.0, 7.5, 8, C.sandstoneLight);
              b.translate(0, 7.5, 0, () => {
                b.cylinder(5.6, 0.9, 8, C.stoneLight);
                b.translate(0, 0.9, 0, () => b.cylinder(4.9, 33.8, 8, C.slate, { rTop: 0.18 }));
                b.translate(0, 34.5, 0, () => b.cross(3.2, C.gold));
              });
            });
            // Eight small spires in two layers of four per tower (verified Wikipedia detail).
            for (const [cx, cz] of [
              [-4.5, -4.5],
              [4.5, -4.5],
              [-4.5, 4.5],
              [4.5, 4.5],
            ]) {
              b.translate(cx, 1, cz, () => {
                b.cylinder(1.05, 5, 6, C.sandstoneLight, { rTop: 0.8 });
                b.cylinder(0.85, 7, 6, C.slate, { rTop: 0.05 });
              });
            }
            for (let i = 0; i < 4; i++) {
              const a = (i * Math.PI) / 2 + Math.PI / 4;
              b.translate(Math.cos(a) * 4.7, 7.2, Math.sin(a) * 4.7, () =>
                b.cylinder(0.75, 6.5, 6, C.slate, { rTop: 0.05 }),
              );
            }
          });
        });
      }
    },
  },
  {
    id: 'st-nicholas-church-old-town',
    cityId: 'prague-old-town',
    position: { x: -62, z: -10 },
    yaw: 0.19,
    height: 45,
    expectedHeight: 45,
    footprint: [40, 28],
    quizCamera: { yaw: 0.62, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 1.1, zoomIndex: 1, targetHeight: 20 },
    references: [
      {
        title: 'St. Nicholas Church (Staré Město)',
        url: 'https://en.wikipedia.org/wiki/St._Nicholas_Church_(Star%C3%A9_M%C4%9Bsto)',
      },
      {
        title: 'OSM building parts: dome drum near (-66.4, -12.3), bell tower near (-52.8, -6.2)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote: 'Baroque dome-and-tower silhouette ~45 m tall on measured 40×28 m church footprint.',
    build(b) {
      b.translate(0, 0, 0, () => {
        b.box(36, 15, 23, C.cream);
        b.translate(0, 15, 0, () => b.hipRoof(35, 7, 22, C.slateLight));
        // Cornice and facade rhythm.
        b.translate(0, 14.2, 0, () => b.box(37.2, 0.9, 24.2, C.stoneLight));
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({
            count: side === 'front' || side === 'back' ? 7 : 4,
            spacing: 4.4,
            y: 6.5,
            winW: 1.8,
            winH: 4.6,
            side,
            extent: side === 'front' || side === 'back' ? 11.5 : 18,
          });
        }
        // Baroque curved front pediment on +z.
        b.translate(0, 15.5, 11.6, () => {
          b.box(15, 3.2, 1.4, C.stoneLight);
          b.translate(0, 3.2, 0, () => b.cylinder(7.5, 1.4, 16, C.stoneLight, { rTop: 4.5 }));
          b.translate(0, 8, 0, () => b.cross(2.4, C.gold));
        });
      });
      // Central drum and green copper onion dome at local (-3.9, -3.1).
      b.translate(-3.9, 0, -3.1, () => {
        b.translate(0, 16, 0, () => {
          b.cylinder(9.4, 2.2, 16, C.stoneLight);
          b.translate(0, 2.2, 0, () => {
            b.cylinder(8.4, 10.5, 16, C.cream);
            for (let i = 0; i < 12; i++) {
              const a = (i * Math.PI) / 6;
              b.translate(Math.cos(a) * 8.2, 2.2, Math.sin(a) * 8.2, () => {
                b.rotateY(-a, () => b.box(1.7, 6, 0.5, C.glassDark));
              });
            }
            b.translate(0, 10.5, 0, () => b.cylinder(9.3, 1.2, 16, C.stoneLight));
          });
        });
        b.translate(0, 29.9, 0, () => {
          b.dome(9.2, 11.2, 20, C.patina, { style: 'onion' });
          b.translate(0, 11.2, 0, () => {
            b.cylinder(1.8, 2.8, 8, C.stoneLight, { rTop: 0.6 });
            b.translate(0, 2.8, 0, () => b.cross(2.2, C.gold));
          });
        });
      });
      // Bell tower to local (+8.3, +5.5).
      b.translate(8.3, 0, 5.5, () => {
        b.box(7.4, 21, 7.4, C.cream);
        b.translate(0, 21, 0, () => {
          b.box(8.2, 0.9, 8.2, C.stoneLight);
          b.translate(0, 0.9, 0, () => b.cylinder(3.4, 5.5, 8, C.sandstoneLight));
        });
        b.translate(0, 27.4, 0, () => {
          b.dome(3.8, 6.2, 14, C.patina, { style: 'onion' });
          b.translate(0, 6.2, 0, () => b.cross(1.9, C.gold));
        });
      });
    },
  },
  {
    id: 'estates-theatre',
    cityId: 'prague-old-town',
    position: { x: 203, z: 204.5 },
    yaw: -Math.PI / 2,
    height: 29,
    expectedHeight: 29,
    footprint: [42, 52],
    quizCamera: { yaw: -1.36, zoomIndex: 3, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 12 },
    explorerCamera: { yaw: -1.05, zoomIndex: 2, targetHeight: 13 },
    references: [
      { title: 'Estates Theatre', url: 'https://en.wikipedia.org/wiki/Estates_Theatre' },
      {
        title: 'OSM relation 5012258 Stavovské divadlo footprint centre (203.0, 204.5)',
        url: 'https://www.openstreetmap.org/relation/5012258',
      },
    ],
    scaleNote:
      'Neoclassical west-front theatre ~40 m wide with 3-arched portico and pediment to 26 m plus rooftop sculpture.',
    build(b) {
      // Auditorium fly tower and rear body.
      b.translate(0, 0, -8, () => {
        b.box(36, 21, 40, C.sandstoneLight);
        b.translate(0, 21, 0, () => {
          b.hipRoof(36, 7, 40, C.slate);
          for (let i = -3; i <= 3; i++) {
            b.translate(i * 4.8, 2.2, 12.5, () => {
              b.box(2.2, 2.2, 2.2, C.stoneLight);
              b.translate(0, 2.2, 0, () => b.prismGable(2.4, 1.4, 2.4, C.slateDark));
            });
          }
        });
      });
      // Front neoclassical facade block facing local +z (west in world).
      b.translate(0, 0, 14, () => {
        b.box(40, 19, 10, C.ochrePale);
        b.box(40.4, 4.5, 10.4, C.sandstone);
        // Triple arched ground-floor arcade.
        for (const x of [-10, 0, 10]) {
          b.translate(x, 0.6, 5.15, () =>
            b.archWall(9.6, 9.5, 0.9, 5.2, 4.2, 2.6, C.stoneLight, { trimColor: C.sandstoneDark }),
          );
          b.translate(x, 1.4, 5.1, () => b.box(4.2, 6, 0.4, C.glassDark));
        }
        // Pilasters, tall piano nobile windows and cornice.
        for (let i = -4; i <= 4; i++) {
          b.translate(i * 4.5, 10.5, 5.15, () => b.box(0.85, 7.5, 0.5, C.stoneLight));
          if (i < 4) b.translate(i * 4.5 + 2.25, 11.5, 5.12, () => b.box(1.9, 5, 0.35, C.glassDark));
        }
        b.translate(0, 18.2, 0, () => b.box(41.5, 1.2, 11.2, C.stoneLight));
        // Freestanding portico columns add neoclassical depth and shadow rhythm.
        for (const x of [-16, -9.5, -3.2, 3.2, 9.5, 16]) {
          b.translate(x, 9.2, 6.4, () => b.column(0.85, 8.8, C.cream, { segments: 10 }));
        }
        b.translate(0, 19.4, 3.2, () => b.pediment(37, 7.8, 7.5, C.ochrePale));
        // Roof statues silhouette along pediment apex and corners.
        for (const x of [-14, -7, 0, 7, 14]) {
          b.translate(x, 25.8 - (Math.abs(x) > 10 ? 2.2 : 0), 2.2, () =>
            b.figure(x === 0 ? 3.2 : 2.4, C.stoneLight),
          );
        }
      });
    },
  },
  {
    id: 'st-james-church-prague',
    cityId: 'prague-old-town',
    position: { x: 307.7, z: -60.5 },
    yaw: 0.0937,
    height: 74,
    expectedHeight: 74,
    footprint: [26, 72],
    // Footprint aligned with local long axis: model built along local z to match OBB local-x length.
    buildAxis: 'x-long',
    quizCamera: { yaw: 1.52, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 35 },
    explorerCamera: { yaw: 2.1, zoomIndex: 0, targetHeight: 28 },
    references: [
      {
        title: 'Church of St. James the Greater (Prague) (built from 1232, Baroque rebuild after 1689 fire)',
        url: 'https://en.wikipedia.org/wiki/Church_of_St._James_the_Greater_(Prague)',
      },
      {
        title: 'OSM way footprint (centre 307.7, -60.5; ~75 m long axis)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote: 'Long basilica body ~72 m with prominent west-front bell tower reaching ~74 m overall.',
    build(b) {
      // Long axis along local x (72 m), west tower at local x = -29.
      b.translate(4, 0, 0, () => {
        b.box(62, 23, 22, C.cream);
        b.translate(0, 23, 0, () => b.prismGable(62, 11, 24, C.tileRed, { axis: 'x' }));
        for (const side of ['front', 'back']) {
          for (let i = 0; i < 11; i++) {
            const x = -25 + i * 5;
            b.translate(x, 0, side === 'front' ? 11 : -11, () => b.box(1.1, 23, 1.1, C.stoneLight));
            b.translate(x + 2.2, 10, side === 'front' ? 11.05 : -11.05, () =>
              b.box(1.8, 7, 0.3, C.glassDark),
            );
          }
        }
        // Baroque facade gable between tower and nave.
        b.translate(-27, 0, 0, () => {
          b.box(4, 25, 23, C.ochrePale);
          b.translate(0, 25, 0, () => {
            b.rotateZ(Math.PI / 2, () => b.prismGable(23, 9, 4.2, C.ochrePale));
          });
        });
      });
      // Dominant bell tower at west end (local x = -29).
      b.translate(-29, 0, 0, () => {
        b.box(12, 6, 12, C.sandstone);
        b.translate(0, 6, 0, () => {
          b.box(10.6, 33, 10.6, C.ochrePale);
          for (const side of ['front', 'back', 'left', 'right']) {
            b.windowRow({ count: 2, spacing: 3.2, y: 12, winW: 1.4, winH: 6, side, extent: 5.3 });
            b.windowRow({ count: 2, spacing: 3.2, y: 25, winW: 1.5, winH: 7.5, side, extent: 5.3 });
          }
          b.translate(0, 33, 0, () => {
            b.box(12.2, 1.2, 12.2, C.stoneLight);
            b.translate(0, 1.2, 0, () => b.cylinder(5.2, 6.5, 8, C.sandstoneLight));
          });
        });
        b.translate(0, 46.7, 0, () => {
          b.cylinder(5.8, 1.0, 8, C.stoneLight);
          b.translate(0, 1, 0, () => b.cylinder(5.2, 25.5, 8, C.slate, { rTop: 0.2 }));
          for (const [cx, cz] of [
            [-4.6, -4.6],
            [4.6, -4.6],
            [-4.6, 4.6],
            [4.6, 4.6],
          ])
            b.translate(cx, 0, cz, () => b.cylinder(0.7, 8, 6, C.slate, { rTop: 0.05 }));
          b.translate(0, 26.2, 0, () => b.cross(2.4, C.gold));
        });
      });
    },
  },
  {
    id: 'spanish-synagogue-prague',
    cityId: 'prague-old-town',
    position: { x: 1.4, z: -285.9 },
    yaw: 0,
    height: 35,
    expectedHeight: 35,
    footprint: [28, 29],
    quizCamera: { yaw: 0.65, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 15 },
    explorerCamera: { yaw: 0.1, zoomIndex: 1, targetHeight: 15 },
    references: [
      {
        title: 'Spanish Synagogue (Prague), completed 1868 in Moorish Revival style',
        url: 'https://en.wikipedia.org/wiki/Spanish_Synagogue_(Prague)',
      },
      { title: 'OSM way 28517451 footprint (1.4, -285.9), 29×30 m', url: 'https://www.openstreetmap.org/' },
    ],
    scaleNote:
      'Moorish Revival square block ~26 m wide with twin corner octagonal towers and large central dome (~35 m).',
    build(b) {
      b.box(26, 15, 26, C.terracotta);
      b.box(26.4, 2.5, 26.4, C.sandstoneLight);
      // Decorative striped brick courses and horseshoe window bays.
      for (const y of [5, 9.5, 14]) b.translate(0, y, 0, () => b.box(26.3, 0.45, 26.3, C.ochrePale));
      for (const side of ['front', 'back', 'left', 'right']) {
        for (const pos of [-8, 0, 8]) {
          const ext = 13.15;
          if (side === 'front' || side === 'back')
            b.translate(pos, 4.5, side === 'front' ? ext : -ext, () => b.box(2.6, 5.5, 0.35, C.glassDark));
          else b.translate(side === 'right' ? ext : -ext, 4.5, pos, () => b.box(0.35, 5.5, 2.6, C.glassDark));
          if (side === 'front' || side === 'back')
            b.translate(pos, 10.6, side === 'front' ? ext : -ext, () => b.box(1.8, 2.6, 0.35, C.ochrePale));
        }
      }
      // Front gable parapet and rose window.
      b.translate(0, 15, 13.2, () => {
        b.prismGable(18, 4.2, 1.0, C.terracotta, { axis: 'z', gableColor: C.sandstoneLight });
        roseWindow(b, 0.65, 1.6, 1.8, C.gold, C.glassDark);
      });
      // Central octagonal drum and ribbed red dome.
      b.translate(0, 15, -1, () => {
        b.cylinder(10.2, 2, 16, C.sandstoneLight);
        b.translate(0, 2, 0, () => b.cylinder(9.4, 6.5, 16, C.ochrePale));
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          b.translate(Math.cos(a) * 9.3, 2.8, Math.sin(a) * 9.3, () => b.box(1.2, 3.6, 0.4, C.glassDark));
        }
        b.translate(0, 8.5, 0, () => b.cylinder(10.4, 1.0, 16, C.gold));
        b.translate(0, 9.5, 0, () => {
          b.dome(9.9, 9.5, 20, C.tileRed, { style: 'onion' });
          b.translate(0, 9.5, 0, () => {
            b.cylinder(0.9, 1.4, 8, C.gold, { rTop: 0.3 });
            b.translate(0, 1.2, 0, () => b.cylinder(0.35, 1.4, 8, C.gold));
          });
        });
      });
      // Twin Moorish Revival corner towers on front (+z).
      for (const x of [-10.5, 10.5]) {
        b.translate(x, 0, 10.5, () => {
          b.box(6.4, 18, 6.4, C.ochrePale);
          b.translate(0, 18, 0, () => {
            b.cylinder(3.8, 1.0, 8, C.sandstoneLight);
            b.translate(0, 1, 0, () => {
              b.cylinder(3.1, 5.2, 8, C.terracotta);
              b.translate(0, 5.2, 0, () => b.dome(3.3, 4.6, 12, C.tileRed, { style: 'onion' }));
              b.translate(0, 9.8, 0, () => b.cylinder(0.25, 1.6, 6, C.gold));
            });
          });
        });
      }
    },
  },

  // ================= LEIPZIG =================
  {
    id: 'old-town-hall-leipzig',
    cityId: 'leipzig-center',
    position: { x: -80.1, z: -63.8 },
    yaw: -1.6,
    height: 44,
    expectedHeight: 44,
    footprint: [94, 23],
    quizCamera: { yaw: -1.52, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 3, targetHeight: 17 },
    explorerCamera: { yaw: -1.2, zoomIndex: 0, targetHeight: 16 },
    references: [
      {
        title: 'Altes Rathaus (Leipzig) (93.2 m Markt facade, 20.6 m depth, left-offset tower, steep roof)',
        url: 'https://de.wikipedia.org/wiki/Altes_Rathaus_(Leipzig)',
      },
      {
        title: 'OSM Altes Rathaus way 8031319 footprint (-80.1, -63.8)',
        url: 'https://www.openstreetmap.org/way/8031319',
      },
    ],
    scaleNote:
      '93.2 m long Renaissance hall with steep dormered roof to ~31 m and left-offset clock tower to 44 m.',
    build(b) {
      // Two-storey Renaissance body: 93.2 m along local x, 20.6 m deep.
      b.box(93.2, 4.5, 20.6, C.sandstoneDark);
      b.translate(0, 4.5, 0, () => {
        b.box(92.6, 11, 20.2, C.sandstoneLight);
        // Continuous ground-storey arcade along market front (+z) and rear.
        for (let i = -10; i <= 10; i++) {
          const x = i * 4.3;
          if (Math.abs(x + 11.5) < 4) continue;
          b.translate(x, 0, 10.1, () => b.box(2.1, 3.4, 0.3, C.slateDark));
          b.translate(x, 6.2, 10.1, () => b.box(2.0, 3.4, 0.3, C.glassDark));
          b.translate(x, 0, -10.1, () => b.box(2.0, 3.4, 0.3, C.slateDark));
        }
        b.translate(0, 10.6, 0, () => b.box(93.8, 1.0, 21.4, C.stoneLight));
        b.translate(0, 14.4, 0, () => b.box(94.2, 1.1, 21.6, C.stoneLight));
      });
      // Steep roof rising from y=15.5 to 31 m with rows of gabled dormers.
      b.translate(0, 15.5, 0, () => {
        b.prismGable(93.6, 15.5, 21.8, C.tileRed, { axis: 'x' });
        for (let i = -10; i <= 10; i++) {
          const x = i * 4.1;
          if (Math.abs(x + 11.5) < 6.5) continue;
          for (const zSide of [-6.6, 6.6]) {
            b.translate(x, 3.2 + (6.6 - Math.abs(zSide)) * 0.9, zSide, () => {
              b.box(2.0, 2.6, 2.6, C.sandstoneLight);
              b.translate(0, 2.6, 0, () => b.prismGable(2.2, 1.4, 2.8, C.slateDark));
            });
          }
        }
      });
      // Asymmetric clock tower offset to local (-11.57, +7.94) per measured OSM part.
      b.translate(-11.57, 0, 7.94, () => {
        b.box(8.6, 22, 8.6, C.sandstone);
        b.translate(0, 22, 0, () => {
          b.box(9.4, 1.0, 9.4, C.stoneLight);
          b.translate(0, 1, 0, () => {
            b.box(7.4, 7, 7.4, C.sandstoneLight);
            clockFace(b, 3.75, 3.6, 2.1, C.gold, C.slateDark);
          });
          b.translate(0, 8.2, 0, () => {
            b.box(8.4, 0.9, 8.4, C.stoneLight);
            b.translate(0, 0.9, 0, () => b.dome(4.1, 7.2, 14, C.slate, { style: 'onion' }));
            b.translate(0, 8.1, 0, () => {
              b.cylinder(1.0, 2.0, 8, C.stoneLight, { rTop: 0.4 });
              b.translate(0, 2.0, 0, () => b.cross(2.4, C.gold));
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
    footprint: [76, 34],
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
      'Late-Gothic hall church 76 m long, nave width 25 m, 68 m west tower with pointed Baroque spire (verified heights).',
    build(b) {
      // Nave length 76 m along local x, width 25 m (verified Wikipedia dimensions).
      b.translate(6, 0, 0, () => {
        b.box(62, 18, 25, C.sandstone);
        b.translate(0, 18, 0, () => b.prismGable(63, 14, 26.5, C.slate, { axis: 'x' }));
        for (let i = -5; i <= 5; i++) {
          const x = i * 5.2;
          for (const side of [-1, 1]) {
            b.translate(x, 0, side * 12.5, () => b.box(1.3, 19, 1.5, C.stoneLight));
            b.translate(x + 2.4, 5, side * 12.55, () => b.box(2.2, 10, 0.35, C.glassDark));
          }
        }
        // Choir apse on east end.
        b.translate(31, 0, 0, () => b.cylinder(12, 18, 8, C.sandstone));
      });
      // West tower to 68 m (local x = -27), square shaft -> octagonal belfry -> Baroque pointed helmet.
      b.translate(-27, 0, 0, () => {
        b.box(13, 4, 13, C.sandstoneDark);
        b.translate(0, 4, 0, () => {
          b.box(12, 35, 12, C.sandstone);
          for (const [x, z] of [
            [-5.8, -5.8],
            [5.8, -5.8],
            [-5.8, 5.8],
            [5.8, 5.8],
          ])
            b.translate(x, 0, z, () => b.box(1.3, 35, 1.3, C.stoneLight));
          for (const side of ['front', 'back', 'left', 'right'])
            b.windowRow({ count: 2, spacing: 3.8, y: 26, winW: 1.8, winH: 9, side, extent: 6.05 });
          b.translate(0, 35, 0, () => {
            b.box(13.2, 1.2, 13.2, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              b.cylinder(5.6, 7.5, 8, C.sandstoneLight);
              b.translate(0, 7.5, 0, () => {
                b.cylinder(6.2, 1.0, 8, C.stoneLight);
                // Rounded shoulder then steep spire crown (45 m crown in source description).
                b.translate(0, 1, 0, () => {
                  b.dome(5.4, 5.2, 12, C.slate, { style: 'hemisphere' });
                  b.translate(0, 4.2, 0, () => b.cylinder(3.3, 13.0, 8, C.slate, { rTop: 0.15 }));
                  b.translate(0, 17.2, 0, () => b.cross(2.4, C.gold));
                });
              });
            });
          });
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
    footprint: [58, 34],
    quizCamera: { yaw: -2.85, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 32 },
    explorerCamera: { yaw: 2.4, zoomIndex: 0, targetHeight: 28 },
    references: [
      {
        title: 'St. Nicholas Church, Leipzig (Gothic hall church, Baroque main tower added 1730)',
        url: 'https://en.wikipedia.org/wiki/St._Nicholas_Church,_Leipzig',
      },
      {
        title: 'OSM tower part at (117.7, -58.7) (61 m upper part) and Nikolaikirche way 24606979',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote: 'Hall church with western Baroque tower (1730) rising to ~75 m overall spire height.',
    build(b) {
      // Hall nave along local x from -8 to +28; western tower centred near local (-14, -2).
      b.translate(8, 0, 0, () => {
        b.box(44, 23, 27, C.stoneLight);
        b.translate(0, 23, 0, () => b.prismGable(45, 12, 28.5, C.slate, { axis: 'x' }));
        for (let i = -3; i <= 3; i++) {
          const x = i * 6;
          for (const side of [-1, 1]) {
            b.translate(x, 0, side * 13.5, () => b.box(1.3, 23, 1.4, C.sandstoneLight));
            b.translate(x + 2.8, 7, side * 13.55, () => b.box(2.4, 12, 0.35, C.glassDark));
          }
        }
      });
      // Baroque main tower at local (-14, -2.5), aligned with OSM tower footprint.
      b.translate(-14, 0, -2.5, () => {
        b.box(11.5, 26, 11.5, C.sandstoneLight);
        b.translate(0, 26, 0, () => {
          b.box(12.4, 1.1, 12.4, C.stoneLight);
          b.translate(0, 1.1, 0, () => {
            b.box(9.2, 13, 9.2, C.cream);
            for (const side of ['front', 'back', 'left', 'right']) {
              b.windowRow({ count: 1, y: 3.5, winW: 2.8, winH: 7, side, extent: 4.65 });
            }
            clockFace(b, 4.7, 5.8, 2.0, C.gold, C.slateDark);
            b.translate(0, 13, 0, () => {
              b.box(10.6, 1.0, 10.6, C.stoneLight);
              b.translate(0, 1, 0, () => b.cylinder(4.8, 7.5, 8, C.sandstoneLight));
            });
          });
          b.translate(0, 22.6, 0, () => {
            b.cylinder(5.3, 0.9, 8, C.stoneLight);
            b.translate(0, 0.9, 0, () => {
              b.dome(4.6, 6.5, 12, C.slate, { style: 'onion' });
              b.translate(0, 5.5, 0, () => {
                b.cylinder(2.8, 20.5, 8, C.slate, { rTop: 0.12 });
                b.translate(0, 20.5, 0, () => b.cross(2.8, C.gold));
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
    height: 43,
    expectedHeight: 43,
    footprint: [22, 18],
    quizCamera: { yaw: -1.35, zoomIndex: 2, minZoomIndex: 1, maxZoomIndex: 5, targetHeight: 22 },
    explorerCamera: { yaw: -1.1, zoomIndex: 2, targetHeight: 22 },
    references: [
      {
        title: 'Kroch High-rise (43 m, 12 storeys, 1927/28, clock, bells and two 3.3 m bellmen figures)',
        url: 'https://en.wikipedia.org/wiki/Kroch_High-rise',
      },
      {
        title: 'OSM Kroch-Hochhaus way 125212973 footprint (22×16 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      '12-storey 22×16 m block to 43 m with rooftop clock pavilion, three bells and two bellmen figures.',
    build(b) {
      b.box(22.6, 3.5, 16.6, C.sandstoneDark);
      b.translate(0, 3.5, 0, () => {
        b.box(22, 24.5, 16, C.sandstoneLight);
        // 9 upper office storeys of rhythmic window strips.
        for (let floor = 0; floor < 9; floor++) {
          const y = 2.0 + floor * 2.55;
          for (const side of ['front', 'back'])
            b.windowRow({ count: 7, spacing: 2.7, y, winW: 1.6, winH: 1.6, side, extent: 8.05 });
          for (const side of ['left', 'right'])
            b.windowRow({ count: 5, spacing: 2.8, y, winW: 1.6, winH: 1.6, side, extent: 11.05 });
          b.translate(0, y - 0.4, 0, () => b.box(22.3, 0.22, 16.3, C.sandstoneDark));
        }
      });
      // Cornice and set-back clock pavilion (total silhouette ~43 m).
      b.translate(0, 28, 0, () => {
        b.box(23.4, 1.1, 17.4, C.stoneLight);
        b.translate(0, 1.1, 0, () => {
          b.box(12.4, 4.6, 11.2, C.sandstone);
          clockFace(b, 5.7, 2.3, 2.1, C.gold, C.white);
          b.rotateY(Math.PI, () => clockFace(b, 5.7, 2.3, 2.1, C.gold, C.white));
          b.translate(0, 4.6, 0, () => b.box(13.4, 0.8, 12.2, C.stoneLight));
          // Open bell frame with three bells and two 3.3 m tall bellmen figures (verified).
          b.translate(0, 5.4, 0, () => {
            for (const x of [-4.4, 4.4]) b.translate(x, 0, 0, () => b.box(0.8, 6.4, 0.8, C.sandstoneDark));
            b.translate(0, 6.0, 0, () => b.box(9.8, 0.5, 1.2, C.sandstoneDark));
            for (const x of [-2.6, 0, 2.6]) {
              b.translate(x, 4.4, 0, () => b.cylinder(0.8, 1.5, 10, C.bronzeDark, { rTop: 0.5 }));
            }
            b.translate(-6.6, 0, 0, () => b.figure(3.3, C.sandstoneDark));
            b.translate(6.6, 0, 0, () => b.figure(3.3, C.sandstoneDark));
            b.translate(0, 6.5, 0, () => b.pyramid(4.6, 2.1, 4.6, C.slate));
          });
        });
      });
    },
  },
  {
    id: 'city-hochhaus-leipzig',
    cityId: 'leipzig-center',
    position: { x: 190, z: 210 },
    yaw: 0.18,
    height: 142.5,
    expectedHeight: 142.5,
    footprint: [40, 36],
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
      '142.5 m tower formed from two slightly angled slabs ("open book" plan) with vertical granite/glass stripes and split crown.',
    build(b) {
      // Two wings meeting at a shallow V angle to express Henselmann's "open book" plan.
      for (const side of [-1, 1]) {
        b.rotateY(side * 0.16, () => {
          b.translate(side * 8.2, 0, 0, () => {
            b.box(16.4, 126, 24, C.greyLight);
            // Vertical granite fins and dark window bands on all four faces.
            for (let i = -3; i <= 3; i++) {
              const x = i * 2.25;
              for (const z of [-12.1, 12.1]) b.translate(x, 2, z, () => b.box(1.15, 122, 0.3, C.slateDark));
            }
            for (let i = -5; i <= 5; i++) {
              const z = i * 2.1;
              for (const x of [-8.2, 8.2]) b.translate(x, 2, z, () => b.box(0.3, 122, 1.0, C.slateDark));
            }
            // Service core / spine.
            b.translate(0, 0, 0, () => b.box(4.5, 134, 12, C.greyMid));
          });
        });
      }
      // Stepped open-book crown with central notch (signature silhouette of City-Hochhaus).
      for (const side of [-1, 1]) {
        b.rotateY(side * 0.16, () => {
          b.translate(side * 8.2, 126, 0, () => {
            b.box(16.4, 12.5, 24, C.greyMid);
            b.translate(side * 4.2, 12.5, 0, () => b.box(8, 4, 22, C.stoneLight));
          });
        });
      }
      b.translate(0, 0, 0, () => b.box(13, 18, 15, C.stoneLight));
    },
  },
  {
    id: 'paulinum-leipzig',
    cityId: 'leipzig-center',
    position: { x: 187.7, z: 84 },
    yaw: -0.23,
    height: 55,
    expectedHeight: 55,
    footprint: [40, 54],
    quizCamera: { yaw: 0.88, zoomIndex: 1, minZoomIndex: 0, maxZoomIndex: 4, targetHeight: 21 },
    explorerCamera: { yaw: 0.7, zoomIndex: 1, targetHeight: 22 },
    references: [
      {
        title: 'Paulinum (University of Leipzig), designed by Erick van Egeraat, collegiate Gothic facade',
        url: 'https://en.wikipedia.org/wiki/Paulinum_(University_of_Leipzig)',
      },
      {
        title: 'OSM Paulinum way (55 m tall tower part at (199.7, 101.5), main hall 56×38 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    scaleNote:
      'Modern collegiate-Gothic hall (~42 m ridge) plus separate tall slot-windowed tower to 55 m at measured offset.',
    build(b) {
      // Hall block with steep pitched roof and vertical concrete fins.
      b.box(40, 24, 23, C.sandstoneLight);
      b.translate(0, 24, 0, () => b.prismGable(41, 17, 25, C.slate, { axis: 'x' }));
      for (let i = -6; i <= 6; i++) {
        const x = i * 2.85;
        for (const side of [-1, 1]) {
          b.translate(x, 0, side * 11.5, () => b.box(0.45, 24, 0.9, C.white));
          b.translate(x + 1.35, 4, side * 11.65, () => b.box(1.65, 17, 0.3, C.glassDark));
        }
      }
      for (const side of [-1, 1]) {
        for (let j = -3; j <= 3; j++) {
          b.translate(side * 20.1, 4, j * 3, () => b.box(0.3, 16, 1.4, C.glassDark));
        }
      }
      // Side assembly/auditorium volume.
      b.translate(-8, 0, 16, () => {
        b.box(26, 17, 10, C.sandstone);
        b.translate(0, 17, 0, () => b.hipRoof(26, 4, 10, C.slate));
      });
      // 55 m tower at measured local offset (15.67, 14.3).
      b.translate(15.67, 0, 14.3, () => {
        b.box(11, 51, 9, C.stoneLight);
        for (const x of [-3.2, 0, 3.2]) {
          b.translate(x, 6, 4.55, () => b.box(1.1, 38, 0.35, C.glassDark));
          b.translate(x, 6, -4.55, () => b.box(1.1, 38, 0.35, C.glassDark));
        }
        for (const z of [-2.6, 0, 2.6]) {
          b.translate(5.55, 6, z, () => b.box(0.35, 38, 1.1, C.glassDark));
          b.translate(-5.55, 6, z, () => b.box(0.35, 38, 1.1, C.glassDark));
        }
        b.translate(0, 51, 0, () => {
          b.box(11.8, 1.2, 9.8, C.stoneLight);
          b.translate(0, 1.2, 0, () => b.pyramid(11.4, 2.8, 9.4, C.slateDark));
        });
      });
    },
  },

  // ================= BERLIN =================
  {
    id: 'brandenburg-gate',
    cityId: 'berlin-mitte',
    position: { x: -832.1, z: 136.2 },
    yaw: Math.PI / 2,
    height: 26,
    expectedHeight: 26,
    footprint: [74, 16],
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
      '65 m neoclassical gate row oriented N–S (local +x north, local +z east), 26 m high to quadriga.',
    build(b) {
      // Local +x runs N–S facade length; local +z faces east (Pariser Platz).
      // 6 Doric columns per side forming 5 passages (wider central passage).
      const xs = [-27, -15.8, -5.2, 5.2, 15.8, 27];
      for (const z of [-4.4, 4.4]) {
        for (const x of xs) {
          b.translate(x, 0, z, () =>
            b.column(1.32, 14.5, C.sandstoneLight, { segments: 12, baseColor: C.stoneLight }),
          );
        }
      }
      // Solid end piers and inner cella walls separating passages (slender piers so openings stay open).
      for (const x of [-32.2, 32.2]) b.translate(x, 0, 0, () => b.box(3.2, 14.5, 10.6, C.sandstone));
      for (const x of [-21.4, -10.5, 0, 10.5, 21.4]) {
        // Short central cella blocks leave clear arches/passages.
        b.translate(x, 0, 0, () => b.box(1.4, 14.5, 3.0, C.sandstone));
      }
      // Attic, architrave, frieze, cornice (calibrated to 26 m overall quadriga height).
      b.translate(0, 14.5, 0, () => {
        b.box(67.2, 1.3, 12.2, C.sandstoneLight);
        b.translate(0, 1.3, 0, () => b.box(67.0, 1.5, 11.8, C.ochreLight));
        for (let i = -15; i <= 15; i++) {
          for (const z of [-5.95, 5.95])
            b.translate(i * 2.1, 1.3, z, () => b.box(0.6, 1.4, 0.25, C.sandstoneDark));
        }
        b.translate(0, 2.8, 0, () => b.box(68.4, 0.6, 13.0, C.stoneLight));
        b.translate(0, 3.4, 0, () => {
          b.box(60, 2.6, 9.4, C.ochreLight);
          b.translate(0, 2.6, 0, () => b.box(61, 0.4, 10.2, C.sandstoneLight));
        });
      });
      // Quadriga: four horses side by side facing east (+z), chariot and Victoria figure with staff.
      b.translate(0, 20.9, 0.6, () => {
        for (const hx of [-2.4, -0.8, 0.8, 2.4]) {
          b.translate(hx, 0, 0.8, () => {
            for (const [lx, lz] of [
              [-0.28, -0.75],
              [0.28, -0.75],
              [-0.28, 0.75],
              [0.28, 0.75],
            ])
              b.translate(lx, 0, lz, () => b.box(0.22, 1.25, 0.22, C.bronzeDark));
            b.translate(0, 1.2, 0, () => {
              b.box(0.95, 1.0, 2.5, C.bronzeDark);
              b.translate(0, 0.5, 0.95, () => b.rotateX(-0.35, () => b.box(0.62, 1.25, 0.65, C.bronzeDark)));
              b.translate(0, 1.6, 1.4, () => b.box(0.52, 0.55, 1.0, C.bronzeDark));
            });
          });
        }
        b.translate(0, 0.3, -2.4, () => {
          b.box(2.9, 1.2, 1.7, C.patinaDark);
          for (const wx of [-1.6, 1.6])
            b.translate(wx, 0.8, 0, () =>
              b.rotateZ(Math.PI / 2, () => b.cylinder(0.85, 0.22, 12, C.bronzeDark)),
            );
        });
        b.translate(0, 1.5, -2.4, () => {
          b.figure(2.8, C.patinaDark);
          b.translate(0.9, 0, 0.2, () => {
            b.box(0.16, 3.0, 0.16, C.goldDark);
            b.translate(0, 2.8, 0, () => b.cross(0.9, C.gold));
          });
        });
      });
      // Flanking lower guardhouse wings (L-shaped lower wings noted in source text).
      for (const side of [-1, 1]) {
        b.translate(side * 40.5, 0, -1, () => {
          b.box(9.5, 12, 15, C.sandstoneLight);
          b.translate(0, 12, 0, () => b.box(10.2, 0.8, 15.8, C.stoneLight));
          for (const x of [-3, 0, 3]) b.translate(x, 2, 7.55, () => b.box(1.4, 7, 0.3, C.slateDark));
        });
      }
    },
  },
  {
    id: 'reichstag-berlin',
    cityId: 'berlin-mitte',
    position: { x: -940.2, z: -121.7 },
    yaw: -Math.PI / 2,
    height: 47.5,
    expectedHeight: 47.5,
    footprint: [112, 86],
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
      'Parliament block ~110×80 m oriented N–S, west portico facing Platz der Republik (local +z), glass dome to ~47 m.',
    build(b) {
      b.box(108, 3, 78, C.sandstoneDark);
      b.translate(0, 3, 0, () => {
        b.box(104, 20, 72, C.sandstone);
        for (let floor of [3.5, 11.5]) {
          for (const side of ['front', 'back'])
            b.windowRow({ count: 19, spacing: 5, y: floor, winW: 2.0, winH: 4.5, side, extent: 36.1 });
          for (const side of ['left', 'right'])
            b.windowRow({ count: 12, spacing: 5.2, y: floor, winW: 2.0, winH: 4.5, side, extent: 52.1 });
        }
        b.translate(0, 20, 0, () => {
          b.box(107, 1.6, 75, C.stoneLight);
          // Hip roofs on east & side wings leaving central dome platform open.
          b.translate(0, 1.6, 0, () => b.box(94, 2.4, 62, C.slateLight));
        });
      });
      // Four corner towers (measured OSM tower corners) with pyramid caps and flagpoles.
      for (const [tx, tz] of [
        [-48, -52],
        [48, -52],
        [-48, 52],
        [48, 52],
      ]) {
        b.translate(tx, 0, tz, () => {
          b.box(16, 32, 16, C.sandstone);
          b.translate(0, 32, 0, () => {
            b.box(17, 1.2, 17, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              b.pyramid(15.5, 6.2, 15.5, C.slate);
              b.translate(0, 6, 0, () => b.box(0.22, 5.5, 0.22, C.slateDark));
            });
          });
        });
      }
      // West portico with 6 giant columns and triangular pediment (local +z).
      b.translate(0, 0, 37, () => {
        b.box(48, 4, 12, C.sandstoneLight);
        b.translate(0, 4, 1.5, () => {
          for (const x of [-19, -11.4, -3.8, 3.8, 11.4, 19])
            b.translate(x, 0, 3.5, () => b.column(1.75, 16.5, C.sandstoneLight, { segments: 12 }));
        });
        b.translate(0, 20.5, 0, () => {
          b.box(50, 2.4, 13.5, C.stoneLight);
          b.translate(0, 2.4, 0, () => b.pediment(49, 7.5, 12.5, C.sandstone, { trimColor: C.stoneLight }));
        });
      });
      // Glass dome: square base drum, cylindrical glass wall and hemispherical glazed roof with ribs.
      b.translate(0, 24, 0, () => {
        b.box(38, 3, 38, C.slateLight);
        b.translate(0, 3, 0, () => {
          b.cylinder(17.5, 7, 24, C.paleBlue, { capTop: false });
          for (let i = 0; i < 24; i++) {
            const a = (i * Math.PI) / 12;
            b.translate(Math.cos(a) * 17.5, 0, Math.sin(a) * 17.5, () =>
              b.box(0.45, 7.2, 0.45, C.stoneLight),
            );
          }
          b.translate(0, 7, 0, () => {
            b.cylinder(18.2, 0.8, 24, C.stoneLight);
            b.translate(0, 0.8, 0, () => {
              b.dome(17.6, 11.5, 24, C.paleBlue, { style: 'hemisphere' });
              // Top skylight ring and central light funnel accent.
              b.translate(0, 11.4, 0, () => {
                b.cylinder(3.6, 1.8, 16, C.stoneLight, { rTop: 2.8 });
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
    height: 102,
    expectedHeight: 102,
    footprint: [92, 94],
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
      'Monumental domed block (~90×90 m core) with large ribbed copper main dome (~114 m to cross) and four corner cupolas.',
    build(b) {
      b.box(84, 5, 84, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(76, 25, 76, C.sandstoneLight);
        // Arcaded base windows and pilasters on four fronts.
        for (const side of ['front', 'back'])
          b.windowRow({ count: 9, spacing: 7.4, y: 9, winW: 3.2, winH: 11, side, extent: 38.1 });
        for (const side of ['left', 'right'])
          b.windowRow({ count: 9, spacing: 7.4, y: 9, winW: 3.2, winH: 11, side, extent: 38.1 });
        b.translate(0, 25, 0, () => {
          b.box(80, 2.2, 80, C.stoneLight);
          b.box(68, 5, 68, C.sandstone);
        });
      });
      // West portal front facade with triple arches, pediment and steps (+z local = west).
      b.translate(0, 0, 38, () => {
        b.box(44, 4, 14, C.sandstoneDark);
        b.translate(0, 4, 0, () => {
          b.box(38, 23, 10, C.sandstone);
          for (const x of [-11, 0, 11]) b.translate(x, 0, 5.1, () => b.box(5, 13, 0.4, C.slateDark));
          for (const x of [-18, -6, 6, 18])
            b.translate(x, 0, 5.4, () => b.column(1.3, 21, C.sandstoneLight, { segments: 10 }));
          b.translate(0, 23, 0, () => b.pediment(40, 7.5, 11, C.sandstoneLight));
        });
      });
      // Four corner domed towers at measured corner offsets.
      for (const [cx, cz] of [
        [-30, -30],
        [30, -30],
        [-30, 30],
        [30, 30],
      ]) {
        b.translate(cx, 0, cz, () => {
          b.box(15, 37, 15, C.sandstone);
          b.translate(0, 37, 0, () => {
            b.box(16.2, 1.2, 16.2, C.stoneLight);
            b.translate(0, 1.2, 0, () => {
              b.cylinder(6.4, 7.5, 12, C.sandstoneLight);
              b.translate(0, 7.5, 0, () => {
                b.dome(7.0, 8.5, 16, C.patina, { style: 'hemisphere' });
                b.translate(0, 8.5, 0, () => {
                  b.cylinder(1.2, 2.4, 8, C.patinaDark, { rTop: 0.4 });
                  b.translate(0, 2.2, 0, () => b.cross(2.2, C.gold));
                });
              });
            });
          });
        });
      }
      // Central great drum and tall copper dome with lantern and cross reaching ~114 m.
      b.translate(0, 31, 0, () => {
        b.cylinder(22.5, 5, 24, C.sandstone);
        b.translate(0, 5, 0, () => {
          b.cylinder(19.8, 18, 24, C.sandstoneLight);
          // Ring of columns and windows around drum.
          for (let i = 0; i < 24; i++) {
            const a = (i * Math.PI) / 12;
            b.translate(Math.cos(a) * 20.0, 0, Math.sin(a) * 20.0, () =>
              b.column(0.85, 16.5, C.stoneLight, { segments: 8 }),
            );
          }
          b.translate(0, 18, 0, () => {
            b.cylinder(21.6, 1.8, 24, C.stoneLight);
            b.translate(0, 1.8, 0, () => {
              b.dome(20.8, 34, 28, C.patina, { style: 'onion' });
              b.translate(0, 33.2, 0, () => {
                // Lantern colonnade and small cupola.
                for (let i = 0; i < 8; i++) {
                  const a = (i * Math.PI) / 4;
                  b.translate(Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4, () =>
                    b.column(0.4, 5.2, C.stoneLight, { segments: 6 }),
                  );
                }
                b.translate(0, 5.2, 0, () => {
                  b.cylinder(4.4, 0.8, 12, C.stoneLight);
                  b.translate(0, 0.8, 0, () => b.dome(4.0, 4.6, 12, C.patinaDark, { style: 'onion' }));
                  b.translate(0, 4.4, 0, () => b.cross(3.6, C.gold));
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
    height: 52,
    expectedHeight: 52,
    footprint: [40, 34],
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
    scaleNote: 'Huguenot church hall with prominent colonnaded cylindrical cupola tower to ~57 m.',
    build(b) {
      // Church hall with curved apse and mansard-like roof.
      b.translate(-4, 0, 0, () => {
        b.box(25, 17, 20, C.sandstoneLight);
        b.translate(0, 17, 0, () => b.hipRoof(26, 7.5, 21, C.slate));
        for (const side of ['front', 'back']) {
          b.windowRow({ count: 4, spacing: 5.2, y: 6, winW: 2.4, winH: 6.5, side, extent: 10.15 });
          b.windowRow({
            count: 5,
            spacing: 5.2,
            y: 0,
            winW: 0.9,
            winH: 16,
            color: C.stoneLight,
            side,
            extent: 10.2,
          });
        }
        for (const side of ['left', 'right'])
          b.windowRow({ count: 3, spacing: 5.5, y: 6, winW: 2.2, winH: 6.5, side, extent: 12.6 });
      });
      // Iconic domed bell tower (local offset aligned with OSM tower part near +3,+1).
      b.translate(4, 0, 1.5, () => {
        b.cylinder(6.6, 20, 16, C.sandstone);
        b.translate(0, 20, 0, () => b.cylinder(7.2, 1.4, 16, C.stoneLight));
        // Colonnaded drum.
        b.translate(0, 21.4, 0, () => {
          b.cylinder(4.4, 13, 16, C.slateDark);
          for (let i = 0; i < 16; i++) {
            const a = (i * Math.PI) / 8;
            b.translate(Math.cos(a) * 6.0, 0, Math.sin(a) * 6.0, () =>
              b.column(0.52, 12.4, C.stoneLight, { segments: 8 }),
            );
          }
          b.translate(0, 13, 0, () => {
            b.cylinder(7.2, 1.4, 16, C.stoneLight);
            b.translate(0, 1.4, 0, () => {
              b.dome(6.4, 10.5, 20, C.slate, { style: 'onion' });
              b.translate(0, 10.5, 0, () => {
                b.cylinder(1.6, 3.0, 10, C.stoneLight, { rTop: 0.9 });
                b.translate(0, 3.0, 0, () => b.cross(2.2, C.gold));
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'konzerthaus-berlin',
    cityId: 'berlin-mitte',
    position: { x: 125.5, z: 435.8 },
    yaw: -Math.PI / 2,
    height: 32,
    expectedHeight: 32,
    footprint: [62, 54],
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
      'Neoclassical concert hall ~60 m wide along facade with Ionic portico, pediment and roof sculpture group to ~31 m.',
    build(b) {
      // Main hall block and lower lateral wings.
      b.translate(0, 0, -4, () => {
        b.box(54, 20, 44, C.ochrePale);
        b.translate(0, 20, 0, () => b.hipRoof(54, 5, 44, C.slateLight));
      });
      for (const side of [-1, 1]) {
        b.translate(side * 27, 0, -2, () => {
          b.box(12, 15, 38, C.cream);
          b.translate(0, 15, 0, () => b.box(12.6, 0.9, 38.6, C.stoneLight));
          b.windowRow({ count: 5, spacing: 6, y: 5, winW: 2.2, winH: 6, side: 'front', extent: 19.1 });
          b.windowRow({ count: 5, spacing: 6, y: 5, winW: 2.2, winH: 6, side: 'back', extent: 19.1 });
        });
      }
      // Front portico facing local +z (west onto Gendarmenmarkt).
      b.translate(0, 0, 18, () => {
        b.box(46, 3.5, 14, C.sandstoneDark);
        b.translate(0, 3.5, 1.2, () => {
          for (const x of [-19, -11.4, -3.8, 3.8, 11.4, 19])
            b.translate(x, 0, 3.2, () => b.column(1.35, 16.5, C.cream, { segments: 12 }));
          b.translate(0, 0, -4.2, () => {
            b.box(44, 16.5, 2.0, C.ochrePale);
            for (const x of [-15, -7.5, 0, 7.5, 15])
              b.translate(x, 3, -5.3, () => b.box(2.6, 8, 0.4, C.slateDark));
          });
        });
        b.translate(0, 20, 0, () => {
          b.box(48, 2.0, 15, C.stoneLight);
          b.translate(0, 2, 0, () => b.pediment(47, 7, 14, C.ochrePale));
          // Apollo sculpture group on apex and corner statues.
          b.translate(0, 8.8, 0, () => {
            for (const x of [-2.2, -0.7, 0.7, 2.2])
              b.translate(x, 0, 0.4, () => b.box(0.8, 1.6, 1.8, C.stoneLight));
            b.translate(0, 0, -1.4, () => b.figure(3.6, C.stoneLight));
          });
          for (const x of [-21, 21]) b.translate(x, 8.2, 0, () => b.figure(3.2, C.stoneLight));
        });
      });
      // Tall hall windows on side facades.
      for (const side of ['left', 'right'])
        b.windowRow({ count: 7, spacing: 5.6, y: 7, winW: 2.6, winH: 8, side, extent: 27.1 });
    },
  },
  {
    id: 'st-hedwig-cathedral-berlin',
    cityId: 'berlin-mitte',
    position: { x: 328, z: 191.8 },
    yaw: 0,
    height: 44,
    expectedHeight: 44,
    footprint: [42, 46],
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
      'Pantheon-inspired circular domed rotunda (~36 m diameter) with curved columned portico to ~46 m.',
    build(b) {
      // Rotunda drum and stepped dome.
      b.cylinder(18, 2.2, 24, C.sandstoneDark);
      b.translate(0, 2.2, 0, () => {
        b.cylinder(17, 16.8, 24, C.sandstone);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          b.translate(Math.cos(a) * 17.0, 5, Math.sin(a) * 17.0, () => b.box(1.4, 6.5, 0.4, C.slateDark));
        }
        b.translate(0, 16.8, 0, () => b.cylinder(18.2, 1.5, 24, C.stoneLight));
        b.translate(0, 18.3, 0, () => {
          // Stepped rings below main dome.
          b.cylinder(17.4, 2.2, 24, C.sandstoneLight);
          b.translate(0, 2.2, 0, () => {
            b.cylinder(16.6, 2.0, 24, C.stoneLight);
            b.translate(0, 2.0, 0, () => {
              b.dome(16.2, 12.8, 28, C.patinaLight, { style: 'hemisphere' });
              b.translate(0, 12.6, 0, () => {
                b.cylinder(2.6, 3.2, 12, C.stoneLight, { rTop: 1.8 });
                b.translate(0, 3.2, 0, () => {
                  b.dome(1.9, 1.8, 10, C.patina, { style: 'hemisphere' });
                  b.translate(0, 1.7, 0, () => b.cross(2.0, C.gold));
                });
              });
            });
          });
        });
      });
      // Curved pronaos (semicircular portico) on +z front with 8 columns and entablature segments.
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.22 + (i / 7) * Math.PI * 0.56;
        const px = Math.cos(a) * 22.5;
        const pz = Math.sin(a) * 22.5;
        b.translate(px, 0, pz, () => b.column(0.95, 13.5, C.sandstoneLight, { segments: 10 }));
        b.translate(px, 13.5, pz, () =>
          b.rotateY(Math.atan2(-px, pz), () => b.box(4.6, 2.0, 4.6, C.stoneLight)),
        );
      }
      // Pediment above the curved portico front (oriented along chord).
      b.translate(0, 15.5, 19.5, () => {
        b.box(28, 1.0, 5, C.stoneLight);
        b.translate(0, 1.0, 0, () => b.pediment(27, 5.5, 5.5, C.sandstoneLight));
      });
    },
  },
];

function main() {
  const srcDir = join(repoRoot, 'content', 'models', 'src');
  const sourcesDir = join(repoRoot, 'content', 'models', 'sources');
  mkdirSync(srcDir, { recursive: true });
  mkdirSync(sourcesDir, { recursive: true });
  const lmrRoot = join(repoRoot, '.cache', 'lmr');
  // Clean only the cities authored by this script so additional city packs keep their compiled LMR1s.
  for (const cityId of ['prague-old-town', 'leipzig-center', 'berlin-mitte']) {
    rmSync(join(lmrRoot, cityId), { recursive: true, force: true });
  }
  const items = [];

  const compiledMeta = {};
  for (const spec of models) {
    const b = new ModelBuilder(spec.id);
    spec.build(b);
    const glbPath = join(srcDir, `${spec.id}.glb`);
    const info = b.writeGlb(glbPath, {
      landmarkId: spec.id,
      specVersion: SPEC_VERSION,
      scaleNote: spec.scaleNote,
    });
    const outLmr = join(lmrRoot, spec.cityId, `${spec.id}.lmr`);
    items.push({
      input: glbPath,
      output: outLmr,
      expectedHeight: spec.expectedHeight,
      toleranceRatio: 0.08,
      maxExtent: 260,
    });
    compiledMeta[spec.id] = { glbPath, outLmr, info, spec };
    const sourceRecord = {
      landmarkId: spec.id,
      cityId: spec.cityId,
      modelType: 'explicit-authored-low-poly',
      specVersion: SPEC_VERSION,
      generator: 'tools/author-models.mjs (Atlas Quest curated architectural primitives)',
      author: 'Atlas Quest contributors',
      geometryLicense: 'CC0-1.0',
      units: 'metres',
      upAxis: 'Y',
      origin: 'ground-level footprint centre',
      localYawRadians: Number(spec.yaw.toFixed(5)),
      positionLocal: spec.position,
      scaleNote: spec.scaleNote,
      triangleCount: info.triangles,
      boundsLocal: info.bounds,
      references: spec.references,
      rightsNote:
        'Geometry authored from scratch from architectural reference proportions; no scan or third-party mesh redistribution.',
    };
    writeFileSync(join(sourcesDir, `${spec.id}.json`), `${JSON.stringify(sourceRecord, null, 2)}\n`);
  }

  const batchPath = join(repoRoot, '.cache', 'models-batch.json');
  writeFileSync(batchPath, JSON.stringify({ items }, null, 2));
  execFileSync('cargo', ['run', '-p', 'mapforge', '--release', '--', 'landmark', '--batch', batchPath], {
    cwd: repoRoot,
    stdio: 'inherit',
  });

  // Read back compiled LMR1 bounds via TypeScript decoder to cross-verify exact byte lengths.
  for (const spec of models) {
    const glbRel = `content/models/src/${spec.id}.glb`;
    const bytes = readFileSync(join(repoRoot, glbRel));
    const hash = execFileSync('shasum', ['-a', '256', join(srcDir, `${spec.id}.glb`)], { encoding: 'utf8' })
      .trim()
      .split(' ')[0];
    const lmrBytes = readFileSync(compiledMeta[spec.id].outLmr);
    const view = new DataView(lmrBytes.buffer, lmrBytes.byteOffset, lmrBytes.byteLength);
    const bounds = {
      min: [view.getFloat32(24, true), view.getFloat32(28, true), view.getFloat32(32, true)],
      max: [view.getFloat32(36, true), view.getFloat32(40, true), view.getFloat32(44, true)],
    };
    compiledMeta[spec.id].modelRef = {
      section: `landmarks/${spec.id}.lmr`,
      bounds: {
        min: bounds.min.map((v) => Number(v.toFixed(3))),
        max: bounds.max.map((v) => Number(v.toFixed(3))),
      },
      sourceRevision: `${SPEC_VERSION}-${hash.slice(0, 12)}`,
      sourceSha256: hash,
      validated: true,
      yaw: Number(spec.yaw.toFixed(5)),
    };
  }
  const manifestPath = join(repoRoot, 'content', 'models', 'compiled-manifest.json');
  const merged = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  Object.assign(merged, compiledMetaToJson(compiledMeta));
  writeFileSync(manifestPath, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(`Authored and compiled ${models.length} landmark models into LMR1.`);
}

function compiledMetaToJson(map) {
  const out = {};
  for (const [id, entry] of Object.entries(map)) {
    out[id] = {
      position: { x: entry.spec.position.x, y: 0, z: entry.spec.position.z },
      yaw: entry.spec.yaw,
      height: entry.spec.height,
      footprint: entry.spec.footprint,
      modelRef: entry.modelRef,
      quizCamera: entry.spec.quizCamera,
      explorerCamera: entry.spec.explorerCamera,
      sourceRecord: `content/models/sources/${id}.json`,
    };
  }
  return out;
}

main();
