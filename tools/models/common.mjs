/**
 * Shared architectural helpers for curated landmark specs.
 * All geometry is metre-unit, Y-up, local origin at ground-level footprint centre.
 * Unless stated otherwise a helper's placement is relative to the caller's current transform stack.
 */
import { C, ModelBuilder, hipRoofSurfaceY, hipRoofSurfaceYZ } from '../model-primitives.mjs';

export { C, hipRoofSurfaceY, hipRoofSurfaceYZ, ModelBuilder };

/** World (wx, wz) -> model-local [lx, lz] given model origin (ox, oz) and model yaw. */
export function toLocal(wx, wz, ox, oz, yaw) {
  const dx = wx - ox,
    dz = wz - oz;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [Number((dx * c - dz * s).toFixed(3)), Number((dx * s + dz * c).toFixed(3))];
}

/**
 * Disc (rose window or clock) flush on a wall whose outward normal is local +z.
 * Centre is (0, y, z); cylinder body extends from z outward by `depth`. Hands sit in front of the glass.
 */
export function discOnZ(
  b,
  z,
  y,
  radius,
  { frame = C.stoneLight, face = C.glassDark, depth = 0.45, hands = false, spokes = 0 } = {},
) {
  b.translate(0, y, z, () => {
    b.rotateX(Math.PI / 2, () => {
      b.cylinder(radius, depth, 24, frame, { capTop: true, capBottom: false });
      b.translate(0, depth * 0.45, 0, () =>
        b.cylinder(radius * 0.8, depth * 0.75, 24, face, { capTop: true, capBottom: false }),
      );
    });
    const frontZ = depth * 1.2 + 0.06;
    if (hands) {
      b.translate(0, 0, frontZ, () => {
        thisHand(b, radius);
      });
    }
    if (spokes > 0) {
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        b.beam(
          [0, 0, frontZ - 0.02],
          [Math.cos(a) * radius * 0.78, Math.sin(a) * radius * 0.78, frontZ - 0.02],
          radius * 0.09,
          frame,
        );
      }
    }
  });
}

function thisHand(b, radius) {
  // Vertical minute hand (base at centre) and shorter angled hour hand, both proud of the dial face.
  b.box(radius * 0.11, radius * 0.68, 0.14, C.dark);
  b.translate(0, 0, 0.04, () => b.box(radius * 0.48, radius * 0.11, 0.14, C.dark));
}

/** Backwards-compatible helpers matching original signatures. */
export function roseWindow(b, z, y, radius, frameColor = C.stoneLight, glassColor = C.glass) {
  discOnZ(b, z, y, radius, { frame: frameColor, face: glassColor, depth: 0.45, spokes: 8 });
}

export function rose(b, z, y, radius, frame = C.stoneLight, glass = C.glass) {
  discOnZ(b, z, y, radius, { frame, face: glass, depth: 0.45, spokes: 8 });
}

export function clockFace(b, z, y, radius, frameColor = C.gold, faceColor = C.cream) {
  discOnZ(b, z, y, radius, { frame: frameColor, face: faceColor, depth: 0.4, hands: true });
}

/**
 * Four clock faces on the four sides of a square tower or cupola centred on current X/Z.
 * y is the clock centre height relative to the current transform, extent is the distance from
 * the tower centre to each wall face. Use extent = towerHalfWidth + 0.03 so the disc sits on the wall.
 */
export function clock4(b, y, extent, radius, frame = C.gold, face = C.cream) {
  for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.rotateY(rot, () => clockFace(b, extent, y, radius, frame, face));
  }
}

export function octagonCap(b, r, h, col) {
  b.cylinder(r, h, 8, col);
}

/** Gothic tower shaft + octagonal lantern + pointed spire + cross. x,z is tower centre; topY is absolute local y. */
export function gothicSpire(b, x, z, baseY, width, topY, bodyCol, roofCol, accent = C.stoneLight) {
  b.translate(x, 0, z, () => {
    const shaftH = Math.max(2, topY - baseY - (topY - baseY) * 0.3);
    b.translate(0, baseY, 0, () => {
      b.box(width, shaftH, width, bodyCol);
      // Corner buttress pinnacles and window lancets on shaft.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.translate(sx * width * 0.47, 0, sz * width * 0.47, () =>
            b.box(width * 0.14, shaftH + 1.5, width * 0.14, accent),
          );
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
        b.rotateY(rot, () =>
          b.translate(0, shaftH * 0.45, width * 0.5 + 0.02, () =>
            b.box(width * 0.28, shaftH * 0.36, 0.24, C.glassDark),
          ),
        );
      const topOfShaft = shaftH;
      b.translate(0, topOfShaft, 0, () => {
        b.box(width + 1.2, 1.1, width + 1.2, accent);
        b.translate(0, 1.1, 0, () => {
          const lanternH = Math.max(3, (topY - baseY - shaftH) * 0.3);
          b.cylinder(width * 0.55, lanternH, 8, bodyCol);
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
            b.rotateY(rot, () =>
              b.translate(0, lanternH * 0.22, width * 0.54, () =>
                b.box(width * 0.2, lanternH * 0.55, 0.3, C.glassDark),
              ),
            );
          b.translate(0, lanternH, 0, () => {
            const coneH = Math.max(2, topY - baseY - shaftH - lanternH - 2.5);
            b.cylinder(width * 0.58, coneH, 8, roofCol, { rTop: 0.12 });
            for (const [cx, cz] of [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ])
              b.translate(cx * width * 0.42, 0, cz * width * 0.42, () =>
                b.cylinder(width * 0.08, 3.5, 6, roofCol, { rTop: 0.04 }),
              );
            b.translate(0, coneH, 0, () => b.cross(2.2, C.gold));
          });
        });
      });
    });
  });
}

/** Square shaft from local y=0 to shaftTopY (= baseY for legacy signature) then lantern + spire reaching topY. */
export function pointedSpire(b, x, z, baseY, radius, topY, bodyCol, roofCol) {
  b.translate(x, 0, z, () => {
    const shaftH = Math.max(2, baseY);
    b.box(radius * 2, shaftH, radius * 2, bodyCol);
    for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
      b.rotateY(rot, () =>
        b.translate(0, shaftH * 0.4, radius + 0.02, () =>
          b.box(radius * 0.5, shaftH * 0.34, 0.24, C.glassDark),
        ),
      );
    b.translate(0, shaftH, 0, () => {
      const h = Math.max(4, topY - shaftH);
      b.box(radius * 2.15, 0.9, radius * 2.15, C.stoneLight);
      const lanternH = Math.max(1.5, h * 0.24);
      b.translate(0, 0.9, 0, () => {
        b.cylinder(radius * 0.88, lanternH, 8, bodyCol);
        b.translate(0, lanternH, 0, () => {
          const coneH = Math.max(2, h - 0.9 - lanternH - 1.8);
          b.cylinder(radius * 1.02, coneH, 8, roofCol, { rTop: 0.08 });
          b.translate(0, coneH, 0, () => b.cross(1.8, C.gold));
        });
      });
    });
  });
}

/** Buttress piers on both sides of a wall running along local x of given length. */
export function buttressRow(b, length, count, height, halfDepth, col = C.stoneLight) {
  for (let i = 0; i <= count; i++) {
    const x = -length / 2 + (length * i) / count;
    for (const side of [-1, 1]) {
      b.translate(x, 0, side * halfDepth, () => {
        b.box(1.0, height, 1.4, col);
        b.translate(0, height, 0, () => b.cylinder(0.55, 2.2, 6, col, { rTop: 0.06 }));
      });
    }
  }
}

/** Narrow Gothic windows along local x sides, flush on wall at ±halfDepth. */
export function narrowGothicWindows(b, length, count, y, winH, halfDepth, winW = 1.5) {
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + ((i + 0.5) * length) / count;
    for (const side of [-1, 1]) {
      b.translate(x, y, side * (halfDepth + 0.04), () => {
        b.box(winW, winH, 0.24, C.glassDark);
        b.translate(0, winH, 0, () => b.prismGable(winW, 1.0, 0.26, C.glassDark));
      });
    }
  }
}

/** Stepped gable facade ornament on the +z face (width w, total height h above current y, depth d). */
export function steppedGable(b, w, h, d, col) {
  const steps = 5;
  for (let i = 0; i < steps; i++) {
    const sw = w * (1 - i / (steps + 0.4));
    b.translate(0, i * (h / steps), 0, () => b.box(sw, h / steps + 0.06, d, col));
  }
}

/** Twisted dragon-tail corkscrew spire on a square brick tower base starting at local y = y0. */
export function twistedSpire(b, y0, height, radius, col) {
  b.translate(0, y0, 0, () => {
    b.cylinder(radius * 0.52, height * 0.86, 10, C.patinaDark, { rTop: radius * 0.14 });
  });
  // Two helical intertwined strands rendered with overlapping beams for a continuous corkscrew silhouette.
  for (let strand = 0; strand < 4; strand++) {
    const steps = 44;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps,
        t1 = (i + 1) / steps;
      const a0 = (strand * Math.PI) / 2 + t0 * Math.PI * 5.2;
      const a1 = (strand * Math.PI) / 2 + t1 * Math.PI * 5.2;
      const r0 = radius * (0.95 - t0 * 0.8);
      const r1 = radius * (0.95 - t1 * 0.8);
      b.beam(
        [Math.cos(a0) * r0, y0 + t0 * height * 0.9, Math.sin(a0) * r0],
        [Math.cos(a1) * r1, y0 + t1 * height * 0.9, Math.sin(a1) * r1],
        Math.max(0.45, radius * 0.42 * (1 - t0 * 0.5)),
        col,
      );
    }
  }
  // Four dragon-head necks arching outward at the spire foot.
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.5;
    b.translate(Math.cos(a) * radius * 1.1, y0 + 1.5, Math.sin(a) * radius * 1.1, () =>
      b.rotateY(-a, () => b.rotateX(0.55, () => b.box(1.4, 6.5, 1.4, col))),
    );
  }
  b.translate(0, y0 + height * 0.9, 0, () => b.cylinder(0.35, height * 0.1, 6, C.gold, { rTop: 0.08 }));
}

/** External helical staircase winding around a spire (Church of Our Saviour). */
export function helixStairs(b, y0, height, rBottom, rTop, turns) {
  const steps = 110;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = rBottom + (rTop - rBottom) * t;
    // Stone ramp step touching the spire wall, with dark outer balustrade on the outer rim.
    b.translate(Math.cos(a) * r, y0 + t * height, Math.sin(a) * r, () =>
      b.rotateY(-a, () => {
        b.box(r * 0.24, 0.55, 2.1, C.stoneLight);
        b.translate(r * 0.11, 0.5, 0.95, () => b.box(0.35, 1.15, 2.0, C.bronzeDark));
      }),
    );
  }
}

function thisBeam(b, a0, a1, radius, colRim) {
  b.beam(
    [Math.cos(a0) * radius, Math.sin(a0) * radius, 0],
    [Math.cos(a1) * radius, Math.sin(a1) * radius, 0],
    1.6,
    colRim,
  );
}

/** Observation wheel in local X-Y plane with oversized glass capsules visible at diorama scale. */
export function observationWheel(b, hubY, radius, colRim, colCapsule) {
  const segments = 64;
  for (const zOff of [-1.6, 1.6]) {
    b.translate(0, hubY, zOff, () => {
      for (let i = 0; i < segments; i++)
        thisBeam(b, (i / segments) * Math.PI * 2, ((i + 1) / segments) * Math.PI * 2, radius, colRim);
    });
  }
  const capsules = 32;
  for (let i = 0; i < capsules; i++) {
    const a = (i / capsules) * Math.PI * 2;
    const cx = Math.cos(a) * radius;
    const cy = hubY + Math.sin(a) * radius;
    b.beam([0, hubY, 0], [cx, cy, 0], 0.42, C.stoneLight);
    // Oval passenger capsule straddling the rim between the twin rims (width along x tangent-ish, depth along z).
    b.translate(cx, cy - 1.4, 0, () => {
      b.box(3.4, 2.8, 4.2, colCapsule);
      b.translate(0, 0.8, 0, () => b.box(3.55, 1.0, 4.3, C.glassLight));
      b.translate(0, 2.8, 0, () => b.box(2.6, 0.4, 3.2, C.white));
    });
  }
  // Hub axle along z and A-frame legs supporting from the ground (z = -8).
  b.translate(0, hubY - 1.4, -5, () => b.rotateX(Math.PI / 2, () => b.cylinder(3.2, 10, 16, colRim)));
  for (const sx of [-1, 1]) {
    b.translate(sx * 11, 0, -9, () => b.rotateZ(sx * 0.22, () => b.box(3.0, hubY * 1.06, 3.2, C.stoneLight)));
    b.beam([sx * 12, 2, -8], [sx * 2.2, hubY, -1.8], 2.2, C.stoneLight);
  }
  b.box(42, 2.4, 16, C.slateLight);
}

export function glassPyramid(b, halfBase, height, colGlass, colFrame) {
  b.pyramid(halfBase * 2, height, halfBase * 2, colGlass);
  const apex = [0, height, 0];
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const u = (i / 4) * halfBase;
      b.beam([u, 0, side * halfBase], apex, 0.24, colFrame);
      b.beam([side * halfBase, 0, u], apex, 0.24, colFrame);
    }
    for (const t of [0.25, 0.5, 0.75]) {
      const r = halfBase * (1 - t);
      const y = height * t;
      b.beam([-r, y, side * r], [r, y, side * r], 0.2, colFrame);
      b.beam([side * r, y, -r], [side * r, y, r], 0.2, colFrame);
    }
  }
  b.box(0.9, 0.8, 0.9, colFrame);
}

/** Computes an orthographic zoom index framing a model of footprint sx×sz and height height. */
export function autoZoom(sx, sz, height) {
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

/** Windows on all 4 faces of a box centred at current origin with width w (x), height h (y from baseY), depth d (z). */
export function boxWindowGrid(
  b,
  w,
  h,
  d,
  {
    rows = 2,
    colsX = 6,
    colsZ = 4,
    yStart = 2.5,
    rowGap = 4.2,
    winW = 1.6,
    winH = 2.4,
    color = C.glassDark,
    margin = 3,
  } = {},
) {
  for (let r = 0; r < rows; r++) {
    const wy = yStart + r * rowGap;
    if (wy + winH > h - 0.6) continue;
    for (let c = 0; c < colsX; c++) {
      const x = colsX === 1 ? 0 : -w / 2 + margin + ((w - margin * 2) * c) / (colsX - 1);
      b.translate(x, wy, d / 2 - 0.02, () => b.box(winW, winH, 0.26, color));
      b.translate(x, wy, -d / 2 + 0.02, () => b.box(winW, winH, 0.26, color));
    }
    for (let c = 0; c < colsZ; c++) {
      const z = colsZ === 1 ? 0 : -d / 2 + margin + ((d - margin * 2) * c) / (colsZ - 1);
      b.translate(w / 2 - 0.02, wy, z, () => b.box(0.26, winH, winW, color));
      b.translate(-w / 2 + 0.02, wy, z, () => b.box(0.26, winH, winW, color));
    }
  }
}
