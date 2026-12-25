/**
 * Curated Aachen Cathedral (Aachener Dom) specification for the aachen-centre pack.
 * Metre-unit, Y-up, ground datum y = 0. Exact placement [2.44, 0.61], yaw -0.3508 from
 * content/expansion-placements.json. Local origin sits near the ensemble centre.
 *
 * Local orientation (verified against local OSM footprints):
 * - The cathedral axis runs from local (-x, +z) (Westwerk, OSM centroid ~(-22.8, 8.7)) toward
 *   local (+x, -z) (Gothic choir / Chorhalle, OSM centroid ~(18.2, -5.5)).
 * - Palatine Chapel octagon sits near local (-3, 1) inside the tall ribbed octagonal dome; Gothic choir
 *   extends toward +x/-z; tall slender dark west spire rises ~70 m above the westwork.
 */
import { C } from './common.mjs';

const STONE = '#a9a294'; // weathered Aachen limestone/sandstone grey-buff
const STONE_WARM = '#b3aa99'; // warmer ashlar on chapel drum
const STONE_DARK = C.sandstoneDark; // #8d7f6a plinths and weathered courses
const TRIM = C.stoneLight; // #bcb9b0
const TRIM_LIGHT = '#d2cec3';
const ROOF_DARK = '#2f353e'; // steep dark slate roof on choir
const SPIRE_DARK = '#2a3039'; // dark west spire
const DOME_SLATE = '#5d6d80'; // slate grey-blue octagonal chapel dome
const DOME_RIB = '#8c9bad'; // raised slate ribs / copper-grey seams
const GLASS = C.glassDark;

/** Regular octagon flat face placement: face k outward normal at angle k*PI/4 in (cos a, sin a). */
function onOctagonFace(b, rCircum, faceK, fn) {
  const ap = rCircum * Math.cos(Math.PI / 8);
  const a = faceK * (Math.PI / 4);
  b.translate(ap * Math.cos(a), 0, ap * Math.sin(a), () => b.rotateY(Math.PI / 2 - a, () => fn()));
}

/** Arched window on local wall plane z = 0 (outward +z), glass recessed inside a real open arch frame. */
function archedWindow(b, w, h, { frame = TRIM, glass = GLASS, pointed = false, mullions = 2 } = {}) {
  const archRise = pointed ? w * 0.68 : w * 0.5;
  const springY = Math.max(0.8, h - archRise - 0.3);
  b.translate(0, 0, 0.13, () => b.box(w + 0.06, h, 0.1, glass));
  b.translate(0, 0, 0.23, () =>
    b.archWall(w + 0.95, h + 0.55, 0.38, w, springY, archRise, frame, {
      shape: pointed ? 'pointed' : 'round',
      segments: 9,
      trimColor: TRIM_LIGHT,
    }),
  );
  for (let m = 1; m <= mullions; m++) {
    const mx = -w / 2 + (w * m) / (mullions + 1);
    b.translate(mx, 0.15, 0.205, () => b.box(0.14, springY + 0.15, 0.1, TRIM_LIGHT));
  }
  b.translate(0, springY * 0.62, 0.205, () => b.box(w - 0.04, 0.14, 0.1, TRIM_LIGHT));
  b.translate(0, -0.32, 0.24, () => b.box(w + 1.2, 0.32, 0.5, frame));
}

/** Stepped buttress pier with pinnacled cap, placed at (x,z) extending outward along outward angle aOut. */
function buttressPinnacle(b, x, z, aOut, yTopPier, pinnacleH, col = STONE) {
  // rotateY(theta) maps +z to (sin theta, cos theta). Outward unit = (cos aOut, sin aOut)
  // requires sin theta = cos aOut and cos theta = sin aOut -> theta = PI/2 - aOut.
  b.translate(x, 0, z, () =>
    b.rotateY(Math.PI / 2 - aOut, () => {
      // Outward direction is now local +z; pier extends from z = -1.0 to z = +2.6.
      b.box(1.55, yTopPier * 0.55, 3.4, col); // outer lower stage
      b.translate(0, yTopPier * 0.55, -0.45, () => b.box(1.3, yTopPier * 0.45, 2.4, STONE_WARM)); // inner stage
      // Stepped weathering slopes.
      b.translate(0, yTopPier * 0.55 - 0.4, 1.15, () => b.box(1.62, 0.5, 0.9, TRIM));
      const topY = yTopPier;
      b.translate(0, topY, -0.45, () => {
        // Tall Gothic pinnacle with crocketed spirelet.
        b.box(1.15, 2.6, 1.15, TRIM);
        b.translate(0, 2.6, 0, () => b.box(1.4, 0.35, 1.4, TRIM_LIGHT));
        b.translate(0, 2.95, 0, () => b.cylinder(0.68, pinnacleH, 8, col, { rTop: 0.04 }));
        b.translate(0, 2.95 + pinnacleH - 0.3, 0, () => b.box(0.2, 0.75, 0.2, TRIM_LIGHT));
      });
    }),
  );
}

/** Wall bay segment: outer face exactly on chord line, wall thickness extending inward (-z). */
function choirWallBay(b, p0, p1, thickness, wallH, ref, { windows = 1 } = {}) {
  let [ax, az] = p0;
  let [bx, bz] = p1;
  const mx = (ax + bx) * 0.5,
    mz = (az + bz) * 0.5;
  let dx = bx - ax,
    dz = bz - az;
  const L = Math.hypot(dx, dz);
  if ((dx / L) * (mx - ref[0]) + (dz / L) * (mz - ref[1]) < 0) {
    [ax, az] = p1;
    [bx, bz] = p0;
    dx = bx - ax;
    dz = bz - az;
  }
  const rot = Math.atan2(dx, dz);
  b.translate(mx, 0, mz, () =>
    b.rotateY(rot, () => {
      b.translate(0, 1.0, -thickness / 2, () => b.box(L, wallH - 1.0, thickness, STONE));
      // Low sill wall band and upper cornice parapet.
      b.translate(0, 1.0, -thickness / 2, () => b.box(L + 0.05, 3.2, thickness + 0.35, STONE_DARK));
      b.translate(0, wallH - 0.5, 0.12, () => b.box(L + 0.25, 0.7, 0.55, TRIM_LIGHT));
      const bayW = L / windows;
      for (let w = 0; w < windows; w++) {
        const wx = -L / 2 + (w + 0.5) * bayW;
        b.translate(wx, 4.5, 0, () =>
          archedWindow(b, Math.min(3.6, bayW - 1.5), wallH - 8.2, {
            pointed: true,
            mullions: 2,
            frame: TRIM,
          }),
        );
      }
      // Glass panes sit proud of solid backing so lancets read deep blue-black, framed by buttresses.
    }),
  );
}

/** Triangle roof facet whose winding is forced so normal points away from an interior reference point. */
function roofTri(b, p0, p1, p2, interior, col) {
  const ux = p1[0] - p0[0],
    uy = p1[1] - p0[1],
    uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0],
    vy = p2[1] - p0[1],
    vz = p2[2] - p0[2];
  const nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const cx = (p0[0] + p1[0] + p2[0]) / 3 - interior[0],
    cy = (p0[1] + p1[1] + p2[1]) / 3 - interior[1],
    cz = (p0[2] + p1[2] + p2[2]) / 3 - interior[2];
  if (nx * cx + ny * cy + nz * cz >= 0) b.tri(p0, p1, p2, col);
  else b.tri(p0, p2, p1, col);
}

/** Gothic lancet strip on local +z wall plane (outward +z) with pointed glass top and stone frame. */
function lancetStrip(b, x, y, w, h, zPlane, rot) {
  b.translate(x, y, zPlane, () =>
    b.rotateY(rot, () => {
      const headH = w * 0.62;
      const rectH = h - headH;
      b.translate(0, 0, 0.08, () => {
        b.box(w, rectH, 0.16, GLASS);
        b.translate(0, rectH, 0.08, () => b.prismGable(0.16, headH, w, GLASS, { axis: 'z' }));
      });
      for (const s of [-1, 1]) {
        b.translate(s * (w / 2 + 0.15), 0, 0.1, () => b.box(0.28, rectH, 0.28, TRIM));
        b.beam([s * (w / 2 + 0.2), rectH - 0.1, 0.12], [0, h + 0.28, 0.12], 0.28, TRIM);
      }
      b.translate(0, 0.1, 0.18, () => b.box(0.14, rectH * 0.92, 0.12, TRIM_LIGHT));
    }),
  );
}

/** Octagonal Palatine Chapel with lower arcade walls (~30 m wide), tall drum, 8-sided ribbed dome and lantern. */
function palatineChapel(b) {
  const rLow = 16.1; // across flats = 2 * 16.1 * cos(22.5°) = 29.75 m (~30 m)
  // Octagonal stepped plinth grounded at y = 0.
  b.rotateY(Math.PI / 8, () => {
    b.cylinder(rLow + 1.1, 1.2, 8, STONE_DARK);
    b.cylinder(rLow + 0.2, 18.6, 8, STONE_WARM);
  });

  // Lower octagon walls: 3-bay round-arched arcade windows per face.
  for (let k = 0; k < 8; k++) {
    onOctagonFace(b, rLow, k, () => {
      for (const ox of [-4.6, 0, 4.6]) {
        b.translate(ox, 3.4, 0, () => archedWindow(b, 2.35, 6.3, { mullions: 1 }));
      }
      // Arcade frieze / blind arcade below the upper cornice.
      for (const ox of [-5.4, -1.8, 1.8, 5.4]) {
        b.translate(ox, 12.2, 0, () => archedWindow(b, 1.85, 3.8, { mullions: 0 }));
      }
      // Corner colonnettes/pilasters framing each octagon face.
      for (const sx of [-1, 1]) {
        b.translate(sx * 7.15, 1.2, 0.2, () =>
          b.column(0.42, 17.0, TRIM, { baseColor: TRIM_LIGHT, segments: 10 }),
        );
      }
    });
  }

  // Projecting octagonal gallery cornice and parapet at y = 18.6..20.0 m.
  b.rotateY(Math.PI / 8, () => {
    b.cylinder(rLow + 0.75, 1.1, 8, TRIM);
    b.cylinder(rLow - 0.2, 0.55, 8, TRIM_LIGHT);
  });

  // Tall octagonal drum (y = 19.2 to 31.4 m) with tall arched clerestory windows on all 8 faces.
  const rDrum = 14.2;
  b.rotateY(Math.PI / 8, () => b.cylinder(rDrum, 12.2, 8, STONE_WARM));
  for (let k = 0; k < 8; k++) {
    onOctagonFace(b, rDrum, k, () => {
      b.translate(0, 21.0, 0, () => archedWindow(b, 3.3, 8.2, { mullions: 2 }));
      for (const sx of [-1, 1]) {
        b.translate(sx * 5.55, 19.6, 0.18, () =>
          b.column(0.48, 11.2, TRIM, { baseColor: TRIM_LIGHT, segments: 10 }),
        );
      }
      b.translate(0, 30.0, 0.2, () => b.box(11.4, 0.45, 0.42, TRIM_LIGHT));
    });
  }

  // Cornice ring at top of drum (octagonal, aligned with faces).
  b.rotateY(Math.PI / 8, () => {
    b.cylinder(rDrum + 0.95, 1.0, 8, TRIM_LIGHT);
  });

  // 8-sided slate/grey-blue ribbed dome (faceted lathe with segments = 8, NOT a smooth sphere).
  const domeBaseY = 32.4;
  const profile = [
    [14.05, 0],
    [13.3, 2.9],
    [11.7, 5.8],
    [9.2, 8.4],
    [6.1, 10.4],
    [3.45, 11.6],
  ];
  b.translate(0, domeBaseY, 0, () =>
    b.rotateY(Math.PI / 8, () => {
      b.lathe(profile, 8, DOME_SLATE, { capTop: true, capBottom: false });
    }),
  );
  // Eight raised ribs running along the 8 octagon vertex lines up to the lantern.
  const ribAngles = [];
  for (let i = 0; i < 8; i++) ribAngles.push(i * (Math.PI / 4) - Math.PI / 8); // matches rotateY(PI/8) shift
  for (const a of ribAngles) {
    for (let p = 0; p < profile.length - 1; p++) {
      const [r0, y0] = profile[p];
      const [r1, y1] = profile[p + 1];
      b.beam(
        [(r0 + 0.08) * Math.cos(a), domeBaseY + y0 + 0.05, (r0 + 0.08) * Math.sin(a)],
        [(r1 + 0.08) * Math.cos(a), domeBaseY + y1 + 0.05, (r1 + 0.08) * Math.sin(a)],
        0.42,
        DOME_RIB,
      );
    }
  }
  // Four small gabled roof lucarnes on alternate facets.
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + Math.PI / 4;
    b.rotateY(Math.PI / 2 - a, () =>
      b.translate(0, domeBaseY + 1.1, 11.4, () => {
        b.box(2.1, 2.4, 2.4, TRIM);
        b.translate(0, 0.5, 1.15, () => b.box(1.15, 1.45, 0.16, GLASS));
        b.translate(0, 2.4, 0, () => b.prismGable(2.6, 1.5, 2.2, DOME_SLATE, { axis: 'z' }));
      }),
    );
  }

  // Open colonnaded lantern on top of the dome + cupola + cross reaching ~55 m.
  const lanternY = domeBaseY + 11.6; // 44.0 m
  b.translate(0, lanternY, 0, () => {
    b.rotateY(Math.PI / 8, () => b.cylinder(4.15, 0.65, 8, TRIM_LIGHT));
    b.translate(0, 0.65, 0, () => b.cylinder(2.35, 4.3, 8, GLASS));
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      b.translate(3.45 * Math.cos(a), 0.65, 3.45 * Math.sin(a), () =>
        b.column(0.3, 4.3, TRIM_LIGHT, { baseColor: TRIM, segments: 8 }),
      );
    }
    b.translate(0, 4.95, 0, () => {
      b.rotateY(Math.PI / 8, () => b.cylinder(4.25, 0.65, 8, TRIM));
      b.translate(0, 0.65, 0, () =>
        b.rotateY(Math.PI / 8, () => b.cylinder(4.3, 2.35, 8, DOME_SLATE, { rTop: 0.45 })),
      );
      b.translate(0, 3.0, 0, () => {
        b.cylinder(0.62, 0.65, 10, C.goldDark);
        b.translate(0, 0.6, 0, () => b.cross(2.5, C.gold)); // cross top at 55.05 m
      });
    });
  });
}

/** Tall Gothic choir (Chorhalle) with polygonal apse, steep dark roof, buttress pinnacles and lancets. */
function gothicChoir(b) {
  const wallH = 31.2;
  const hw = 11.6;
  const ref = [22, 0]; // interior reference point for outward orientation
  // Low continuous choir plinth (grounded at y = 0).
  b.translate(23, 0, 0, () => b.box(28, 1.05, hw * 2 + 3.2, STONE_DARK));

  // Straight choir side walls (3 bays each) from ax = 12 (tucked against octagon east face) to ax = 26.
  for (const sz of [-1, 1]) {
    choirWallBay(b, [12, sz * hw], [26, sz * hw], 1.2, wallH, ref, { windows: 3 });
  }

  // Polygonal half-decagon apse with 5 facets from ax = 26 to ax = 37.6.
  const cxA = 26,
    rA = hw;
  const verts = [];
  for (let k = 0; k <= 5; k++) {
    const phi = (-90 + k * 36) * (Math.PI / 180);
    verts.push([cxA + rA * Math.cos(phi), rA * Math.sin(phi)]);
  }
  for (let k = 0; k < 5; k++) {
    choirWallBay(b, verts[k], verts[k + 1], 1.2, wallH, ref, { windows: 1 });
  }

  // Steep dark slate roof: ridge from ax = 10 to ax = 26.5 at y = 43.6 m, plus 5 apse roof facets.
  const ridgeY = 43.6,
    eaveY = wallH;
  b.translate(18.2, eaveY, 0, () =>
    b.prismGable(17.4, ridgeY - eaveY, hw * 2 + 1.8, ROOF_DARK, { axis: 'x', gableColor: STONE }),
  );
  const apex = [26.5, ridgeY, 0];
  const eaveVerts = [];
  for (let k = 0; k <= 5; k++) {
    const phi = (-90 + k * 36) * (Math.PI / 180);
    eaveVerts.push([cxA + (rA + 0.9) * Math.cos(phi), eaveY, (rA + 0.9) * Math.sin(phi)]);
  }
  const interiorRoofPt = [27.5, eaveY + 2, 0];
  for (let k = 0; k < 5; k++) {
    roofTri(b, eaveVerts[k], eaveVerts[k + 1], apex, interiorRoofPt, ROOF_DARK);
  }
  // Slate hip rafters along apse roof folds and ridge cap beam.
  for (let k = 0; k <= 5; k++) {
    b.beam(eaveVerts[k], apex, 0.42, ROOF_DARK);
  }
  b.beam([11, ridgeY + 0.15, 0], [26.8, ridgeY + 0.15, 0], 0.48, C.slate);
  // Gilded choir ridge cross at the transition (top ~47.6 m, below dome cross and west spire).
  b.translate(26.5, ridgeY, 0, () => b.cross(3.2, C.goldDark));

  // Buttress piers with tall pinnacles along straight walls and at every apse vertex.
  for (const sz of [-1, 1]) {
    for (const bx of [12.4, 17.1, 21.8, 26.0]) {
      buttressPinnacle(b, bx, sz * (hw + 0.3), sz > 0 ? Math.PI / 2 : -Math.PI / 2, 29.8, 6.8);
      // Flying buttress strut from outer pier to upper choir wall.
      b.beam([bx, 25.5, sz * (hw + 2.4)], [bx, 31.4, sz * hw], 0.42, TRIM);
    }
  }
  for (let k = 0; k <= 5; k++) {
    const phi = (-90 + k * 36) * (Math.PI / 180);
    const vx = verts[k][0],
      vz = verts[k][1];
    buttressPinnacle(b, vx, vz, phi, 29.8, 6.8);
  }
}

/** Westwerk block and tall slender dark west spire reaching ~70 m. */
function westworkSpire(b) {
  const ax = -21.0;
  b.translate(ax, 0, 0, () => {
    // Grounded plinth and Westwerk main square body.
    b.box(15.6, 0.9, 18.6, STONE_DARK);
    b.translate(0, 0.9, 0, () => b.box(14, 27.8, 17, STONE));
    // Cornice bands and corner buttress piers.
    for (const y of [11.2, 20.2, 28.4]) {
      b.translate(0, y, 0, () => b.box(14.8, 0.65, 17.8, TRIM));
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.translate(sx * 6.85, 0.9, sz * 8.3, () => b.box(1.35, 31.5, 1.35, STONE_WARM));
      }

    // West front (-x) pointed portal, lancets and gable.
    b.translate(-7.0, 0.9, 0, () =>
      b.rotateY(-Math.PI / 2, () => {
        b.translate(0, 0, 0.2, () =>
          b.archWall(10.4, 11.8, 0.8, 4.6, 5.8, 3.4, TRIM, {
            shape: 'pointed',
            segments: 10,
            trimColor: TRIM_LIGHT,
          }),
        );
        b.translate(0, 0, 0.05, () => {
          b.box(4.5, 5.9, 0.35, C.dark);
          b.translate(0, 5.9, 0.17, () => b.prismGable(0.35, 2.2, 4.5, C.dark, { axis: 'z' }));
        });
        for (const wx of [-4.4, 0, 4.4]) {
          lancetStrip(b, wx, 13.2, 2.0, 10.5, 0.05, 0);
        }
        b.translate(0, 25.6, 0.25, () =>
          b.prismGable(1.2, 5.4, 12.6, ROOF_DARK, { axis: 'z', gableColor: STONE }),
        );
      }),
    );

    // North and south Westwerk lancets.
    for (const sz of [-1, 1]) {
      b.translate(0, 0, sz * 8.5, () =>
        b.rotateY(sz > 0 ? 0 : Math.PI, () => {
          for (const wx of [-3.8, 0, 3.8]) lancetStrip(b, wx, 13.0, 1.9, 10.2, 0.05, 0);
        }),
      );
    }

    // Two flanking stair turrets with small pointed caps.
    for (const sz of [-1, 1]) {
      b.translate(-6.6, 0, sz * 8.6, () => {
        b.cylinder(2.25, 32.5, 12, STONE_WARM);
        b.translate(0, 32.5, 0, () => b.cylinder(2.65, 1.0, 12, TRIM_LIGHT));
        b.translate(0, 33.5, 0, () => b.cylinder(2.55, 6.4, 12, SPIRE_DARK, { rTop: 0.08 }));
      });
    }

    // Square belfry storey (y = 28.5..37.5) with paired pointed belfry windows.
    b.translate(0, 28.5, 0, () => {
      b.box(12.0, 9.0, 12.0, STONE);
      for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        b.rotateY(rot, () => {
          b.translate(-1.85, 1.6, 6.0, () => archedWindow(b, 2.0, 5.8, { pointed: true, mullions: 1 }));
          b.translate(1.85, 1.6, 6.0, () => archedWindow(b, 2.0, 5.8, { pointed: true, mullions: 1 }));
        });
      }
      b.translate(0, 9.0, 0, () => b.box(12.9, 0.7, 12.9, TRIM_LIGHT));
    });

    // Octagonal lantern drum (y = 37.5..45.0) and slender dark octagonal spire to ~70 m.
    b.translate(0, 37.5, 0, () => {
      b.rotateY(Math.PI / 8, () => {
        b.cylinder(5.75, 7.5, 8, STONE_WARM);
        b.translate(0, 7.5, 0, () => b.cylinder(6.25, 0.75, 8, TRIM_LIGHT));
      });
      for (let k = 0; k < 8; k++) {
        onOctagonFace(b, 5.75, k, () => {
          b.translate(0, 1.1, 0, () => archedWindow(b, 2.0, 4.8, { pointed: true, mullions: 0 }));
        });
      }
      // Corner spirelets at lantern base corners.
      for (let i = 0; i < 4; i++) {
        const a = i * (Math.PI / 2) + Math.PI / 4;
        b.translate(6.0 * Math.cos(a), 8.25, 6.0 * Math.sin(a), () =>
          b.cylinder(0.7, 5.6, 8, SPIRE_DARK, { rTop: 0.06 }),
        );
      }
      // Tall dark spire from y = 45.75 to 68.35 (cone height 22.6).
      b.translate(0, 8.25, 0, () => {
        const spireH = 22.6;
        b.rotateY(Math.PI / 8, () => b.cylinder(5.95, spireH, 8, SPIRE_DARK, { rTop: 0.1 }));
        for (let k = 0; k < 8; k++) {
          const a = k * (Math.PI / 4) - Math.PI / 8;
          b.beam(
            [6.0 * Math.cos(a), 0, 6.0 * Math.sin(a)],
            [0.1 * Math.cos(a), spireH, 0.1 * Math.sin(a)],
            0.3,
            C.slate,
          );
        }
        // Four small gable lucarnes at spire foot.
        for (let k = 0; k < 4; k++) {
          b.rotateY(k * (Math.PI / 2), () =>
            b.translate(0, 0.8, 4.85, () => {
              b.box(1.6, 3.2, 1.4, SPIRE_DARK);
              b.translate(0, 3.2, 0, () => b.prismGable(1.6, 1.8, 1.6, SPIRE_DARK));
            }),
          );
        }
        // Cross finial reaching ~70.0 m.
        b.translate(0, spireH - 0.55, 0, () => b.cross(2.15, C.goldDark));
      });
    });
  });
}

/** Small flanking Gothic chapel annex with polygonal apse and steep dark roof. */
function annexChapel(b, cx, cz, w, d, wallH, roofH) {
  b.translate(cx, 0, cz, () => {
    b.box(w + 1.0, 0.8, d + 1.0, STONE_DARK);
    b.translate(0, 0.8, 0, () => b.box(w, wallH - 0.8, d, STONE));
    for (const sz of [-1, 1]) {
      for (const wx of [-w * 0.3, 0, w * 0.3]) {
        lancetStrip(b, wx, 3.2, 1.6, wallH - 4.6, sz * (d / 2), sz > 0 ? 0 : Math.PI);
      }
    }
    b.translate(0, wallH - 0.3, 0, () => b.box(w + 0.5, 0.5, d + 0.5, TRIM));
    b.translate(0, wallH + 0.2, 0, () => b.prismGable(w + 0.8, roofH, d + 0.8, ROOF_DARK, { axis: 'x' }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.translate(sx * (w / 2 + 0.15), 0, sz * (d / 2 - 0.6), () =>
          b.cylinder(0.48, wallH + 5.2, 8, TRIM, { rTop: 0.05 }),
        );
      }
    }
  });
}

export default [
  {
    id: 'aachen-cathedral',
    cityId: 'aachen-centre',
    position: [2.44, 0.61],
    yaw: -0.3508,
    camYaw: -0.6708,
    frontYaw: -0.6708,
    scaleNote:
      'Aachen Cathedral three-part ensemble at metre scale, overall local footprint ~80 x 65 m with origin near the complex centre: octagonal Palatine Chapel lower walls ~30 m wide with arched arcades and a tall octagonal drum topped by an 8-sided grey-blue ribbed slate dome with open lantern and cross to ~55 m; attached tall Gothic choir (Chorhalle) with 5-facet polygonal apse, steep dark slate roof (~43.6 m ridge), buttress piers with pinnacles and pointed lancets; tall slender dark west spire on the Westwerk reaching ~70 m. Local cathedral axis runs from (-x, +z) westwork to (+x, -z) choir, aligned with OSM and yaw -0.3508.',
    references: [
      {
        title: 'Aachen Cathedral — Wikipedia',
        url: 'https://en.wikipedia.org/wiki/Aachen_Cathedral',
      },
    ],
    build(b) {
      // Axial frame anchored at chapel centre (-2.5, 1.0) and rotated 0.337 rad to match OSM axis:
      // local axial +x maps to model (0.944, -0.330) (toward choir); axial +z maps to (0.331, 0.944).
      const CX = -2.5,
        CZ = 1.0,
        AX_YAW = 0.337;
      b.translate(CX, 0, CZ, () =>
        b.rotateY(AX_YAW, () => {
          // West parvis low platform and broad shallow steps (grounded at y = 0).
          b.translate(-33.2, 0, 0, () => {
            b.box(9.4, 0.6, 30, STONE_DARK);
            b.translate(-5.2, 0, 0, () => b.box(1.4, 0.35, 31.6, TRIM));
            b.translate(-6.3, 0, 0, () => b.box(1.0, 0.2, 32.4, TRIM));
          });

          palatineChapel(b);
          gothicChoir(b);
          westworkSpire(b);

          // Flanking side chapel annexes and low cloister links filling the perimeter (~80 x 65 m envelope).
          annexChapel(b, 2.0, -25.0, 11.5, 9.6, 12.8, 6.2); // north side polygonal/rectangular chapel
          annexChapel(b, -10.5, 24.6, 12.5, 10.2, 12.0, 5.8); // south side Hungarian/St-Anna style chapel
          annexChapel(b, -18.5, -18.5, 9.0, 9.2, 10.5, 5.0); // north-west cloister/nave annex
          // Low cloister corridor links connecting annexes to chapel and Westwerk.
          b.translate(-8.0, 0, -16.5, () => {
            b.box(10, 9.5, 6.0, STONE);
            b.translate(0, 9.5, 0, () => b.prismGable(10.4, 3.4, 6.6, ROOF_DARK, { axis: 'x' }));
          });
          b.translate(-15.5, 0, 16.0, () => {
            b.box(6.0, 9.0, 9.0, STONE);
            b.translate(0, 9.0, 0, () => b.prismGable(9.4, 3.2, 6.4, ROOF_DARK, { axis: 'z' }));
          });
        }),
      );
    },
  },
];
