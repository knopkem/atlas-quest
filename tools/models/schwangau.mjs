/** Curated architectural model specification for Neuschwanstein Castle (Schwangau). Metres, Y-up. */
import { C } from './common.mjs';

const WALL = '#f4f1e8';
const WALL_WARM = '#ece6d8';
const TRIM = '#d5cfc0';
const STONE_BASE = '#b8b2a4';
const ROCK_A = '#7f7d78';
const ROCK_B = '#8d8a82';
const ROCK_C = '#6d6c68';
const ROOF_SLATE = '#3f4957';
const ROOF_DARK = '#343d49';
const CONE_BLUE = '#5b708c';
const CONE_BLUE_DARK = '#4d617b';
const SANDSTONE = '#c39a78';
const TIMBER = '#4b3829';

const TERRACE_Y = 15.0;

function frac(v) {
  return v - Math.floor(v);
}

/** Round-arched (or pointed) window on local +z plane, sill near local y = 0, outward normal +z. */
function archWinLocal(b, w, h, frame = TRIM, glass = C.glassDark, shape = 'round') {
  const archRise = shape === 'pointed' ? w * 0.72 : w * 0.5;
  b.translate(0, 0, 0.04, () => b.box(w, h, 0.12, glass));
  b.translate(0, 0, 0.05, () =>
    b.archWall(w + 1.05, h + 0.45, 0.3, w, h - archRise, archRise, frame, { shape }),
  );
  b.translate(0, -0.34, 0.18, () => b.box(w + 1.2, 0.34, 0.48, frame));
  if (w >= 1.3) {
    b.translate(0, 0.12, 0.12, () => b.box(0.16, h - archRise + 0.25, 0.1, frame));
  }
}

/** Window on a Z-facing facade plane zPlane (outward normal dir = +1 or -1). */
function winOnZ(b, zPlane, dir, x, y, w, h, frame = TRIM, shape = 'round') {
  b.translate(x, y, zPlane, () =>
    b.rotateY(dir > 0 ? 0 : Math.PI, () => archWinLocal(b, w, h, frame, C.glassDark, shape)),
  );
}

/** Window on an X-facing facade plane xPlane (outward normal dir = +1 or -1). */
function winOnX(b, xPlane, dir, z, y, w, h, frame = TRIM, shape = 'round') {
  b.translate(xPlane, y, z, () =>
    b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, () => archWinLocal(b, w, h, frame, C.glassDark, shape)),
  );
}

/** Stone balcony projecting from a Z-facing facade plane. */
function balconyZ(b, zPlane, dir, x, y, w, proj) {
  b.translate(x, y, zPlane, () => {
    b.rotateY(dir > 0 ? 0 : Math.PI, () => {
      b.translate(0, 0, proj / 2 - 0.05, () => b.box(w, 0.42, proj, TRIM));
      for (const ox of [-w * 0.38, 0, w * 0.38]) {
        b.translate(ox, -0.85, proj * 0.22, () => b.box(0.45, 0.9, proj * 0.62, TRIM, { bottom: false }));
      }
      const railZ = proj - 0.2;
      b.translate(0, 1.45, railZ, () => b.box(w, 0.24, 0.28, TRIM));
      const n = Math.max(4, Math.round(w / 0.55));
      for (let i = 0; i <= n; i++) {
        const bx = -w / 2 + 0.16 + ((w - 0.32) * i) / n;
        b.translate(bx, 0.42, railZ, () => b.box(0.18, 1.05, 0.18, WALL_WARM));
      }
      for (const sx of [-1, 1]) {
        b.translate(sx * (w / 2 - 0.15), 0.42, proj / 2, () => b.box(0.22, 1.1, proj - 0.2, WALL_WARM));
      }
    });
  });
}

/** Steep gable roof whose ridge runs along local z (width wX along x, depth dZ along z). */
function gableRoofZ(b, wX, dZ, h, roofCol, gableCol) {
  b.rotateY(Math.PI / 2, () => b.prismGable(dZ, h, wX, roofCol, { axis: 'x', gableColor: gableCol }));
}

/** Gabled dormer sitting on a roof slope, facing local +z (caller rotates for other sides). */
function dormerLocal(b, w, wallCol, roofCol) {
  b.box(w, 2.5, 2.7, wallCol);
  b.translate(0, 0, 1.3, () => archWinLocal(b, w * 0.46, 1.65, TRIM, C.glassDark));
  b.translate(0, 2.5, 0.1, () => b.prismGable(w + 0.45, 1.6, 2.9, roofCol, { gableColor: wallCol }));
}

/** Slender round tower with conical blue-grey cap, corbelled parapet and lucarne dormers. */
function roundTower(b, x, z, baseY, r, shaftTopY, coneH, opts = {}) {
  const {
    wall = WALL,
    roof = CONE_BLUE,
    angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2],
    winW = 1.05,
    winH = 2.7,
    levels = [0.34, 0.56, 0.77],
    finialH = 2.2,
  } = opts;
  const shaftH = shaftTopY - baseY;
  b.translate(x, baseY, z, () => {
    b.cylinder(r + 0.42, 2.4, 20, TRIM, { rTop: r });
    b.cylinder(r, shaftH, 22, wall);
    for (const t of [0.22, 0.47, 0.69]) {
      b.translate(0, shaftH * t, 0, () => b.cylinder(r + 0.16, 0.38, 22, TRIM));
    }
    // Radial arched windows on a tangent plane at radius r.
    for (const t of levels) {
      const wy = shaftH * t;
      for (const a of angles) {
        b.rotateY(Math.PI / 2 - a, () => {
          b.translate(0, wy, r - 0.06, () => archWinLocal(b, winW, winH, TRIM, C.glassDark));
        });
      }
    }
    // Corbel brackets + flared corbelled parapet ring.
    const corbelCount = 16;
    for (let i = 0; i < corbelCount; i++) {
      const a = (i / corbelCount) * Math.PI * 2;
      b.rotateY(Math.PI / 2 - a, () => {
        b.translate(0, -0.85, r + 0.18, () => b.box(0.42, 0.95, 0.75, TRIM));
      });
    }
    b.cylinder(r + 0.85, 1.5, 22, TRIM, { rTop: r + 0.95 });
    // Conical blue-grey cap with slight overhang and finial.
    b.translate(0, 1.5, 0, () => {
      const coneBaseR = r + 1.45;
      b.cylinder(coneBaseR, coneH, 22, roof, { rTop: 0.06 });
      // Four small lucarne dormers emerging from the cone slope.
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        const t = 0.13;
        const surfR = coneBaseR * (1 - t);
        b.rotateY(Math.PI / 2 - a, () => {
          b.translate(0, coneH * t - 0.4, surfR - 0.55, () => {
            b.box(1.05, 1.55, 1.5, wall);
            b.translate(0, 0.35, 0.72, () => b.box(0.55, 0.85, 0.12, C.glassDark));
            b.translate(0, 1.55, 0, () => b.prismGable(1.3, 0.95, 1.6, roof));
          });
        });
      }
      b.translate(0, coneH - 0.05, 0, () => {
        b.cylinder(0.16, finialH, 6, C.goldDark, { rTop: 0.05 });
        b.translate(0, finialH * 0.72, 0, () => b.cross(1.1, C.gold));
      });
    });
  });
}

/** Irregular faceted rock crag rising from ground y=0 to height h (no vertices below 0). */
function rockCrag(b, cx, cz, rx, rz, h, seed, col) {
  const n = 7;
  const bot = [];
  const top = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 0.41;
    const j1 = 0.8 + 0.3 * frac(Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453);
    const j2 = 0.5 + 0.32 * frac(Math.sin(seed * 39.346 + i * 11.135) * 24634.6345);
    bot.push([cx + Math.cos(a) * rx * j1, 0, cz + Math.sin(a) * rz * j1]);
    top.push([
      cx + Math.cos(a + 0.22) * rx * j2,
      h * (0.72 + 0.28 * frac(i * 0.37 + seed * 0.13)),
      cz + Math.sin(a + 0.22) * rz * j2,
    ]);
  }
  const peak = [cx + rx * 0.06, h * 1.03, cz - rz * 0.05];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.quad(bot[j], bot[i], top[i], top[j], col);
    b.tri(top[j], top[i], peak, col);
  }
}

/** Half-timbered gable face on local +z plane (base width w, height h, placed at y=0). */
function timberGableLocal(b, w, h) {
  const zf = 0.12;
  b.translate(0, 0.05, zf, () => b.box(w * 0.96, 0.32, 0.22, TIMBER));
  b.translate(0, h * 0.42, zf, () => b.box(w * 0.56, 0.28, 0.22, TIMBER));
  for (const fx of [-0.42, -0.21, 0, 0.21, 0.42]) {
    const x = fx * w;
    const topY = Math.max(0.8, h * (1 - (2 * Math.abs(x)) / w) - 0.15);
    b.translate(x, 0.1, zf, () => b.box(0.28, topY, 0.22, TIMBER));
  }
  b.beam([-w * 0.42, 0.3, zf], [0, h - 0.25, zf], 0.26, TIMBER);
  b.beam([w * 0.42, 0.3, zf], [0, h - 0.25, zf], 0.26, TIMBER);
}

/** Sloped stone approach ramp along X from (x0, yTop0) to (x1, yTop1), sides down to y = 0. */
function rampX(b, x0, y0, x1, y1, zc, w, col, parapetCol) {
  const z0 = zc - w / 2;
  const z1 = zc + w / 2;
  // Sloped top surface (+y normal).
  b.quad([x0, y0, z1], [x1, y1, z1], [x1, y1, z0], [x0, y0, z0], col);
  // Outer side faces with outward normals (-z and +z).
  b.quad([x1, 0, z0], [x0, 0, z0], [x0, y0, z0], [x1, y1, z0], col);
  b.quad([x0, 0, z1], [x1, 0, z1], [x1, y1, z1], [x0, y0, z1], col);
  // End face at x0 facing -x, closed down to y=0.
  b.quad([x0, 0, z0], [x0, 0, z1], [x0, y0, z1], [x0, y0, z0], col);
  // Low stone parapets along both sides.
  for (const zp of [z0, z1]) {
    b.quad([x0, y0, zp], [x1, y1, zp], [x1, y1 + 1.1, zp], [x0, y0 + 1.1, zp], parapetCol);
    b.quad([x1, y1, zp], [x0, y0, zp], [x0, y0 + 1.1, zp], [x1, y1 + 1.1, zp], parapetCol);
  }
}

export default [
  {
    id: 'neuschwanstein-castle',
    cityId: 'schwangau-castles',
    position: [16.1, -5.86],
    yaw: 0.3336,
    camYaw: -0.1164,
    frontYaw: -0.1164,
    scaleNote:
      'Neuschwanstein Castle at metre scale: picturesque pale-limestone Palas with steep dark hip roof crowning a steep ~15 m rocky crag and stone retaining terrace; castle group footprint ~90 x 46 m on an overall rocky base span of ~112 x 66 m, square keep shaft top at 70 m above ground y=0 (55 m above the 15 m terrace, roof apex ~83 m, finial ~86 m), two freestanding slender round towers with blue-grey conical caps reaching ~75 m and ~72 m cone tips, and gatehouse group on the west approach.',
    references: [
      {
        title: 'Neuschwanstein Castle',
        url: 'https://en.wikipedia.org/wiki/Neuschwanstein_Castle',
      },
    ],
    build(b) {
      // ------------------------------------------------------------------
      // Steep rocky crag (~13-16 m) and stone retaining base (y = 0 .. TERRACE_Y).
      // Rock peaks stay just below the terrace slab so no rock pokes through
      // the courtyard, while outer crags flank the full-height retaining walls.
      // ------------------------------------------------------------------
      rockCrag(b, -2, -1, 46, 24, 13.2, 1.7, ROCK_A);
      rockCrag(b, 18, 3, 31, 22, 13.5, 4.3, ROCK_B);
      rockCrag(b, -24, -3, 27, 21, 13.0, 8.1, ROCK_B);
      const outerCrags = [
        [-43, -18, 9, 8.5, 12.6, 2.1, ROCK_C],
        [-46, -3, 8, 9, 12.2, 3.3, ROCK_A],
        [-44, 12, 9, 8.5, 12.8, 5.7, ROCK_B],
        [-34, 21, 9.5, 8, 12.4, 6.2, ROCK_A],
        [-20, 24, 9, 7.5, 12.2, 7.4, ROCK_C],
        [-5, 25, 9.5, 7.5, 12.6, 9.1, ROCK_B],
        [10, 24.5, 9, 7.5, 12.4, 10.6, ROCK_A],
        [25, 23, 9.5, 8, 12.8, 11.8, ROCK_C],
        [37, 19, 9, 8.5, 12.6, 13.2, ROCK_B],
        [43, 4, 8, 9, 12.4, 14.5, ROCK_A],
        [42, -12, 9, 8.5, 13.0, 15.9, ROCK_B],
        [32, -22, 9.5, 8, 12.6, 17.3, ROCK_C],
        [17, -25, 9.5, 7.5, 12.4, 18.8, ROCK_A],
        [1, -26, 10, 7.5, 12.8, 20.4, ROCK_B],
        [-16, -24, 9.5, 8, 12.6, 21.6, ROCK_C],
        [-31, -23, 9.5, 8, 12.2, 23.2, ROCK_A],
      ];
      for (const [x, z, rx, rz, h, seed, col] of outerCrags) {
        rockCrag(b, x, z, rx, rz, h, seed, col);
      }

      // Full-height stone retaining platform (84 x 40 m) grounded at y = 0
      // directly under the terrace slab (top at y = TERRACE_Y).
      b.translate(0, 0, -1, () => b.box(84, TERRACE_Y - 0.6, 40, STONE_BASE));
      b.translate(0, TERRACE_Y - 0.65, -1, () => b.box(86, 0.65, 42, TRIM));
      // Buttresses along the retaining walls running from ground to slab soffit.
      for (let x = -38; x <= 38; x += 7.6) {
        for (const zs of [-21.2, 19.2]) {
          b.translate(x, 0, zs, () => b.box(1.3, TERRACE_Y - 0.65, 1.2, TRIM));
        }
      }
      for (let z = -17; z <= 15; z += 6.4) {
        b.translate(42.3, 0, z, () => b.box(1.2, TERRACE_Y - 0.65, 1.3, TRIM));
        b.translate(-42.3, 0, z, () => b.box(1.2, TERRACE_Y - 0.65, 1.3, TRIM));
      }
      // Crenellated outer terrace parapet segments on exposed south/east edges.
      b.translate(9, TERRACE_Y, 19.2, () => b.parapet(62, 1.2, 1.6, 0.6, WALL_WARM));
      for (let x = -20; x <= 38; x += 2.2) {
        b.translate(x, TERRACE_Y + 1.6, 19.2, () => b.box(1.1, 0.85, 0.65, WALL_WARM));
      }

      // ------------------------------------------------------------------
      // Gatehouse group (Torbau) on the west approach: arched portal, steep
      // gabled roof with half-timbered gables, four flanking round turrets.
      // ------------------------------------------------------------------
      const gx = -34.5;
      const gz = 2.0;
      const gateW = 13;
      const gateD = 15;
      const gateH = 16;
      b.translate(gx, TERRACE_Y, gz, () => {
        // Arched tunnel along local x (world X after rotation): opening 4.8 m wide.
        b.rotateY(Math.PI / 2, () => {
          b.archWall(gateD, gateH, gateW, 4.8, 4.8, 2.4, WALL_WARM, {
            shape: 'round',
            trimColor: SANDSTONE,
          });
        });
        // Tunnel paving and inner portcullis bars (partially raised).
        b.translate(0, 0.05, 0, () => b.box(gateW, 0.3, 4.8, C.slateLight));
        b.translate(-1.5, 2.8, 0, () => {
          for (let z = -2.0; z <= 2.01; z += 0.5) {
            b.translate(0, 0, z, () => b.box(0.14, 3.5, 0.14, C.dark));
          }
          for (const y of [1.2, 2.4, 3.4]) {
            b.translate(0, y, 0, () => b.box(0.14, 0.14, 4.4, C.dark));
          }
        });
        // Red-sandstone portal surrounds on both ±x faces.
        for (const dir of [-1, 1]) {
          b.translate(dir * (gateW / 2 + 0.02), 0, 0, () => {
            b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
              b.archWall(7.6, 8.2, 0.34, 4.8, 4.8, 2.4, SANDSTONE);
            });
          });
        }
        // String course and upper windows on X-facing faces.
        b.translate(0, 11.2, 0, () => b.box(gateW + 0.5, 0.45, gateD + 0.5, TRIM));
        for (const dir of [-1, 1]) {
          for (const oz of [-4.6, 4.6]) {
            winOnX(b, dir * (gateW / 2), dir, oz, 11.8, 1.3, 2.7, SANDSTONE);
          }
        }
        // Steep dark gable roof, ridge along world x; gables face ±x.
        b.translate(0, gateH, 0, () => {
          b.prismGable(gateW + 1.4, 10.8, gateD + 1.6, ROOF_DARK, {
            axis: 'x',
            gableColor: WALL_WARM,
          });
          // Half-timber ornament on both triangular gable ends.
          for (const dir of [-1, 1]) {
            b.translate(dir * ((gateW + 1.4) / 2), 0, 0, () => {
              b.rotateY(dir > 0 ? Math.PI / 2 : -Math.PI / 2, () => {
                timberGableLocal(b, gateD + 0.8, 10.2);
              });
            });
          }
        });
      });
      for (const ox of [-4.4, 0, 4.4]) {
        winOnZ(b, gz + gateD / 2, 1, gx + ox, TERRACE_Y + 12.0, 1.5, 2.8, SANDSTONE);
        winOnZ(b, gz - gateD / 2, -1, gx + ox, TERRACE_Y + 12.0, 1.5, 2.8, SANDSTONE);
      }

      // Gatehouse flanking round turrets (two prominent front ones facing -x, two rear).
      roundTower(b, gx - 6.0, gz - 7.2, TERRACE_Y - 1.5, 1.85, TERRACE_Y + 19.5, 8.5, {
        wall: WALL_WARM,
        winW: 0.72,
        winH: 1.9,
        levels: [0.45, 0.76],
        finialH: 1.5,
      });
      roundTower(b, gx - 6.0, gz + 7.2, TERRACE_Y - 1.5, 1.85, TERRACE_Y + 20.5, 8.8, {
        wall: WALL_WARM,
        winW: 0.72,
        winH: 1.9,
        levels: [0.45, 0.76],
        finialH: 1.5,
      });
      roundTower(b, gx + 6.0, gz - 7.2, TERRACE_Y - 1.5, 1.55, TERRACE_Y + 16.5, 7.2, {
        wall: WALL_WARM,
        winW: 0.65,
        winH: 1.7,
        levels: [0.5, 0.8],
        finialH: 1.3,
      });
      roundTower(b, gx + 6.0, gz + 7.2, TERRACE_Y - 1.5, 1.55, TERRACE_Y + 17.2, 7.4, {
        wall: WALL_WARM,
        winW: 0.65,
        winH: 1.7,
        levels: [0.5, 0.8],
        finialH: 1.3,
      });

      // Stone access ramp from ground level up to the terrace edge before the gatehouse portal on -x.
      rampX(b, -60.0, 0.6, -43.0, TERRACE_Y, gz, 4.6, STONE_BASE, TRIM);

      // North courtyard wing linking gatehouse to the Palas west towers.
      const nwX = -24.5;
      const nwZ = -15.2;
      b.translate(nwX, TERRACE_Y, nwZ, () => {
        b.box(13, 12.5, 7.5, WALL_WARM);
        b.translate(0, 12.5, 0, () => b.prismGable(13.8, 6.8, 8.3, ROOF_SLATE, { gableColor: WALL_WARM }));
        b.translate(0, 6.2, 0, () => b.box(13.3, 0.35, 7.8, TRIM));
      });
      for (const ox of [-4.2, 0, 4.2]) {
        winOnZ(b, nwZ + 3.75, 1, nwX + ox, TERRACE_Y + 7.2, 1.3, 2.8);
        winOnZ(b, nwZ - 3.75, -1, nwX + ox, TERRACE_Y + 7.2, 1.3, 2.8);
        winOnZ(b, nwZ + 3.75, 1, nwX + ox, TERRACE_Y + 2.0, 1.3, 2.8);
        winOnZ(b, nwZ - 3.75, -1, nwX + ox, TERRACE_Y + 2.0, 1.3, 2.8);
      }

      // ------------------------------------------------------------------
      // Main Palas: pale limestone palace block with steep dark hip roof,
      // arched window tiers, balconies, oriel bay and dormers.
      // ------------------------------------------------------------------
      const px = 6;
      const pz = -1;
      const pw = 48;
      const pd = 20;
      const ph = 26;
      const pFrontZ = pz + pd / 2; // +9
      const pBackZ = pz - pd / 2; // -11
      b.translate(px, TERRACE_Y, pz, () => {
        b.box(pw, ph, pd, WALL);
        // Base plinth, string courses and corbelled eaves cornice.
        b.translate(0, 0, 0, () => b.box(pw + 0.6, 1.4, pd + 0.6, TRIM));
        for (const cy of [6.4, 12.6, 18.8]) {
          b.translate(0, cy, 0, () => b.box(pw + 0.35, 0.38, pd + 0.35, TRIM));
        }
        b.translate(0, ph - 0.9, 0, () => b.box(pw + 0.9, 0.95, pd + 0.9, TRIM));
        // Corner quoin strips.
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * (pw / 2 - 0.25), 1.2, sz * (pd / 2 - 0.25), () =>
              b.box(1.15, ph - 1.8, 1.15, WALL_WARM),
            );
          }
        }
        // Steep dark hip roof with overhang.
        b.translate(0, ph, 0, () => b.hipRoof(pw + 1.8, 14.2, pd + 1.8, ROOF_SLATE));
        // Chimney stacks rising through the ridge.
        for (const cx of [-16, -5, 8, 19]) {
          b.translate(cx, ph + 10.5, -1.8, () => {
            b.box(1.5, 5.6, 1.5, WALL_WARM);
            b.translate(0, 5.6, 0, () => b.box(1.95, 0.55, 1.95, TRIM));
          });
        }
      });

      // Palas window tiers on long facades (front +z and rear -z).
      const bayOffsets = [-19, -13.5, -8, -2.5, 3, 8.5, 14, 19.5];
      for (const bx of bayOffsets) {
        winOnZ(b, pFrontZ, 1, px + bx, TERRACE_Y + 2.3, 1.65, 3.5);
        winOnZ(b, pFrontZ, 1, px + bx, TERRACE_Y + 8.2, 1.85, 4.4);
        winOnZ(b, pFrontZ, 1, px + bx, TERRACE_Y + 14.4, 1.8, 4.2);
        winOnZ(b, pFrontZ, 1, px + bx, TERRACE_Y + 21.0, 1.4, 3.0);

        winOnZ(b, pBackZ, -1, px + bx, TERRACE_Y + 2.3, 1.65, 3.5);
        winOnZ(b, pBackZ, -1, px + bx, TERRACE_Y + 8.2, 1.85, 4.4);
        winOnZ(b, pBackZ, -1, px + bx, TERRACE_Y + 14.4, 1.8, 4.2);
        winOnZ(b, pBackZ, -1, px + bx, TERRACE_Y + 21.0, 1.4, 3.0);
      }
      // End facades of the Palas (some partially tucked behind towers).
      for (const bz of [-5.5, 0, 5.5]) {
        winOnX(b, px + pw / 2, 1, pz + bz, TERRACE_Y + 2.4, 1.6, 3.5);
        winOnX(b, px + pw / 2, 1, pz + bz, TERRACE_Y + 8.2, 1.8, 4.4);
        winOnX(b, px + pw / 2, 1, pz + bz, TERRACE_Y + 14.4, 1.7, 4.2);
      }

      // Stone balconies on the show facade (+z) and rear facade.
      for (const bx of [-13.5, -2.5, 8.5]) {
        balconyZ(b, pFrontZ, 1, px + bx, TERRACE_Y + 7.8, 5.6, 1.7);
      }
      balconyZ(b, pFrontZ, 1, px + 14, TERRACE_Y + 14.0, 6.8, 2.0);
      for (const bx of [-13.5, 3]) {
        balconyZ(b, pBackZ, -1, px + bx, TERRACE_Y + 8.0, 5.4, 1.6);
      }
      // Grand loggia canopy over the central balcony group.
      b.translate(px - 2.5, TERRACE_Y + 13.3, pFrontZ + 1.5, () => {
        b.box(7.4, 0.5, 2.6, TRIM);
        b.translate(0, 0.5, 0, () => b.prismGable(7.8, 2.8, 2.9, ROOF_SLATE));
      });
      for (const ox of [-3.1, 3.1]) {
        b.translate(px - 2.5 + ox, TERRACE_Y + 8.2, pFrontZ + 2.2, () =>
          b.column(0.28, 5.1, WALL, { segments: 8, baseColor: TRIM }),
        );
      }

      // Projecting multi-storey oriel bay on the east end of the front facade.
      b.translate(px + 21.5, TERRACE_Y + 6.2, pFrontZ + 0.9, () => {
        b.box(4.8, 17.5, 2.8, WALL_WARM);
        b.translate(0, -1.4, -0.3, () => b.cylinder(2.2, 1.5, 4, TRIM, { rTop: 2.6 }));
        for (const oy of [2.2, 7.6, 12.8]) {
          winOnZ(b, 1.4, 1, 0, oy, 1.5, 3.2);
          winOnX(b, 2.4, 1, 0, oy, 1.2, 3.0);
        }
        b.translate(0, 17.5, 0, () => b.hipRoof(5.6, 5.2, 3.6, ROOF_SLATE));
      });

      // Dormers on front and rear slopes of the main hip roof (slope z from ±11 to 0).
      for (let i = 0; i < 7; i++) {
        const dx = px - 19.5 + i * 6.5;
        for (const dir of [1, -1]) {
          const dz = pz + dir * 7.5;
          const surfY = TERRACE_Y + ph + 14.2 * (1 - 7.5 / 10.9);
          b.translate(dx, surfY - 1.6, dz, () =>
            b.rotateY(dir > 0 ? 0 : Math.PI, () => dormerLocal(b, 2.6, WALL, ROOF_SLATE)),
          );
        }
      }

      // Square stair tower projecting from the south side of the Palas (asymmetric accent).
      b.translate(-3.5, TERRACE_Y, pFrontZ + 1.4, () => {
        b.box(5.6, 31, 5.8, WALL_WARM);
        b.translate(0, 30.2, 0, () => b.box(6.4, 0.8, 6.6, TRIM));
        b.translate(0, 31, 0, () => b.hipRoof(6.8, 8.8, 7.0, ROOF_DARK));
        b.translate(0, 39.7, 0, () => b.cylinder(0.14, 1.8, 6, C.goldDark, { rTop: 0.05 }));
      });
      for (const wy of [4, 10, 16, 22, 27]) {
        winOnZ(b, pFrontZ + 4.3, 1, -3.5, TERRACE_Y + wy, 1.2, 2.5);
      }

      // ------------------------------------------------------------------
      // Two tall slender round towers at the west front of the Palas with
      // blue-grey conical caps — signature Neuschwanstein silhouette.
      // ------------------------------------------------------------------
      roundTower(b, -20.4, 13.4, TERRACE_Y - 2.5, 3.4, 59.5, 14.0, {
        winW: 1.2,
        winH: 3.0,
        angles: [
          0,
          Math.PI / 4,
          Math.PI / 2,
          (3 * Math.PI) / 4,
          Math.PI,
          (5 * Math.PI) / 4,
          (3 * Math.PI) / 2,
          (7 * Math.PI) / 4,
        ],
        levels: [0.28, 0.48, 0.68, 0.85],
        finialH: 2.3,
      });
      roundTower(b, -21.4, -14.8, TERRACE_Y - 2.5, 3.3, 57.5, 13.4, {
        winW: 1.15,
        winH: 2.9,
        angles: [
          0,
          Math.PI / 4,
          Math.PI / 2,
          (3 * Math.PI) / 4,
          Math.PI,
          (5 * Math.PI) / 4,
          (3 * Math.PI) / 2,
          (7 * Math.PI) / 4,
        ],
        levels: [0.3, 0.52, 0.74],
        finialH: 2.2,
      });
      // Small balcony ring on the big round tower (corbelled watch gallery mid-height).
      b.translate(-20.4, 44.5, 13.4, () => {
        b.cylinder(4.1, 0.45, 22, TRIM);
      });

      // ------------------------------------------------------------------
      // Taller square tower (keep) with steep hip roof — highest element.
      // Shaft top ~70 m above ground (55 m above terrace); roof apex ~83 m.
      // ------------------------------------------------------------------
      const tx = 32.5;
      const tz = -12.8;
      const tw = 10.6;
      const shaftTop = TERRACE_Y + 55; // y = 70
      b.translate(tx, TERRACE_Y - 2, tz, () => {
        const h = shaftTop - (TERRACE_Y - 2);
        b.box(tw, h, tw, WALL);
        for (const cy of [12, 24, 33]) {
          b.translate(0, cy, 0, () => b.box(tw + 0.35, 0.4, tw + 0.35, TRIM));
        }
        // Corner pilaster strips.
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            b.translate(sx * (tw / 2 - 0.2), 0, sz * (tw / 2 - 0.2), () => b.box(1.05, h, 1.05, WALL_WARM));
          }
        }
        b.translate(0, h - 1.2, 0, () => b.box(tw + 1.2, 1.2, tw + 1.2, TRIM));
        // Main steep hip roof and finial.
        b.translate(0, h, 0, () => b.hipRoof(tw + 2.0, 13.2, tw + 2.0, ROOF_SLATE));
        b.translate(0, h + 13.1, 0, () => {
          b.cylinder(0.18, 2.4, 6, C.goldDark, { rTop: 0.06 });
          b.translate(0, 1.6, 0, () => b.cross(1.4, C.gold));
        });
      });
      // Arched belfry windows near the top and lower window rows on all four sides.
      for (const rot of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        b.translate(tx, 0, tz, () =>
          b.rotateY(rot, () => {
            const face = tw / 2;
            winOnZ(b, face, 1, -1.9, shaftTop - 10.2, 1.45, 5.2, TRIM, 'round');
            winOnZ(b, face, 1, 1.9, shaftTop - 10.2, 1.45, 5.2, TRIM, 'round');
            winOnZ(b, face, 1, 0, shaftTop - 24, 1.5, 4.0);
            winOnZ(b, face, 1, 0, shaftTop - 34, 1.5, 3.8);
          }),
        );
      }
      // Four small corner turrets on the square keep's parapet.
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cx = tx + sx * (tw / 2 - 0.4);
          const cz = tz + sz * (tw / 2 - 0.4);
          b.translate(cx, shaftTop - 1.0, cz, () => {
            b.cylinder(1.05, 4.6, 12, WALL_WARM);
            b.translate(0, 4.6, 0, () => b.cylinder(1.35, 4.2, 12, CONE_BLUE_DARK, { rTop: 0.05 }));
            b.translate(0, 8.8, 0, () => b.cylinder(0.08, 1.2, 5, C.goldDark, { rTop: 0.03 }));
          });
        }
      }

      // ------------------------------------------------------------------
      // South-east residential wing (Kemenate-like) + slender stair turret
      // completing the picturesque asymmetric group on the east/south side.
      // ------------------------------------------------------------------
      const ex = 34.5;
      const ez = 5.5;
      b.translate(ex, TERRACE_Y, ez, () => {
        b.box(15, 18, 12.5, WALL);
        b.translate(0, 6.0, 0, () => b.box(15.3, 0.35, 12.8, TRIM));
        b.translate(0, 12.0, 0, () => b.box(15.3, 0.35, 12.8, TRIM));
        b.translate(0, 18, 0, () => b.prismGable(16, 10.5, 13.5, ROOF_SLATE, { gableColor: WALL }));
      });
      for (const ox of [-5, 0, 5]) {
        winOnZ(b, ez + 6.25, 1, ex + ox, TERRACE_Y + 2.2, 1.5, 3.2);
        winOnZ(b, ez + 6.25, 1, ex + ox, TERRACE_Y + 7.5, 1.6, 3.6);
        winOnZ(b, ez + 6.25, 1, ex + ox, TERRACE_Y + 13.2, 1.4, 3.0);
      }
      for (const oz of [-3.2, 2.8]) {
        winOnX(b, ex + 7.5, 1, ez + oz, TERRACE_Y + 3.0, 1.5, 3.4);
        winOnX(b, ex + 7.5, 1, ez + oz, TERRACE_Y + 8.6, 1.5, 3.4);
      }
      // East gable balcony + small gable dormer.
      balconyZ(b, ez + 6.25, 1, ex, TERRACE_Y + 7.1, 5.2, 1.6);

      roundTower(b, ex + 6.8, ez + 5.8, TERRACE_Y - 2.0, 2.05, TERRACE_Y + 23.5, 8.4, {
        winW: 0.85,
        winH: 2.2,
        levels: [0.36, 0.64, 0.84],
        finialH: 1.7,
      });

      // Smaller courtyard turret on the south terrace between gatehouse and Palas.
      b.translate(-27.5, TERRACE_Y, 13.5, () => {
        b.box(6.4, 13, 6.4, WALL_WARM);
        b.translate(0, 13, 0, () => b.hipRoof(7.4, 7.5, 7.4, ROOF_SLATE));
      });
      winOnZ(b, 16.7, 1, -27.5, TERRACE_Y + 7.5, 1.4, 2.8);
      roundTower(b, -24.5, 16.5, TERRACE_Y - 1.0, 1.65, TERRACE_Y + 15.5, 7.2, {
        winW: 0.7,
        winH: 1.8,
        levels: [0.5, 0.82],
        finialH: 1.4,
      });

      // South courtyard connecting curtain wall with parapet between gatehouse and stair tower.
      b.translate(-22, TERRACE_Y, 12.5, () => {
        b.box(9, 8.5, 3.6, WALL_WARM);
        b.translate(0, 8.5, 0, () => b.prismGable(9.6, 4.2, 4.2, ROOF_SLATE));
      });
    },
  },
];
