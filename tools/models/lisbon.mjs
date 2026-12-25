/** Curated architectural model specifications for lisbon-tagus-centre. Authored in metres, Y-up. */
import { C, discOnZ } from './common.mjs';

/** Cross product (a x b). */
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/** Quad with winding chosen so its normal points away from an interior reference point. */
function quadOut(b, a, c, d, e, ref, col) {
  const mid = [
    (a[0] + c[0] + d[0] + e[0]) / 4,
    (a[1] + c[1] + d[1] + e[1]) / 4,
    (a[2] + c[2] + d[2] + e[2]) / 4,
  ];
  const n = cross(sub(c, a), sub(d, a));
  const dot = n[0] * (mid[0] - ref[0]) + n[1] * (mid[1] - ref[1]) + n[2] * (mid[2] - ref[2]);
  if (dot >= 0) b.quad(a, c, d, e, col);
  else b.quad(e, d, c, a, col);
}

/** Polygon prism (pts = [[x, z], ...]) from y0 to y1 with optional outward base spread. */
function polyPrism(b, pts, y0, y1, col, { topCol = col, spread = 0, capTop = true } = {}) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const n = pts.length;
  const bot = pts.map(([x, z]) => {
    const dx = x - cx,
      dz = z - cz,
      len = Math.hypot(dx, dz) || 1;
    return [x + (dx / len) * spread, y0, z + (dz / len) * spread];
  });
  const top = pts.map(([x, z]) => [x, y1, z]);
  const ref = [cx, (y0 + y1) * 0.5, cz];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    quadOut(b, bot[i], bot[j], top[j], top[i], ref, col);
  }
  if (capTop) {
    const center = [cx, y1, cz];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const p0 = top[i],
        p1 = top[j];
      const ux = p0[0] - cx,
        uz = p0[2] - cz,
        vx = p1[0] - cx,
        vz = p1[2] - cz;
      if (uz * vx - ux * vz >= 0) b.tri(center, p0, p1, topCol);
      else b.tri(center, p1, p0, topCol);
    }
  }
}

/** Regular octagon polygon with flat faces toward +/-x and +/-z. */
function octagonPts(cx, cz, apothem) {
  const r = apothem / Math.cos(Math.PI / 8);
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
  }
  return pts;
}

/** Rotation angle about Y aligning local +x with direction (dx, dz). */
function angleFor(dx, dz) {
  return Math.atan2(-dz, dx);
}

/** Straight crenellated wall segment between p0 and p1 (2D points). */
function wallBetween(
  b,
  p0,
  p1,
  thickness,
  y0,
  y1,
  col,
  { merlonH = 1.8, spacing = 3.1, merlons = true } = {},
) {
  const dx = p1[0] - p0[0],
    dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  const mx = (p0[0] + p1[0]) * 0.5,
    mz = (p0[1] + p1[1]) * 0.5;
  b.translate(mx, y0, mz, () =>
    b.rotateY(angleFor(dx, dz), () => {
      b.box(len, y1 - y0, thickness, col);
      b.translate(0, y1 - y0 - 0.45, 0, () => b.box(len + 0.2, 0.5, thickness + 0.45, C.cream));
      if (merlons) {
        const n = Math.max(2, Math.floor(len / spacing));
        for (let i = 0; i < n; i++) {
          const x = -len / 2 + ((i + 0.5) * len) / n;
          b.translate(x, y1 - y0, 0, () => b.box(spacing * 0.52, merlonH, thickness * 0.86, col));
        }
      }
    }),
  );
}

function merlonRing(b, pts, y, thickness, col) {
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i],
      p1 = pts[(i + 1) % pts.length];
    wallBetween(b, p0, p1, thickness, y - 0.3, y + 1.15, col, { merlonH: 1.15, spacing: 2.7 });
  }
}

/** Manueline pinnacle: stepped base, faceted spire and finial tip; base at current y. */
function pinnacle(b, x, y, z, r, h, col = C.sandstoneLight, trim = C.cream) {
  b.translate(x, y, z, () => {
    b.box(r * 2.5, h * 0.16, r * 2.5, trim);
    b.translate(0, h * 0.16, 0, () => b.cylinder(r * 1.05, h * 0.58, 6, col, { rTop: r * 0.32 }));
    b.translate(0, h * 0.74, 0, () => b.cylinder(r * 0.36, h * 0.2, 6, trim, { rTop: 0.04 }));
  });
}

/** Belém Tower ribbed cupola profile with meridian ribs and finial; base at current y. */
function ribbedCupola(b, r, h, col = C.sandstoneLight, rib = C.cream) {
  const profile = [
    [r * 0.94, 0],
    [r, h * 0.16],
    [r * 0.95, h * 0.36],
    [r * 0.76, h * 0.6],
    [r * 0.4, h * 0.82],
    [r * 0.1, h * 0.95],
    [0.05, h],
  ];
  b.lathe(profile, 12, col);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, y0] = profile[i],
        [r1, y1] = profile[i + 1];
      b.beam(
        [Math.cos(a) * (r0 + 0.05), y0, Math.sin(a) * (r0 + 0.05)],
        [Math.cos(a) * (r1 + 0.04), y1, Math.sin(a) * (r1 + 0.04)],
        r * 0.11,
        rib,
      );
    }
  }
  b.translate(0, h, 0, () => b.cylinder(r * 0.12, h * 0.2, 6, rib, { rTop: 0.03 }));
}

/** Projecting corbelled bartizan turret with narrow lights and ribbed cupola. */
function bartizan(b, x, y, z, r, { col = C.sandstoneLight, trim = C.cream, bodyH = 4.0, cupH = 3.4 } = {}) {
  b.translate(x, y, z, () => {
    b.cylinder(r * 0.42, 1.7, 8, col, { rTop: r });
    b.translate(0, 1.7, 0, () => {
      b.cylinder(r, bodyH, 10, col);
      b.translate(0, bodyH, 0, () => {
        b.cylinder(r * 1.12, 0.42, 10, trim);
        for (let k = 0; k < 4; k++) {
          b.rotateY((k * Math.PI) / 2, () =>
            b.translate(0, bodyH * 0.24, r - 0.04, () => b.box(r * 0.34, bodyH * 0.52, 0.24, C.dark)),
          );
        }
        b.translate(0, 0.42, 0, () => ribbedCupola(b, r * 1.06, cupH, col, trim));
      });
    });
  });
}

/** Round/pointed arched window or blind niche on local +z plane. */
function archWinLocal(b, w, h, frame = C.cream, glass = C.glassDark, shape = 'round') {
  b.translate(0, 0, 0.05, () => b.box(w, h, 0.18, glass));
  b.translate(0, 0, 0.2, () =>
    b.archWall(w + 1.2, h + w * 0.55 + 0.6, 0.34, w, h - w * 0.55, w * 0.55, frame, { shape, segments: 8 }),
  );
  b.translate(0, -0.34, 0.2, () => b.box(w + 1.35, 0.34, 0.48, frame));
}

function archWin(b, x, y, z, rotY, w, h, frame = C.cream, glass = C.glassDark, shape = 'round') {
  b.translate(x, y, z, () => b.rotateY(rotY, () => archWinLocal(b, w, h, frame, glass, shape)));
}

/** Framed rectangular window on local +z plane. */
function winLocal(b, w, h, frame = C.cream, glass = C.glassDark) {
  b.translate(0, -0.2, 0.06, () => b.box(w + 0.55, h + 0.5, 0.2, frame));
  b.translate(0, 0, 0.16, () => b.box(w, h, 0.16, glass));
  b.translate(0, -0.42, 0.18, () => b.box(w + 0.85, 0.26, 0.42, frame));
  b.translate(0, 0.2, 0.24, () => b.box(0.14, h - 0.3, 0.12, frame));
}

/** Manueline cross-of-the-order style relief cross on local +z plane. */
function orderCrossLocal(b, size, col = C.cream) {
  b.box(size * 0.2, size, size * 0.16, col);
  b.translate(0, size * 0.58, 0, () => b.box(size * 0.78, size * 0.2, size * 0.16, col));
  // Narrow inner cross hollow accent in darker stone for the Order of Christ cross arms.
  b.translate(0, size * 0.07, size * 0.08, () => b.box(size * 0.08, size * 0.84, 0.06, C.sandstone));
  b.translate(0, size * 0.66, size * 0.08, () => b.box(size * 0.64, size * 0.07, 0.06, C.sandstone));
}

/** Portuguese limestone Manueline stone palette. */
const LIME = C.sandstoneLight;
const LIME_TRIM = C.cream;
const LIME_SHADE = C.sandstone;

export default [
  {
    id: 'belem-tower',
    cityId: 'lisbon-tagus-centre',
    position: [-3599.58, 1218.77],
    yaw: 1.2088,
    camYaw: 0.388,
    frontYaw: -0.362,
    scaleNote:
      'Belém Tower (~32 m tall): 12.4 m square Manueline keep (~25 m to parapet) on landward (+X local) side of an octagonal river bastion projecting toward local -X (Tagus river with placement yaw 1.2088); 4 ribbed-cupola corner turrets, 6 bastion bartizans, loggia, Order of Christ shields and merlons.',
    references: [
      { title: 'Belém Tower - Wikipedia', url: 'https://en.wikipedia.org/wiki/Bel%C3%A9m_Tower' },
      {
        title: 'Manueline architecture (Jerónimos and Belém context)',
        url: 'https://en.wikipedia.org/wiki/Manueline',
      },
    ],
    build(b) {
      const stone = LIME,
        trim = LIME_TRIM;
      // Octagonal river bastion centred on local (-11.5, 0); flat faces toward local axes.
      const bcx = -11.5,
        bz = 0,
        apothem = 12.2;
      const oct = octagonPts(bcx, bz, apothem);
      // Stepped plinth and rope-moulded base course.
      polyPrism(b, octagonPts(bcx, bz, apothem + 0.7), 0, 1.1, LIME_SHADE);
      polyPrism(b, oct, 0, 10.2, stone, { topCol: stone });
      polyPrism(b, octagonPts(bcx, bz, apothem + 0.25), 9.2, 10.25, trim);
      // Bastion merlon parapet ring and ground-level casemate embrasures.
      merlonRing(b, octagonPts(bcx, bz, apothem - 0.45), 10.2, 0.85, stone);
      for (let k = 0; k < 8; k++) {
        const p0 = oct[k],
          p1 = oct[(k + 1) % 8];
        const mx = (p0[0] + p1[0]) * 0.5,
          mz = (p0[1] + p1[1]) * 0.5;
        const ang = angleFor(mx - bcx, mz - bz) - Math.PI / 2;
        // Embrasure/shield on outward side of each octagon face (outward normal rotation: local +z -> (cos a', sin a')).
        const nx = p0[0] - bcx + (p1[0] - bcx),
          nz = p0[1] - bz + (p1[1] - bz);
        const rotY = Math.atan2(nx, nz);
        void ang;
        b.translate(mx, 4.4, mz, () =>
          b.rotateY(rotY, () => {
            b.translate(0, 0, -0.6, () => archWinLocal(b, 1.25, 2.2, trim, C.dark, 'round'));
          }),
        );
      }
      // Bastion corner bartizans (six river-facing/side octagon vertices).
      for (const k of [1, 2, 3, 4, 5, 6]) {
        const [vx, vz] = oct[k];
        bartizan(b, vx * 1.0 + (vx - bcx) * 0.02, 9.6, vz, 1.45, { col: stone, trim, bodyH: 3.4, cupH: 3.0 });
      }

      // Square keep on the landward (+X) side, overlapping the bastion's landward face.
      const kx = 6.8,
        W = 12.4,
        topY = 25.0;
      b.translate(kx, 0, 0, () => {
        b.box(W + 0.6, 1.2, W + 0.6, LIME_SHADE);
        b.box(W, topY, W, stone);
        // Horizontal Manueline rope/string courses.
        for (const y of [7.8, 14.8, 21.4]) b.translate(0, y, 0, () => b.box(W + 0.45, 0.5, W + 0.45, trim));
        b.translate(0, topY - 0.7, 0, () => b.box(W + 0.9, 0.7, W + 0.9, trim));
        // Roof terrace and crenellated parapet.
        b.translate(0, topY, 0, () => {
          b.box(W - 0.6, 0.25, W - 0.6, LIME_SHADE);
          b.parapet(W + 0.3, W + 0.3, 1.35, 0.75, stone, { merlons: true });
        });
        // Loggia arcades on the river (-X) and lateral (+/-Z) faces of the second floor.
        for (const xOff of [-3.6, -1.2, 1.2, 3.6]) {
          archWin(b, -W / 2, 15.8, xOff, -Math.PI / 2, 1.5, 3.1, trim, C.dark);
          archWin(b, xOff, 15.8, W / 2, 0, 1.45, 2.9, trim, C.glassDark);
          archWin(b, xOff, 15.8, -W / 2, Math.PI, 1.45, 2.9, trim, C.glassDark);
        }
        // Upper floor windows and lower casements on all four faces.
        for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          b.rotateY(rot, () => {
            for (const off of [-2.6, 2.6]) {
              archWin(b, off, 20.2, W / 2, 0, 1.35, 2.5, trim, C.glassDark);
              archWin(b, off, 9.8, W / 2, 0, 1.2, 2.2, trim, C.dark);
            }
            // Large Order of Christ shield cross above mid-level windows on three faces.
            if (rot !== -Math.PI / 2) b.translate(0, 9.6, W / 2 + 0.08, () => orderCrossLocal(b, 3.6, trim));
          });
        }
        // Four corner tower bartizans with ribbed cupolas rising above battlements (~31.6 m).
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            bartizan(b, sx * (W / 2 - 0.15), topY - 1.4, sz * (W / 2 - 0.15), 1.55, {
              col: stone,
              trim,
              bodyH: 4.6,
              cupH: 3.4,
            });
        // Small central roof lantern with ribbed dome accent.
        b.translate(0, topY + 0.25, 0, () => {
          b.cylinder(2.15, 2.4, 8, stone);
          b.translate(0, 2.4, 0, () => ribbedCupola(b, 2.25, 2.6, stone, trim));
        });
      });
    },
  },
  {
    id: 'jeronimos-monastery',
    cityId: 'lisbon-tagus-centre',
    position: [-2706.83, 533.01],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: -0.08,
    scaleNote:
      'Jerónimos Monastery (~184 m long ensemble): west Santa Maria church (~54 m) with tall Manueline south portal and west portal/rose, 130 m two-storey cloister/dormitory range, ~46 buttress-pinnacle bays on north and south, terracotta pitched roofs, octagonal crossing lantern dome (~43 m) and chapter-house domes. Local +Z is south facade, local +X east cloister end.',
    references: [
      {
        title: 'Jerónimos Monastery - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Jer%C3%B3nimos_Monastery',
      },
      { title: 'Manueline - Wikipedia', url: 'https://en.wikipedia.org/wiki/Manueline' },
    ],
    build(b) {
      const stone = LIME,
        trim = LIME_TRIM,
        shade = LIME_SHADE;

      const buttress = (x, zPlane, dir, hWall, hPin) => {
        // Stepped buttress pier + gable cap + pinnacle.
        b.translate(x, 1.0, zPlane, () =>
          b.rotateY(dir > 0 ? 0 : Math.PI, () => {
            b.box(1.55, hWall * 0.62, 2.3, stone);
            b.translate(0, hWall * 0.62, -0.25, () => b.box(1.35, hWall * 0.38, 1.8, stone));
            b.translate(0, hWall, -0.2, () => b.pyramid(1.45, 1.3, 1.9, trim));
            pinnacle(b, 0, hWall + 0.9, -0.2, 0.58, hPin, stone, trim);
          }),
        );
      };

      const cloisterWindows = (x0, x1, zPlane, dir) => {
        b.rotateY(dir > 0 ? 0 : Math.PI, () => {
          const zp = Math.abs(zPlane);
          const count = 20;
          for (let i = 0; i < count; i++) {
            const x = x0 + ((x1 - x0) * (i + 0.5)) / count;
            // Lower cloister arcade opening (recessed dark arch) and upper tracery window.
            archWin(b, x, 1.4, zp, 0, 2.2, 4.6, shade, C.dark);
            b.translate(x, 10.2, zp, () => {
              winLocal(b, 2.2, 3.9, trim, C.glassDark);
              b.translate(0, 4.3, 0.12, () => b.prismGable(2.6, 1.2, 0.32, trim, { axis: 'z' }));
            });
          }
        });
      };

      // Continuous stone podium (ground-supported at y = 0).
      b.translate(0, 0, 0, () => {
        b.box(186, 0.7, 43, shade);
        b.box(184, 0.6, 40, stone);
      });

      // --- Long eastern monastery / cloister range (x = -38 .. +92) ---
      const mx0 = -38,
        mx1 = 92,
        mLen = mx1 - mx0,
        mcx = (mx0 + mx1) * 0.5,
        mW = 38,
        mWallH = 17.5;
      b.translate(mcx, 1.3, 0, () => {
        b.box(mLen, mWallH, mW, stone);
        b.translate(0, 7.6, 0, () => b.box(mLen + 0.5, 0.45, mW + 0.5, trim));
        b.translate(0, mWallH - 0.7, 0, () => b.box(mLen + 0.9, 0.7, mW + 0.9, trim));
        b.translate(0, mWallH, 0, () =>
          b.prismGable(mLen + 1.2, 7.2, mW + 1.2, C.terracotta, { gableColor: stone }),
        );
        // Raised roof monitor/clerestory ridge typical of the long dormitory roof.
        b.translate(0, mWallH + 3.2, 0, () => b.box(mLen * 0.86, 1.2, 5.2, trim));
      });
      for (const dir of [1, -1]) {
        const zPlane = dir * (mW / 2);
        cloisterWindows(mx0 + 3, mx1 - 3, zPlane, dir);
        for (let i = 0; i <= 19; i++) {
          const x = mx0 + (mLen * i) / 19;
          buttress(x, zPlane, dir, 17.2, 4.6);
        }
      }
      // East end facade gable with portal and rose accent.
      b.translate(mx1, 1.3, 0, () =>
        b.rotateY(Math.PI / 2, () => {
          b.translate(0, 3.0, 0, () => archWinLocal(b, 3.2, 6.0, trim, C.brownDark));
          b.translate(0, 13.0, 0, () =>
            discOnZ(b, 0, 0, 2.5, { frame: trim, face: C.glassDark, spokes: 10 }),
          );
          pinnacle(b, -mW / 2 + 0.5, mWallH, 0.6, 0.9, 6.5, stone, trim);
          pinnacle(b, mW / 2 - 0.5, mWallH, 0.6, 0.9, 6.5, stone, trim);
        }),
      );

      // --- Santa Maria church at western end (x = -90 .. -38) ---
      const cx0 = -90,
        cx1 = -38,
        cLen = cx1 - cx0,
        ccx = (cx0 + cx1) * 0.5,
        cW = 33,
        cWallH = 23.5;
      b.translate(ccx, 1.3, 0, () => {
        b.box(cLen, cWallH, cW, stone);
        // Lower side aisle chapels / buttress shoulders.
        b.translate(0, 10.5, 0, () => b.box(cLen + 0.4, 0.5, cW + 0.5, trim));
        b.translate(0, cWallH - 0.8, 0, () => b.box(cLen + 1.0, 0.8, cW + 1.0, trim));
        b.translate(0, cWallH, 0, () =>
          b.prismGable(cLen + 1.4, 10.2, cW + 1.4, C.terracotta, { gableColor: stone }),
        );
      });
      for (const dir of [1, -1]) {
        const zPlane = dir * (cW / 2);
        for (let i = 0; i <= 7; i++) {
          const x = cx0 + 2.0 + ((cLen - 4) * i) / 7;
          buttress(x, zPlane, dir, 23.0, 6.2);
        }
        // Tall clerestory lancet windows between church buttresses (skip portal bay on south).
        for (let i = 0; i < 7; i++) {
          const x = cx0 + 2.0 + ((cLen - 4) * (i + 0.5)) / 7;
          if (dir === 1 && Math.abs(x - -65) < 8) continue;
          archWin(b, x, 15.6, zPlane, dir > 0 ? 0 : Math.PI, 2.1, 5.6, trim, C.glassDark, 'pointed');
          archWin(b, x, 3.2, zPlane, dir > 0 ? 0 : Math.PI, 2.0, 4.4, trim, C.dark);
        }
      }

      // Ornate Manueline South Portal at church south face (x = -65, z = +16.5 -> projecting to +22.5).
      b.translate(-65, 1.3, cW / 2, () => {
        // Deep sculpted portal block with steep crocketed gable.
        b.box(16.4, 19.0, 4.6, shade);
        b.translate(0, 0, 0.3, () => b.box(15.4, 19.2, 4.6, stone));
        // Triple nested pointed archivolts and recessed doors.
        const tiers = [
          { w: 13.2, h: 14.8, op: 9.6, sp: 8.0, ar: 4.6, z: 2.2, col: trim },
          { w: 10.4, h: 13.0, op: 7.4, sp: 7.2, ar: 3.8, z: 2.7, col: stone },
          { w: 8.0, h: 11.2, op: 5.4, sp: 6.4, ar: 3.0, z: 3.15, col: trim },
        ];
        for (const t of tiers)
          b.translate(0, 0, t.z, () =>
            b.archWall(t.w, t.h, 0.7, t.op, t.sp, t.ar, t.col, { shape: 'pointed', segments: 12 }),
          );
        b.translate(0, 0.2, 2.2, () => b.box(5.2, 7.4, 0.4, C.brownDark));
        // Tympanum crucifixion/sculpture relief above lintel.
        b.translate(0, 10.1, 3.3, () => b.figure(2.2, trim));
        // Flanking statue niches and tall pinnacled flanking turrets.
        for (const sx of [-1, 1]) {
          b.translate(sx * 6.2, 4.2, 2.7, () => {
            b.box(2.0, 4.6, 0.6, shade);
            b.translate(0, 0.3, 0.35, () => b.figure(3.2, trim));
            b.translate(0, 4.6, 0, () => b.prismGable(2.4, 1.4, 0.9, trim, { axis: 'z' }));
          });
          // Corner pinnacle shafts and flying buttress struts.
          b.translate(sx * 7.3, 0, 2.6, () => {
            b.box(2.0, 24.5, 2.0, stone);
            b.translate(0, 12.5, 0, () => b.box(2.3, 0.55, 2.3, trim));
            pinnacle(b, 0, 24.5, 0, 1.05, 7.6, stone, trim);
          });
          // Side gable buttress struts from turret into gable.
          b.beam([sx * 7.0, 21.0, 2.6], [sx * 3.2, 25.4, 2.2], 0.65, trim);
        }
        // Steep carved portal gable with crockets and finial cross (~31 m above ground).
        b.translate(0, 19.0, 0.6, () => {
          b.prismGable(4.6, 8.4, 14.8, stone, { axis: 'z', gableColor: trim });
          b.translate(0, 0, 2.2, () => b.prismGable(0.5, 8.0, 13.8, stone, { axis: 'z' }));
          for (let k = 0; k < 6; k++) {
            const t = (k + 0.5) / 6;
            for (const sx of [-1, 1]) {
              const gx = sx * (6.8 * (1 - t));
              const gy = 8.2 * t;
              b.translate(gx, gy, 2.2, () => b.box(0.65, 0.9, 0.65, trim));
            }
          }
          b.translate(0, 8.0, 1.8, () => b.cross(3.0, trim));
        });
        // Upper portal tracery window set into gable base.
        b.translate(0, 19.8, 2.5, () => discOnZ(b, 0, 0, 1.7, { frame: trim, face: C.glassDark, spokes: 8 }));
      });

      // West facade (x = -90): gable, portal, rose window and corner pinnacles.
      b.translate(cx0, 1.3, 0, () =>
        b.rotateY(-Math.PI / 2, () => {
          b.box(24, 24, 1.6, stone);
          b.translate(0, 23.6, 0, () => b.prismGable(1.8, 10.4, 24.4, trim, { axis: 'z' }));
          b.translate(0, 0, 0.8, () => {
            b.archWall(11.5, 12.2, 1.2, 6.2, 7.2, 3.4, trim, { shape: 'pointed', segments: 12 });
            b.translate(0, 0.2, -0.2, () => b.box(6.0, 7.6, 0.5, C.brownDark));
          });
          b.translate(0, 17.6, 0.85, () =>
            discOnZ(b, 0, 0, 3.2, { frame: trim, face: C.glassDark, spokes: 12 }),
          );
          for (const sx of [-1, 1]) {
            pinnacle(b, sx * 11.2, 22.8, 0.4, 1.1, 8.4, stone, trim);
            for (let s = 0; s < 5; s++) {
              const px = sx * (11.2 * (1 - (s + 1) / 6));
              b.translate(px, 23.8 + (s + 1) * 1.55, 0.9, () => b.box(0.55, 0.75, 0.55, trim));
            }
          }
          b.translate(0, 33.2, 0.2, () => b.cross(3.4, trim));
        }),
      );

      // Octagonal crossing lantern dome over church east end (~43 m crown) + chapter-house domes.
      const domeDrum = (x, z, baseY, r, drumH, domeH, col) => {
        b.translate(x, baseY, z, () => {
          b.cylinder(r + 0.6, 1.0, 8, trim);
          b.translate(0, 1.0, 0, () => {
            b.cylinder(r, drumH, 8, col);
            for (let k = 0; k < 4; k++) {
              b.rotateY((k * Math.PI) / 2 + Math.PI / 4, () =>
                b.translate(0, drumH * 0.22, r * 0.92, () => b.box(r * 0.42, drumH * 0.58, 0.4, C.glassDark)),
              );
            }
            b.translate(0, drumH, 0, () => {
              b.cylinder(r + 0.45, 0.7, 8, trim);
              b.translate(0, 0.7, 0, () => {
                b.dome(r, domeH, 16, C.terracotta);
                b.translate(0, domeH - 0.2, 0, () => {
                  b.cylinder(r * 0.28, 2.0, 8, stone);
                  b.translate(0, 2.0, 0, () => b.cylinder(r * 0.32, 2.2, 8, trim, { rTop: 0.08 }));
                });
              });
            });
          });
        });
      };
      domeDrum(-39.5, 0, 24.5, 7.6, 8.2, 5.6, stone);
      // Chapter house projection and dome on north-east flank of cloister (within podium bounds).
      b.translate(62, 1.3, -19.5, () => {
        b.cylinder(6.8, 15.5, 8, stone);
        b.translate(0, 15.5, 0, () => b.cylinder(7.3, 0.8, 8, trim));
      });
      domeDrum(62, -19.5, 17.6, 5.4, 3.4, 4.4, stone);
      // East refectory stair turret dome accent.
      b.translate(87.5, 1.3, -15.5, () => {
        b.cylinder(2.7, 24.0, 8, stone);
        b.translate(0, 24.0, 0, () => {
          b.cylinder(3.0, 0.6, 8, trim);
          b.translate(0, 0.6, 0, () => b.dome(2.8, 2.6, 12, C.terracotta));
        });
      });
    },
  },
  {
    id: 'monument-to-the-discoveries',
    cityId: 'lisbon-tagus-centre',
    position: [-2717.01, 999.36],
    yaw: -1.3082,
    camYaw: -0.5582,
    frontYaw: -1.3082,
    scaleNote:
      'Padrão dos Descobrimentos (~56 m tall to stern cross finial): sharp tapered caravel prow pointing along local +X (Tagus river with yaw -1.3082) from vertical stern slab at x=-15 to prow at x=+17.5, two sloping ledge rows per side with stylised sculpted figures (40 flank figures + Henry the Navigator at prow), Order of Christ cross motifs and ground compass-rose medallion.',
    references: [
      {
        title: 'Monument to the Discoveries - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Monument_to_the_Discoveries',
      },
      {
        title: 'Henry the Navigator (prow figure) - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Henry_the_Navigator',
      },
    ],
    build(b) {
      const stone = LIME,
        trim = LIME_TRIM,
        shade = LIME_SHADE;
      const x0 = -15,
        x1 = 17.5,
        yBase = 2.2;
      const wb0 = 10.4,
        wb1 = 1.55,
        wt0 = 7.4,
        wt1 = 0.95,
        yt0 = 52.0,
        yt1 = 15.5;

      const halfW = (x, y) => {
        const tx = (x - x0) / (x1 - x0);
        const wb = wb0 + (wb1 - wb0) * tx,
          wt = wt0 + (wt1 - wt0) * tx,
          yt = yt0 + (yt1 - yt0) * tx;
        const ty = (y - yBase) / (yt - yBase);
        return wb + (wt - wb) * ty;
      };

      // Stepped limestone plinth and prow platform (all grounded at y = 0).
      b.translate(1.5, 0, 0, () => {
        b.box(43, 1.1, 27, shade);
        b.translate(0, 1.1, 0, () => b.box(41, 1.1, 25, stone));
      });
      // Caravel bowsprit prow platform steps extending toward river (+X).
      b.translate(20.5, 0, 0, () => {
        b.box(9, 1.1, 15, shade);
        b.translate(0, 1.1, 0, () => b.box(7.5, 1.1, 11, stone));
      });

      // Main caravel wedge slab: vertical stern face at x0, sharp taper to prow at x1.
      const interior = [-2, 16, 0];
      const A = [x0, yBase, -wb0],
        B = [x0, yBase, wb0],
        C1 = [x0, yt0, wb0 * 0 + wt0],
        D = [x0, yt0, -wt0];
      const A2 = [x1, yBase, -wb1],
        B2 = [x1, yBase, wb1],
        C2 = [x1, yt1, wt1],
        D2 = [x1, yt1, -wt1];
      quadOut(b, A, B, C1, D, interior, stone); // stern back face (-X)
      quadOut(b, A2, B2, C2, D2, interior, stone); // prow front face (+X)
      quadOut(b, B, B2, C2, C1, interior, stone); // +Z lateral face
      quadOut(b, A, A2, D2, D, interior, stone); // -Z lateral face
      quadOut(b, D, C1, C2, D2, interior, LIME_TRIM); // sloping top deck/roof face
      // Crisp stone coping along stern top and sloping ridge spine.
      b.beam([x0 - 0.1, yt0 + 0.2, -wt0 - 0.3], [x0 - 0.1, yt0 + 0.2, wt0 + 0.3], 1.0, trim);
      b.beam([x0, yt0 + 0.15, 0], [x1, yt1 + 0.15, 0], 0.75, trim);

      // Two sculpted figure ledge rows per lateral face + figures.
      for (const s of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          const frac = row === 0 ? 0.62 : 0.38;
          const count = row === 0 ? 11 : 9;
          const pts = [];
          for (let i = 0; i < count; i++) {
            const t = i / (count - 1);
            const x = x0 + 1.4 + t * (x1 - x0 - 4.2);
            const yt = yt0 + (yt1 - yt0) * ((x - x0) / (x1 - x0));
            const y = yBase + (yt - yBase) * frac + (row === 1 ? 1.6 : 0);
            const z = s * (halfW(x, y) + 0.55);
            pts.push([x, y, z]);
            // Figure stands on ledge block backed into the sloped stone face.
            b.translate(x, y, z - s * 0.2, () => b.box(1.7, 0.55, 1.5, shade));
            b.translate(x, y + 0.5, z - s * 0.25, () => {
              b.rotateY(s > 0 ? 0.18 : Math.PI - 0.18, () =>
                b.figure(2.9 + (i % 3) * 0.18, i % 2 ? trim : stone),
              );
            });
          }
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i],
              p1 = pts[i + 1];
            b.beam(
              [p0[0], p0[1] - 0.25, p0[2] - s * 0.15],
              [p1[0], p1[1] - 0.25, p1[2] - s * 0.15],
              0.72,
              shade,
            );
          }
        }
        // Large Cross of the Order of Christ relief high on each lateral stern face.
        const cx = -9.2,
          cy = 37.5;
        const cz = s * (halfW(cx, cy) + 0.12);
        b.translate(cx, cy - 3.2, cz, () =>
          b.rotateY(s > 0 ? 0 : Math.PI, () => b.rotateX(-0.42, () => orderCrossLocal(b, 7.6, trim))),
        );
        // Decorative moulded border lines along the stern slab lateral edge.
        b.beam([x0 + 0.3, 6, s * (wb0 - 0.05)], [x0 + 0.3, yt0 - 0.8, s * (wt0 - 0.05)], 0.55, trim);
      }

      // Stern back face (-X) monumental cross relief and vertical rib pilasters.
      b.translate(x0 - 0.08, 32, 0, () =>
        b.rotateY(-Math.PI / 2, () => {
          b.translate(0, 0, 0, () => orderCrossLocal(b, 10.5, trim));
          for (const off of [-6.8, 6.8]) b.translate(off, -23, 0, () => b.box(0.9, 46, 0.5, trim));
        }),
      );

      // Stern crown slab rising to ~55.2 m and cross finial to ~56.8 m.
      b.translate(x0 - 0.4, yt0 - 1.0, 0, () => {
        b.box(4.2, 1.4, wt0 * 2 + 0.6, trim);
        b.translate(0, 1.4, 0, () => b.box(2.2, 1.8, 3.2, stone));
        b.translate(0, 3.2, 0, () => b.cross(1.6, trim));
      });

      // Henry the Navigator standing on the high prow bow, holding the caravel/cross emblem.
      b.translate(x1 + 1.4, yBase, 0, () => {
        // Prow beak block supporting the explorer pedestal.
        b.box(4.6, 11.6, 4.2, stone);
        b.translate(0, 11.6, 0, () => {
          b.box(5.2, 0.6, 4.8, trim);
          b.translate(0, 0.6, 0, () => {
            b.figure(7.6, trim);
            // Navigator's raised cross staff in right hand.
            b.translate(1.55, 4.4, 0.35, () => {
              b.box(0.22, 4.6, 0.22, shade);
              b.translate(0, 4.0, 0, () => b.box(1.2, 0.24, 0.24, shade));
            });
          });
        });
      });
      // Small heraldic shields flanking the prow beak.
      for (const s of [-1, 1])
        b.translate(x1 - 1.2, 6.0, s * 2.05, () =>
          b.rotateY(s > 0 ? 0 : Math.PI, () => b.box(1.1, 2.2, 0.25, C.cream)),
        );

      // Portuguese pavement compass rose medallion in front of prow (grounded y=0..0.32).
      b.translate(29.5, 0, 0, () => {
        b.cylinder(7.4, 0.32, 32, trim);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          b.rotateY(a, () => {
            b.translate(3.9, 0.28, 0, () =>
              b.box(5.4, 0.12, k % 2 === 0 ? 0.95 : 0.5, k % 2 === 0 ? shade : C.sandstoneDark),
            );
          });
        }
        b.cylinder(1.5, 0.4, 16, C.sandstoneDark);
      });
    },
  },
  {
    id: 'sao-jorge-castle',
    cityId: 'lisbon-tagus-centre',
    position: [3542.06, -1257.95],
    yaw: 0.9968,
    camYaw: 1.7468,
    frontYaw: 1.7468,
    scaleNote:
      'Castelo de São Jorge citadel (~168 x 150 m rocky escarpment footprint): irregular 9-sided curtain-wall circuit with crenellations and 9 crenellated square towers (heights 27-32 m above base, 34 m watchtower) rising from a faceted rocky hill base (10.5 m escarpment), courtyard palace/keep buildings inside. Not a solid box.',
    references: [
      { title: 'São Jorge Castle - Wikipedia', url: 'https://en.wikipedia.org/wiki/S%C3%A3o_Jorge_Castle' },
      {
        title: 'Castelo (Lisbon castle hill parish context) - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Castelo_(Lisbon)',
      },
    ],
    build(b) {
      const stone = LIME_SHADE,
        trim = LIME_TRIM,
        wallStone = C.sandstone;
      // Irregular hilltop citadel perimeter (local XZ, metres).
      const poly = [
        [-62, -48],
        [-12, -66],
        [44, -60],
        [74, -24],
        [68, 30],
        [30, 64],
        [-30, 62],
        [-72, 26],
        [-76, -16],
      ];
      // Faceted rocky hill base widening by 9.5 m toward ground (y=0) up to terrace at y=10.5.
      polyPrism(b, poly, 0, 10.5, C.sandstoneDark, { topCol: C.sandstone, spread: 9.5 });

      // Rocky outcrop facets and boulders embedded along lower slopes (grounded at y=0).
      const rockCols = [C.sandstoneDark, C.tanDark, C.brown, C.sandstone];
      for (let i = 0; i < poly.length; i++) {
        const p0 = poly[i],
          p1 = poly[(i + 1) % poly.length];
        for (let k = 0; k < 4; k++) {
          const t = (k + 0.5) / 4;
          const x = p0[0] + (p1[0] - p0[0]) * t,
            z = p0[1] + (p1[1] - p0[1]) * t;
          const len = Math.hypot(x, z) || 1;
          const ox = x + (x / len) * 7.5,
            oz = z + (z / len) * 7.5;
          const h = 3.2 + ((i * 7 + k * 3) % 5) * 0.85;
          b.translate(ox, 0, oz, () =>
            b.rotateY((i * 0.9 + k * 1.3) % Math.PI, () =>
              b.box(5.6, h, 4.6, rockCols[(i + k) % rockCols.length]),
            ),
          );
          b.translate(ox * 0.985, 0, oz * 0.985, () =>
            b.rotateY(k * 0.8 + i * 0.4, () =>
              b.pyramid(4.6, h + 1.6, 4.0, rockCols[(i + k + 1) % rockCols.length]),
            ),
          );
        }
      }

      // Curtain walls between towers: masonry from y=4 (embedded in rock) to y=20.6 with battlements.
      for (let i = 0; i < poly.length; i++) {
        wallBetween(b, poly[i], poly[(i + 1) % poly.length], 4.6, 4.0, 20.6, wallStone, {
          merlonH: 1.85,
          spacing: 3.2,
        });
      }

      // Nine square towers at the polygon corners with varied heights and the keep/watchtower accent.
      const towerTops = [27.0, 28.5, 32.0, 28.0, 30.5, 26.8, 28.8, 27.5, 29.6];
      const towerSizes = [10.6, 10.8, 12.4, 10.8, 11.4, 10.6, 11.2, 10.8, 11.6];
      for (let i = 0; i < poly.length; i++) {
        const [tx, tz] = poly[i];
        const W = towerSizes[i],
          H = towerTops[i];
        b.translate(tx, 0, tz, () => {
          b.box(W + 1.2, 2.0, W + 1.2, C.sandstoneDark);
          b.box(W, H, W, wallStone);
          b.translate(0, H - 1.3, 0, () => b.box(W + 0.8, 0.65, W + 0.8, trim));
          b.translate(0, H, 0, () => b.parapet(W + 0.2, W + 0.2, 1.25, 0.8, wallStone, { merlons: true }));
          // Corner quoins and narrow arrow-slit windows on the four faces.
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * (W / 2 - 0.35), 2.0, sz * (W / 2 - 0.35), () => b.box(0.9, H - 2, 0.9, trim));
          for (let f = 0; f < 4; f++) {
            b.rotateY((f * Math.PI) / 2, () => {
              for (const off of [-2.1, 2.1]) {
                b.translate(off, 14.5, W / 2, () => b.box(0.45, 2.4, 0.24, C.dark));
                b.translate(off, 22.5, W / 2, () => b.box(0.55, 2.6, 0.24, C.dark));
              }
            });
          }
        });
      }

      // Inner alcáçova palace and keep/cistern buildings inside the courtyard (not touching curtain walls).
      const innerHouse = (x, z, w, d, h, roofH) => {
        b.translate(x, 10.5, z, () => {
          b.box(w, h, d, wallStone);
          b.translate(0, h - 0.5, 0, () => b.box(w + 0.5, 0.5, d + 0.5, trim));
          b.translate(0, h, 0, () => b.hipRoof(w + 0.8, roofH, d + 0.8, C.terracotta));
          const cols = Math.max(2, Math.floor(w / 5));
          for (let c = 0; c < cols; c++) {
            const wx = -w / 2 + ((c + 0.5) * w) / cols;
            b.translate(wx, h * 0.35, d / 2, () => b.box(1.3, 2.2, 0.25, C.dark));
            b.translate(wx, h * 0.35, -d / 2 - 0.01, () => b.box(1.3, 2.2, 0.25, C.dark));
          }
        });
      };
      innerHouse(-18, -12, 30, 15, 11.5, 4.2);
      innerHouse(16, 14, 21, 13, 12.5, 4.6);
      innerHouse(-22, 24, 18, 10, 8.5, 3.4);
      // Courtyard cobbled esplanade patch and small cistern (grounded on terrace at y=10.5).
      b.translate(6, 10.5, -4, () => {
        b.box(26, 0.25, 20, C.stoneLight);
        b.translate(0, 0.25, 0, () => b.cylinder(2.6, 1.3, 10, trim, { capTop: false }));
      });
    },
  },
  {
    id: 'lisbon-cathedral',
    cityId: 'lisbon-tagus-centre',
    position: [3594.73, -801.77],
    yaw: 0,
    camYaw: -1.05,
    frontYaw: -1.5708,
    scaleNote:
      'Sé de Lisboa (~58 x 36 m): fortress-like Romanesque west facade facing local -X (west) with twin square crenellated bell towers (~31 m caps), rose window, crenellated gable and nested round-arch portal; terracotta-pitched nave and aisles, transept, crossing lantern (~34 m), east octagonal apse and north cloister wing.',
    references: [
      { title: 'Lisbon Cathedral - Wikipedia', url: 'https://en.wikipedia.org/wiki/Lisbon_Cathedral' },
      {
        title: 'Romanesque architecture (Portuguese Romanesque context) - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Romanesque_architecture',
      },
    ],
    build(b) {
      const stone = LIME_SHADE,
        light = LIME,
        trim = C.stoneLight,
        cream = LIME_TRIM;

      // West twin bell towers (front faces at x = -24, centred on x = -19.4, z = +/-10.4).
      const tw = 8.8,
        towerH = 27.0;
      for (const tz of [-10.4, 10.4]) {
        b.translate(-19.4, 0, tz, () => {
          b.box(tw + 0.7, 1.4, tw + 0.7, stone);
          b.box(tw, towerH, tw, light);
          for (const y of [8.6, 15.4, 23.8]) b.translate(0, y, 0, () => b.box(tw + 0.4, 0.5, tw + 0.4, trim));
          // Corner pilaster buttresses.
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * (tw / 2 - 0.3), 0, sz * (tw / 2 - 0.3), () =>
                b.box(1.0, towerH + 0.2, 1.0, trim),
              );
          // Paired Romanesque belfry openings on all four faces.
          for (let f = 0; f < 4; f++) {
            b.rotateY((f * Math.PI) / 2, () => {
              for (const ox of [-1.35, 1.35]) {
                archWin(b, ox, 17.2, tw / 2, 0, 1.15, 4.4, trim, C.dark);
                archWin(b, ox, 24.2, tw / 2, 0, 1.05, 2.2, trim, C.dark);
              }
              archWin(b, 0, 4.0, tw / 2, 0, 1.1, 3.0, trim, C.glassDark);
            });
          }
          // Crenellated parapet and pyramidal roof cap inside battlements.
          b.translate(0, towerH, 0, () => {
            b.parapet(tw + 0.4, tw + 0.4, 1.3, 0.75, light, { merlons: true });
            b.pyramid(tw - 1.4, 4.4, tw - 1.4, C.tileRed);
            b.translate(0, 4.3, 0, () => b.cross(1.7, cream));
          });
        });
      }

      // Fortress-like central west facade mass between towers (x = -24.2 .. -15.0).
      b.translate(-19.6, 0, 0, () => {
        b.box(9.2, 20.5, 11.8, light);
        // Triangular west gable rising above facade.
        b.translate(0, 20.5, 0, () =>
          b.prismGable(12.0, 6.2, 9.6, C.tileRed, { axis: 'z', gableColor: light }),
        );
        b.translate(-4.65, 20.5, 0, () => b.prismGable(11.8, 5.8, 0.6, cream, { axis: 'z' }));
      });
      // Crenellated shoulder parapets flanking gable on west front.
      for (const sz of [-1, 1]) b.translate(-24.1, 20.5, sz * 4.9, () => b.box(1.1, 1.6, 1.2, cream));
      // West facade rose window and triple-nested Romanesque portal on x = -24.2 face.
      b.translate(-24.2, 0, 0, () =>
        b.rotateY(-Math.PI / 2, () => {
          b.translate(0, 15.8, 0, () =>
            discOnZ(b, 0, 0, 3.35, { frame: trim, face: C.glassDark, spokes: 12 }),
          );
          // Rose window decorative ring moulding.
          b.translate(0, 15.8, 0.05, () => {
            for (let k = 0; k < 16; k++) {
              const a = (k / 16) * Math.PI * 2;
              b.translate(Math.cos(a) * 3.75, Math.sin(a) * 3.75, 0, () => b.box(0.5, 0.5, 0.4, cream));
            }
          });
          // Nested round-arch portal archivolts (recessed dark oak doors).
          b.translate(0, 0, 0.2, () =>
            b.archWall(9.6, 9.6, 0.8, 6.8, 5.6, 2.6, trim, { shape: 'round', segments: 12 }),
          );
          b.translate(0, 0, 0.7, () =>
            b.archWall(7.4, 8.2, 0.7, 5.0, 5.0, 2.2, cream, { shape: 'round', segments: 12 }),
          );
          b.translate(0, 0, 1.05, () =>
            b.archWall(5.4, 7.0, 0.6, 3.4, 4.4, 1.5, light, { shape: 'round', segments: 10 }),
          );
          b.translate(0, 0, 0.4, () => b.box(3.5, 4.7, 0.3, C.brownDark));
          // Portal colonnettes and figure statues flanking arch.
          for (const sx of [-1, 1]) {
            b.translate(sx * 4.3, 0, 0.9, () => b.column(0.32, 5.6, cream, { segments: 8, baseColor: trim }));
            b.translate(sx * 3.1, 9.9, 0.3, () => b.figure(2.2, cream));
          }
        }),
      );

      // Nave (x = -15 .. +16) with high pitched roof and side aisles.
      b.translate(0.5, 0, 0, () => {
        b.box(31, 19.5, 13, light);
        b.translate(0, 19.5, 0, () =>
          b.prismGable(31.6, 7.8, 14.2, C.terracotta, { axis: 'x', gableColor: light }),
        );
        b.translate(0, 12.0, 0, () => b.box(31.4, 0.45, 13.5, trim));
      });
      // Side aisles and lean-to/hip roofs (z = +/-6.5 .. +/-13).
      for (const s of [-1, 1]) {
        b.translate(0.5, 0, s * 9.7, () => {
          b.box(30, 12.4, 6.4, stone);
          b.translate(0, 12.4, 0, () => b.prismGable(30.4, 3.0, 6.8, C.terracotta, { axis: 'x' }));
          b.translate(0, 11.9, 0, () => b.box(30.4, 0.45, 6.8, trim));
        });
        // Aisle buttresses and round-arched Romanesque windows along z = +/-12.9.
        for (let i = 0; i <= 6; i++) {
          const x = -13.5 + (27 * i) / 6;
          b.translate(x, 0, s * 13.1, () => b.box(1.2, 13.4, 1.4, light));
          if (i < 6) {
            const wx = -13.5 + (27 * (i + 0.5)) / 6;
            archWin(b, wx, 4.2, s * 12.9, s > 0 ? 0 : Math.PI, 1.4, 3.8, trim, C.glassDark);
            archWin(b, wx, 14.6, s * 6.5, s > 0 ? 0 : Math.PI, 1.1, 3.0, trim, C.glassDark);
          }
        }
      }

      // Transept arms (x = +11 .. +20, z = -14.6 .. +14.6) and crossing lantern.
      b.translate(15.5, 0, 0, () => {
        b.box(9.0, 18.6, 29.2, light);
        b.translate(0, 18.6, 0, () =>
          b.prismGable(9.4, 6.0, 29.6, C.terracotta, { axis: 'z', gableColor: light }),
        );
        for (const s of [-1, 1]) {
          b.translate(0, 17.8, s * 14.5, () => b.box(9.6, 1.2, 0.6, trim));
          archWin(b, 0, 9.0, s * 14.6, s > 0 ? 0 : Math.PI, 2.0, 4.8, trim, C.glassDark);
        }
        // Crossing lantern drum and small dome.
        b.translate(0, 21.5, 0, () => {
          b.cylinder(4.8, 6.2, 8, light);
          b.translate(0, 6.2, 0, () => {
            b.cylinder(5.3, 0.6, 8, cream);
            b.translate(0, 0.6, 0, () => {
              b.dome(4.9, 3.4, 12, C.terracotta);
              b.translate(0, 3.4, 0, () => b.cross(2.2, cream));
            });
          });
          for (let k = 0; k < 4; k++) {
            b.rotateY((k * Math.PI) / 2, () =>
              b.translate(0, 2.0, 4.6, () => b.box(1.2, 3.2, 0.3, C.glassDark)),
            );
          }
        });
      });

      // Octagonal east apse (flat faces along local axes) and choir connection.
      const apsePts = octagonPts(24.2, 0, 8.8);
      polyPrism(b, apsePts, 0, 15.2, light);
      polyPrism(b, octagonPts(24.2, 0, 8.95), 13.6, 15.3, trim);
      // Pyramidal/hip apse roof cap via scaled octagon cone approximated with cylinder rTop small.
      b.translate(24.2, 15.3, 0, () => b.cylinder(9.2, 5.2, 8, C.tileRed, { rTop: 0.6 }));
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const wx = 24.2 + Math.cos(a) * 8.8,
          wz = Math.sin(a) * 8.8;
        archWin(b, wx, 5.0, wz, Math.atan2(Math.cos(a), Math.sin(a)), 1.35, 3.8, trim, C.glassDark);
      }

      // North cloister quadrangle (z = -13 .. -20, x = -12 .. +10) with courtyard opening.
      b.translate(-1, 0, -16.6, () => {
        b.box(22, 8.8, 7.2, stone);
        b.translate(0, 8.8, 0, () => b.prismGable(22.4, 2.6, 7.8, C.terracotta));
        for (let i = -4; i <= 4; i++) {
          b.translate(i * 2.2, 0, -3.6, () => b.box(1.1, 4.2, 0.3, C.dark));
        }
      });
    },
  },
  {
    id: 'praca-do-comercio',
    cityId: 'lisbon-tagus-centre',
    position: [3288.77, -558.74],
    yaw: -1.4675,
    camYaw: -0.7175,
    frontYaw: 0.1033,
    scaleNote:
      'Praça do Comércio ensemble (~174 m square width, ~129 m deep U opening toward local +X = Tagus river under placement yaw -1.4675): three yellow ochre arcaded wings with terracotta hip roofs, statue balustrades, ornate north Rua Augusta Arch (~32 m) at local x=-77 and central bronze equestrian statue of D. José I. Compact bounds avoid Lisbon Cathedral ~391 m east-north-east.',
    references: [
      {
        title: 'Commerce Square (Praça do Comércio) - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Commerce_Square',
      },
      {
        title: 'Rua Augusta Arch (Lisbon triumphal arch context) - Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Rua_Augusta',
      },
    ],
    build(b) {
      const yellow = C.ochreLight,
        yellowTrim = C.ochrePale,
        roofCol = C.terracotta,
        recess = C.shadow;

      // Limestone cobble square paving (y = 0 .. 0.28) grounding the entire U ensemble.
      b.translate(-20, 0, 0, () => b.box(128.6, 0.28, 174.6, C.stoneLight));

      // Generic yellow arcaded wing centred at current origin; length along X, depth D along Z,
      // inner courtyard facade at local z = +D/2.
      const arcadeWing = (length, D) => {
        const bays = Math.round(length / 7.2);
        const bayW = length / bays;
        const wallH = 15.2;
        // Yellow masonry body above ground arcade and solid core behind ground arches.
        b.translate(0, 0.2, 0, () => {
          b.box(length, wallH, D - 1.0, yellow);
        });
        b.translate(0, 0.2, -0.4, () => b.box(length - 1.0, 5.6, D - 3.6, recess));
        for (const side of [1, -1]) {
          b.rotateY(side > 0 ? 0 : Math.PI, () => {
            const zFace = D / 2 - 0.15;
            // Ground-floor round-arched arcade bays with piers and yellow stone surrounds.
            for (let i = 0; i < bays; i++) {
              const x = -length / 2 + (i + 0.5) * bayW;
              b.translate(x, 0.2, zFace - 0.2, () =>
                b.archWall(bayW + 0.06, 5.7, 0.85, Math.min(3.7, bayW - 2.4), 3.2, 1.35, yellowTrim, {
                  shape: 'round',
                  segments: 10,
                }),
              );
            }
            // Continuous arcade string course and roof cornice + white parapet balustrade.
            b.translate(0, 5.85, zFace - 0.1, () => b.box(length, 0.48, 0.95, yellowTrim));
            b.translate(0, wallH - 0.35, zFace - 0.1, () => b.box(length + 0.3, 0.65, 1.15, yellowTrim));
            // Upper storeys: two rows of framed windows with pilaster strips and small balconies.
            for (let i = 0; i < bays; i++) {
              const x = -length / 2 + (i + 0.5) * bayW;
              b.translate(x, 7.5, zFace, () => winLocal(b, 1.75, 2.5, yellowTrim, C.glassDark));
              b.translate(x, 11.5, zFace, () => winLocal(b, 1.65, 2.35, yellowTrim, C.glassDark));
              b.translate(x, 6.75, zFace + 0.22, () => b.box(2.6, 0.55, 0.25, C.dark));
              if (i <= bays) {
                const px = -length / 2 + i * bayW;
                b.translate(px, 6.35, zFace, () => b.box(0.48, wallH - 6.35, 0.3, yellowTrim));
              }
            }
            // Balustrade rail and roofline statues.
            b.translate(0, wallH + 0.25, zFace - 0.1, () => {
              b.box(length, 0.2, 0.42, C.cream);
              const statues = Math.floor(length / 14);
              for (let s = 0; s <= statues; s++) {
                const sx = -length / 2 + 3 + (s * (length - 6)) / Math.max(1, statues);
                b.translate(sx, -0.2, 0, () => b.box(1.2, 0.9, 0.9, C.cream));
                b.translate(sx, 0.7, 0, () => b.figure(1.75, C.cream));
              }
            });
          });
        }
        // End wall windows and full hipped terracotta roof (base at wall top).
        b.translate(0, wallH + 0.2, 0, () => b.hipRoof(length + 0.8, 5.0, D + 0.6, roofCol));
      };

      // North wing (Rua Augusta Arch wing): rotate wing local +X onto ensemble +Z and +Z onto +X.
      b.translate(-77, 0, 0, () => b.rotateY(Math.PI / 2, () => arcadeWing(174, 14)));
      // West wing (local +Z side): inner face +Z rotated to -Z by PI rotation.
      b.translate(-13, 0, 80, () => b.rotateY(Math.PI, () => arcadeWing(114, 14)));
      // East wing (local -Z side): inner face +Z already faces ensemble +Z (toward square).
      b.translate(-13, 0, -80, () => arcadeWing(114, 14));

      // Rua Augusta Arch at centre of north wing (x = -77, z = 0), inner face toward local +X (square).
      b.translate(-77, 0, 0, () =>
        b.rotateY(Math.PI / 2, () => {
          // Arch width along local X = 26.4 m, depth along local Z = 14.8 m.
          const D = 14.8;
          // Central bay and two side bays with contiguous piers.
          b.archWall(12.4, 17.8, D, 7.0, 9.4, 3.5, yellow, {
            shape: 'round',
            segments: 14,
            trimColor: yellowTrim,
          });
          for (const sx of [-1, 1]) {
            b.translate(sx * 9.6, 0.2, 0, () =>
              b.archWall(6.8, 17.8, D, 3.9, 6.4, 1.95, yellow, {
                shape: 'round',
                segments: 10,
                trimColor: yellowTrim,
              }),
            );
          }
          // Recessed coffered soffit side pilasters and triumphal cornice bands.
          b.translate(0, 0.2, 0, () => {
            for (const sx of [-1, 1]) {
              b.translate(sx * 12.4, 0, 0, () => b.box(1.4, 17.8, D + 0.7, yellowTrim));
            }
          });
          // Entablature, frieze and attic storey.
          b.translate(0, 17.8, 0, () => {
            b.box(28.2, 0.85, D + 1.2, yellowTrim);
            b.translate(0, 0.85, 0, () => b.box(27.0, 3.4, D - 0.2, yellow));
            b.translate(0, 4.25, 0, () => b.box(27.8, 0.7, D + 0.6, yellowTrim));
            // Relief frieze figures and coat-of-arms medallion on both faces.
            for (const s of [1, -1]) {
              b.rotateY(s > 0 ? 0 : Math.PI, () => {
                const zf = D / 2 + 0.05;
                for (let k = -5; k <= 5; k++) {
                  b.translate(k * 2.15, 1.05, zf - 0.2, () => b.box(1.4, 1.9, 0.45, yellowTrim));
                }
                b.translate(0, 6.2, zf - 0.2, () =>
                  discOnZ(b, 0, 0, 1.45, { frame: yellowTrim, face: C.goldDark, depth: 0.4 }),
                );
              });
            }
            // Upper crown tier with sculptural group of Glory and flanking allegorical statues (~32 m top).
            b.translate(0, 4.95, 0, () => {
              b.box(17.6, 4.3, D - 2.4, yellow);
              b.translate(0, 4.3, 0, () => {
                b.box(18.6, 0.65, D - 1.6, yellowTrim);
                b.translate(0, 0.65, 0, () => {
                  b.translate(0, 0, 0, () => b.figure(4.2, C.cream));
                  for (const sx of [-1, 1]) {
                    b.translate(sx * 4.2, 0, 0, () => {
                      b.box(2.2, 0.9, 2.0, yellowTrim);
                      b.translate(0, 0.9, 0, () => b.figure(3.0, C.cream));
                    });
                  }
                });
              });
            });
            // Corner attic statue groups (Vasco da Gama, Pombal, etc.) and flanking trophies.
            for (const sx of [-1, 1]) {
              b.translate(sx * 10.8, 4.95, 0, () => {
                b.box(2.6, 1.1, 5.2, yellowTrim);
                for (const sz of [-1.5, 1.5]) {
                  b.translate(0, 1.1, sz, () => b.figure(3.3, C.cream));
                }
              });
              // Free-standing fluted columns framing the arch on inner face.
            }
            // Classical paired columns on inner and outer arch facades.
            for (const face of [-1, 1]) {
              for (const cx of [-6.3, -3.9, 3.9, 6.3, -12.0, 12.0]) {
                b.translate(cx, -12.9, face * (D / 2 + 0.25), () => {
                  b.box(1.15, 12.7, 0.75, yellowTrim);
                });
              }
            }
          });
        }),
      );

      // Central equestrian statue of King José I (local x = -12, z = 0) facing local +X (river).
      b.translate(-12, 0.28, 0, () => {
        // Pedestal: stepped marble base and inscription die.
        b.box(7.6, 1.0, 6.4, C.stoneLight);
        b.translate(0, 1.0, 0, () => b.box(6.4, 0.7, 5.4, C.cream));
        b.translate(0, 1.7, 0, () => {
          b.box(5.4, 3.6, 4.2, C.stoneLight);
          b.translate(0, 3.6, 0, () => b.box(6.0, 0.6, 4.8, C.cream));
          // Bronze equestrian group on plinth top (y = 5.9), horse facing +X.
          b.translate(0, 5.9, 0, () => {
            const bronze = C.bronzeDark,
              patina = C.patinaDark;
            // Horse body (length along X), chest, croup and four legs (front right leg raised).
            b.translate(0, 2.4, 0, () => b.box(4.6, 1.65, 1.55, bronze));
            b.translate(1.85, 2.3, 0, () => b.box(1.3, 1.85, 1.6, bronze));
            b.translate(-1.9, 2.35, 0, () => b.box(1.2, 1.7, 1.5, bronze));
            // Legs down to plinth (base y=0).
            b.translate(1.65, 0, -0.52, () => b.box(0.42, 2.6, 0.42, bronze));
            b.translate(-1.75, 0, -0.5, () => b.box(0.44, 2.5, 0.44, bronze));
            b.translate(-1.75, 0, 0.52, () => b.box(0.44, 2.5, 0.44, bronze));
            // Raised foreleg angled forward.
            b.beam([1.85, 2.5, 0.52], [2.95, 1.45, 0.52], 0.42, bronze);
            // Neck, head and tail.
            b.beam([1.8, 3.1, 0], [2.75, 4.65, 0], 1.05, bronze);
            b.beam([2.75, 4.65, 0], [3.65, 4.1, 0], 0.72, bronze);
            b.beam([-2.35, 3.0, 0], [-2.95, 0.9, 0], 0.48, patina);
            // Rider torso, head and arm extended in royal gesture.
            b.translate(-0.25, 3.95, 0, () => {
              b.box(0.95, 1.45, 0.85, patina);
              b.translate(0, 1.45, 0, () => b.cylinder(0.34, 0.68, 8, bronze));
              b.beam([0.35, 1.25, 0.35], [1.25, 1.95, 0.42], 0.3, bronze);
            });
          });
        });
      });
    },
  },
];
