/** Curated architectural model specifications for warsaw-old-town. Authored in metres, Y-up. */
import { C, clock4, boxWindowGrid, steppedGable, rose } from './common.mjs';

/** Place a builder on a z-constant wall plane with outward normal dir (+1 or -1 along z). */
function onZ(b, zPlane, dir, x, y, fn) {
  b.translate(x, y, zPlane, () => b.rotateY(dir > 0 ? 0 : Math.PI, fn));
}

/** Place a builder on an x-constant wall plane with outward normal dir (+1 or -1 along x). */
function onX(b, xPlane, dir, z, y, fn) {
  b.translate(xPlane, y, z, () => b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, fn));
}

/** Quad wound so its geometric normal points along `target`. */
function quadDir(b, a, c, d, e, col, target) {
  const ux = c[0] - a[0],
    uy = c[1] - a[1],
    uz = c[2] - a[2];
  const vx = d[0] - a[0],
    vy = d[1] - a[1],
    vz = d[2] - a[2];
  const nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  if (nx * target[0] + ny * target[1] + nz * target[2] < 0) b.quad(e, d, c, a, col);
  else b.quad(a, c, d, e, col);
}

/** Lean-to roof slab between inner (zIn,yIn) and outer (zOut,yOut) edges, spanning x0..x1. */
function leanToRoof(b, x0, x1, zIn, zOut, yIn, yOut, thick, col) {
  const t0 = [x0, yOut, zOut],
    t1 = [x1, yOut, zOut],
    t2 = [x1, yIn, zIn],
    t3 = [x0, yIn, zIn];
  const b0 = [x0, yOut - thick, zOut],
    b1 = [x1, yOut - thick, zOut],
    b2 = [x1, yIn - thick, zIn],
    b3 = [x0, yIn - thick, zIn];
  const sideZ = Math.sign(zOut - zIn) || 1;
  quadDir(b, t0, t1, t2, t3, col, [0, 1, sideZ]);
  quadDir(b, b0, b1, b2, b3, col, [0, -1, 0]);
  quadDir(b, t0, t1, b1, b0, col, [0, 0, sideZ]);
  quadDir(b, t2, t3, b3, b2, col, [0, 0, -sideZ]);
  quadDir(b, t0, t3, b3, b0, col, [-1, 0, 0]);
  quadDir(b, t1, t2, b2, b1, col, [1, 0, 0]);
}

/** Framed classical window on local +z wall plane (origin at window bottom centre). */
function winLocal(b, w, h, frame = C.stoneLight, glass = C.glassDark, pediment = false) {
  b.translate(0, -0.25, 0.04, () => b.box(w + 0.56, h + 0.5, 0.24, frame));
  b.translate(0, 0, 0.15, () => b.box(w, h, 0.18, glass));
  b.translate(0, -0.5, 0.14, () => b.box(w + 0.95, 0.3, 0.46, frame));
  b.translate(0, 0.2, 0.26, () => b.box(0.16, h - 0.4, 0.1, frame));
  b.translate(0, h * 0.58, 0.26, () => b.box(w, 0.16, 0.1, frame));
  if (pediment)
    b.translate(0, h + 0.3, 0.08, () => b.pediment(w + 1.1, 1.1, 0.7, frame, { trimColor: frame }));
}

/** Pointed-arch Gothic window on local +z wall plane. */
function gothicWin(b, w, h, trim = C.sandstoneLight, glass = C.glassDark) {
  const springY = Math.max(1.2, h - w * 0.95);
  b.translate(0, 0, 0.06, () => b.box(w + 0.06, h, 0.14, glass));
  b.translate(0, 0, 0.18, () =>
    b.archWall(w + 1.35, h + 0.65, 0.32, w, springY, w * 0.85, trim, { shape: 'pointed' }),
  );
  b.translate(0, -0.42, 0.16, () => b.box(w + 1.2, 0.36, 0.5, trim));
  b.translate(0, 0.2, 0.26, () => b.box(0.18, springY - 0.3, 0.1, trim));
}

/** Stepped Gothic gable on local +z face with pale stone coping on every step. */
function copingSteppedGable(b, w, h, d, col, trim = C.sandstoneLight, steps = 5) {
  const sh = h / steps;
  for (let i = 0; i < steps; i++) {
    const sw = w * (1 - i / (steps + 0.35));
    b.translate(0, i * sh, 0, () => {
      b.box(sw, sh, d, col);
      b.translate(0, sh - 0.05, 0, () => b.box(sw + 0.35, 0.42, d + 0.3, trim));
    });
  }
  b.translate(0, h, 0, () => b.cylinder(0.42, 2.2, 6, trim, { rTop: 0.06 }));
}

/** Crenellated wall segment along local x of length len and thickness thick, base y=0. */
function crenelWall(b, len, h, thick, col, trim = C.sandstoneLight) {
  b.box(len, h, thick, col);
  b.translate(0, h - 0.45, 0, () => b.box(len + 0.1, 0.45, thick + 0.25, trim));
  const count = Math.max(2, Math.floor(len / 2.1));
  for (let i = 0; i <= count; i++) {
    const x = -len / 2 + 0.65 + ((len - 1.3) * i) / count;
    b.translate(x, h, 0, () => b.box(1.05, 1.35, thick * 0.92, col));
  }
}

/** Radial arrow-slit windows around a round tower centred at current origin. */
function towerSlits(b, radius, y, count, slitH = 2.6) {
  for (let i = 0; i < count; i++) {
    b.rotateY((i * Math.PI * 2) / count, () => {
      b.translate(0, y, radius + 0.03, () => {
        b.box(0.62, slitH, 0.24, C.glassDark);
        b.translate(0, -0.2, 0, () => b.box(0.9, 0.22, 0.36, C.sandstoneLight));
      });
    });
  }
}

/** Townhouse facing local +z (square side); origin at ground-level footprint centre. */
function townhouse(b, w, d, h, roofH, variant, bodyCol, roofCol) {
  const trim = C.cream;
  b.box(w, h, d, bodyCol);
  b.box(w + 0.08, 0.65, d + 0.08, C.stoneLight);
  b.translate(0, 3.4, 0, () => b.box(w + 0.18, 0.36, d + 0.18, trim));
  b.translate(0, h - 0.55, 0, () => b.box(w + 0.42, 0.55, d + 0.42, trim));

  const cols = w >= 7.3 ? 3 : 2;
  const spacing = w / (cols + 0.25);
  for (const wy of [4.3, 8.2, 12.0]) {
    if (wy + 2.5 > h - 0.6) continue;
    for (let i = 0; i < cols; i++) {
      const wx = (i - (cols - 1) / 2) * spacing;
      b.translate(wx, wy, d / 2, () =>
        winLocal(b, 1.3, 2.1, trim, C.glassDark, wy === 8.2 && variant % 2 === 0),
      );
    }
  }
  // Shopfront/doorway and flanking ground-floor windows on the square facade.
  b.translate(0, 0.15, d / 2, () => {
    b.box(1.65, 2.95, 0.22, C.brownDark);
    b.translate(0, -0.05, 0.04, () => b.box(2.0, 0.32, 0.34, trim));
  });
  for (const sx of [-1, 1]) {
    b.translate(sx * Math.min(w * 0.32, 2.4), 1.0, d / 2, () => winLocal(b, 1.35, 1.9, trim, C.glassDark));
  }

  // Steep roof whose ridge runs front-to-back (along local z), so gables face the square.
  b.translate(0, h, 0, () =>
    b.rotateY(Math.PI / 2, () => b.prismGable(d, roofH, w - 0.18, roofCol, { gableColor: bodyCol })),
  );
  const zGable = d / 2;
  const style = variant % 3;
  if (style === 0) {
    // Plain triangular gable with pale bargeboards and an attic oculus/window.
    b.beam([-w / 2 + 0.1, h, zGable + 0.06], [0, h + roofH, zGable + 0.06], 0.32, trim);
    b.beam([w / 2 - 0.1, h, zGable + 0.06], [0, h + roofH, zGable + 0.06], 0.32, trim);
    b.translate(0, h + 1.0, zGable - 0.05, () => winLocal(b, 1.1, 1.5, trim, C.glassDark));
  } else if (style === 1) {
    // Mannerist stepped gable in body colour with light coping steps.
    b.translate(0, h, zGable - 0.25, () => steppedGable(b, w * 0.9, roofH * 0.88, 1.3, bodyCol));
    b.translate(0, h + roofH * 0.84, zGable + 0.1, () => b.box(1.2, 1.4, 0.6, trim));
  } else {
    // Baroque parapet pediment with shoulder finials.
    b.translate(0, h, zGable - 0.35, () =>
      b.pediment(w * 0.86, roofH * 0.68, 1.5, trim, { trimColor: trim }),
    );
    for (const sx of [-1, 1]) {
      b.translate(sx * w * 0.37, h, zGable - 0.2, () => {
        b.box(0.9, 1.2, 0.9, trim);
        b.translate(0, 1.2, 0, () => b.cylinder(0.45, 1.6, 6, trim, { rTop: 0.05 }));
      });
    }
  }
  // Chimney on the ridge, embedded into the roof top.
  b.translate(0, h + roofH - 0.9, -d * 0.2, () => {
    b.box(1.05, 2.6, 1.05, C.brick);
    b.translate(0, 2.6, 0, () => b.box(1.3, 0.3, 1.3, C.sandstoneDark));
  });
}

// ---------------------------------------------------------------------------
// 1. Royal Castle, Warsaw
// ---------------------------------------------------------------------------

function buildRoyalCastle(b) {
  const body = '#b8614b'; // reconstructed warm brick/terracotta facade
  const rustic = '#a85241';
  const roof = '#5a352c'; // dark oxidised copper/tile mansard roofs
  const trim = C.cream;
  const stone = C.sandstoneLight;

  // Palace perimeter wings around an open inner courtyard (x in [16,64], z in [-18,10]).
  const wings = [
    { x: 7, z: -6, w: 18, d: 60, h: 26 }, // west wing (Clock Tower facade, local x = -2)
    { x: 73, z: -6, w: 18, d: 60, h: 26 }, // east wing (Vistula side)
    { x: 40, z: -27, w: 48, d: 18, h: 25.6 }, // north wing
    { x: 40, z: 17, w: 48, d: 14, h: 25.6 }, // south wing
  ];
  for (const wing of wings) {
    const { x, z, w, d, h } = wing;
    b.translate(x, 0, z, () => {
      b.box(w, h, d, body);
      b.box(w + 0.45, 5.2, d + 0.45, rustic); // rusticated ground storey
      b.translate(0, 5.2, 0, () => b.box(w + 0.75, 0.65, d + 0.75, stone));
      b.translate(0, 13.2, 0, () => b.box(w + 0.55, 0.45, d + 0.55, stone));
      b.translate(0, h - 1.1, 0, () => b.box(w + 1.3, 1.1, d + 1.3, trim));
      boxWindowGrid(b, w, h, d, {
        rows: 3,
        colsX: Math.max(3, Math.round(w / 4.4)),
        colsZ: Math.max(2, Math.round(d / 4.4)),
        yStart: 6.8,
        rowGap: 6.1,
        winW: 1.9,
        winH: 4.1,
        color: C.glassDark,
        margin: 2.6,
      });
      // Ground-storey arched window rhythm on all faces.
      boxWindowGrid(b, w, 5.2, d, {
        rows: 1,
        colsX: Math.max(3, Math.round(w / 4.4)),
        colsZ: Math.max(2, Math.round(d / 4.4)),
        yStart: 1.5,
        rowGap: 4,
        winW: 1.6,
        winH: 2.7,
        color: C.glassDark,
        margin: 2.6,
      });
      b.translate(0, h, 0, () => b.mansardRoof(w + 1.2, 8.2, d + 1.2, roof));
      // Dormers along the two outer long slopes.
      for (const side of [-1, 1]) {
        if (side === 1 && w > 30) continue; // inner courtyard wings keep cleaner rooflines
        const count = Math.max(3, Math.floor(d / 5));
        for (let i = 0; i < count; i++) {
          const dz = -d / 2 + ((i + 0.5) * d) / count;
          onX(b, side * (w / 2 + 0.2), side, dz, h + 2.0, () => {
            b.box(2.0, 2.1, 2.2, trim);
            b.translate(0, 2.1, 0, () => b.prismGable(2.2, 1.1, 2.3, roof, { axis: 'z' }));
          });
        }
      }
    });
  }

  // Baroque pediments on east, north and south outer elevations.
  onX(b, 82.3, 1, -6, 26, () => b.pediment(22, 5.2, 2.8, body, { trimColor: trim }));
  onZ(b, -36.3, -1, 40, 25.6, () => b.pediment(22, 4.8, 2.6, body, { trimColor: trim }));
  onZ(b, 24.3, 1, 40, 25.6, () => b.pediment(22, 4.8, 2.6, body, { trimColor: trim }));

  // Clock Tower (Wieża Zegarowa) on the west front facing Castle Square.
  // Placed at local (-1.5, 4) so it matches its OSM position just west of the Q-point origin.
  b.translate(-10.5, 0, 4, () => {
    b.box(12, 26, 12, body);
    b.box(12.6, 5.2, 12.6, rustic);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.translate(sx * 5.75, 5.2, sz * 5.75, () => b.box(0.85, 20.6, 0.85, stone));
      }
    }
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        b.translate(0, 14.5, 6.0, () => winLocal(b, 2.4, 5.4, trim, C.glassDark, true));
        b.translate(0, 7.2, 6.0, () => winLocal(b, 2.1, 4.0, trim, C.glassDark));
      });
    }
    b.translate(0, 26, 0, () => b.box(13.2, 0.9, 13.2, trim));

    // Clock stage with four dials.
    b.translate(0, 26.9, 0, () => {
      b.box(11, 9, 11, body);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) b.translate(sx * 5.1, 0, sz * 5.1, () => b.box(1.15, 9, 1.15, trim));
      clock4(b, 4.5, 5.54, 2.5, C.gold, C.cream);
    });
    b.translate(0, 35.9, 0, () => b.box(13.2, 0.9, 13.2, trim));
    b.translate(0, 36.8, 0, () => b.parapet(12.4, 12.4, 1.3, 0.55, trim));

    // Octagonal lantern drum, Baroque onion cupola and gilt finial (~50 m tip).
    b.translate(0, 36.8, 0, () => {
      b.cylinder(4.85, 4.3, 8, body);
      b.translate(0, 3.8, 0, () => b.cylinder(5.1, 0.55, 8, trim));
      towerSlits(b, 4.8, 0.8, 8, 2.4);
    });
    b.translate(0, 41.1, 0, () => {
      b.dome(4.95, 5.5, 16, roof, { style: 'onion' });
      b.translate(0, 5.3, 0, () => {
        b.cylinder(1.05, 1.9, 8, trim);
        b.translate(0, 1.9, 0, () => b.cylinder(1.15, 1.5, 8, roof, { rTop: 0.08 }));
        b.translate(0, 3.4, 0, () => b.cylinder(0.24, 1.5, 6, C.gold, { rTop: 0.06 }));
      });
    });
  });
}

// ---------------------------------------------------------------------------
// 2. Old Town Market Place (Rynek Starego Miasta)
// ---------------------------------------------------------------------------

function buildMarketPlace(b) {
  // Cobbled open square surface sits at ground 0 (thin dark border plinths omitted to keep plaza flat).
  const facades = [
    '#d98c66',
    '#e7c87c',
    '#c95f49',
    '#efe0bd',
    '#d9a05b',
    '#b8cbb8',
    '#e5b99a',
    '#c97b5a',
    '#f0d79b',
    '#a7bfc4',
    '#dfb088',
    '#e3a67e',
  ];
  const roofs = [C.tileRed, C.terracotta, C.brick, '#8f4636'];

  // Rows positioned in spec-local coordinates (yaw -0.8198) around the real open square:
  // open interior approx x in [-36, 58], z in [-38, 32]; narrow 3-4 m lanes separate the four blocks.
  const rows = [
    // North frontage: inner facade at z = -38, houses face +z toward square.
    { axis: 'x', fixed: -44, start: -33, end: 54, rot: 0, seed: 0 },
    // South frontage: inner facade at z = +32, houses face -z toward square.
    { axis: 'x', fixed: 38, start: -33, end: 56, rot: Math.PI, seed: 4 },
    // West frontage: inner facade at x = -36, houses face +x toward square.
    { axis: 'z', fixed: -42, start: -34, end: 28, rot: Math.PI / 2, seed: 8 },
    // East frontage: inner facade at x = +58, houses face -x toward square.
    { axis: 'z', fixed: 64, start: -34, end: 28, rot: -Math.PI / 2, seed: 2 },
  ];

  let idx = 0;
  for (const row of rows) {
    const length = row.end - row.start;
    const count = row.axis === 'x' ? Math.round(length / 7.6) : Math.round(length / 7.0);
    const pitch = length / count;
    for (let i = 0; i < count; i++) {
      const along = row.start + (i + 0.5) * pitch;
      const w = pitch - 0.32;
      const d = 11.6 + ((i * 7 + row.seed) % 3) * 0.45;
      const h = 13.4 + ((i * 5 + row.seed * 3) % 5) * 0.85;
      const roofH = 5.6 + ((i * 3 + row.seed) % 4) * 0.8;
      const bodyCol = facades[(idx + row.seed) % facades.length];
      const roofCol = roofs[(i + row.seed) % roofs.length];
      const cx = row.axis === 'x' ? along : row.fixed;
      const cz = row.axis === 'x' ? row.fixed : along;
      b.translate(cx, 0, cz, () =>
        b.rotateY(row.rot, () => townhouse(b, w, d, h, roofH, idx + row.seed, bodyCol, roofCol)),
      );
      idx++;
    }
  }

  // Warsaw Mermaid (Syrenka) fountain on the square centre: OSM local position ~(+10.9, -2.8).
  b.translate(10.9, 0, -2.8, () => {
    b.cylinder(4.6, 0.85, 16, C.stoneLight, { capTop: true });
    b.translate(0, 0.86, 0, () => b.cylinder(3.85, 0.08, 16, C.copperBlue, { capTop: true }));
    b.cylinder(3.95, 0.95, 16, C.sandstoneLight, { rTop: 4.2 });
    b.translate(0, 0.95, 0, () => {
      b.cylinder(1.45, 0.4, 8, C.stoneLight);
      b.box(1.75, 2.3, 1.75, C.stoneLight);
      b.translate(0, 2.3, 0, () => b.box(2.1, 0.32, 2.1, C.sandstoneLight));
      // Bronze Mermaid with raised sword and round shield (~7.2 m overall).
      b.translate(0, 2.62, 0, () => {
        b.cylinder(0.62, 1.25, 8, C.bronzeDark, { rTop: 0.38 }); // curled tail base
        b.translate(0, 1.1, 0, () => {
          b.figure(3.2, C.patinaDark);
          b.beam([0.45, 2.25, 0], [0.85, 3.55, 0.1], 0.16, C.bronzeDark); // sword arm
          b.beam([0.85, 3.45, 0.1], [0.95, 4.35, 0.1], 0.1, C.stoneLight); // blade
          b.translate(-0.62, 1.55, 0.22, () =>
            b.rotateX(Math.PI / 2, () => b.cylinder(0.55, 0.14, 10, C.bronzeDark)),
          );
        });
      });
    });
  });
}

// ---------------------------------------------------------------------------
// 3. Warsaw Barbican
// ---------------------------------------------------------------------------

function buildBarbican(b) {
  const brick = '#934634';
  const brickDark = C.brickDark;
  const trim = C.sandstoneLight;
  const cx = 4;
  const cz = 0;
  const radius = 15.6;
  const segs = 14;

  // Semicircular bastion outer wall arc from +z end (angle π/2) through -x (π) to -z end (3π/2).
  for (let i = 0; i < segs; i++) {
    const a0 = Math.PI / 2 + (Math.PI * i) / segs;
    const a1 = Math.PI / 2 + (Math.PI * (i + 1)) / segs;
    const am = (a0 + a1) / 2;
    const chord = 2 * radius * Math.sin(Math.PI / (2 * segs)) + 0.18;
    const mx = cx + radius * Math.cos(am);
    const mz = cz + radius * Math.sin(am);
    const rot = Math.atan2(-Math.cos(am), -Math.sin(am));
    b.translate(mx, 0, mz, () =>
      b.rotateY(rot, () => {
        crenelWall(b, chord, 11.2, 3.3, brick, trim);
        // Machicolation brackets and outer arrow loops on the bastion face.
        for (const ox of [-chord * 0.3, chord * 0.3]) {
          b.translate(ox, 8.6, 1.72, () => b.box(0.55, 1.9, 0.22, C.glassDark));
          b.translate(ox, 10.3, 1.75, () => b.box(0.8, 0.7, 0.45, trim));
        }
      }),
    );
  }

  // Five bastion towers: crenellated chord-end towers and three conical-roofed outer towers.
  const towerAngles = [Math.PI / 2, (5 * Math.PI) / 6, Math.PI, (7 * Math.PI) / 6, (3 * Math.PI) / 2];
  towerAngles.forEach((a, idx) => {
    const tx = cx + radius * Math.cos(a);
    const tz = cz + radius * Math.sin(a);
    b.translate(tx, 0, tz, () => {
      b.cylinder(4.75, 15.2, 16, brick);
      b.translate(0, 4.8, 0, () => b.cylinder(4.92, 0.45, 16, trim));
      b.translate(0, 14.1, 0, () => b.cylinder(5.05, 0.75, 16, trim));
      towerSlits(b, 4.76, 2.4, 6, 2.4);
      towerSlits(b, 4.76, 8.2, 6, 2.6);
      if (idx === 0 || idx === 4) {
        // Open crenellated tops on chord-end towers.
        for (let k = 0; k < 12; k++) {
          b.rotateY((k * Math.PI) / 6, () => {
            b.translate(0, 15.2, 4.25, () => b.box(1.25, 1.45, 1.1, brick));
          });
        }
        b.translate(0, 15.1, 0, () => b.cylinder(3.6, 0.25, 16, brickDark));
      } else {
        b.translate(0, 14.85, 0, () => b.cylinder(5.5, 8.0, 12, C.slateDark, { rTop: 0.14 }));
        b.translate(0, 22.7, 0, () => b.cylinder(0.3, 1.6, 6, C.gold, { rTop: 0.05 }));
      }
    });
  });

  // Inner courtyard paving disc (low, inside walls) and chord enclosure walls linking to gatehouse.
  b.translate(cx, 0, cz, () => b.cylinder(14.2, 0.2, 24, C.sandstoneDark, { capTop: true }));
  const wallLink = (x0, z0, x1, z1, h, thick) => {
    const dx = x1 - x0,
      dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    const rot = Math.atan2(-dz, dx);
    b.translate(mx, 0, mz, () => b.rotateY(rot, () => crenelWall(b, len, h, thick, brick, trim)));
  };
  wallLink(cx, radius, 14.5, 9.5, 10.2, 2.8);
  wallLink(cx, -radius, 14.5, -9.5, 10.2, 2.8);

  // Central arched gatehouse on the inner (local +x) chord, opening along x.
  onX(b, 15, 1, 0, 0, () => {
    b.archWall(18, 12.4, 7.0, 5.4, 5.4, 3.6, brick, { shape: 'round', trimColor: trim, segments: 12 });
  });
  b.translate(15, 0, 0, () => {
    // Gatehouse parapet band above the arch spandrels and crenellated top.
    b.translate(0, 9.4, 0, () => b.box(6.4, 3.0, 17.2, brick));
    b.translate(0, 12.4, 0, () => {
      b.parapet(7.2, 18.2, 1.0, 0.6, trim);
      for (let z = -7.5; z <= 7.6; z += 2.5) {
        for (const sx of [-3.1, 3.1]) b.translate(sx, 1.0, z, () => b.box(0.9, 1.3, 1.2, brick));
      }
    });
    // Narrow slit windows on both outer gate faces and iron portcullis bars.
    for (const side of [-1, 1]) {
      onX(b, side * 3.5, side, 0, 10.4, () => b.box(3.8, 0.9, 0.2, C.glassDark));
    }
    for (let z = -2.1; z <= 2.2; z += 0.7) {
      b.translate(-2.6, 0.2, z, () => b.box(0.12, 5.1, 0.12, C.dark));
    }
  });

  // Curtain wall stubs continuing the old city walls outward from the gatehouse.
  wallLink(15, 9.5, 23, 16.5, 8.6, 2.4);
  wallLink(15, -9.5, 22, -17.5, 8.6, 2.4);
  // Small square flanker bastion on the south curtain stub.
  b.translate(23, 0, 16.5, () => {
    b.box(5.6, 11.5, 5.6, brick);
    b.translate(0, 11.5, 0, () => b.parapet(5.9, 5.9, 1.2, 0.6, brick, { merlons: true }));
  });
}

// ---------------------------------------------------------------------------
// 4. St John's Archcathedral, Warsaw
// ---------------------------------------------------------------------------

function buildStJohns(b) {
  const brick = '#8e3f30'; // warm Polish Gothic brick
  const brickLight = '#a44f3b';
  const trim = C.sandstoneLight;
  const roof = '#7c3d2f';

  // Nave and aisles (long axis along local x; west front at local -x, polygonal apse at local +x).
  b.translate(-2, 0, 0, () => {
    b.box(58, 27, 21, brick);
    b.translate(0, 0, 0, () => b.box(58.4, 2.2, 21.4, C.brickDark));
    b.translate(0, 26.1, 0, () => b.box(59, 0.9, 22.2, trim));
  });
  for (const side of [-1, 1]) {
    b.translate(-2, 0, side * 12.6, () => {
      b.box(56, 14.5, 7.4, brick);
      b.box(56.3, 1.8, 7.7, C.brickDark);
      b.translate(0, 14.0, 0, () => b.box(56.8, 0.6, 7.8, trim));
    });
    // Aisle lean-to roof up to nave clerestory wall.
    leanToRoof(b, -30, 26, side * 10.3, side * 16.8, 20.6, 14.4, 0.45, roof);

    // Stepped buttresses with pinnacles, flying buttress struts, aisle and clerestory windows.
    for (let i = 0; i <= 9; i++) {
      const bx = -28 + i * 6.2;
      b.translate(bx, 0, side * 16.6, () => {
        b.box(1.35, 14.5, 2.3, brickLight);
        b.translate(0, 14.5, -side * 0.3, () => b.box(1.15, 5.5, 1.7, brickLight));
        b.translate(0, 20.0, -side * 0.3, () => b.cylinder(0.72, 3.2, 6, trim, { rTop: 0.06 }));
        // Pale stone setback caps.
        b.translate(0, 14.2, 0, () => b.box(1.5, 0.4, 2.45, trim));
      });
      // Flying buttress half-arch strut from outer pier to clerestory.
      b.beam([bx, 18.6, side * 16.6], [bx, 24.8, side * 10.6], 0.62, trim);
      if (i < 9) {
        const wx = bx + 3.1;
        onZ(b, side * 16.3, side, wx, 3.4, () => gothicWin(b, 2.9, 8.8, trim));
        onZ(b, side * 10.5, side, wx, 21.2, () => gothicWin(b, 2.5, 4.3, trim));
      }
    }

    // Side portal on south aisle (Świętojańska Street side).
    if (side === 1) {
      onZ(b, 16.35, 1, -16, 0, () => {
        b.translate(0, 0, 0.35, () =>
          b.archWall(8.2, 10.2, 1.2, 3.6, 4.2, 3.3, trim, { shape: 'pointed', trimColor: C.stoneLight }),
        );
        b.translate(0, 0.1, 0.3, () => b.box(3.4, 6.5, 0.3, C.brownDark));
      });
    }
  }

  // Tall steep Gothic nave roof (eaves 27 m, ridge 44 m) with lucarnes and ridge cresting.
  b.translate(-2, 27, 0, () => b.prismGable(59, 17, 22.2, roof, { axis: 'x', gableColor: brick }));
  for (const side of [-1, 1]) {
    b.beam([-31.5, 27.1, side * 11.15], [-2, 44.1, 0], 0.4, trim);
    b.beam([27.5, 27.1, side * 11.15], [-2, 44.1, 0], 0.4, trim);
    for (let i = 0; i < 6; i++) {
      const dx = -24 + i * 8.8;
      b.translate(dx, 32.2, side * 7.6, () => {
        b.box(2.3, 2.7, 2.8, brickLight);
        b.translate(0, 2.7, 0, () => b.prismGable(3.1, 1.7, 2.5, roof, { axis: 'z' }));
        onZ(b, side * 1.42, side, 0, 0.5, () => b.box(1.2, 1.8, 0.16, C.glassDark));
      });
    }
  }

  // Polygonal apse at east (+x) end with faceted conical roof and lancet windows.
  b.translate(26.5, 0, 0, () => {
    b.lathe(
      [
        [10.4, 0],
        [10.4, 21],
        [9.8, 21],
        [9.8, 0],
      ],
      10,
      brick,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    b.lathe(
      [
        [10.9, 0],
        [10.9, 2.0],
      ],
      10,
      C.brickDark,
      { arc: Math.PI, startAngle: -Math.PI / 2 },
    );
    b.cylinder(11.0, 12.5, 10, roof, { rTop: 0.2 });
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + ((k + 0.5) * Math.PI) / 5;
      const px = Math.cos(a) * 10.4,
        pz = Math.sin(a) * 10.4;
      b.translate(px, 5.2, pz, () =>
        b.rotateY(Math.atan2(Math.cos(a), Math.sin(a)), () => gothicWin(b, 2.4, 11.5, trim)),
      );
    }
  });
  // Gabled choir end closure between nave and apse roof.
  b.translate(27, 27, 0, () =>
    b.rotateY(Math.PI / 2, () => b.prismGable(10.4, 15, 21.8, roof, { gableColor: brick })),
  );

  // West front: monumental stepped gable facade, recessed pointed portal, rose window, flanking turrets.
  b.translate(-33.5, 0, 0, () => {
    b.box(5.5, 25, 33.2, brick);
    b.box(5.9, 2.0, 33.6, C.brickDark);
  });
  onX(b, -36.2, -1, 0, 0, () => {
    b.translate(0, 0, 0.4, () =>
      b.archWall(13.5, 14.5, 1.6, 5.2, 5.6, 5.4, trim, {
        shape: 'pointed',
        trimColor: C.stoneLight,
        segments: 14,
      }),
    );
    b.translate(0, 0.1, 0.25, () => b.box(5.0, 8.5, 0.4, C.brownDark));
    b.translate(0, 18.2, 0.15, () => rose(b, 0, 0, 3.2, trim, C.glassDark));
  });
  // Main stepped gable above west front, oriented outward toward local -x.
  b.translate(-35.6, 25, 0, () =>
    b.rotateY(-Math.PI / 2, () => copingSteppedGable(b, 31.5, 15.5, 2.4, brick, trim, 6)),
  );

  // Flanking west octagonal buttress turrets with faceted spirelets.
  for (const sz of [-1, 1]) {
    b.translate(-33.2, 0, sz * 15.8, () => {
      b.box(5.0, 29, 5.0, brick);
      b.translate(0, 29, 0, () => {
        b.box(5.6, 0.9, 5.6, trim);
        b.cylinder(2.7, 4.2, 8, brickLight);
        b.translate(0, 4.2, 0, () => b.cylinder(2.95, 9.5, 8, roof, { rTop: 0.08 }));
        b.translate(0, 13.7, 0, () => b.cross(2.0, C.gold));
      });
    });
  }

  // Faceted crossing flèche/spire rising above the tall ridge (reaches ~58.5 m).
  b.translate(-1.5, 0, 0, () => {
    b.translate(0, 37.5, 0, () => {
      b.cylinder(3.5, 6.8, 8, brickLight);
      towerSlits(b, 3.45, 1.6, 8, 3.2);
      b.translate(0, 6.8, 0, () => b.cylinder(3.85, 0.6, 8, trim));
      b.translate(0, 7.4, 0, () => {
        b.cylinder(3.6, 13.5, 8, C.slateDark, { rTop: 0.1 });
        b.translate(0, 13.5, 0, () => b.cross(2.3, C.gold));
      });
    });
  });
}

// ---------------------------------------------------------------------------
// 5. Sigismund's Column
// ---------------------------------------------------------------------------

function buildSigismundsColumn(b) {
  const stone = C.stoneLight;
  const trim = C.sandstoneLight;
  const bronze = C.bronzeDark;

  // Three-step square plinth (kept compact within the 8.7 m OSM monument footprint).
  b.box(6.3, 0.55, 6.3, stone);
  b.translate(0, 0.55, 0, () => b.box(5.2, 0.55, 5.2, stone));
  b.translate(0, 1.1, 0, () => b.box(4.3, 0.6, 4.3, trim));

  // Tall stone socle/pedestal with mouldings and four dark bronze relief plaques (~y = 1.7..8.0 m).
  b.translate(0, 1.7, 0, () => {
    b.box(3.8, 0.45, 3.8, trim);
    b.translate(0, 0.45, 0, () => b.box(2.95, 4.95, 2.95, stone));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b.translate(sx * 1.38, 0.45, sz * 1.38, () => b.box(0.32, 4.95, 0.32, trim));
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        b.translate(0, 1.55, 1.5, () => {
          b.box(1.65, 2.65, 0.14, bronze);
          b.translate(0, -0.16, 0.03, () => b.box(1.9, 0.2, 0.2, trim));
          b.translate(0, 2.65, 0.03, () => b.box(1.9, 0.2, 0.2, trim));
        });
      });
    }
    b.translate(0, 5.4, 0, () => b.box(3.85, 0.5, 3.85, trim));

    // Four corner bronze eagles at the foot of the column.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.translate(sx * 1.35, 5.9, sz * 1.35, () =>
          b.rotateY(Math.atan2(sx, sz), () => {
            b.box(0.38, 0.65, 0.55, C.patinaDark);
            b.beam([-0.15, 0.45, 0], [-0.65, 0.85, -0.15], 0.18, C.patinaDark);
            b.beam([0.15, 0.45, 0], [0.65, 0.85, -0.15], 0.18, C.patinaDark);
          }),
        );
      }
  });

  // Torus base and reddish granite Corinthian shaft (8.2 m long, ~y = 8.05..16.6 m).
  b.translate(0, 7.65, 0, () => {
    b.cylinder(1.5, 0.35, 20, trim);
    b.cylinder(1.26, 0.35, 20, C.sandstone);
    b.translate(0, 0.7, 0, () => b.cylinder(1.06, 8.15, 20, '#96584b', { rTop: 0.9 }));
  });

  // Corinthian capital: bell, acanthus corner blocks and moulded abacus (~y = 16.5..18.4 m).
  b.translate(0, 16.5, 0, () => {
    b.cylinder(1.08, 1.25, 16, trim, { rTop: 1.48 });
    for (let k = 0; k < 4; k++) {
      b.rotateY((k * Math.PI) / 2 + Math.PI / 4, () => {
        b.translate(1.2, 0.7, 0, () => b.box(0.5, 0.6, 0.5, C.sandstone));
      });
    }
    b.translate(0, 1.25, 0, () => b.box(3.15, 0.42, 3.15, trim));
  });

  // King Sigismund III Vasa bronze statue (~2.75 m) with crown, cross and sabre (top ~22.6 m).
  b.translate(0, 18.17, 0, () => {
    b.box(2.1, 0.26, 2.1, C.sandstoneDark);
    b.translate(0, 0.26, 0, () => {
      b.cylinder(0.58, 1.35, 8, bronze, { rTop: 0.4 }); // coronation robe skirt
      b.translate(0, 1.2, 0, () => b.box(0.86, 0.92, 0.58, C.patinaDark)); // armour torso
      b.translate(0, 2.12, 0, () => {
        b.cylinder(0.23, 0.4, 8, C.patinaDark);
        b.translate(0, 0.38, 0, () => b.cylinder(0.27, 0.2, 8, C.gold)); // crown
      });
      // Raised Latin cross in left hand (viewer -x).
      b.beam([-0.42, 1.95, 0], [-0.85, 2.55, 0.1], 0.2, bronze);
      b.beam([-0.85, 1.6, 0.12], [-0.85, 4.35, 0.12], 0.11, bronze);
      b.translate(-0.85, 3.72, 0.12, () => b.box(0.78, 0.11, 0.11, bronze));
      // Sabre in right hand pointing downward/outward, plus helmet at feet.
      b.beam([0.42, 1.95, 0], [0.82, 1.55, 0.12], 0.2, bronze);
      b.beam([0.82, 1.62, 0.12], [1.15, 0.35, 0.2], 0.1, bronze);
      b.translate(0.48, 0, 0.35, () => b.cylinder(0.3, 0.26, 8, C.bronzeDark, { rTop: 0.18 }));
    });
  });
}

// ---------------------------------------------------------------------------
// 6. Palace of Culture and Science (Pałac Kultury i Nauki)
// ---------------------------------------------------------------------------

function pkinTier(b, w, y0, h, bays, rows, bodyCol, trimCol) {
  b.translate(0, y0, 0, () => {
    b.box(w, h, w, bodyCol);
    b.translate(0, 0, 0, () => b.box(w + 0.9, 1.0, w + 0.9, C.sandstone));
    b.translate(0, h - 1.2, 0, () => b.box(w + 1.9, 1.2, w + 1.9, trimCol));

    const step = w / bays;
    const rowH = (h - 4.2) / rows;
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      b.rotateY(rot, () => {
        for (let i = 0; i <= bays; i++) {
          const px = -w / 2 + i * step;
          b.translate(px, 0.9, w / 2 + 0.22, () => b.box(0.82, h - 2.3, 0.58, trimCol));
        }
        for (let i = 0; i < bays; i++) {
          const wx = -w / 2 + (i + 0.5) * step;
          for (let r = 0; r < rows; r++) {
            const wy = 2.2 + r * rowH;
            b.translate(wx, wy, w / 2 + 0.02, () => b.box(step * 0.5, rowH * 0.64, 0.14, C.glassDark));
          }
        }
      });
    }
  });
}

function pkinSetback(b, w, y, trimCol, cornerSpireH = 5.5) {
  b.translate(0, y, 0, () => {
    b.parapet(w, w, 1.5, 0.65, trimCol);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.translate(sx * (w / 2 - 1.2), 0, sz * (w / 2 - 1.2), () => {
          b.box(2.2, 2.4, 2.2, trimCol);
          b.translate(0, 2.4, 0, () => b.cylinder(1.05, cornerSpireH, 4, trimCol, { rTop: 0.06 }));
        });
      }
    }
  });
}

function buildPalaceOfCulture(b) {
  const body = C.sandstoneLight;
  const bodyWarm = '#d6c6a6';
  const trim = C.cream;
  const stone = C.sandstone;

  // Q-point placement is ~17.5 m south-east of the tower centre and unrotated; align to OSM tower centre
  // and the measured 19.8-degree facade orientation inside the model frame.
  b.translate(-14.1, 0, -10.5, () =>
    b.rotateY(0.346, () => {
      // Monumental stepped plinth and wide podium terraces.
      b.box(102, 3.2, 102, stone);
      b.translate(0, 3.2, 0, () => b.box(96, 3.0, 96, bodyWarm));
      pkinTier(b, 86, 6.2, 20, 18, 4, body, trim);

      // Four corner pavilions with pyramidal caps and sculptural finials (classic PKiN silhouette).
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * 35, 6.2, sz * 35, () => {
            b.box(23, 28, 23, body);
            b.box(23.6, 3.5, 23.6, stone);
            b.translate(0, 27, 0, () => b.box(24.6, 1.1, 24.6, trim));
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(rot, () => {
                for (const ox of [-6, 0, 6]) {
                  b.translate(ox, 7.5, 11.52, () => b.box(2.8, 14, 0.16, C.glassDark));
                  b.translate(ox, 5.5, 11.7, () => b.box(1.0, 21.5, 0.5, trim));
                }
              });
            }
            b.translate(0, 28.1, 0, () => {
              b.pyramid(24.4, 6.2, 24.4, C.slateLight);
              b.translate(0, 5.9, 0, () => b.cylinder(0.55, 3.0, 6, C.gold, { rTop: 0.1 }));
            });
          });
        }
      }

      // Colonnaded entrance porticos: grand main portico on local -z (facing Plac Defilad) and 3 smaller sides.
      for (const [rot, grand] of [
        [Math.PI, true], // local -z face
        [0, false],
        [Math.PI / 2, false],
        [-Math.PI / 2, false],
      ]) {
        b.rotateY(rot, () => {
          b.translate(0, 0, 43, () => {
            const pw = grand ? 32 : 22;
            const colH = grand ? 19 : 15;
            const halfSpan = pw / 2 - 2.2;
            const cols = grand ? 8 : 6;
            b.box(pw + 4, 2.2, 12, stone);
            b.translate(0, 2.2, 0.5, () => b.box(pw - 2, colH - 1, 9, bodyWarm));
            for (let i = 0; i < cols; i++) {
              const cx = -halfSpan + (i * halfSpan * 2) / (cols - 1);
              b.translate(cx, 2.2, 5.4, () =>
                b.column(0.95, colH - 1.2, trim, { segments: 10, baseColor: trim }),
              );
            }
            b.translate(0, colH + 0.8, 0.6, () => {
              b.box(pw + 3, 2.8, 11.4, trim);
              b.translate(0, 2.8, 0.5, () =>
                b.pediment(pw + 2.6, grand ? 5.2 : 4.0, 10.2, body, { trimColor: trim }),
              );
            });
            // Relief sculpture groups flanking the entrance.
            for (const sx of [-1, 1]) {
              b.translate(sx * (pw / 2 + 1.2), 2.2, 6.2, () => b.figure(grand ? 5.2 : 4.2, stone));
            }
          });
        });
      }

      // Multiple high-rise setbacks with detailed vertical facade ribs and corniced stages.
      pkinTier(b, 48, 26.2, 41, 12, 9, body, trim); // to 67.2 m
      pkinSetback(b, 49.8, 67.2, trim, 6.5);

      pkinTier(b, 40, 67.2, 43, 10, 10, bodyWarm, trim); // to 110.2 m
      pkinSetback(b, 41.8, 110.2, trim, 6.0);

      pkinTier(b, 32, 110.2, 36, 8, 8, body, trim); // to 146.2 m
      pkinSetback(b, 33.8, 146.2, trim, 6.5);

      // Clock stage (y = 146.2..168.2 m) with four 8.6 m dials and ornamental corner colonnettes.
      b.translate(0, 146.2, 0, () => {
        b.box(24, 22, 24, bodyWarm);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 11.6, 0, sz * 11.6, () => {
              b.box(2.0, 22, 2.0, trim);
              b.translate(0, 22, 0, () => b.cylinder(1.1, 6.2, 6, trim, { rTop: 0.1 }));
            });
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          b.rotateY(rot, () => {
            for (const wx of [-7.2, -3.6, 3.6, 7.2]) {
              b.translate(wx, 1.5, 12.04, () => b.box(1.5, 5.2, 0.2, C.glassDark));
            }
            // Decorative star medallion below each clock.
            b.translate(0, 6.8, 12.06, () => b.cylinder(0.85, 0.25, 8, C.gold));
            b.rotateX(Math.PI / 2, () => b.cylinder(0.85, 0.25, 8, C.gold));
          });
        }
        b.translate(0, 12.5, 0, () => clock4(b, 0, 12.1, 4.25, C.gold, C.cream));
        b.translate(0, 22, 0, () => b.box(26.4, 1.3, 26.4, trim));
        b.translate(0, 23.3, 0, () => b.parapet(25.2, 25.2, 1.8, 0.7, trim));
      });

      // Upper lantern tiers, observation gallery and needle spire reaching 237 m.
      pkinTier(b, 15.5, 168.2, 16, 5, 4, body, trim); // to 184.2 m
      pkinSetback(b, 17.2, 184.2, trim, 4.2);
      pkinTier(b, 10.5, 184.2, 9.8, 4, 2, bodyWarm, trim); // to 194.0 m

      b.translate(0, 194.0, 0, () => {
        b.cylinder(5.1, 1.4, 8, trim);
        b.translate(0, 1.4, 0, () => {
          b.cylinder(4.3, 4.6, 8, body, { rTop: 3.7 });
          b.translate(0, 4.6, 0, () => {
            b.cylinder(4.4, 33.2, 8, C.slateDark, { rTop: 0.32 });
            b.translate(0, 33.2, 0, () => b.cylinder(0.34, 4.0, 8, C.stoneLight, { rTop: 0.06 }));
          });
        });
      });
    }),
  );
}

export default [
  {
    id: 'royal-castle-warsaw',
    cityId: 'warsaw-old-town',
    position: [264.8, -738.84],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      "Compact ~90 m Royal Castle complex set east/north-east of its Q-point (Clock Tower stays on Castle Square near origin) to leave Castle Square clear around Sigismund's Column; brick-red palace wings with mansard roofs ~26-34 m and Baroque Clock Tower to ~50 m.",
    references: [
      { title: 'Royal Castle, Warsaw', url: 'https://en.wikipedia.org/wiki/Royal_Castle,_Warsaw' },
      { title: 'Warsaw Old Town', url: 'https://en.wikipedia.org/wiki/Warsaw_Old_Town' },
    ],
    build(b) {
      buildRoyalCastle(b);
    },
  },
  {
    id: 'old-town-market-place-warsaw',
    cityId: 'warsaw-old-town',
    position: [119.57, -968.57],
    yaw: -0.8198,
    camYaw: -0.0698,
    frontYaw: -0.0698,
    scaleNote:
      'Perimeter of ~40 narrow, colourful gabled and stepped-gable burgher houses (13-17 m eaves, steep tiled roofs to ~21 m) around an open ~94 x 70 m square with the Mermaid fountain (~7 m) near the square centre.',
    references: [
      { title: 'Old Town Market Square', url: 'https://en.wikipedia.org/wiki/Old_Town_Market_Square' },
      { title: 'Warsaw Old Town', url: 'https://en.wikipedia.org/wiki/Warsaw_Old_Town' },
    ],
    build(b) {
      buildMarketPlace(b);
    },
  },
  {
    id: 'warsaw-barbican',
    cityId: 'warsaw-old-town',
    position: [-11.78, -1052.28],
    yaw: -0.1652,
    camYaw: 0.5848,
    frontYaw: 0.5848,
    scaleNote:
      'Semicircular brick fortified bastion (~16 m outer radius) with five round towers (three conical roofs to ~24 m, two crenellated tops), crenellated curtain walls and arched inner gatehouse (~12-15 m high).',
    references: [
      { title: 'Warsaw Barbican', url: 'https://en.wikipedia.org/wiki/Warsaw_Barbican' },
      { title: 'Warsaw Old Town', url: 'https://en.wikipedia.org/wiki/Warsaw_Old_Town' },
    ],
    build(b) {
      buildBarbican(b);
    },
  },
  {
    id: 'st-johns-archcathedral-warsaw',
    cityId: 'warsaw-old-town',
    position: [230.93, -860.27],
    yaw: 0.7281,
    camYaw: 1.4781,
    frontYaw: 1.4781,
    scaleNote:
      'Brick Gothic cathedral ~72 m long (local x axis) and ~36 m across buttressed aisles; tall pitched tile roof to 44 m, stepped west gable to ~42 m, octagonal crossing flèche/spire to ~58 m.',
    references: [
      {
        title: "St. John's Archcathedral, Warsaw",
        url: 'https://en.wikipedia.org/wiki/St._John%27s_Archcathedral,_Warsaw',
      },
      { title: 'Warsaw Old Town', url: 'https://en.wikipedia.org/wiki/Warsaw_Old_Town' },
    ],
    build(b) {
      buildStJohns(b);
    },
  },
  {
    id: 'sigismunds-column',
    cityId: 'warsaw-old-town',
    position: [211, -680.54],
    yaw: -0.7629,
    camYaw: -0.0129,
    frontYaw: -0.0129,
    scaleNote:
      'Monument ~22.6 m total height on a compact ~6.3 m three-step base: moulded stone pedestal with bronze plaques and eagles, reddish granite Corinthian shaft (~8.2 m) and 2.75 m royal figure with cross and sabre.',
    references: [{ title: "Sigismund's Column", url: 'https://en.wikipedia.org/wiki/Sigismund%27s_Column' }],
    build(b) {
      buildSigismundsColumn(b);
    },
  },
  {
    id: 'palace-of-culture-and-science',
    cityId: 'warsaw-old-town',
    position: [-264.8, 1052.63],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      'Monumental Socialist-Realist stepped skyscraper to 237 m spire tip (body tiers 26-194 m plus octagonal drum and 33 m spire), ~102 m stepped podium, corner pavilions, colonnaded porticos, clock stage at ~158 m and dense vertical facade ribs; aligned to OSM tower centre offset from Q-point.',
    references: [
      {
        title: 'Palace of Culture and Science',
        url: 'https://en.wikipedia.org/wiki/Palace_of_Culture_and_Science',
      },
    ],
    build(b) {
      buildPalaceOfCulture(b);
    },
  },
];
