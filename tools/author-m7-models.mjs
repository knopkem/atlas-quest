#!/usr/bin/env node
/**
 * M7 release-city explicit landmark models: Vienna, Paris, Amsterdam, Barcelona, Copenhagen and London.
 * Each model is authored in metre units (Y-up, origin at ground footprint centre) as its own GLB source,
 * compiled through mapforge into LMR1 and merged into content/models/compiled-manifest.json.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { C, ModelBuilder } from './model-primitives.mjs';
import { repoRoot } from './content-lib.mjs';

const SPEC_VERSION = 'atlas-m7-landmarks-v1.0.0';

function toLocal(wx, wz, ox, oz, yaw) {
  const dx = wx - ox,
    dz = wz - oz;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [Number((dx * c - dz * s).toFixed(3)), Number((dx * s + dz * c).toFixed(3))];
}

function rose(b, z, y, radius, frame = C.stoneLight, glass = C.glassDark) {
  b.translate(0, y, z, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(radius, 0.4, 16, frame);
      b.translate(0, 0.25, 0, () => b.cylinder(radius * 0.78, 0.35, 16, glass));
    });
  });
}

function clock4(b, y, extent, radius, frame = C.gold, face = C.white) {
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.rotateY(rot, () => {
      b.translate(0, y, extent, () => {
        b.rotateX(Math.PI / 2, () => {
          b.cylinder(radius, 0.35, 20, frame);
          b.translate(0, 0.25, 0, () => b.cylinder(radius * 0.82, 0.3, 20, face));
        });
        b.box(0.2, radius * 0.7, 0.18, C.dark);
        b.translate(0, 0, 0.16, () => b.box(radius * 0.6, 0.2, 0.18, C.dark));
      });
    });
  }
}

function pointedSpire(b, x, z, baseY, radius, topY, bodyCol, roofCol) {
  b.translate(x, 0, z, () => {
    b.box(radius * 2.1, baseY, radius * 2.1, bodyCol);
    b.translate(0, baseY, 0, () => {
      b.box(radius * 2.4, 1.0, radius * 2.4, C.stoneLight);
      b.translate(0, 1.0, 0, () => b.cylinder(radius * 0.95, topY - baseY - 4, 8, roofCol, { rTop: 0.12 }));
      b.translate(0, topY - 3, 0, () => b.cross(2.4, C.gold));
    });
  });
}

function buttressRow(b, length, count, height, halfDepth, col = C.stoneLight) {
  for (let i = 0; i <= count; i++) {
    const x = -length / 2 + (length * i) / count;
    for (const side of [-1, 1]) b.translate(x, 0, side * halfDepth, () => b.box(1.0, height, 1.4, col));
  }
}

function narrowGothicWindows(b, length, count, y, winH, halfDepth, winW = 1.5) {
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + ((i + 0.5) * length) / count;
    for (const side of [-1, 1])
      b.translate(x, y, side * (halfDepth + 0.15), () => b.box(winW, winH, 0.3, C.glassDark));
  }
}

function steppedGable(b, w, h, d, col) {
  // Dutch / Nordic stepped gable silhouette on front face (local +z).
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const sw = w * (1 - i / steps);
    b.translate(0, i * (h / steps), 0, () => b.box(sw, h / steps + 0.1, d, col));
  }
}

/** Twisted four-dragon-tail style corkscrew spire (Børsen). */
function twistedSpire(b, y0, height, radius, col) {
  // Core support taper.
  b.translate(0, y0, 0, () =>
    b.cylinder(radius * 0.55, height * 0.88, 8, C.patinaDark, { rTop: radius * 0.12 }),
  );
  for (let strand = 0; strand < 4; strand++) {
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = (strand * Math.PI) / 2 + t * Math.PI * 4.5;
      const r = radius * (1 - t * 0.85);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const s = Math.max(0.4, radius * 0.44 * (1 - t * 0.65));
      b.translate(x, y0 + t * height, z, () => b.box(s * 1.8, s * 2.2, s * 1.8, col));
    }
  }
  // Four outward-pointing dragon neck finials at the shoulder of the spire.
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.6;
    b.translate(Math.cos(a) * radius * 1.05, y0 + 2, Math.sin(a) * radius * 1.05, () =>
      b.rotateY(-a, () => b.rotateX(-0.5, () => b.box(1.2, 6, 1.2, C.bronzeDark))),
    );
  }
}

/** External helical staircase winding around a church spire (Church of Our Saviour). */
function helixStairs(b, y0, height, rBottom, rTop, turns) {
  const steps = 96;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = (rBottom + (rTop - rBottom) * t) * 1.06;
    b.translate(Math.cos(a) * r, y0 + t * height, Math.sin(a) * r, () =>
      b.rotateY(-a, () => {
        b.box(2.0, 0.7, 2.2, C.stoneLight);
        b.translate(0, 0.7, 0.85, () => b.box(1.8, 1.2, 0.22, C.bronzeDark));
      }),
    );
  }
}

/** Observation wheel in local X-Y plane (x horizontal diameter, y vertical), with capsules and A-frame legs. */
function thisBeam(b, a0, a1, radius, colRim) {
  b.beam(
    [Math.cos(a0) * radius, Math.sin(a0) * radius, 0],
    [Math.cos(a1) * radius, Math.sin(a1) * radius, 0],
    1.6,
    colRim,
  );
}

function observationWheel(b, hubY, radius, colRim, colCapsule) {
  const segments = 48;
  for (const zOff of [-1.8, 1.8]) {
    b.translate(0, hubY, zOff, () => {
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        thisBeam(b, a0, a1, radius, colRim);
      }
    });
  }
  // Spokes and capsules.
  const capsules = 32;
  for (let i = 0; i < capsules; i++) {
    const a = (i / capsules) * Math.PI * 2;
    const cx = Math.cos(a) * radius;
    const cy = hubY + Math.sin(a) * radius;
    // Spoke from hub centre to capsule along wheel plane: use rotated bar via group rotateZ.
    b.beam([0, hubY, 0], [cx, hubY + (cy - hubY), 0], 0.45, C.stoneLight);
    // Capsule pod hanging on outer rim.
    b.translate(cx, cy - 1.6, 0, () => b.cylinder(1.65, 3.2, 10, colCapsule, { rTop: 1.2, capBottom: true }));
    b.translate(cx, cy + 1.0, 0, () => b.cylinder(1.3, 0.9, 10, C.glassLight, { rTop: 0.5 }));
  }
  // Hub axle and A-frame supports on one side (cantilevered look).
  b.translate(0, hubY, 0, () => b.rotateX(Math.PI / 2, () => b.cylinder(3.2, 10, 16, colRim)));
  for (const sx of [-1, 1]) {
    b.translate(sx * 13, 0, -10, () =>
      b.rotateZ(-sx * 0.2, () => b.box(3.4, hubY * 1.04, 4.5, C.stoneLight)),
    );
  }
  b.box(44, 3, 18, C.slateLight);
}

function glassPyramid(b, halfBase, height, colGlass, colFrame) {
  b.pyramid(halfBase * 2, height, halfBase * 2, colGlass);
  const apex = [0, height, 0];
  // Crisp dark metal rafters lying along all four pyramid faces from base grid points to apex.
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const u = (i / 4) * halfBase;
      b.beam([u, 0, side * halfBase], apex, 0.24, colFrame);
      b.beam([side * halfBase, 0, u], apex, 0.24, colFrame);
    }
    // Horizontal ring courses on slopes.
    for (const t of [0.25, 0.5, 0.75]) {
      const r = halfBase * (1 - t);
      const y = height * t;
      b.beam([-r, y, side * r], [r, y, side * r], 0.2, colFrame);
      b.beam([side * r, y, -r], [side * r, y, r], 0.2, colFrame);
    }
  }
  b.box(0.9, 0.8, 0.9, colFrame);
}

// Helper to frame models using exact orthographic view heights for the renderer.
function autoZoom(sx, sz, height) {
  const levels = [4, 6, 8, 10, 12, 16];
  const viewHeight = (z) => {
    const sceneH = 412;
    if (z >= 0) {
      const i = Math.min(levels.length - 2, Math.floor(z));
      const f = z - i;
      const lv = levels[i] * (1 - f) + levels[i + 1] * f;
      return (sceneH * Math.SQRT2) / lv;
    }
    return (sceneH * Math.SQRT2) / (4 * Math.pow(0.72, -z));
  };
  const required = Math.max(height * 0.74 * 1.26 + 6, Math.hypot(sx, sz) * 0.9);
  for (const z of [3, 2, 1, 0, -1, -2]) if (viewHeight(z) >= required) return z;
  return -2;
}

// Per-landmark specification list.
const specs = [
  // ================= VIENNA =================
  {
    id: 'stephansdom',
    cityId: 'vienna-innere-stadt',
    position: [481.1, -407.2],
    yaw: -0.6134,
    camYaw: 5.5,
    frontYaw: 5.5,
    scaleNote:
      'Gothic cathedral 109 m long with patterned tile roof; asymmetric south tower 138 m (OSM height tag 138 m) and shorter north tower ~67 m (OSM tag 66.3 m); tower offsets from OSM parts.',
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
      // Nave along local x, patterned tile roof (Stephansdom's colourful diamond-tile roof).
      b.translate(0, 0, 0, () => {
        b.box(96, 34, 36, C.stoneLight);
        // Solid pitched roof base plus multi-coloured Stephansdom tile bands on both slopes.
        b.translate(0, 33.5, 0, () => b.prismGable(98, 22, 38, C.tileRed, { axis: 'x' }));
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 7; i++) {
            const za = 1 + i * 2.45;
            const zb = za + 2.45;
            const ya = 55 - (za / 18) * 20;
            const yb = 55 - (zb / 18) * 20;
            const col = i % 3 === 0 ? C.ochrePale : i % 3 === 1 ? C.tileRed : C.slateDark;
            if (side === 1) b.quad([-48, ya, za], [48, ya, za], [48, yb, zb], [-48, yb, zb], col);
            else b.quad([48, ya, -za], [-48, ya, -za], [-48, yb, -zb], [48, yb, -zb], col);
          }
        }
        buttressRow(b, 94, 14, 36, 18);
        narrowGothicWindows(b, 94, 14, 10, 18, 18.4, 2.2);
      });
      // West front facade gable and portal (local -x end or +x — use front toward camera).
      b.translate(-48, 0, 0, () => {
        b.box(4, 42, 32, C.sandstoneLight);
        b.translate(0, 42, 0, () =>
          b.rotateZ(Math.PI / 2, () => b.prismGable(30, 10, 4.4, C.sandstoneLight)),
        );
        rose(b, -2.3, 30, 4.5);
      });
      // Giant south tower at measured local offset of OSM tower part (470.8, -384.8).
      const [sx, sz] = toLocal(470.8, -384.8, 481.1, -407.2, -0.6134);
      b.translate(sx, 0, sz, () => {
        b.box(19, 62, 19, C.sandstoneDark);
        b.translate(0, 62, 0, () => {
          b.box(17, 12, 17, C.sandstone);
          b.translate(0, 12, 0, () => {
            b.box(14.5, 16, 14.5, C.sandstoneLight);
            clock4(b, 8, 7.3, 2.4, C.gold, C.slateDark);
            b.translate(0, 16, 0, () => {
              b.cylinder(9.5, 1.5, 8, C.stoneLight);
              b.translate(0, 1.5, 0, () => b.cylinder(8.5, 45, 8, C.slate, { rTop: 0.2 }));
              b.translate(0, 46.5, 0, () => b.cross(3.0, C.gold));
            });
          });
        });
      });
      // Shorter north tower (OSM ~66 m) on opposite side.
      const [nx, nz] = toLocal(446.6, -443.1, 481.1, -407.2, -0.6134);
      pointedSpire(b, nx, nz, 34, 5.2, 67, C.sandstoneLight, C.slate);
    },
  },
  {
    id: 'hofburg-vienna',
    cityId: 'vienna-innere-stadt',
    position: [-102, -178],
    yaw: 1.52,
    camYaw: 1.2,
    frontYaw: 1.2,
    scaleNote:
      'Michaelertrakt / Hofburg wing model (~86×60 m block) crowned by the green Michaeler baroque dome and lantern.',
    references: [
      {
        title: 'Hofburg imperial palace, former Habsburg residence',
        url: 'https://en.wikipedia.org/wiki/Hofburg',
      },
      {
        title: 'OSM Hofburg building parts near Michaelerplatz (-102, -185)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      b.box(86, 8, 60, C.sandstoneDark);
      b.translate(0, 8, 0, () => {
        b.box(82, 22, 56, C.sandstoneLight);
        // Colonnaded curved/semicircular Michaeler entrance projection on +z.
        b.translate(0, 0, 28, () => {
          b.cylinder(18, 25, 16, C.cream, { arc: Math.PI, startAngle: 0 });
          for (let i = 0; i < 9; i++) {
            const a = (i / 8) * Math.PI;
            b.translate(Math.cos(a) * 19.5, 0, Math.sin(a) * 19.5, () =>
              b.column(0.9, 23, C.stoneLight, { segments: 8 }),
            );
          }
          b.translate(0, 23.5, 9.5, () => b.box(40, 2, 21, C.stoneLight));
        });
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({
            count: side === 'front' || side === 'back' ? 13 : 9,
            spacing: 5.5,
            y: 9,
            winW: 2.2,
            winH: 5,
            side,
            extent: side === 'front' || side === 'back' ? 28.1 : 41.1,
          });
          b.windowRow({
            count: side === 'front' || side === 'back' ? 13 : 9,
            spacing: 5.5,
            y: 18,
            winW: 2.2,
            winH: 7,
            side,
            extent: side === 'front' || side === 'back' ? 28.1 : 41.1,
          });
        }
        b.translate(0, 30, 0, () => {
          b.box(84, 1.4, 58, C.stoneLight);
          b.translate(0, 1.4, -2, () => b.hipRoof(80, 8, 54, C.slate));
        });
      });
      // Green copper Michaeler dome on prominent colonnaded drum above the pitched roof.
      b.translate(0, 38, 14, () => {
        b.cylinder(16.5, 12, 20, C.sandstoneLight);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          b.translate(Math.cos(a) * 16.2, 1, Math.sin(a) * 16.2, () =>
            b.column(0.7, 10, C.stoneLight, { segments: 6 }),
          );
        }
        b.translate(0, 12, 0, () => {
          b.cylinder(17.5, 1.2, 20, C.stoneLight);
          b.translate(0, 1.2, 0, () => {
            b.dome(16.8, 14, 24, C.patina, { style: 'onion' });
            b.translate(0, 13, 0, () => {
              b.cylinder(2.4, 3.5, 10, C.stoneLight, { rTop: 1.1 });
              b.translate(0, 3.5, 0, () => b.cross(2.2, C.gold));
            });
          });
        });
      });
      // Corner pavilions with small cupolas.
      for (const [cx, cz] of [
        [-36, -24],
        [36, -24],
        [-36, 24],
        [36, 24],
      ]) {
        b.translate(cx, 31, cz, () => {
          b.box(12, 5, 12, C.sandstone);
          b.translate(0, 5, 0, () => b.dome(6.5, 6, 12, C.patinaDark));
        });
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
      'Renaissance Revival opera house (~86×74 m core block) with arched front loggia, side pavilions and copper-grey pitched roof.',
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
      b.box(88, 5, 78, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(82, 28, 72, C.sandstoneLight);
        // Arcaded front loggia on local +z.
        for (let i = -2; i <= 2; i++) {
          b.translate(i * 11, 2, 36.2, () =>
            b.archWall(10.8, 17, 1.6, 6.2, 8, 3.1, C.sandstoneLight, { trimColor: C.stoneLight }),
          );
          b.translate(i * 11, 3, 35.9, () => b.box(5, 10, 0.5, C.slateDark));
          b.translate(i * 11, 22, 36.2, () => b.box(4.2, 7, 0.4, C.glassDark));
        }
        for (let i = -2; i <= 2; i++) {
          b.translate(i * 11, 2, -36.2, () =>
            b.archWall(10.8, 16, 1.6, 6.0, 8, 3.0, C.sandstoneLight, { trimColor: C.stoneLight }),
          );
        }
        for (const side of ['left', 'right'])
          b.windowRow({ count: 9, spacing: 5.5, y: 16, winW: 2.4, winH: 7, side, extent: 41.1 });
        b.translate(0, 28, 0, () => {
          b.box(85, 1.5, 75, C.stoneLight);
          b.translate(0, 1.5, -3, () => b.hipRoof(80, 12, 68, C.patinaDark));
        });
      });
      // Two front corner pavilions with pavilion roofs.
      for (const sx of [-36, 36]) {
        b.translate(sx, 0, 31, () => {
          b.box(15, 36, 15, C.sandstone);
          b.translate(0, 36, 0, () => b.hipRoof(16, 7, 16, C.patina));
        });
      }
    },
  },
  {
    id: 'peterskirche-vienna',
    cityId: 'vienna-innere-stadt',
    position: [244.1, -516.1],
    yaw: -0.8948,
    camYaw: -0.7,
    frontYaw: -0.7,
    scaleNote:
      'Compact Baroque church (~28×48 m nave) with large central oval dome (~58 m) and two facade bell towers with green onion spires.',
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
      b.box(26, 22, 44, C.cream);
      b.translate(0, 22, 0, () => b.hipRoof(26, 8, 44, C.patinaDark));
      // Front facade with curved pediment and twin bell towers at local x = ±10.5, z = +18.
      b.translate(0, 0, 21, () => {
        b.box(22, 26, 3, C.cream);
        b.translate(0, 26, 0, () => b.cylinder(11, 3, 12, C.stoneLight, { rTop: 5 }));
        rose(b, 1.6, 17, 3);
      });
      for (const tx of [-10.5, 10.5]) {
        b.translate(tx, 0, 18, () => {
          b.box(7, 33, 7, C.cream);
          b.translate(0, 33, 0, () => {
            b.cylinder(3.4, 5, 8, C.stoneLight);
            b.translate(0, 5, 0, () => b.dome(3.9, 7.5, 12, C.patina, { style: 'onion' }));
            b.translate(0, 7.4, 0, () => b.cross(1.8, C.gold));
          });
        });
      }
      // Oval-ish central Baroque dome drum and onion dome (~58 m).
      b.translate(0, 0, -4, () => {
        b.translate(0, 24, 0, () => {
          b.cylinder(10.5, 3, 16, C.stoneLight);
          b.translate(0, 3, 0, () => {
            b.cylinder(9.2, 10, 16, C.cream);
            b.translate(0, 10, 0, () => b.cylinder(10.4, 1.2, 16, C.stoneLight));
          });
        });
        b.translate(0, 38.2, 0, () => {
          b.dome(9.4, 13, 18, C.patina, { style: 'onion' });
          b.translate(0, 12.8, 0, () => {
            b.cylinder(1.7, 3.2, 8, C.gold, { rTop: 0.6 });
            b.translate(0, 3, 0, () => b.cross(1.8, C.gold));
          });
        });
      });
    },
  },
  {
    id: 'karlskirche-vienna',
    cityId: 'vienna-innere-stadt',
    position: [383.9, 725.7],
    yaw: 0.4614,
    camYaw: 0.65,
    frontYaw: 0.65,
    scaleNote:
      'Baroque domed church (~68 m) with Greek temple portico, flanking Trajan-inspired columns and two side pavilions (matches verified architectural description and OSM heights).',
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
      // Body behind portico.
      b.box(38, 30, 46, C.sandstoneLight);
      b.translate(0, 30, -4, () => b.hipRoof(38, 9, 38, C.patinaDark));
      // Side tower pavilions at x = ±24.
      for (const tx of [-24, 24]) {
        b.translate(tx, 0, -2, () => {
          b.box(11, 34, 14, C.sandstone);
          b.translate(0, 34, 0, () => b.dome(6.5, 7, 12, C.patinaDark, { style: 'onion' }));
        });
      }
      // Central green copper dome on drum to ~68 m.
      b.translate(0, 31, -3, () => {
        b.cylinder(16, 12, 20, C.sandstoneLight);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          b.translate(Math.cos(a) * 15.6, 0.5, Math.sin(a) * 15.6, () =>
            b.column(0.75, 11, C.stoneLight, { segments: 8 }),
          );
        }
        b.translate(0, 12, 0, () => {
          b.cylinder(17, 1.2, 20, C.stoneLight);
          b.translate(0, 1.2, 0, () => {
            b.dome(16, 18, 24, C.patina, { style: 'onion' });
            b.translate(0, 18, 0, () => {
              b.cylinder(2.2, 3.5, 8, C.stoneLight, { rTop: 0.8 });
              b.translate(0, 3.3, 0, () => b.cross(2.2, C.gold));
            });
          });
        });
      });
      // Greek temple portico on front (+z) with pediment.
      b.translate(0, 0, 26, () => {
        b.box(34, 3.5, 12, C.sandstoneDark);
        b.translate(0, 3.5, 0, () => {
          for (const x of [-14, -8.4, -2.8, 2.8, 8.4, 14])
            b.translate(x, 0, 4, () => b.column(1.05, 19, C.cream, { segments: 10 }));
          b.translate(0, 19, 0, () => b.pediment(33, 7.5, 11, C.sandstoneLight));
        });
      });
      // Two flanking Trajan-inspired relief columns at local x = ±27, z = +24 (signature Karlskirche feature!).
      for (const tx of [-27, 27]) {
        b.translate(tx, 0, 25, () => {
          b.box(6.5, 8, 6.5, C.sandstoneDark);
          b.translate(0, 8, 0, () => {
            b.cylinder(2.3, 34, 14, C.sandstoneLight);
            // Spiral relief bands around column shaft.
            for (let band = 0; band < 9; band++)
              b.translate(0, 2 + band * 3.4, 0, () => b.cylinder(2.38, 0.6, 14, C.sandstoneDark));
            b.translate(0, 34, 0, () => {
              b.box(5.6, 1.8, 5.6, C.stoneLight);
              b.translate(0, 1.8, 0, () => b.figure(4.6, C.sandstone));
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
    camYaw: 0.5,
    frontYaw: 0.5,
    scaleNote:
      'Sandstone Renaissance Revival museum block (~78×62 m core) with octagonal central dome to 60 m (verified Wikipedia dome height 60 m).',
    references: [
      {
        title: 'Kunsthistorisches Museum (sandstone Renaissance Revival facades, octagonal domes 60 m high)',
        url: 'https://en.wikipedia.org/wiki/Kunsthistorisches_Museum',
      },
      { title: 'OSM building part at (-377.7, 102.5) height 61 m', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      b.box(80, 6, 64, C.sandstoneDark);
      b.translate(0, 6, 0, () => {
        b.box(76, 27, 60, C.sandstone);
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({
            count: side === 'front' || side === 'back' ? 11 : 8,
            spacing: 6,
            y: 10,
            winW: 3,
            winH: 12,
            side,
            extent: side === 'front' || side === 'back' ? 30.1 : 38.1,
          });
        }
        b.translate(0, 27, 0, () => {
          b.box(78, 1.5, 62, C.stoneLight);
          b.translate(0, 1.5, 0, () => b.hipRoof(74, 9, 58, C.slate));
        });
      });
      // Central octagonal drum and dome to 60 m.
      b.translate(0, 33, 0, () => {
        b.cylinder(16.5, 12, 8, C.sandstoneLight);
        b.translate(0, 12, 0, () => {
          b.cylinder(17.6, 1.2, 8, C.stoneLight);
          b.translate(0, 1.2, 0, () => {
            b.dome(16.8, 13, 16, C.patinaDark);
            b.translate(0, 11, 0, () => b.cross(2.2, C.gold));
          });
        });
      });
      // Four smaller corner cupolas on pavilions.
      for (const [cx, cz] of [
        [-32, -25],
        [32, -25],
        [-32, 25],
        [32, 25],
      ])
        b.translate(cx, 34, cz, () => b.dome(5.5, 6, 10, C.patina));
    },
  },

  // ================= PARIS =================
  {
    id: 'notre-dame-paris',
    cityId: 'paris-ile-louvre',
    position: [332.5, 438.0],
    // Local +z runs from twin west towers toward the cathedral apse (computed from measured centres).
    yaw: Math.atan2(353.69 - 307.7, 456.15 - 419.65),
    camYaw: 2.9,
    frontYaw: 0.4,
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
      const naveLen = 96;
      // Nave and aisles extend along local +z from the west facade toward the apse.
      b.translate(midX, 0, midZ + naveLen * 0.5, () => {
        b.box(28, 34, naveLen, C.sandstoneLight);
        b.translate(0, 34, 0, () => b.prismGable(naveLen, 15, 30, C.slate, { axis: 'z' }));
        for (const sx of [-1, 1]) {
          b.translate(sx * 18, 0, 0, () => b.box(8, 20, naveLen * 0.92, C.sandstone));
          for (let i = -5; i <= 5; i++)
            b.translate(sx * 22, 0, i * 8.5, () => b.box(1.8, 35, 2.0, C.stoneLight));
        }
        // Crossing flèche spire and apse chevet.
        b.translate(0, 47, 4, () => b.cylinder(2.8, 28, 8, C.slateDark, { rTop: 0.12 }));
        b.translate(0, 74, 4, () => b.cross(2.0, C.gold));
        b.translate(0, 0, naveLen * 0.5, () => b.cylinder(13, 32, 8, C.sandstoneLight));
      });
      // West facade between the twin towers (front faces local -z toward Parvis).
      b.translate(midX, 0, midZ, () => {
        b.box(40, 43, 9, C.sandstoneLight);
        for (const px of [-13, 0, 13]) b.translate(px, 0, -4.6, () => b.box(6, 13, 0.5, C.slateDark));
        b.translate(0, 0, -5.1, () => {
          b.rotateY(Math.PI, () => rose(b, 0, 28, 5.2));
        });
        b.translate(0, 42, 0, () => b.box(41.5, 2.0, 10, C.stoneLight));
      });
      // Twin flat-topped square towers at measured local positions (69 m total height).
      for (const [lx, lz] of [t1, t2]) {
        b.translate(lx, 0, lz, () => {
          b.box(14.5, 51, 14.5, C.sandstoneLight);
          b.translate(0, 51, 0, () => {
            b.box(15.6, 11.5, 15.6, C.sandstone);
            for (const side of ['front', 'back', 'left', 'right'])
              b.windowRow({ count: 2, spacing: 4.8, y: 2, winW: 2.8, winH: 7.5, side, extent: 7.85 });
            b.translate(0, 11.5, 0, () => {
              b.box(16.4, 1.5, 16.4, C.stoneLight);
              b.box(15.8, 3.6, 15.8, C.sandstoneLight);
              b.translate(0, 3.6, 0, () => b.box(12.6, 0.7, 12.6, C.slate));
            });
          });
        });
      }
    },
  },
  {
    id: 'sainte-chapelle',
    cityId: 'paris-ile-louvre',
    position: [1.0, 178.3],
    yaw: 0,
    camYaw: 0.2,
    frontYaw: 0.2,
    scaleNote:
      'Two-storey Rayonnant Gothic royal chapel (~20×40 m upper chapel, steep slate roof to ~52 m) with tall stained-glass lancets and slender central flèche spire to ~72 m.',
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
      // Lower podium block (palace chapel sits above lower hall).
      b.box(24, 14, 40, C.sandstoneDark);
      b.translate(0, 14, 0, () => {
        b.box(20, 30, 38, C.sandstoneLight);
        // Tall Rayonnant windows separated by slender piers on both sides.
        for (let i = -3; i <= 3; i++) {
          const zp = i * 5.0;
          for (const side of [-1, 1]) {
            b.translate(side * 10, 3, zp, () => b.box(1.1, 30, 0.9, C.stoneLight));
            b.translate(side * 10.15, 6, zp + 2.4, () => b.box(0.35, 22, 3.2, C.glass));
          }
        }
        // Apse polygon on rear.
        b.translate(0, 0, -19, () => b.cylinder(9.5, 29, 8, C.sandstoneLight));
        b.translate(0, 30, 0, () => {
          b.box(21, 1.2, 39, C.stoneLight);
          b.prismGable(38, 13, 22, C.slate, { axis: 'z' });
          // Slender spire rising to ~72 m.
          b.translate(0, 11, 3, () => {
            b.cylinder(2.6, 5, 8, C.sandstoneLight);
            b.translate(0, 5, 0, () => b.cylinder(2.3, 14, 8, C.slateDark, { rTop: 0.1 }));
          });
          b.translate(0, 30, 3, () => b.cross(1.8, C.gold));
        });
        // West front rose window.
        rose(b, 19.2, 22, 4.2);
        // Corner finials.
        for (const sx of [-9.5, 9.5])
          b.translate(sx, 31, 18.5, () => b.cylinder(0.9, 6, 6, C.slate, { rTop: 0.05 }));
      });
    },
  },
  {
    id: 'conciergerie',
    cityId: 'paris-ile-louvre',
    position: [-72, 102],
    yaw: 0.56,
    camYaw: 0.7,
    frontYaw: 0.7,
    scaleNote:
      'Medieval royal fortress river facade (~62×38 m stone body) with round conical-roof towers and corner clock tower.',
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
      b.box(62, 8, 38, C.sandstoneDark);
      b.translate(0, 8, 0, () => {
        b.box(60, 21, 36, C.sandstone);
        b.translate(0, 21, 0, () => b.hipRoof(62, 11, 38, C.slate));
        // Gothic dormers and lancet windows.
        for (let i = -4; i <= 4; i++) {
          b.translate(i * 6.2, 8, 18.1, () => b.box(2.2, 7, 0.3, C.glassDark));
          b.translate(i * 6.2, 23, 13.5, () => {
            b.box(2.4, 4, 2.8, C.sandstoneLight);
            b.translate(0, 4, 0, () => b.prismGable(2.6, 1.6, 3, C.slateDark));
          });
        }
      });
      // Three round towers with conical slate roofs along river front (+z).
      for (const tx of [-23, 0, 23]) {
        b.translate(tx, 0, 23, () => {
          b.cylinder(7.0, 27, 14, C.sandstone);
          b.translate(0, 26, 0, () => b.cylinder(7.8, 1.2, 14, C.stoneLight));
          b.translate(0, 27.2, 0, () => b.cylinder(7.6, 11, 14, C.slate, { rTop: 0.15 }));
          b.translate(0, 38, 0, () => b.cross(1.4, C.gold));
        });
      }
      // Square clock tower at east corner (Tour de l’Horloge inspiration).
      b.translate(31, 0, 13, () => {
        b.box(10, 36, 10, C.sandstone);
        clock4(b, 28, 5.1, 2.5, C.gold, C.sandstoneLight);
        b.translate(0, 36, 0, () => b.pyramid(10.8, 11, 10.8, C.slate));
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
      'Main glass-and-metal Louvre Pyramid (35.4 m base, 21.65 m height per OSM tags) with three smaller companion pyramids.',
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
      // Low granite plinth pad and reflecting basin edges.
      b.box(52, 0.8, 52, C.slateLight);
      b.box(42, 1.0, 42, C.glassDark);
      glassPyramid(b, 17.7, 21.2, C.paleBlue, C.slateDark);
      // Three smaller companion pyramids of the same style (verified Wikipedia description).
      for (const [px, pz] of [
        [-24, -14],
        [24, -14],
        [-24, 22],
      ]) {
        b.translate(px, 0.8, pz, () => glassPyramid(b, 4.8, 6.2, C.paleBlue, C.slateDark));
      }
    },
  },
  {
    id: 'centre-pompidou',
    cityId: 'paris-ile-louvre',
    position: [542.1, -393.4],
    yaw: -1.9143,
    camYaw: 3.0,
    frontYaw: 3.0,
    scaleNote:
      'High-tech modernist cultural centre block (~64×46 m) with external colour-coded pipework and escalator tubes on its main facade.',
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
      // Main neutral floor-slab block.
      b.box(62, 3, 42, C.greyMid);
      b.translate(0, 3, 0, () => {
        b.box(58, 34, 38, C.slateLight);
        // Horizontal glazed floor bands with white structural trusses.
        for (let floor = 0; floor < 6; floor++) {
          const y = floor * 5.5;
          b.translate(0, y + 1.2, 0, () => b.box(59, 2.8, 39, C.glassDark));
          b.translate(0, y, 19.6, () => b.box(60, 0.9, 1.2, C.stoneLight));
        }
        // Colour-coded external services on +z facade (blue air, green water, red/yellow circulation).
        for (let i = 0; i < 10; i++) {
          const x = -26 + i * 5.8;
          b.translate(x, 1, 20.8, () => {
            b.cylinder(0.85, 33, 8, i % 2 === 0 ? C.copperBlue : C.patinaLight);
            b.translate(1.6, 0, 0.5, () => b.cylinder(0.55, 32, 8, C.gold));
          });
        }
        // Diagonal external escalator tube zig-zag.
        for (let k = 0; k < 5; k++) {
          b.translate(-18 + k * 8, 2 + k * 6, 22.6, () => {
            b.rotateZ(k % 2 === 0 ? 0.65 : -0.65, () => b.box(12, 1.8, 2.4, C.rust));
          });
        }
        b.translate(0, 34, 0, () => {
          b.box(62, 1.2, 42, C.stoneLight);
          for (let i = -3; i <= 3; i++) {
            b.translate(i * 8, 1.2, -4, () => b.box(4.5, 1.6, 24, C.glassDark));
            b.translate(i * 8, 1.2, 12, () => b.cylinder(1.4, 2.6, 8, C.copperBlue));
          }
        });
      });
    },
  },
  {
    id: 'hotel-de-ville-paris',
    cityId: 'paris-ile-louvre',
    position: [550.7, 63.8],
    yaw: 1.57,
    camYaw: 1.65,
    frontYaw: 1.65,
    scaleNote:
      'Renaissance Revival town hall (~80×40 m main facade) with steep slate pavilion roofs, dormers and central clock belfry.',
    references: [
      {
        title: 'Hôtel de Ville, Paris (rebuilt 1874–1882 after 1871 fire following original design)',
        url: 'https://en.wikipedia.org/wiki/H%C3%B4tel_de_Ville,_Paris',
      },
      { title: 'OSM Hôtel de Ville footprint centre (550.7, 63.8)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      b.box(82, 5, 40, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(80, 22, 36, C.sandstoneLight);
        for (let i = -6; i <= 6; i++) {
          const x = i * 5.6;
          b.translate(x, 3, 18.1, () => b.box(2.2, 6, 0.3, C.slateDark));
          b.translate(x, 13, 18.1, () => b.box(2.2, 8, 0.3, C.glassDark));
          b.translate(x + 2.6, 0, 18.2, () => b.box(0.9, 22, 0.5, C.stoneLight));
        }
        b.translate(0, 22, 0, () => {
          b.box(82, 1.2, 38, C.stoneLight);
          b.hipRoof(82, 13, 37, C.slate);
          for (let i = -6; i <= 6; i++) {
            b.translate(i * 5.8, 3, 14, () => {
              b.box(2.4, 3, 2.6, C.sandstoneLight);
              b.translate(0, 3, 0, () => b.prismGable(2.6, 1.6, 2.8, C.slateDark));
            });
          }
        });
      });
      // End pavilions and central clock dome tower.
      for (const sx of [-33, 0, 33]) {
        b.translate(sx, 0, 2, () => {
          b.box(sx === 0 ? 18 : 14, sx === 0 ? 31 : 28, 38, C.cream);
          b.translate(0, sx === 0 ? 31 : 28, 0, () => {
            b.hipRoof(sx === 0 ? 18 : 14, sx === 0 ? 11 : 9, 38, C.slate);
            if (sx === 0) {
              clock4(b, 27, 9.2, 3, C.gold, C.white);
              b.translate(0, 11, 0, () => {
                b.cylinder(3.2, 6, 8, C.sandstoneLight);
                b.translate(0, 6, 0, () => b.cylinder(3.0, 7, 8, C.slate, { rTop: 0.1 }));
              });
            }
          });
        });
      }
    },
  },

  // ================= AMSTERDAM (positions on final rebaked bbox) =================
  {
    id: 'royal-palace-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-48.5, -41.3],
    yaw: 1.57,
    camYaw: 1.5,
    frontYaw: 1.5,
    scaleNote:
      'Classical Dam-square palace (~56×32 m core block) with triangular pediment and central domed clock cupola.',
    references: [
      {
        title: 'Royal Palace of Amsterdam (built mid-17th century as city hall, royal palace from 1808)',
        url: 'https://en.wikipedia.org/wiki/Royal_Palace_of_Amsterdam',
      },
      { title: 'OSM Royal Palace relation footprint (-48.5, -41.3)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      b.box(58, 4, 54, C.sandstoneDark);
      b.translate(0, 4, 0, () => {
        b.box(54, 22, 50, C.sandstoneLight);
        for (let i = -5; i <= 5; i++) {
          const x = i * 4.5;
          b.translate(x, 0, 25.1, () => b.box(0.8, 22, 0.5, C.stoneLight));
          if (i < 5) {
            b.translate(x + 2.2, 4, 25.1, () => b.box(2.0, 4.5, 0.3, C.glassDark));
            b.translate(x + 2.2, 11, 25.1, () => b.box(2.2, 6.5, 0.3, C.glassDark));
          }
        }
        b.translate(0, 22, 0, () => {
          b.box(56, 1.4, 52, C.stoneLight);
          b.hipRoof(54, 8, 50, C.slate);
          b.pediment(32, 6.5, 8, C.sandstoneLight);
        });
      });
      // Central domed cupola (royal weathervane / clock dome).
      b.translate(0, 32, 6, () => {
        b.cylinder(5.2, 6, 12, C.sandstoneLight);
        clock4(b, 3, 5.3, 1.8);
        b.translate(0, 6, 0, () => {
          b.dome(5.4, 6.5, 14, C.slate);
          b.translate(0, 6.4, 0, () => b.cross(2.4, C.gold));
        });
      });
    },
  },
  {
    id: 'nieuwe-kerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-20.75, -128.73],
    yaw: -0.96,
    camYaw: 2.8,
    frontYaw: 2.8,
    scaleNote:
      'Towerless 15th-century Gothic cruciform basilica (Nieuwe Kerk has no tall tower) with steep dark slate roof and Gothic buttresses.',
    references: [
      {
        title: 'Nieuwe Kerk, Amsterdam (15th-century church on Dam Square next to the Royal Palace)',
        url: 'https://en.wikipedia.org/wiki/Nieuwe_Kerk,_Amsterdam',
      },
      { title: 'OSM Nieuwe Kerk way 220749328 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Nave along local x, length ~62 m, width 28 m.
      b.box(62, 26, 28, C.sandstone);
      b.translate(0, 26, 0, () => b.prismGable(63, 16, 30, C.slate, { axis: 'x' }));
      // Transept arms forming a cross.
      b.translate(4, 0, 0, () => {
        b.box(20, 25, 46, C.sandstone);
        b.translate(0, 25, 0, () => b.prismGable(20, 13, 47, C.slate));
      });
      buttressRow(b, 60, 11, 27, 14, C.stoneLight);
      narrowGothicWindows(b, 60, 11, 8, 13, 14.3, 1.8);
      // Gothic west/front facade gable and portal (local -x).
      b.translate(-31, 0, 0, () => {
        b.box(3, 28, 27, C.sandstoneLight);
        b.translate(0, 28, 0, () =>
          b.rotateZ(Math.PI / 2, () => b.prismGable(27, 11, 3.2, C.sandstoneLight)),
        );
        rose(b, -1.7, 19, 3.8);
        b.translate(0, 0, -5, () => b.box(0.6, 10, 3.6, C.slateDark));
      });
    },
  },
  {
    id: 'oude-kerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [408.8, -176.16],
    yaw: -3.08,
    camYaw: 5.8,
    frontYaw: 5.8,
    scaleNote:
      'Red-brick medieval church with tall slender brick-and-slate tower to ~68 m at measured OSM tower offset (-36 m from church centre).',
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
      // Brick nave length 62 m, width 26 m.
      b.box(62, 21, 26, C.brick);
      b.translate(0, 21, 0, () => b.prismGable(63, 13, 28, C.slateDark, { axis: 'x' }));
      buttressRow(b, 60, 10, 22, 13, C.tileRed);
      narrowGothicWindows(b, 60, 10, 7, 10, 13.3, 1.8);
      // Tower offset computed from measured local position of OSM tower part.
      const [tx, tz] = toLocal(372.9, -175.5, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(11, 38, 11, C.brick);
        b.translate(0, 38, 0, () => {
          b.box(11.8, 1.2, 11.8, C.stoneLight);
          clock4(b, -6, 5.6, 2.2, C.gold, C.white);
          b.translate(0, 1.2, 0, () => {
            b.cylinder(5.2, 6, 8, C.stoneLight);
            b.translate(0, 6, 0, () => b.cylinder(4.8, 20, 8, C.slate, { rTop: 0.12 }));
          });
        });
        b.translate(0, 65.2, 0, () => b.cross(2.0, C.gold));
      });
    },
  },
  {
    id: 'amsterdam-centraal',
    cityId: 'amsterdam-centrum',
    position: [543.9, -617.75],
    yaw: Math.atan2(-(-608.0 - -627.5), 560.2 - 527.6),
    camYaw: 2.5,
    frontYaw: 2.6,
    scaleNote:
      'Gothic/Renaissance Revival red-brick station facade with two measured entrance towers and arched glass train-shed roofs toward the platforms.',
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
      const plat = toLocal(552.6, -586.4, spec.position[0], spec.position[1], spec.yaw);
      // Shed direction along local z toward platforms; facade front faces opposite (+z front when shed at -z).
      const shedSign = plat[1] >= 0 ? -1 : 1; // facade front at local +z when shed at -z
      const frontZ = shedSign;
      b.translate(0, 0, 0, () => {
        b.box(68, 25, 22, C.brick);
        b.translate(0, 25, 0, () => b.prismGable(68, 11, 24, C.slate, { axis: 'x' }));
      });
      for (const ax of [-18, 0, 18]) {
        b.translate(ax, 0, frontZ * 11.2, () =>
          b.archWall(18, 19, 1.4, 10, 10, 5, C.sandstoneLight, { trimColor: C.stoneLight }),
        );
        b.translate(ax, 1, frontZ * 11.0, () => b.box(8.5, 11, 0.5, C.slateDark));
      }
      // Glass-and-iron pitched platform sheds extending toward measured platform area.
      b.translate(0, 0, -frontZ * 22, () => {
        b.box(64, 13, 30, C.brick);
        b.translate(0, 13, 0, () => {
          b.prismGable(30, 11, 65, C.paleBlue, { axis: 'z' });
          for (let i = -3; i <= 3; i++)
            b.translate(0, 12 + (3 - Math.abs(i)) * 1.5, i * 8, () => b.box(64, 0.5, 0.8, C.slate));
        });
      });
      for (const [tx, tz] of [tA, tB]) {
        b.translate(tx, 0, tz, () => {
          b.box(12.5, 36, 12.5, C.brick);
          b.translate(0, 36, 0, () => {
            b.box(13.6, 1.3, 13.6, C.sandstoneLight);
            clock4(b, -8, 6.35, 2.6, C.gold, C.white);
            b.translate(0, 1.3, 0, () => {
              b.cylinder(6.2, 5.5, 8, C.sandstoneLight);
              b.translate(0, 5.5, 0, () => b.cylinder(5.5, 16, 8, C.slate, { rTop: 0.12 }));
            });
          });
        });
      }
    },
  },
  {
    id: 'westerkerk-amsterdam',
    cityId: 'amsterdam-centrum',
    position: [-552.5, -198.98],
    yaw: 1.52,
    camYaw: 1.3,
    frontYaw: 1.3,
    scaleNote:
      'Renaissance cruciform church (58×29 m verified dimensions) with Westertoren to 87 m (verified Wikipedia height) placed at OSM tower offset.',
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
      // Two intersecting Greek-cross arms (patriarchal cross plan verified in source).
      b.translate(4, 0, 0, () => {
        b.box(58, 24, 26, C.brick);
        b.translate(0, 24, 0, () => b.prismGable(58, 10, 27, C.slate, { axis: 'x' }));
        b.box(20, 24, 46, C.brick);
        b.translate(0, 24, 0, () => b.prismGable(20, 10, 47, C.slate, { axis: 'z' }));
        for (const side of [-1, 1]) {
          for (let i = -3; i <= 3; i++)
            b.translate(i * 7, 7, side * 13.1, () => b.box(2.4, 9, 0.3, C.glassDark));
        }
      });
      // Westertoren tower at measured offset with blue-grey lantern and imperial crown motif.
      const [tx, tz] = toLocal(-578.0, -195.3, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(12, 46, 12, C.brick);
        b.translate(0, 46, 0, () => {
          b.box(13, 1.2, 13, C.stoneLight);
          clock4(b, -8, 6.1, 2.5, C.gold, C.white);
          b.translate(0, 1.2, 0, () => {
            b.cylinder(5.2, 7, 8, C.stoneLight);
            b.translate(0, 7, 0, () => {
              b.cylinder(5.8, 1.0, 8, C.stoneLight);
              b.translate(0, 1, 0, () => {
                b.cylinder(4.2, 26.5, 8, C.slate, { rTop: 0.2 });
                // Blue imperial crown motif ring near top (Westertoren crown).
                b.translate(0, 27, 0, () => {
                  b.cylinder(1.4, 3, 8, C.gold, { rTop: 0.6 });
                  b.translate(0, 3, 0, () => b.cross(1.4, C.gold));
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
      'Amsterdam Mint Tower (~40 m): medieval stone gate base with rebuilt 1620 octagonal Renaissance lantern and open spire.',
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
      b.box(13, 3, 13, C.sandstoneDark);
      b.translate(0, 3, 0, () => {
        b.box(11.4, 19, 11.4, C.sandstone);
        // Arch passage base and clock faces.
        b.translate(0, 1, 5.75, () => b.box(4, 8, 0.4, C.slateDark));
        clock4(b, 14, 5.75, 2.0, C.gold, C.white);
        b.translate(0, 19, 0, () => {
          b.box(12.4, 1.0, 12.4, C.stoneLight);
          b.translate(0, 1, 0, () => {
            // Octagonal Amsterdam Renaissance lantern (verified octagonal top half).
            b.cylinder(5.2, 9, 8, C.sandstoneLight);
            for (let i = 0; i < 8; i++) {
              const a = (i * Math.PI) / 4;
              b.translate(Math.cos(a) * 5.0, 1, Math.sin(a) * 5.0, () => b.box(0.9, 7, 0.9, C.sandstoneDark));
            }
            b.translate(0, 9, 0, () => {
              b.cylinder(5.8, 0.9, 8, C.stoneLight);
              b.translate(0, 0.9, 0, () => b.cylinder(4.8, 10.5, 8, C.patina, { rTop: 0.3 }));
              b.translate(0, 11.2, 0, () => b.cross(1.8, C.gold));
            });
          });
        });
      });
    },
  },

  // ================= BARCELONA =================
  {
    id: 'barcelona-cathedral',
    cityId: 'barcelona-gotic',
    position: [-79.7, -250.0],
    yaw: 2.3831,
    camYaw: 4.9,
    frontYaw: 4.9,
    scaleNote:
      'Catalan Gothic cathedral (~85×50 m nave core) with ornate neo-Gothic front gable, rose window and central bell tower (~85 m) at measured tower part offset.',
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
    build(b, spec) {
      b.box(76, 26, 32, C.sandstone);
      b.translate(0, 26, 0, () => b.prismGable(77, 14, 34, C.tileRed, { axis: 'x' }));
      buttressRow(b, 74, 12, 28, 16, C.sandstoneLight);
      narrowGothicWindows(b, 74, 12, 9, 13, 16.3, 1.8);
      // Neo-Gothic front facade at local -x with gable and rose window.
      b.translate(-38, 0, 0, () => {
        b.box(4, 36, 34, C.sandstoneLight);
        b.translate(0, 36, 0, () =>
          b.rotateZ(Math.PI / 2, () => b.prismGable(33, 12, 4.4, C.sandstoneLight)),
        );
        rose(b, -2.3, 25, 4.5);
        for (const pz of [-14, -7, 7, 14])
          b.translate(0, 36, pz, () => b.cylinder(1.0, 8, 6, C.sandstoneLight, { rTop: 0.05 }));
      });
      // Central octagonal bell tower offset toward measured OSM tower part.
      const [tx, tz] = toLocal(-88.5, -286.9, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(14, 46, 14, C.sandstoneLight);
        b.translate(0, 46, 0, () => {
          b.cylinder(8, 14, 8, C.sandstone);
          clock4(b, 7, 8.2, 1.6);
          b.translate(0, 14, 0, () => {
            b.cylinder(8.5, 1.2, 8, C.stoneLight);
            b.translate(0, 1.2, 0, () => b.cylinder(7.8, 22, 8, C.slate, { rTop: 0.15 }));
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
    camYaw: 2.2,
    frontYaw: 2.2,
    scaleNote:
      'Catalan Gothic basilica (pure rectangular 68×34 m body, wide low-pitched tile roof, twin crenellated flat-top west towers and large rose window).',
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
      // Nave length along local z (matching OBB 35×82 depth orientation: build along x then rotate).
      b.rotateY(Math.PI / 2, () => {
        b.box(68, 24, 33, C.sandstoneLight);
        b.translate(0, 24, 0, () => b.prismGable(68, 10, 34, C.tileRed, { axis: 'x' }));
        buttressRow(b, 66, 10, 25, 16.5, C.sandstone);
        narrowGothicWindows(b, 66, 10, 8, 11, 16.6, 1.6);
        // Front facade (-x after inner rotate) with large rose window.
        b.translate(-34, 0, 0, () => {
          b.box(3, 25, 32, C.sandstone);
          rose(b, -1.7, 15, 4.6, C.sandstoneLight, C.glass);
        });
        // Twin flat-topped octagonal/square towers with crenellated parapets at front corners.
        for (const tz of [-11.5, 11.5]) {
          b.translate(-30, 0, tz, () => {
            b.box(10, 42, 10, C.sandstone);
            b.translate(0, 42, 0, () => {
              b.box(11, 1.4, 11, C.stoneLight);
              for (const mx of [-4.5, 0, 4.5])
                for (const mz of [-4.5, 4.5])
                  b.translate(mx, 1.4, mz, () => b.box(1.6, 2.2, 1.6, C.sandstone));
            });
          });
        }
      });
      // Octagonal crossing lantern.
      b.translate(6, 0, 0, () => {
        b.translate(0, 33, 0, () => {
          b.cylinder(5.2, 5, 8, C.sandstoneLight);
          b.translate(0, 5, 0, () => b.pyramid(9.5, 5, 9.5, C.tileRed));
        });
      });
    },
  },
  {
    id: 'palau-generalitat-barcelona',
    cityId: 'barcelona-gotic',
    position: [-59.9, -145.8],
    yaw: 0.844,
    camYaw: 0.85,
    frontYaw: 0.85,
    scaleNote:
      'Gothic/Renaissance palazzo block (~35×32 m, matching BLD1 block 37×41 m) with arched gallery facade and clock pediment.',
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
      b.box(35, 5, 31, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(33, 18, 29, C.sandstone);
        // Arcaded Renaissance gallery on front (+z).
        for (let i = -3; i <= 3; i++) {
          b.translate(i * 4.4, 3, 14.6, () =>
            b.archWall(4.3, 12, 1.2, 2.8, 5.5, 1.4, C.sandstoneLight, { trimColor: C.stoneLight }),
          );
        }
        b.translate(0, 18, 0, () => {
          b.box(35, 1.2, 31, C.stoneLight);
          b.hipRoof(34, 8, 30, C.tileRed);
        });
      });
      // Central clock tower/gable on facade.
      b.translate(0, 23, 6, () => {
        b.box(10, 9, 10, C.sandstoneLight);
        clock4(b, 4.5, 5.1, 2.0, C.gold, C.slateDark);
        b.translate(0, 9, 0, () => b.pediment(11, 4.5, 10, C.sandstoneLight));
        b.translate(0, 13, 0, () => b.cross(1.5, C.gold));
      });
    },
  },
  {
    id: 'palau-guell',
    cityId: 'barcelona-gotic',
    position: [-260.45, 309.89],
    yaw: -0.6507,
    camYaw: 0.2,
    frontYaw: 0.2,
    scaleNote:
      'Gaudí mansion block (23×24 m footprint) with parabolic entrance arches and distinctive mosaic-clad rooftop chimneys/mushroom spires.',
    references: [
      {
        title:
          'Palau Güell (designed by Antoni Gaudí, built 1886–1888, parabolic front arch, UNESCO World Heritage)',
        url: 'https://en.wikipedia.org/wiki/Palau_G%C3%BCell',
      },
      { title: 'OSM Palau Güell way 166565579 footprint (24×27 m)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      b.box(23, 3, 23, C.sandstoneDark);
      b.translate(0, 3, 0, () => {
        b.box(22, 22, 22, C.tanDark);
        // Horizontal stone bands and small upper windows.
        for (const y of [8, 15, 21.5]) b.translate(0, y, 0, () => b.box(22.5, 0.6, 22.5, C.sandstone));
        for (let i = -2; i <= 2; i++) {
          for (const side of ['front', 'back', 'left', 'right'])
            if (side === 'front' || side === 'back')
              b.translate(i * 3.8, 12, side === 'front' ? 11.1 : -11.1, () =>
                b.box(1.4, 4, 0.3, C.glassDark),
              );
        }
        // Two parabolic-like pointed entrance arches on front (+z).
        for (const ax of [-5.2, 5.2]) {
          b.translate(ax, 0.2, 11.2, () =>
            b.archWall(9, 12, 1.4, 5.2, 5, 6.2, C.sandstoneDark, { shape: 'pointed', segments: 14 }),
          );
          b.translate(ax, 0.4, 11.1, () => b.box(4.6, 8, 0.5, C.brownDark));
        }
        b.translate(0, 25, 0, () => b.hipRoof(23, 4, 23, C.terracotta));
      });
      // Iconic forest of mushroom/ceramic-clad chimneys and central lantern cupola.
      const chimneys = [
        [-6, -5, 8, 1.4],
        [-2, -7, 10, 1.6],
        [3, -6, 7, 1.2],
        [7, -2, 11, 1.5],
        [-7, 4, 7.5, 1.3],
        [5, 5, 9, 1.4],
        [0, 6, 6.5, 1.1],
      ];
      const cols = [C.tileRed, C.copperBlue, C.ochrePale, C.patinaLight];
      chimneys.forEach(([x, z, h, r], i) => {
        b.translate(x, 26, z, () => {
          b.cylinder(r * 0.7, h * 0.65, 8, cols[i % cols.length]);
          b.translate(0, h * 0.65, 0, () =>
            b.dome(r * 1.4, h * 0.35, 10, cols[(i + 1) % cols.length], { style: 'onion' }),
          );
        });
      });
      // Central small parabolic dome with cross/finial.
      b.translate(0, 26, -1, () => {
        b.cylinder(3.4, 5, 12, C.copperBlue);
        b.translate(0, 5, 0, () => b.dome(3.8, 5.5, 14, C.terracotta, { style: 'onion' }));
        b.translate(0, 10.5, 0, () => b.cross(1.5, C.gold));
      });
    },
  },
  {
    id: 'columbus-monument-barcelona',
    cityId: 'barcelona-gotic',
    position: [35.34, 644.76],
    yaw: 0,
    camYaw: 0.524,
    scaleNote:
      '60 m monument (verified Wikipedia height 60 m) with octagonal stepped plinth, granite column shaft and bronze Columbus statue.',
    references: [
      {
        title: 'Columbus Monument, Barcelona (60 m monument built for 1888 Exposición Universal)',
        url: 'https://en.wikipedia.org/wiki/Columbus_Monument,_Barcelona',
      },
      { title: 'OSM Monument a Colom way 126451774 footprint centre', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Stepped octagonal plinth with surrounding bronze lions/medallions.
      b.cylinder(11, 3, 8, C.sandstoneDark);
      b.translate(0, 3, 0, () => b.cylinder(8.5, 3.5, 8, C.sandstone));
      b.translate(0, 6.5, 0, () => {
        b.cylinder(6.2, 4, 8, C.ochreLight);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          b.translate(Math.cos(a) * 6.3, 0.5, Math.sin(a) * 6.3, () => b.figure(3.0, C.bronzeDark));
        }
      });
      // Tall Corinthian column shaft to capital at ~49 m.
      b.translate(0, 10.5, 0, () => {
        b.cylinder(3.4, 2, 16, C.stoneLight);
        b.translate(0, 2, 0, () => {
          b.cylinder(2.65, 38.8, 16, C.terracotta, { rTop: 2.2 });
          b.translate(0, 38.8, 0, () => {
            b.cylinder(3.0, 2.2, 16, C.sandstoneLight);
            // Bronze statue of Columbus (~7 m figure) to reach ~60 m.
            b.translate(0, 2.2, 0, () => {
              b.figure(6.8, C.bronzeDark);
              // Outstretched pointing arm.
              b.translate(0.6, 4.8, 1.6, () => b.box(0.45, 0.45, 2.8, C.bronzeDark));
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
    camYaw: 2.4,
    frontYaw: 2.4,
    scaleNote:
      'Catalan modernista concert hall (~36×30 m core block) with brick-and-mosaic arched windows, glazed bay projection and decorative roof lantern.',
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
      b.box(36, 3, 30, C.terracotta);
      b.translate(0, 3, 0, () => {
        b.box(34, 21, 28, C.tileRed);
        // Brick pilaster grid with large colourful arched mosaic-glass windows on front and sides.
        for (let i = -3; i <= 3; i++) {
          b.translate(i * 4.8, 0, 14.1, () => b.box(0.8, 21, 0.5, C.ochrePale));
          if (i < 3) {
            b.translate(i * 4.8 + 2.4, 5, 14.15, () => b.box(2.8, 11, 0.35, C.copperBlue));
            b.translate(i * 4.8 + 2.4, 12.2, 14.25, () => b.box(2.8, 3.6, 0.35, C.gold));
          }
        }
        for (const side of ['back', 'left', 'right'])
          b.windowRow({
            count: side === 'back' ? 6 : 5,
            spacing: 4.6,
            y: 6,
            winW: 2.4,
            winH: 10,
            color: C.copperBright,
            side,
            extent: side === 'back' ? 14.1 : 17.1,
          });
        // Protruding curved glazed mosaic bay on front right.
        b.translate(9, 6, 14, () => {
          b.cylinder(4.4, 15, 12, C.ochrePale);
          b.translate(0, 2, 0, () => b.cylinder(4.5, 10, 12, C.copperBright));
          b.translate(0, 15, 0, () => b.dome(4.6, 3.5, 12, C.tileRed, { style: 'onion' }));
        });
        b.translate(0, 21, 0, () => b.hipRoof(36, 8, 30, C.terracotta));
      });
      // Decorative ceramic roof lantern.
      b.translate(-6, 28, -2, () => {
        b.cylinder(3.2, 4, 10, C.gold);
        b.translate(0, 4, 0, () => b.dome(3.6, 4.5, 12, C.copperBlue, { style: 'onion' }));
        b.translate(0, 4.4, 0, () => b.cross(1.2, C.gold));
      });
    },
  },

  // ================= COPENHAGEN =================
  {
    id: 'round-tower-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [-323.3, -362.7],
    yaw: 0,
    camYaw: 5.4,
    frontYaw: 5.4,
    scaleNote:
      'Cylindrical Round Tower with observation platform at 34.8 m (verified Wikipedia platform height) and attached Trinitatis hall block.',
    references: [
      {
        title:
          'Rundetaarn / Round Tower (17th-century observatory, platform 34.8 m above ground, 7.5-turn ramp)',
        url: 'https://en.wikipedia.org/wiki/Rundetaarn',
      },
      {
        title: 'OSM Rundetårn way 1011492033 footprint (~16 m diameter)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      // Attached Trinitatis church/library hall on local +z side.
      b.translate(0, 0, 16, () => {
        b.box(18, 17, 22, C.sandstoneLight);
        b.translate(0, 17, 0, () => b.prismGable(22, 7, 19, C.tileRed, { axis: 'z' }));
      });
      // Brick cylinder with pale band courses.
      b.cylinder(8.2, 33.5, 24, C.brick);
      for (const y of [5, 12, 19, 26]) b.translate(0, y, 0, () => b.cylinder(8.35, 0.7, 24, C.ochreLight));
      // Spiral windows hinting at helical interior ramp.
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 4.2;
        b.translate(Math.cos(a) * 8.2, 4 + i * 3.1, Math.sin(a) * 8.2, () =>
          b.box(1.2, 2.2, 1.2, C.glassDark),
        );
      }
      // Cornice, crenellated observation parapet and small observatory cupola to ~38 m.
      b.translate(0, 33.5, 0, () => {
        b.cylinder(9.0, 1.2, 24, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.cylinder(8.6, 2.4, 24, C.sandstoneLight);
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            b.translate(Math.cos(a) * 8.3, 2.4, Math.sin(a) * 8.3, () => b.box(1.4, 1.0, 1.4, C.stoneLight));
          }
          b.translate(-2.5, 2.4, 1.5, () => {
            b.cylinder(2.4, 2.8, 10, C.patinaDark);
            b.translate(0, 2.8, 0, () => b.dome(2.5, 2.2, 10, C.patina));
          });
        });
      });
    },
  },
  {
    id: 'borsen-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [192.8, 287.2],
    yaw: -0.3939,
    camYaw: 2.75,
    frontYaw: 2.75,
    scaleNote:
      'Dutch Renaissance bourse hall (~124×26 m) with stepped-gable skyline and historic four-dragon-tail twisted spire to 56 m (depicts pre-2024-fire silhouette).',
    references: [
      {
        title: 'Børsen (built 1619–1640, four-dragon-tail spire 56 m, 2024 fire noted in metadata summary)',
        url: 'https://en.wikipedia.org/wiki/B%C3%B8rsen',
      },
      { title: 'OSM Børsen way 25466204 footprint (127×21 m)', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Long Dutch Renaissance hall.
      b.box(124, 5, 24, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(122, 15, 22, C.brick);
        b.translate(0, 15, 0, () => b.prismGable(123, 8, 23, C.tileRed, { axis: 'x' }));
        for (let i = -10; i <= 10; i++) {
          b.translate(i * 5.4, 4, 11.1, () => b.box(1.8, 6, 0.3, C.glassDark));
          b.translate(i * 5.4 + 2.7, 0, 11.2, () => b.box(0.8, 15, 0.5, C.sandstoneLight));
        }
        // Stepped gables along facade skyline.
        for (let i = -8; i <= 8; i++) {
          if (Math.abs(i) < 2) continue;
          b.translate(i * 6.8, 15, 10.4, () => steppedGable(b, 4.8, 5.5, 2.0, C.brick));
        }
      });
      // Central 4-strand twisted dragon spire rising to 56 m (historic silhouette).
      b.translate(0, 0, 0, () => {
        b.box(14, 22, 12, C.sandstoneLight);
        twistedSpire(b, 22, 33, 4.8, C.patinaLight);
        b.translate(0, 54, 0, () => b.cylinder(0.18, 2.2, 6, C.gold));
      });
    },
  },
  {
    id: 'christiansborg-palace',
    cityId: 'copenhagen-indre-by',
    position: [-60, 225],
    yaw: 0.574,
    camYaw: 1.0,
    frontYaw: 1.0,
    scaleNote:
      'Baroque palace wings (~82×52 m) with green copper hip roofs and tall palace tower to ~106 m at measured OSM tower location (-34.1, 208.3).',
    references: [
      {
        title:
          'Christiansborg Palace (seat of Folketing, Prime Minister’s Office and Supreme Court on Slotsholmen)',
        url: 'https://en.wikipedia.org/wiki/Christiansborg_Palace',
      },
      {
        title: 'OSM Christiansborg tower parts near (-34.1, 208.3) (height tags 100.6–106 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      b.box(86, 5, 54, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(82, 23, 50, C.sandstoneLight);
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({
            count: side === 'front' || side === 'back' ? 13 : 8,
            spacing: 5.6,
            y: 7,
            winW: 2.0,
            winH: 5,
            side,
            extent: side === 'front' || side === 'back' ? 25.1 : 41.1,
          });
          b.windowRow({
            count: side === 'front' || side === 'back' ? 13 : 8,
            spacing: 5.6,
            y: 16,
            winW: 2.2,
            winH: 6,
            side,
            extent: side === 'front' || side === 'back' ? 25.1 : 41.1,
          });
        }
        b.translate(0, 23, 0, () => {
          b.box(84, 1.4, 52, C.stoneLight);
          b.hipRoof(82, 11, 50, C.patina);
        });
      });
      // Tall palace tower at measured OSM tower local offset to ~106 m.
      const [tx, tz] = toLocal(-34.1, 208.3, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(20, 44, 20, C.sandstoneLight);
        b.translate(0, 44, 0, () => {
          b.box(21.5, 1.4, 21.5, C.stoneLight);
          clock4(b, -7, 10.1, 3.0);
          b.translate(0, 1.4, 0, () => {
            b.box(14, 14, 14, C.sandstone);
            b.translate(0, 14, 0, () => {
              b.cylinder(8, 10, 8, C.patinaDark);
              b.translate(0, 10, 0, () => {
                b.cylinder(7.5, 30, 8, C.patina, { rTop: 0.25 });
                b.translate(0, 30, 0, () => b.cross(3.0, C.gold));
              });
            });
          });
        });
      });
    },
  },
  {
    id: 'church-of-our-saviour-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [833.9, 577.3],
    yaw: 0.0388,
    camYaw: 0.6,
    frontYaw: 0.6,
    scaleNote:
      'Baroque church (~42×40 m nave) with 90 m tower and external spiral staircase (OSM spire parts to 90 m, verified external staircase description).',
    references: [
      {
        title: 'Church of Our Saviour, Copenhagen (famous for external spiral winding staircase)',
        url: 'https://en.wikipedia.org/wiki/Church_of_Our_Saviour,_Copenhagen',
      },
      {
        title: 'OSM tower part at (821.6, 590.7) with height tags up to 90 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      // Nave block offset so tower stands on its OSM footprint.
      b.translate(4, 0, -2, () => {
        b.box(38, 26, 36, C.ochreLight);
        b.translate(0, 26, 0, () => b.hipRoof(39, 12, 37, C.tileRed));
        for (const side of ['front', 'back', 'left', 'right'])
          b.windowRow({
            count: 6,
            spacing: 5.4,
            y: 8,
            winW: 2.2,
            winH: 10,
            side,
            extent: side === 'front' || side === 'back' ? 18.1 : 19.1,
          });
      });
      const [tx, tz] = toLocal(821.6, 590.7, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        // Square brick/stone tower to y=48 then tapering octagonal spire to 90 m with external stairs.
        b.box(13, 44, 13, C.ochreLight);
        b.translate(0, 44, 0, () => {
          b.box(14.2, 1.4, 14.2, C.stoneLight);
          clock4(b, -7, 6.6, 2.2, C.gold, C.slateDark);
          b.translate(0, 1.4, 0, () => {
            b.cylinder(6.4, 7, 8, C.sandstoneLight);
            b.translate(0, 7, 0, () => {
              b.cylinder(5.8, 36, 8, C.slate, { rTop: 0.5 });
              // External helical staircase from y=8 to y=34 on spire.
              helixStairs(b, 7.5, 27, 5.9, 2.6, 2.6);
              b.translate(0, 36, 0, () => b.cylinder(0.5, 3.6, 6, C.gold));
            });
          });
        });
      });
    },
  },
  {
    id: 'marble-church-copenhagen',
    cityId: 'copenhagen-indre-by',
    position: [539.2, -764.1],
    yaw: 1.1305,
    camYaw: 1.0,
    frontYaw: 1.0,
    scaleNote:
      'Baroque domed church with 31 m diameter dome span (verified Wikipedia: largest church dome in Scandinavia), colonnaded drum and dome apex around 70 m.',
    references: [
      {
        title: "Frederik's Church / Marble Church (31 m dome span, inspired by St. Peter's Basilica)",
        url: 'https://en.wikipedia.org/wiki/Frederik%27s_Church',
      },
      {
        title: 'OSM dome part at (539.2, -764.1) (building part height 70–73 m)',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b) {
      b.cylinder(23, 4, 24, C.sandstoneDark);
      b.translate(0, 4, 0, () => {
        b.cylinder(21, 23, 24, C.sandstoneLight);
        // Rectangular nave extensions behind circular centre.
        b.translate(0, -4, -8, () => b.box(28, 24, 24, C.sandstone));
        // Tall windows around drum base.
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          b.translate(Math.cos(a) * 21.0, 6, Math.sin(a) * 21.0, () =>
            b.rotateY(-a, () => b.box(1.6, 12, 0.5, C.glassDark)),
          );
        }
        // Colonnaded peristyle drum.
        b.translate(0, 23, 0, () => {
          b.cylinder(22.5, 1.4, 24, C.stoneLight);
          b.translate(0, 1.4, 0, () => {
            b.cylinder(17, 12, 24, C.sandstone);
            for (let i = 0; i < 24; i++) {
              const a = (i * Math.PI) / 12;
              b.translate(Math.cos(a) * 19.8, 0, Math.sin(a) * 19.8, () =>
                b.column(0.75, 11, C.stoneLight, { segments: 8 }),
              );
            }
            b.translate(0, 12, 0, () => {
              b.cylinder(21.8, 1.5, 24, C.stoneLight);
              b.translate(0, 1.5, 0, () => {
                b.dome(19.6, 21, 28, C.patina, { style: 'hemisphere' });
                b.translate(0, 21, 0, () => {
                  b.cylinder(3.4, 5, 12, C.stoneLight);
                  b.translate(0, 5, 0, () => {
                    b.dome(3.8, 3.5, 12, C.patinaDark);
                    b.translate(0, 3.4, 0, () => b.cross(2.2, C.gold));
                  });
                });
              });
            });
          });
        });
      });
      // Semicircular colonnaded porch on +z.
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.2 + (i / 7) * Math.PI * 0.6;
        b.translate(Math.cos(a) * 25, 0, Math.sin(a) * 25, () =>
          b.column(1.0, 14, C.stoneLight, { segments: 8 }),
        );
      }
      b.translate(0, 14, 22, () => b.box(26, 2, 8, C.stoneLight));
    },
  },
  {
    id: 'copenhagen-city-hall',
    cityId: 'copenhagen-indre-by',
    position: [-666.2, 314.2],
    yaw: 0.8463,
    camYaw: 1.2,
    frontYaw: 1.2,
    scaleNote:
      'National Romantic red-brick city hall wings (~68×52 m) with tall clock tower to 105.6 m (OSM Rådhustårnet height tag 105.6 m) at measured offset.',
    references: [
      {
        title: 'Copenhagen City Hall (Martin Nyrop, 1892–1905, National Romantic style, sixth incarnation)',
        url: 'https://en.wikipedia.org/wiki/Copenhagen_City_Hall',
      },
      {
        title: 'OSM Rådhustårnet part at (-654.6, 280.0) height tag 105.6 m',
        url: 'https://www.openstreetmap.org/',
      },
    ],
    build(b, spec) {
      b.box(68, 5, 50, C.sandstoneDark);
      b.translate(0, 5, 0, () => {
        b.box(64, 22, 46, C.brick);
        for (let i = -6; i <= 6; i++) {
          b.translate(i * 4.8, 5, 23.1, () => b.box(2.0, 6, 0.3, C.slateDark));
          b.translate(i * 4.8, 14, 23.1, () => b.box(2.2, 7, 0.3, C.glassDark));
        }
        b.translate(0, 22, 0, () => {
          b.prismGable(65, 11, 48, C.tileRed, { axis: 'x' });
          for (let i = -5; i <= 5; i++) b.translate(i * 5.8, 2, 20, () => steppedGable(b, 4, 6, 3, C.brick));
        });
      });
      const [tx, tz] = toLocal(-654.6, 280.0, spec.position[0], spec.position[1], spec.yaw);
      b.translate(tx, 0, tz, () => {
        b.box(13, 62, 13, C.brick);
        b.translate(0, 62, 0, () => {
          b.box(14.2, 1.5, 14.2, C.stoneLight);
          clock4(b, -9, 6.6, 3.0, C.gold, C.white);
          b.translate(0, 1.5, 0, () => {
            b.cylinder(6.2, 11, 8, C.sandstoneLight);
            b.translate(0, 11, 0, () => b.cylinder(5.8, 29, 8, C.slate, { rTop: 0.18 }));
            b.translate(0, 40, 0, () => b.cross(2.6, C.gold));
          });
        });
      });
    },
  },

  // ================= LONDON =================
  {
    id: 'big-ben-elizabeth-tower',
    cityId: 'london-westminster',
    position: [-25.82, 350.14],
    yaw: -0.1109,
    camYaw: 1.8,
    frontYaw: 1.8,
    scaleNote:
      'Elizabeth Tower to 96 m (verified Wikipedia height), square 12 m base (verified) and 6.9 m clock dials (verified).',
    references: [
      {
        title:
          'Big Ben / Elizabeth Tower (96 m tall, 12 m square base, 6.9 m clock dials, completed 1859, renamed 2012)',
        url: 'https://en.wikipedia.org/wiki/Big_Ben',
      },
      { title: 'OSM Elizabeth Tower way 123557148 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // 12 m square shaft (verified) on stepped plinth.
      b.box(13.6, 3, 13.6, C.sandstoneDark);
      b.translate(0, 3, 0, () => {
        b.box(12, 50, 12, C.sandstoneLight);
        for (const side of ['front', 'back', 'left', 'right']) {
          b.windowRow({ count: 3, spacing: 3.0, y: 12, winW: 0.9, winH: 9, side, extent: 6.05 });
          b.windowRow({ count: 3, spacing: 3.0, y: 30, winW: 0.9, winH: 10, side, extent: 6.05 });
        }
        b.translate(0, 50, 0, () => b.box(13, 1.2, 13, C.stoneLight));
      });
      // Clock stage with 6.9 m diameter dials (radius 3.45 m) on all four sides.
      b.translate(0, 54.2, 0, () => {
        b.box(12.4, 16, 12.4, C.sandstone);
        clock4(b, 8, 6.3, 3.45, C.gold, C.white);
      });
      // Belfry and steep dark slate spire with gold finial to ~96 m.
      b.translate(0, 70.2, 0, () => {
        b.box(13.2, 1.2, 13.2, C.stoneLight);
        b.translate(0, 1.2, 0, () => {
          b.box(10.8, 7, 10.8, C.sandstoneLight);
          for (const side of ['front', 'back', 'left', 'right'])
            b.windowRow({ count: 2, spacing: 3.2, y: 1.2, winW: 2.0, winH: 4.8, side, extent: 5.45 });
          b.translate(0, 7, 0, () => {
            b.pyramid(11.6, 16, 11.6, C.slate);
            b.translate(0, 15.5, 0, () => {
              b.cylinder(0.9, 2.5, 8, C.gold);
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
    // Local +x runs from north (Big Ben end) to south (Victoria Tower).
    yaw: Math.atan2(-(614.3 - 350.1), -80.2 - -25.8),
    camYaw: 0.9,
    frontYaw: 0.9,
    scaleNote:
      'Gothic Revival riverfront palace (~260 m length along measured axis from Big Ben to Victoria Tower) with Victoria Tower at measured position (-80.2, 614.3).',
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
    build(b, spec) {
      const yaw = spec.yaw;
      // Compute local positions of north and south tower anchors to set exact local length.
      const nLocal = toLocal(-25.8, 350.1, spec.position[0], spec.position[1], yaw);
      const vLocal = toLocal(-80.2, 614.3, spec.position[0], spec.position[1], yaw);
      const xMin = nLocal[0] + 12;
      const xMax = vLocal[0] - 8;
      const len = xMax - xMin;
      b.translate((xMin + xMax) / 2, 0, 0, () => {
        b.box(len, 4, 44, C.sandstoneDark);
        b.translate(0, 4, 0, () => {
          b.box(len - 6, 24, 40, C.sandstoneLight);
          // Dense Gothic vertical rhythm of buttresses and windows along riverfront.
          const bays = Math.floor(len / 6.5);
          for (let i = 0; i <= bays; i++) {
            const x = -len / 2 + i * (len / bays);
            b.translate(x, 0, -20.2, () => b.box(1.2, 28, 1.6, C.sandstone));
            b.translate(x, 0, 20.2, () => b.box(1.2, 28, 1.6, C.sandstone));
            b.translate(x, 29, -18, () => b.cylinder(0.8, 5.5, 6, C.sandstoneLight, { rTop: 0.08 }));
          }
          for (const side of ['front', 'back']) {
            b.windowRow({ count: bays, spacing: len / bays, y: 9, winW: 3.2, winH: 10, side, extent: 20.1 });
          }
          b.translate(0, 24, 0, () => b.prismGable(len - 8, 10, 42, C.slate, { axis: 'x' }));
        });
      });
      // Central spire (Central Lobby octagonal spire landmark).
      const centerLocal = (xMin + xMax) / 2;
      b.translate(centerLocal, 38, 0, () => {
        b.cylinder(5, 6, 8, C.sandstoneLight);
        b.translate(0, 6, 0, () => b.cylinder(4.5, 18, 8, C.slate, { rTop: 0.1 }));
      });
      // Victoria Tower (broad square tower at measured south anchor).
      b.translate(vLocal[0], 0, vLocal[1], () => {
        b.box(23, 68, 23, C.sandstoneLight);
        b.translate(0, 68, 0, () => {
          b.box(24.4, 2.2, 24.4, C.stoneLight);
          for (const [px, pz] of [
            [-10.5, -10.5],
            [10.5, -10.5],
            [-10.5, 10.5],
            [10.5, 10.5],
          ])
            b.translate(px, 2.2, pz, () => b.cylinder(1.8, 6, 8, C.sandstoneLight, { rTop: 0.3 }));
          b.translate(0, 2.2, 0, () => b.pyramid(20, 10, 20, C.slate));
          b.translate(0, 11.5, 0, () => b.box(0.3, 10, 0.3, C.slateDark)); // flagpole
        });
      });
    },
  },
  {
    id: 'westminster-abbey',
    cityId: 'london-westminster',
    position: [-220.67, 494.55],
    yaw: 3.05,
    camYaw: 3.4,
    frontYaw: 3.4,
    scaleNote:
      'Gothic abbey (~125 m nave core) with twin western towers (~69 m) at measured OSM tower positions (-292.6, 497.8) and (-290.7, 477.7).',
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
    build(b, spec) {
      const t1 = toLocal(-292.6, 497.8, spec.position[0], spec.position[1], spec.yaw);
      const t2 = toLocal(-290.7, 477.7, spec.position[0], spec.position[1], spec.yaw);
      // Nave axis perpendicular to tower line: compute local nave extent from between towers toward abbey east end.
      const midZ = (t1[1] + t2[1]) / 2;
      b.translate(10, 0, midZ, () => {
        b.box(118, 28, 26, C.sandstoneLight);
        b.translate(0, 28, 0, () => b.prismGable(119, 12, 28, C.slate, { axis: 'x' }));
        buttressRow(b, 116, 18, 30, 13, C.stoneLight);
        narrowGothicWindows(b, 116, 18, 10, 14, 13.3, 1.7);
        // Flying-buttress pinnacles above clerestory.
        for (let i = -9; i <= 9; i++)
          for (const s of [-1, 1])
            b.translate(i * 6, 30, s * 12.5, () => b.cylinder(0.7, 5, 6, C.stoneLight, { rTop: 0.05 }));
      });
      // Twin western towers at measured offsets.
      for (const [tx, tz] of [t1, t2]) {
        b.translate(tx, 0, tz, () => {
          b.box(12, 52, 12, C.sandstoneLight);
          b.translate(0, 52, 0, () => {
            b.box(13, 10, 13, C.sandstone);
            for (const side of ['front', 'back', 'left', 'right'])
              b.windowRow({ count: 2, spacing: 4, y: 2, winW: 2.4, winH: 7, side, extent: 6.55 });
            b.translate(0, 10, 0, () => {
              b.box(13.8, 1.4, 13.8, C.stoneLight);
              for (const [px, pz] of [
                [-5.6, -5.6],
                [5.6, -5.6],
                [-5.6, 5.6],
                [5.6, 5.6],
              ])
                b.translate(px, 1.4, pz, () => b.cylinder(1.1, 5.5, 6, C.sandstoneLight, { rTop: 0.05 }));
            });
          });
        });
      }
      // Crossing lantern turret.
      b.translate(18, 38, midZ, () => b.cylinder(3.5, 16, 8, C.stoneLight, { rTop: 0.3 }));
    },
  },
  {
    id: 'london-eye',
    cityId: 'london-westminster',
    position: [313.1, 56.5],
    yaw: 1.4435,
    camYaw: 1.62,
    frontYaw: 1.4435,
    scaleNote:
      'Cantilevered observation wheel 135 m structure height with 120 m wheel diameter (both verified Wikipedia figures).',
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
      // Hub at y = 70 m, rim radius 60 m (diameter 120 m) -> bottom clearance 10 m, top ~131 m, capsules to ~134 m.
      observationWheel(b, 70, 60, C.stoneLight, C.cream);
      b.translate(0, 128, 0, () => b.cylinder(0.8, 6, 8, C.glassLight));
    },
  },
  {
    id: 'nelsons-column',
    cityId: 'london-westminster',
    position: [-258.1, -434.4],
    yaw: 0.3,
    camYaw: 2.8,
    frontYaw: 2.8,
    scaleNote:
      'Monument to 51.59 m (verified 2006 survey in Wikipedia), 5.2 m Nelson statue on Corinthian Dartmoor granite column and square pedestal.',
    references: [
      {
        title: "Nelson's Column (169 ft 3 in = 51.59 m total height, 5.2 m statue, built 1840–1843)",
        url: 'https://en.wikipedia.org/wiki/Nelson%27s_Column',
      },
      { title: 'OSM Nelson’s Column way 150920358 footprint', url: 'https://www.openstreetmap.org/' },
    ],
    build(b) {
      // Square stepped pedestal (17 m across base tapering to 12 m) with 4 bronze relief panels.
      b.box(17, 2, 17, C.sandstoneDark);
      b.translate(0, 2, 0, () => b.box(14, 2, 14, C.sandstone));
      b.translate(0, 4, 0, () => {
        b.box(11.5, 8.5, 11.5, C.sandstoneLight);
        // Four bronze relief panels (cast from captured French guns — verified).
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
          b.rotateY(rot, () => b.translate(0, 1.8, 5.8, () => b.box(5.2, 5.0, 0.25, C.bronzeDark)));
        b.translate(0, 8.5, 0, () => {
          b.box(13, 1.0, 13, C.stoneLight);
          // Four lions at corners of pedestal terrace.
          for (const [lx, lz] of [
            [-5.2, -5.2],
            [5.2, -5.2],
            [-5.2, 5.2],
            [5.2, 5.2],
          ])
            b.translate(lx, 1.0, lz, () => {
              b.box(1.3, 1.3, 2.8, C.bronzeDark);
              b.translate(0, 0.7, 1.3, () => b.box(1.2, 1.1, 1.0, C.bronzeDark));
            });
        });
      });
      // Corinthian column shaft from y=13.5 to ~44 m, capital and 5.2 m statue.
      b.translate(0, 13.5, 0, () => {
        b.cylinder(2.8, 1.5, 16, C.sandstone);
        b.translate(0, 1.5, 0, () => {
          b.cylinder(2.35, 29.5, 20, C.sandstoneLight, { rTop: 2.05 });
          b.translate(0, 29.5, 0, () => {
            b.cylinder(3.0, 2.2, 12, C.sandstone);
            b.translate(0, 2.2, 0, () => b.figure(5.2, C.bronzeDark));
          });
        });
      });
    },
  },
  {
    id: 'national-gallery-london',
    cityId: 'london-westminster',
    position: [-312, -580],
    yaw: -1.57,
    camYaw: 0.9,
    frontYaw: 0.9,
    scaleNote:
      'Neoclassical Trafalgar Square gallery (~116×66 m main facade) with raised columned portico, pediment and central dome flanked by smaller domes.',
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
      b.box(120, 4, 68, C.sandstoneDark);
      b.translate(0, 4, 0, () => {
        b.box(114, 19, 60, C.sandstoneLight);
        for (const side of ['front', 'back', 'left', 'right'])
          b.windowRow({
            count: side === 'front' || side === 'back' ? 18 : 9,
            spacing: 5.8,
            y: 6,
            winW: 2.6,
            winH: 8,
            side,
            extent: side === 'front' || side === 'back' ? 30.1 : 57.1,
          });
        b.translate(0, 19, 0, () => {
          b.box(116, 1.4, 62, C.stoneLight);
          b.hipRoof(114, 6, 60, C.slateLight);
        });
      });
      // Central portico with steps and columns on +z (toward Trafalgar Square).
      b.translate(0, 0, 31, () => {
        for (let s = 0; s < 4; s++)
          b.translate(0, s * 1.2, s * 1.3, () => b.box(42 - s * 1.5, 1.2, 9 - s * 1.6, C.sandstoneDark));
        b.translate(0, 4.8, 0, () => {
          for (const x of [-16, -9.6, -3.2, 3.2, 9.6, 16])
            b.translate(x, 0, 4, () => b.column(1.15, 15.5, C.cream, { segments: 10 }));
          b.translate(0, 15.5, 0, () => b.pediment(39, 6.5, 11, C.sandstoneLight));
        });
      });
      // Central dome on drum and two smaller flanking domes.
      b.translate(0, 23.4, 4, () => {
        b.cylinder(11, 7, 16, C.sandstoneLight);
        b.translate(0, 7, 0, () => {
          b.dome(11.4, 9.5, 20, C.slate);
          b.translate(0, 9.5, 0, () => b.cross(1.6, C.gold));
        });
      });
      for (const sx of [-40, 40])
        b.translate(sx, 24.4, 10, () => {
          b.cylinder(5, 3, 12, C.sandstoneLight);
          b.translate(0, 3, 0, () => b.dome(5.2, 4.5, 14, C.slate));
        });
    },
  },
];

function main() {
  const srcDir = join(repoRoot, 'content', 'models', 'src');
  const sourcesDir = join(repoRoot, 'content', 'models', 'sources');
  mkdirSync(srcDir, { recursive: true });
  mkdirSync(sourcesDir, { recursive: true });

  // Clean and recreate per-city LMR output folders for the 6 M7 cities.
  for (const cityId of [...new Set(specs.map((s) => s.cityId))]) {
    rmSync(join(repoRoot, '.cache', 'lmr', cityId), { recursive: true, force: true });
  }

  const items = [];
  const results = {};
  for (const spec of specs) {
    const b = new ModelBuilder(spec.id);
    spec.build(b, spec);
    for (const value of b.positions) {
      if (!Number.isFinite(value)) throw new Error(`Non-finite geometry vertex in ${spec.id}`);
    }
    const glbPath = join(srcDir, `${spec.id}.glb`);
    const info = b.writeGlb(glbPath, {
      landmarkId: spec.id,
      specVersion: SPEC_VERSION,
      scaleNote: spec.scaleNote,
    });
    const lmrHeight = Number((info.bounds.max[1] - info.bounds.min[1]).toFixed(3));
    const outLmr = join(repoRoot, '.cache', 'lmr', spec.cityId, `${spec.id}.lmr`);
    items.push({
      input: glbPath,
      output: outLmr,
      expectedHeight: lmrHeight,
      toleranceRatio: 0.03,
      maxExtent: 450,
    });
    results[spec.id] = { spec, info, glbPath, outLmr, height: lmrHeight };

    writeFileSync(
      join(sourcesDir, `${spec.id}.json`),
      `${JSON.stringify(
        {
          landmarkId: spec.id,
          cityId: spec.cityId,
          modelType: 'explicit-authored-low-poly',
          specVersion: SPEC_VERSION,
          generator: 'tools/author-m7-models.mjs',
          author: 'Atlas Quest contributors',
          geometryLicense: 'CC0-1.0',
          units: 'metres',
          upAxis: 'Y',
          origin: 'ground-level footprint centre',
          localYawRadians: Number(spec.yaw.toFixed(5)),
          positionLocal: { x: spec.position[0], z: spec.position[1] },
          scaleNote: spec.scaleNote,
          triangleCount: info.triangles,
          boundsLocal: info.bounds,
          references: spec.references,
          rightsNote:
            'Geometry authored from scratch from architectural reference proportions; no scan or third-party mesh redistribution.',
        },
        null,
        2,
      )}\n`,
    );
  }

  const batchPath = join(repoRoot, '.cache', 'models-batch-m7.json');
  writeFileSync(batchPath, JSON.stringify({ items }, null, 2));
  execFileSync('cargo', ['run', '-p', 'mapforge', '--release', '--', 'landmark', '--batch', batchPath], {
    cwd: repoRoot,
    stdio: 'inherit',
  });

  const manifestPath = join(repoRoot, 'content', 'models', 'compiled-manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  for (const [id, r] of Object.entries(results)) {
    const lmrBytes = readFileSync(r.outLmr);
    const view = new DataView(lmrBytes.buffer, lmrBytes.byteOffset, lmrBytes.byteLength);
    const bounds = {
      min: [view.getFloat32(24, true), view.getFloat32(28, true), view.getFloat32(32, true)].map((v) =>
        Number(v.toFixed(3)),
      ),
      max: [view.getFloat32(36, true), view.getFloat32(40, true), view.getFloat32(44, true)].map((v) =>
        Number(v.toFixed(3)),
      ),
    };
    const sx = bounds.max[0] - bounds.min[0];
    const sz = bounds.max[2] - bounds.min[2];
    const zoom = autoZoom(sx, sz, r.height);
    const hash = execFileSync('shasum', ['-a', '256', join(srcDir, `${id}.glb`)], { encoding: 'utf8' })
      .trim()
      .split(' ')[0];
    const { spec } = r;
    manifest[id] = {
      position: { x: spec.position[0], y: 0, z: spec.position[1] },
      yaw: Number(spec.yaw.toFixed(5)),
      height: Number(r.height.toFixed(2)),
      footprint: [sx, sz],
      frontYaw: Number((spec.frontYaw ?? spec.camYaw).toFixed(4)),
      modelRef: {
        section: `landmarks/${id}.lmr`,
        bounds: { min: bounds.min, max: bounds.max },
        sourceRevision: `${SPEC_VERSION}-${hash.slice(0, 12)}`,
        sourceSha256: hash,
        validated: true,
        yaw: Number(spec.yaw.toFixed(5)),
      },
      quizCamera: {
        preferredYaw: Number((spec.frontYaw ?? spec.camYaw).toFixed(4)),
        yaw: Number(spec.camYaw.toFixed(4)),
        zoomIndex: zoom,
        minZoomIndex: Math.max(-3, zoom - 1),
        maxZoomIndex: Math.min(5, zoom + 2),
        targetHeight: Number((r.height * 0.46).toFixed(1)),
      },
      explorerCamera: {
        yaw: Number((spec.camYaw + 0.25).toFixed(4)),
        zoomIndex: Math.max(-2, zoom - 1),
        targetHeight: Number((r.height * 0.46).toFixed(1)),
      },
      sourceRecord: `content/models/sources/${id}.json`,
    };
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `Authored and compiled ${specs.length} M7 landmark models; compiled-manifest now has ${Object.keys(manifest).length} models.`,
  );
}

main();
