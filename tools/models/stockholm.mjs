/** Curated architectural model specifications for stockholm-gamla-stan. Authored in metres, Y-up. */
import { C, clock4, discOnZ, hipRoofSurfaceY, steppedGable } from './common.mjs';

/** Mount local front-facing (+z) geometry onto any named wall of a box centred at current X/Z. */
function onWall(b, side, extent, u, y, fn) {
  if (side === 'front') b.translate(u, y, extent, fn);
  else if (side === 'back') b.translate(-u, y, -extent, () => b.rotateY(Math.PI, fn));
  else if (side === 'right') b.translate(extent, y, -u, () => b.rotateY(Math.PI / 2, fn));
  else b.translate(-extent, y, u, () => b.rotateY(-Math.PI / 2, fn));
}

/** Framed window with sill and optional Baroque pediment or Gothic pointed hood; base at local y = 0. */
function framedWindow(b, w, h, { frame = C.stoneLight, glass = C.glassDark, crown = 'flat' } = {}) {
  b.translate(0, -0.16, 0.07, () => b.box(w + 0.56, h + 0.32, 0.2, frame));
  b.translate(0, 0, 0.14, () => b.box(w, h, 0.12, glass));
  b.translate(0, -0.34, 0.2, () => b.box(w + 0.85, 0.24, 0.48, frame));
  if (crown === 'pediment') {
    b.translate(0, h + 0.16, 0.08, () => b.pediment(w + 0.85, 0.95, 0.46, frame, { trimColor: frame }));
  } else if (crown === 'pointed') {
    b.translate(0, h + 0.02, 0.08, () => b.prismGable(0.22, 1.35, w + 0.52, frame, { axis: 'z' }));
    b.translate(0, h, 0.16, () => b.prismGable(0.14, 1.12, w, glass, { axis: 'z' }));
    b.translate(0, 0.1, 0.23, () => b.box(0.13, h - 0.15, 0.08, frame));
  } else {
    b.translate(0, h + 0.14, 0.16, () => b.box(w + 0.9, 0.3, 0.42, frame));
  }
}

/** Evenly spaced window bays across a wall whose outward plane is at `extent`. */
function bayRow(b, side, extent, span, count, tier, frame, glass, skip) {
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1);
    if (skip && skip(u, tier)) continue;
    onWall(b, side, extent, u, tier.y, () =>
      framedWindow(b, tier.w, tier.h, { frame, glass, crown: tier.crown || 'flat' }),
    );
  }
}

/** Window tiers on all four sides of a rectangular block centred at current X/Z. */
function allSidesBays(b, w, d, tiers, { frame = C.stoneLight, glass = C.glassDark, margin = 4 } = {}) {
  const nx = Math.max(2, Math.floor((w - margin * 2) / 5.5) + 1);
  const nz = Math.max(1, Math.floor((d - margin * 2) / 5.5) + 1);
  for (const tier of tiers) {
    for (const side of ['front', 'back']) bayRow(b, side, d / 2, w - margin * 2, nx, tier, frame, glass);
    for (const side of ['right', 'left']) bayRow(b, side, w / 2, d - margin * 2, nz, tier, frame, glass);
  }
}

/** Projecting masonry strip on one wall face. */
function wallStrip(b, side, extent, u, y, w, h, depth, col) {
  onWall(b, side, extent, u, y, () => b.translate(0, 0, depth / 2 - 0.08, () => b.box(w, h, depth, col)));
}

/** Horizontal cornice/string course around a box footprint. */
function band(b, w, d, y, h, out, col) {
  b.translate(0, y, 0, () => b.box(w + out * 2, h, d + out * 2, col));
}

/** Small gabled dormer with its +z face pointing downhill. */
function dormer(b, x, y, z, rotY, w, h, d, wallCol, roofCol, trim = C.stoneLight) {
  b.translate(x, y, z, () =>
    b.rotateY(rotY, () => {
      b.box(w, h, d, wallCol);
      b.translate(0, 0.35, d / 2 - 0.04, () => b.box(w * 0.55, h * 0.62, 0.24, C.glassDark));
      b.translate(0, 0, d / 2 + 0.05, () => b.box(w * 0.75, 0.22, 0.35, trim));
      b.translate(0, h, 0, () => b.pediment(w + 0.3, 1.4, d + 0.25, roofCol, { trimColor: trim }));
    }),
  );
}

/** Small gilded crown with circlet and four points for City Hall's Three Crowns motif. */
function crownAccent(b, x, y, z, s = 1) {
  b.translate(x, y, z, () => {
    b.cylinder(0.85 * s, 0.62 * s, 8, C.gold, { rTop: 0.98 * s });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      b.translate(Math.cos(a) * 0.72 * s, 0.6 * s, Math.sin(a) * 0.72 * s, () =>
        b.cylinder(0.24 * s, 0.85 * s, 5, C.gold, { rTop: 0.03 }),
      );
    }
    b.translate(0, 0.6 * s, 0, () => b.cylinder(0.34 * s, 0.75 * s, 6, C.goldDark, { rTop: 0.06 }));
  });
}

/** Octagonal ring of beams in the XZ plane at height y around local origin. */
function octagonRing(b, y, r, thickness, col) {
  for (let k = 0; k < 8; k++) {
    const a0 = (k * Math.PI) / 4 + Math.PI / 8;
    const a1 = ((k + 1) * Math.PI) / 4 + Math.PI / 8;
    b.beam([Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r], thickness, col);
  }
}

/**
 * Open cast-iron lattice spire for Riddarholmen Church. No solid cone core: eight tapered ribs,
 * octagonal ring beams and X-bracing leave sky and interior cross-struts visible through the spire.
 */
function openIronLatticeSpire(b, x, z, baseY, topY) {
  const iron = C.patinaDark;
  const ironLight = C.slateDark;
  b.translate(x, baseY, z, () => {
    // Open lantern gallery above the masonry shaft roof.
    const lanternH = 5.5;
    octagonRing(b, 0.35, 5.1, 0.55, iron);
    octagonRing(b, lanternH, 4.85, 0.48, iron);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      b.beam(
        [Math.cos(a) * 5.1, 0.2, Math.sin(a) * 5.1],
        [Math.cos(a) * 4.85, lanternH, Math.sin(a) * 4.85],
        0.42,
        iron,
      );
      // Delicate balustrade bars between the gallery posts.
      const aMid = a + Math.PI / 8;
      b.beam(
        [Math.cos(aMid) * 4.98, 0.4, Math.sin(aMid) * 4.98],
        [Math.cos(aMid) * 4.9, 2.1, Math.sin(aMid) * 4.9],
        0.16,
        ironLight,
      );
    }

    // Seven tapering octagonal lattice tiers (openwork, never a solid cone).
    const tiers = 7;
    const latticeH = topY - baseY - lanternH - 4.2;
    const radiusAt = (t) => 0.42 + 4.43 * Math.pow(1 - t, 1.32);
    const point = (level, k) => {
      const t = level / tiers;
      const r = radiusAt(t);
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      return [Math.cos(a) * r, lanternH + latticeH * t, Math.sin(a) * r];
    };
    for (let j = 0; j <= tiers; j++) {
      const t = j / tiers;
      octagonRing(b, lanternH + latticeH * t, radiusAt(t), Math.max(0.2, 0.46 - t * 0.24), iron);
      if (j < tiers) {
        for (let k = 0; k < 8; k++) {
          const k1 = (k + 1) % 8;
          b.beam(point(j, k), point(j + 1, k), Math.max(0.24, 0.54 - t * 0.28), iron);
          // Cross-braced lower bays, single diagonal upper bays for an airy tapering silhouette.
          b.beam(point(j, k), point(j + 1, k1), Math.max(0.15, 0.28 - t * 0.13), ironLight);
          if (j < 4) b.beam(point(j, k1), point(j + 1, k), 0.24, ironLight);
        }
      }
    }

    // Intermediate open lookout gallery supported by outward-curving struts (Riddarholmen signature).
    const galleryY = lanternH + latticeH * 0.2;
    const galleryR = radiusAt(0.2) + 1.15;
    octagonRing(b, galleryY, galleryR, 0.34, iron);
    octagonRing(b, galleryY + 1.35, galleryR, 0.2, ironLight);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const gx = Math.cos(a) * galleryR,
        gz = Math.sin(a) * galleryR;
      b.beam([gx, galleryY - 0.1, gz], [gx * 0.94, galleryY + 1.35, gz * 0.94], 0.16, iron);
      const inner = point(1, k);
      b.beam([inner[0], galleryY - 3.0, inner[2]], [gx, galleryY - 0.1, gz], 0.24, iron);
    }

    // Four open lucarne gables around the spire foot.
    for (let k = 0; k < 4; k++) {
      b.rotateY((k * Math.PI) / 2, () => {
        b.translate(0, lanternH + 1.5, 4.65, () => {
          for (const sx of [-1.05, 1.05]) b.translate(sx, 0, 0, () => b.box(0.28, 3.2, 0.28, iron));
          b.translate(0, 3.1, 0, () => b.pediment(2.5, 2.3, 0.7, iron, { trimColor: iron }));
        });
      });
    }

    // Central iron needle, gilded orb and cross (cross is open-air above the lattice apex).
    b.translate(0, lanternH + latticeH - 0.4, 0, () => {
      b.cylinder(0.3, 4.2, 8, iron, { rTop: 0.12 });
      b.translate(0, 3.4, 0, () => b.cylinder(0.62, 0.85, 10, C.gold, { rTop: 0.42 }));
      b.translate(0, 4.2, 0, () => b.cross(2.1, C.gold));
    });
  });
}

export default [
  {
    id: 'royal-palace-stockholm',
    cityId: 'stockholm-gamla-stan',
    position: [-78.79, -30.13],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      'Quadrangular Baroque Stockholm Palace ~228×123 m enclosing an open inner courtyard, warm buff facades with three window tiers, pilasters, rusticated ground storey and four taller corner pavilions under low hipped slate roofs to ~33 m.',
    references: [
      {
        title: 'Stockholm Palace (Stockholms slott) — Baroque quadrangle, facade fronts and corner pavilions',
        url: 'https://en.wikipedia.org/wiki/Stockholm_Palace',
      },
    ],
    build(b) {
      const wallCol = C.ochreLight;
      const trim = C.stoneLight;
      const tierSet = [
        { y: 2.1, w: 2.2, h: 3.2 },
        { y: 8.0, w: 2.5, h: 4.7, crown: 'pediment' },
        { y: 15.3, w: 2.05, h: 2.9 },
      ];

      const buildWing = (w, h, d, roofH, isLong) => {
        b.box(w, h, d, wallCol);
        // Rusticated ground storey with horizontal mortar grooves.
        b.box(w + 0.24, 5.7, d + 0.24, C.sandstoneLight);
        for (const gy of [1.2, 2.4, 3.6, 4.8])
          b.translate(0, gy, 0, () => b.box(w + 0.34, 0.14, d + 0.34, C.sandstone));
        band(b, w, d, 5.65, 0.5, 0.45, trim);
        band(b, w, d, 13.5, 0.42, 0.35, trim);
        band(b, w, d, h - 0.8, 0.9, 0.75, trim);

        allSidesBays(b, w, d, tierSet, {
          frame: C.sandstoneLight,
          glass: C.glassDark,
          margin: isLong ? 23 : 4,
        });

        // Piano-nobile pilasters along long outer/inner facades.
        const pilCount = isLong ? 28 : 3;
        const span = isLong ? 162 : 18;
        for (const side of ['front', 'back']) {
          for (let i = 0; i < pilCount - 1; i++) {
            const u = -span / 2 + (span * (i + 0.5)) / (pilCount - 1);
            wallStrip(b, side, d / 2, u, 6.2, 0.72, 14.4, 0.5, C.sandstoneLight);
          }
        }

        // Parapet balustrade and low hipped roof behind it.
        b.translate(0, h, 0, () => {
          b.parapet(w + 0.6, d + 0.6, 1.05, 0.48, trim);
          if (isLong) b.hipRoof(w - 2, roofH, d - 0.6, C.slateDark);
          else b.hipRoofZ(w - 0.6, roofH, d - 2, C.slateDark);
        });
        // Chimney stacks embedded into roof slopes.
        if (isLong) {
          for (let x = -72; x <= 72; x += 24) {
            for (const lz of [-4, 4]) {
              const sy = hipRoofSurfaceY(w - 2, roofH, d - 0.6, x, lz);
              b.translate(x, h + Math.max(0.4, sy - 1.2), lz, () => {
                b.box(1.4, 3.4, 1.2, C.brickDark);
                b.translate(0, 3.3, 0, () => b.box(1.7, 0.4, 1.5, trim));
              });
            }
          }
        }
      };

      // North and south long wings (z = ±46, inner courtyard faces at z = ±33).
      b.translate(0, 0, -46, () => buildWing(206, 21.5, 26, 6.4, true));
      b.translate(0, 0, 46, () => buildWing(206, 21.5, 26, 6.4, true));
      // West and east wings enclosing the courtyard on x = ±98.
      b.translate(-98, 0, 0, () => buildWing(26, 21.5, 68, 6.0, false));
      b.translate(98, 0, 0, () => buildWing(26, 21.5, 68, 6.0, false));

      // Four taller corner pavilions, outer extent ±114 m x, ±61 m z.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          b.translate(sx * 100, 0, sz * 47, () => {
            b.box(28, 24.5, 28, wallCol);
            b.box(28.25, 5.7, 28.25, C.sandstoneLight);
            for (const gy of [1.2, 2.4, 3.6, 4.8])
              b.translate(0, gy, 0, () => b.box(28.35, 0.14, 28.35, C.sandstone));
            band(b, 28, 28, 5.65, 0.55, 0.55, trim);
            band(b, 28, 28, 13.5, 0.45, 0.4, trim);
            band(b, 28, 28, 23.6, 1.0, 0.85, trim);
            for (const side of ['front', 'back', 'right', 'left']) {
              const span = 18;
              for (const tier of tierSet) bayRow(b, side, 14, span, 3, tier, C.sandstoneLight, C.glassDark);
              for (const u of [-11.5, 11.5]) {
                wallStrip(b, side, 14, u, 0.2, 1.4, 24, 0.65, trim);
              }
            }
            b.translate(0, 24.5, 0, () => {
              b.parapet(28.8, 28.8, 1.15, 0.52, trim);
              b.hipRoof(28.4, 6.6, 28.4, C.slateDark);
              b.translate(0, 6.4, 0, () => b.cylinder(0.35, 1.8, 6, trim, { rTop: 0.06 }));
            });
          });

      // Courtyard paving and modest octagonal central basin (courtyard stays open to the sky).
      b.box(168, 0.35, 64, C.sandstoneLight);
      b.cylinder(5.2, 0.9, 12, C.stoneLight);
      b.translate(0, 0.9, 0, () => {
        b.cylinder(1.1, 2.6, 8, trim, { rTop: 0.6 });
        b.translate(0, 2.5, 0, () => b.cylinder(2.1, 0.5, 10, trim, { rTop: 2.3 }));
      });

      // Grand east land-front avant-corps facing Slottsbacken (local +x), with giant columns and pediment.
      b.translate(110, 0, 0, () =>
        b.rotateY(Math.PI / 2, () => {
          b.box(40, 24.2, 8, wallCol);
          b.box(40.3, 5.7, 8.3, C.sandstoneLight);
          band(b, 40, 8, 23.2, 1.1, 0.6, trim);
          for (const x of [-14, -4.7, 4.7, 14]) {
            b.translate(x, 5.8, 4.7, () => b.column(0.85, 17.5, trim, { segments: 10 }));
            b.translate(x, 8.2, 4.05, () => framedWindow(b, 2.6, 5.2, { frame: trim, crown: 'pediment' }));
          }
          b.translate(0, 3.0, 4.1, () => b.box(5.2, 7.4, 0.4, C.bronzeDark));
          b.translate(0, 24.2, 0, () => b.pediment(42, 5.8, 9.5, wallCol, { trimColor: trim }));
        }),
      );

      // Pedimented centre of the south garden/city facade (local +z).
      b.translate(0, 0, 59.2, () => {
        b.box(34, 22.4, 2.8, wallCol);
        for (const x of [-13, -5, 5, 13]) {
          b.translate(x, 6.0, 1.7, () => b.column(0.7, 15.5, trim, { segments: 10 }));
        }
        b.translate(0, 21.4, 0, () => b.pediment(35, 4.8, 4.2, wallCol, { trimColor: trim }));
        b.translate(0, 26.1, 0, () => b.cylinder(0.28, 2.2, 6, trim, { rTop: 0.05 }));
      });
    },
  },

  {
    id: 'stockholm-cathedral',
    cityId: 'stockholm-gamla-stan',
    position: [-154.38, 73.78],
    yaw: 0.3626,
    camYaw: 1.1126,
    frontYaw: 1.1126,
    scaleNote:
      'Storkyrkan medieval brick cathedral (~72×42 m footprint along local nave axis) with tall lancets, buttresses, stepped gables, steep dark slate roofs and western clock/belfry tower with dark copper spire to ~63 m.',
    references: [
      {
        title: 'Storkyrkan (Stockholm Cathedral) — medieval brick church and western tower',
        url: 'https://en.wikipedia.org/wiki/Storkyrkan',
      },
    ],
    build(b) {
      // Main nave centred at local (5, -2); ridge along local x from x≈-27 to x≈37.
      b.translate(5, 0, -2, () => {
        b.box(63, 1.2, 21.5, C.sandstoneDark);
        b.box(62, 24, 20, C.brick);
        band(b, 62, 20, 6.2, 0.4, 0.22, C.brickDark);
        band(b, 62, 20, 22.8, 0.7, 0.45, C.sandstoneLight);

        // Buttress piers and pointed clerestory lancets along both long walls.
        for (let i = 0; i <= 8; i++) {
          const x = -28 + i * 7;
          for (const s of [-1, 1]) {
            b.translate(x, 0, s * 10.3, () => {
              b.box(1.35, 22.5, 2.2, C.brickDark);
              b.translate(0, 22.4, 0, () => b.cylinder(0.78, 3.2, 4, C.sandstoneLight, { rTop: 0.06 }));
            });
          }
        }
        // Tall clerestory lancets between buttresses above the aisle roofs.
        for (const side of ['front', 'back']) {
          for (let i = 0; i < 8; i++) {
            const u = -24.5 + i * 7;
            onWall(b, side, 10, u, 16.8, () =>
              framedWindow(b, 1.85, 4.6, { frame: C.sandstoneLight, crown: 'pointed' }),
            );
          }
        }
        b.translate(0, 24, 0, () =>
          b.prismGable(64, 10.8, 22, C.slateDark, { axis: 'x', gableColor: C.brick }),
        );
        // Ridge cresting along the dark roof.
        for (let x = -28; x <= 28; x += 8)
          b.translate(x, 34.6, 0, () => b.box(0.28, 1.3, 0.28, C.patinaDark));
      });

      // South aisle (local +z side) with cross-gabled chapels and stepped gables.
      b.translate(5, 0, 13.2, () => {
        b.box(60, 15.5, 11, C.brick);
        b.box(60.2, 1.1, 11.3, C.sandstoneDark);
        band(b, 60, 11, 14.9, 0.6, 0.4, C.sandstoneLight);
        b.translate(0, 15.5, 0, () =>
          b.prismGable(61, 5.6, 12, C.slateDark, { axis: 'x', gableColor: C.brick }),
        );
        for (let i = 0; i < 7; i++) {
          const x = -25 + i * 8.33;
          b.translate(x, 0, 5.85, () => {
            b.box(1.2, 15.2, 1.8, C.brickDark);
            b.translate(0, 15.1, 0, () => b.cylinder(0.65, 2.4, 4, C.sandstoneLight, { rTop: 0.05 }));
          });
          if (i < 6) {
            onWall(b, 'front', 5.5, x + 4.16, 3.4, () =>
              framedWindow(b, 2.3, 7.8, { frame: C.sandstoneLight, crown: 'pointed' }),
            );
          }
        }
        // Rose window with radial tracery on the south front.
        discOnZ(b, 5.56, 12.4, 1.9, { frame: C.sandstoneLight, face: C.glassDark, spokes: 8 });
      });
      b.translate(-6, 15.6, 19.0, () => steppedGable(b, 10.5, 5.5, 1.3, C.brick));
      b.translate(20, 15.6, 19.0, () => steppedGable(b, 10.5, 5.5, 1.3, C.brick));

      // North aisle (local -z side), kept within z ≥ -20.6 for palace non-overlap.
      b.translate(5, 0, -15.2, () => {
        b.box(60, 14.2, 9, C.brick);
        band(b, 60, 9, 13.7, 0.5, 0.3, C.sandstoneLight);
        b.translate(0, 14.2, 0, () =>
          b.prismGable(61, 5.0, 10, C.slateDark, { axis: 'x', gableColor: C.brick }),
        );
        for (let i = 0; i < 6; i++) {
          const x = -22 + i * 8.8;
          b.translate(x, 0, -4.75, () => b.box(1.2, 14.0, 1.3, C.brickDark));
          onWall(b, 'back', 4.5, x + 4.2, 3.5, () =>
            framedWindow(b, 2.1, 7.2, { frame: C.sandstoneLight, crown: 'pointed' }),
          );
        }
      });

      // East chancel end and stepped gable (local +x end).
      b.translate(35.5, 0, -2, () => {
        b.box(7, 21, 18, C.brick);
        b.translate(0, 21, 0, () =>
          b.prismGable(8, 8.5, 19, C.slateDark, { axis: 'x', gableColor: C.brick }),
        );
        b.translate(0, 0, 0, () =>
          b.rotateY(Math.PI / 2, () => {
            b.translate(0, 20.5, 3.6, () => steppedGable(b, 17.5, 8.0, 1.2, C.brick));
            discOnZ(b, 3.56, 13.0, 2.7, { frame: C.sandstoneLight, face: C.glassDark, spokes: 8 });
            for (const u of [-5, 0, 5])
              b.translate(u, 3.2, 3.5, () =>
                framedWindow(b, 1.9, 6.5, { frame: C.sandstoneLight, crown: 'pointed' }),
              );
            b.translate(0, 28.4, 3.6, () => b.cross(2.0, C.goldDark));
          }),
        );
      });

      // Western tower at local (-23.5, -5.5): brick shaft, clocks, open belfry arcade and dark copper spire.
      b.translate(-23.5, 0, -5.5, () => {
        b.box(15.5, 1.2, 15.5, C.sandstoneDark);
        b.box(14, 30, 14, C.brick);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 6.7, 0, sz * 6.7, () => b.box(2.2, 31, 2.2, C.brickDark));
        for (const y of [10, 20, 29.4]) band(b, 14, 14, y, 0.55, 0.35, C.sandstoneLight);

        for (const side of ['front', 'back', 'right', 'left']) {
          for (const u of [-2.6, 2.6])
            onWall(b, side, 7, u, 4.5, () =>
              framedWindow(b, 1.6, 6.5, { frame: C.sandstoneLight, crown: 'pointed' }),
            );
          for (const u of [-2.6, 2.6])
            onWall(b, side, 7, u, 16.5, () =>
              framedWindow(b, 1.6, 7.2, { frame: C.sandstoneLight, crown: 'pointed' }),
            );
          onWall(b, side, 7, 0, 24.5, () =>
            framedWindow(b, 2.6, 3.6, { frame: C.sandstoneLight, crown: 'pointed' }),
          );
        }

        // Clock storey on top of the shaft (y = 30..38) and cornice at y = 38..39.1.
        b.translate(0, 30, 0, () => {
          b.box(13.4, 8, 13.4, C.brick);
          clock4(b, 4.0, 6.75, 2.25, C.gold, C.cream);
        });
        b.translate(0, 38, 0, () => b.box(15.4, 1.1, 15.4, C.sandstoneLight));

        // Open belfry arcade from y = 39.1 to 46.3 with crossbeam and suspended bell.
        b.translate(0, 39.1, 0, () => {
          for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            b.rotateY(rot, () =>
              b.translate(0, 0, 6.4, () =>
                b.archWall(14.2, 7.2, 1.4, 7.4, 4.0, 2.5, C.brick, { trimColor: C.sandstoneLight }),
              ),
            );
          }
          b.translate(0, 6.5, 0, () => b.box(0.7, 0.6, 12.5, C.brownDark));
          b.translate(0, 5.5, 0, () => b.box(0.3, 1.2, 0.3, C.bronzeDark));
          b.translate(0, 2.5, 0, () => b.cylinder(2.1, 3.1, 12, C.bronzeDark, { rTop: 1.2 }));
        });
        b.translate(0, 46.3, 0, () => b.box(15.8, 1.1, 15.8, C.sandstoneLight));

        // Patina copper spire with eight ribs and small lucarne dormers (top ~63 m).
        b.translate(0, 47.4, 0, () => {
          b.cylinder(8.1, 2.6, 8, C.patinaDark, { rTop: 6.2 });
          b.translate(0, 2.6, 0, () => b.cylinder(6.2, 11.2, 8, C.patinaDark, { rTop: 0.32 }));
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4;
            b.beam(
              [Math.cos(a) * 6.25, 2.6, Math.sin(a) * 6.25],
              [Math.cos(a) * 0.34, 13.8, Math.sin(a) * 0.34],
              0.3,
              C.bronzeDark,
            );
          }
          for (let k = 0; k < 4; k++) {
            b.rotateY((k * Math.PI) / 2, () => {
              dormer(b, 0, 2.6, 5.7, 0, 2.2, 2.4, 1.8, C.patinaDark, C.slateDark, C.bronzeDark);
            });
          }
          b.translate(0, 13.7, 0, () => b.cross(2.1, C.gold));
        });
      });
    },
  },

  {
    id: 'stockholm-city-hall',
    cityId: 'stockholm-gamla-stan',
    position: [-1040.01, -122.76],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      'Stockholm City Hall red-brick complex ~120×80 m with four courtyard wings, waterfront arcade colonnade, small copper-roof turrets and single corner tower rising to ~106 m topped by three gilded crown accents.',
    references: [
      {
        title:
          'Stockholm City Hall (Stockholms stadshus) — red brick, courtyard and 106 m tower with Three Crowns',
        url: 'https://en.wikipedia.org/wiki/Stockholm_City_Hall',
      },
    ],
    build(b) {
      const brick = C.brick;
      const darkBrick = C.brickDark;
      const stone = C.sandstone;
      const tiers = [
        { y: 5.8, w: 1.9, h: 2.8 },
        { y: 11.6, w: 2.1, h: 3.0 },
        { y: 17.4, w: 1.8, h: 2.5 },
        { y: 22.8, w: 1.6, h: 2.0 },
      ];

      const buildWing = (w, h, d, roofH, longAxisX) => {
        b.box(w, h, d, brick);
        b.box(w + 0.22, 2.4, d + 0.22, darkBrick);
        // Subtle dark brick course bands give national-romantic masonry texture.
        for (let y = 3.6; y < h - 1.5; y += 3.4)
          b.translate(0, y, 0, () => b.box(w + 0.12, 0.16, d + 0.12, darkBrick));
        band(b, w, d, h - 0.7, 0.75, 0.55, stone);
        allSidesBays(b, w, d, tiers, { frame: stone, glass: C.glassDark, margin: 3.5 });
        b.translate(0, h, 0, () => {
          b.parapet(w + 0.4, d + 0.4, 0.85, 0.45, darkBrick);
          if (longAxisX) b.hipRoof(w - 1, roofH, d - 0.8, C.patinaDark);
          else b.hipRoofZ(w - 0.8, roofH, d - 1, C.patinaDark);
        });
      };

      // Four wings around an open central courtyard (x ±40, z ±19).
      b.translate(0, 0, 29, () => buildWing(120, 29, 20, 5.6, true));
      b.translate(0, 0, -29, () => buildWing(120, 27, 20, 5.2, true));
      b.translate(-50, 0, 0, () => buildWing(20, 25, 40, 5.0, false));
      b.translate(50, 0, 0, () => buildWing(20, 26, 40, 5.0, false));

      // Courtyard paving, arcaded loggias and small corner turrets (courtyard remains open above).
      b.box(80, 0.4, 38, C.sandstoneDark);
      for (const zSign of [-1, 1]) {
        const z = zSign * 18.7;
        for (let x = -36; x <= 36; x += 4.5) {
          b.translate(x, 0.4, z, () => b.column(0.42, 5.2, stone, { segments: 8 }));
        }
        b.translate(0, 5.6, z, () => b.box(75, 0.7, 1.4, stone));
      }

      // Waterfront terrace and open round-arched colonnade along local +z facade.
      b.translate(0, 0, 40.4, () => b.box(106, 1.2, 3.2, C.sandstoneDark));
      b.translate(0, 1.2, 39.4, () => {
        for (let i = 0; i < 15; i++) {
          const x = -42 + i * 6.0;
          b.translate(x, 0, 0, () => b.archWall(5.95, 6.8, 1.3, 3.9, 3.8, 1.85, brick, { trimColor: stone }));
        }
        b.translate(0, 6.8, 0, () => b.box(91, 0.75, 1.8, stone));
      });

      // Four small copper-roof corner turrets on the non-tower corners (Vasa/Hall turret accents).
      for (const [tx, tz] of [
        [-57, -37],
        [57, -37],
        [-57, 37],
      ]) {
        b.translate(tx, 20, tz, () => {
          b.box(6.2, 12.5, 6.2, brick);
          for (const side of ['front', 'back', 'right', 'left'])
            onWall(b, side, 3.1, 0, 25.5 - 20, () =>
              framedWindow(b, 1.4, 3.2, { frame: stone, crown: 'pointed' }),
            );
          b.translate(0, 12.5, 0, () => b.cylinder(4.2, 6.5, 8, C.patinaDark, { rTop: 0.2 }));
        });
      }

      // Iconic tower on the local (+x, +z) waterfront corner: brick shaft, clocks, open triple-arched belfry, lantern, Three Crowns.
      b.translate(49.5, 0, 25.5, () => {
        b.box(19, 1.2, 19, C.sandstoneDark);
        b.box(17, 66, 17, brick);
        // Tall corner lesenes and recessed vertical brick panels.
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) b.translate(sx * 8.1, 0, sz * 8.1, () => b.box(2.2, 67, 2.2, darkBrick));
        for (const y of [22, 42, 64.5]) band(b, 17, 17, y, 0.7, 0.4, stone);

        for (const side of ['front', 'back', 'right', 'left']) {
          for (const u of [-3.6, 0, 3.6]) {
            onWall(b, side, 8.5, u, 8, () => framedWindow(b, 1.3, 7.5, { frame: stone, glass: C.glassDark }));
            onWall(b, side, 8.5, u, 27, () =>
              framedWindow(b, 1.4, 9.5, { frame: stone, glass: C.glassDark }),
            );
            onWall(b, side, 8.5, u, 46, () =>
              framedWindow(b, 1.4, 10.5, { frame: stone, glass: C.glassDark }),
            );
          }
        }
        clock4(b, 60.5, 8.55, 2.9, C.gold, C.cream);

        // Balcony cornice and corner pinnacle turrets at belfry base (y = 66).
        b.translate(0, 66, 0, () => {
          b.box(20.2, 1.4, 20.2, stone);
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 9.0, 1.4, sz * 9.0, () => {
                b.box(2.5, 9.0, 2.5, brick);
                b.translate(0, 9.0, 0, () => b.cylinder(1.7, 4.5, 8, C.patinaDark, { rTop: 0.08 }));
              });

          // Three round-headed open arches on each side of the belfry (y = 67.4 .. 81.6).
          b.translate(0, 1.4, 0, () => {
            for (const rot of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
              b.rotateY(rot, () => {
                for (const ax of [-5.6, 0, 5.6]) {
                  b.translate(ax, 0, 7.4, () =>
                    b.archWall(5.6, 13.6, 1.4, 3.5, 7.6, 2.2, brick, { trimColor: stone }),
                  );
                }
              });
            }
            // Hanging great bell visible through the open arches.
            b.translate(0, 12.4, 0, () => {
              b.box(12, 0.8, 0.9, C.brownDark);
              b.translate(0, -0.6, 0, () => b.box(0.35, 1.2, 0.35, C.bronzeDark));
            });
            b.translate(0, 7.0, 0, () => b.cylinder(3.0, 4.8, 12, C.bronzeDark, { rTop: 1.7 }));
          });
        });

        // Belfry top cornice directly on arch tops (y = 67.4 + 13.6 = 81.0), octagonal lantern and spire cap.
        b.translate(0, 81.0, 0, () => {
          b.box(19.6, 1.5, 19.6, stone);
          b.translate(0, 1.5, 0, () => {
            b.cylinder(6.6, 10.5, 8, brick);
            for (let k = 0; k < 8; k++) {
              b.rotateY((k * Math.PI) / 4, () => {
                b.translate(0, 2.0, 6.15, () => b.box(2.2, 6.5, 0.3, C.glassDark));
                b.translate(0, 1.4, 6.3, () => b.box(2.7, 0.4, 0.45, C.goldDark));
              });
            }
            b.translate(0, 10.5, 0, () => b.cylinder(7.2, 5.2, 8, C.patinaDark, { rTop: 1.6 }));
            b.translate(0, 15.7, 0, () => {
              // Gilt mast and open bracket crown stand carrying Three Crowns to ~106 m.
              b.cylinder(0.65, 6.4, 10, C.goldDark, { rTop: 0.22 });
              b.translate(0, 0.5, 0, () => b.cylinder(2.2, 0.8, 8, C.gold, { rTop: 1.6 }));
              for (const [cx, cy, cz] of [
                [-2.2, 1.8, 1.6],
                [2.2, 1.8, 1.6],
                [0, 4.0, -1.5],
              ]) {
                b.beam([0, 1.0, 0], [cx, cy, cz], 0.26, C.goldDark);
                crownAccent(b, cx, cy, cz, 1.45);
              }
              b.translate(0, 6.2, 0, () => b.cylinder(0.18, 1.6, 6, C.gold, { rTop: 0.04 }));
            });
          });
        });
      });
    },
  },

  {
    id: 'swedish-parliament-house',
    cityId: 'stockholm-gamla-stan',
    position: [-315.17, -122.76],
    yaw: 0,
    camYaw: 0.75,
    frontYaw: 0.75,
    scaleNote:
      'Riksdagshuset neo-Baroque complex on Helgeandsholmen (~110×72 m span) with two splayed main wings, central columned portico entrance and triangular pediment, pale limestone pilasters and patina mansard roofs with dormers.',
    references: [
      {
        title:
          'Parliament House, Stockholm (Riksdagshuset) — neo-Baroque wings and columned central entrance',
        url: 'https://en.wikipedia.org/wiki/Parliament_House,_Stockholm',
      },
    ],
    build(b) {
      const stone = C.sandstoneLight;
      const trim = C.cream;
      const tiers = [
        { y: 3.4, w: 2.4, h: 3.4 },
        { y: 10.2, w: 2.7, h: 6.2, crown: 'pediment' },
        { y: 19.2, w: 2.3, h: 3.8 },
      ];

      const buildMainWing = (sideSign) => {
        // Splay the two main wings gently outward toward local +z (open V-plan toward Riksgatan side).
        b.translate(sideSign * 34, 0, -1, () =>
          b.rotateY(sideSign * 0.14, () => {
            b.box(34, 2.2, 68, C.sandstoneDark);
            b.box(32, 24.5, 66, stone);
            b.box(32.24, 7.2, 66.24, C.sandstone);
            for (const gy of [3.4, 4.8, 6.2]) band(b, 32.2, 66.2, gy, 0.14, 0.1, C.sandstoneDark);
            band(b, 32, 66, 7.1, 0.55, 0.5, trim);
            band(b, 32, 66, 16.8, 0.4, 0.3, trim);
            band(b, 32, 66, 24.0, 1.0, 0.8, trim);
            allSidesBays(b, 32, 66, tiers, { frame: trim, glass: C.glassDark, margin: 4 });

            // Pilasters on long facades.
            for (const side of ['left', 'right']) {
              for (let i = 0; i <= 10; i++) {
                const u = -27 + i * 5.4;
                wallStrip(b, side, 16, u, 7.6, 0.85, 16.4, 0.5, trim);
              }
            }

            // Patina mansard roof with ridge along wing length and dormers on both slopes.
            b.translate(0, 25, 0, () => {
              b.parapet(32.8, 66.8, 0.9, 0.45, trim);
              b.rotateY(Math.PI / 2, () => b.mansardRoof(65, 9.2, 31.2, C.patinaDark));
              for (let z = -26; z <= 26; z += 8.6) {
                for (const s of [-1, 1]) {
                  dormer(b, s * 13.2, 1.4, z, (s * Math.PI) / 2, 2.8, 3.8, 3.6, stone, C.patinaDark, trim);
                }
              }
            });

            // Taller end pavilion caps with pediments.
            for (const zEnd of [-27, 27]) {
              b.translate(0, 0, zEnd, () => {
                b.box(33, 26.2, 11, stone);
                band(b, 33, 11, 25.3, 0.9, 0.7, trim);
                b.translate(0, 26.2, 0, () =>
                  b.rotateY(Math.PI / 2, () => {
                    b.mansardRoof(10.5, 7.2, 32.4, C.patinaDark);
                  }),
                );
              });
            }
          }),
        );
      };

      buildMainWing(-1);
      buildMainWing(1);

      // Connecting rear/north chamber block so the complex reads solidly from every angle.
      b.translate(0, 0, -24, () => {
        b.box(58, 22.5, 24, stone);
        b.box(58.2, 6.5, 24.3, C.sandstone);
        band(b, 58, 24, 21.6, 0.9, 0.6, trim);
        allSidesBays(
          b,
          58,
          24,
          [
            { y: 9.5, w: 2.5, h: 5.6 },
            { y: 17.5, w: 2.2, h: 3.2 },
          ],
          { frame: trim, glass: C.glassDark, margin: 4 },
        );
        b.translate(0, 22.5, 0, () => {
          b.hipRoof(57, 6.5, 23, C.patinaDark);
          // Low octagonal chamber roof lantern on drum.
          b.translate(0, 5.0, 0, () => {
            b.cylinder(5.4, 3.2, 8, stone);
            b.translate(0, 3.2, 0, () => {
              b.dome(5.6, 4.2, 16, C.patina);
              b.translate(0, 4.0, 0, () => b.cylinder(0.22, 2.0, 6, C.gold, { rTop: 0.05 }));
            });
          });
        });
      });

      // Central grand entrance block with hexastyle classical portico, pediment and stepped approach (local +z).
      b.translate(0, 0, 12, () => {
        b.box(40, 23, 28, stone);
        b.box(40.2, 6.5, 28.2, C.sandstone);
        band(b, 40, 28, 6.4, 0.6, 0.45, trim);
        band(b, 40, 28, 21.6, 1.2, 0.75, trim);
        // Roof behind pediment.
        b.translate(0, 23, -2, () => b.hipRoof(38, 5.2, 25, C.patinaDark));

        // Bronze entrance doors and flanking arched windows on portico rear wall.
        for (const u of [-12, -6, 0, 6, 12]) {
          b.translate(u, 2.4, 14.06, () => {
            if (u === 0) {
              b.box(5.2, 11.5, 0.4, C.bronzeDark);
              b.translate(0, 11.4, 0.05, () => b.box(6.2, 0.7, 0.5, trim));
            } else {
              framedWindow(b, 2.8, 7.5, { frame: trim, crown: 'pediment' });
            }
          });
        }

        // Six giant Corinthian-style columns carrying entablature and pediment.
        for (const x of [-14.5, -8.7, -2.9, 2.9, 8.7, 14.5]) {
          b.translate(x, 2.4, 17.5, () =>
            b.column(1.0, 18.2, C.cream, { segments: 12, baseColor: C.stoneLight }),
          );
        }
        b.translate(0, 2.4, 16.2, () => b.box(36, 0.6, 6.5, C.sandstoneLight));

        // Grand steps rising from local ground y = 0 up to portico floor at y = 2.4.
        for (let i = 0; i < 5; i++) {
          const h = (i + 1) * 0.48;
          b.translate(0, 0, 22.5 - i * 1.35, () => b.box(40 - i * 0.6, h, 1.55, C.sandstoneDark));
        }

        b.translate(0, 20.6, 14.2, () => {
          b.box(39, 2.4, 11.5, trim);
          b.translate(0, 2.4, 0, () => b.pediment(40, 6.8, 12.5, stone, { trimColor: trim }));
        });
        // Flagpole anchored on the pediment apex (pediment top = 23.0 + 6.8 = 29.8).
        b.translate(0, 29.5, 14.2, () => b.cylinder(0.16, 6.8, 6, C.stoneLight));
      });
    },
  },

  {
    id: 'vasa-museum',
    cityId: 'stockholm-gamla-stan',
    position: [1036.06, -175.99],
    yaw: -1.545,
    camYaw: -0.795,
    frontYaw: -0.795,
    scaleNote:
      'Vasamuseet museum exterior (~88×60 m hall footprint) in dark oxidised copper-brown cladding with steep multi-gabled roofscape, glazed entry bays and four tall ship masts with yards and rigging rising through the roof (museum housing Vasa, not an exposed ship).',
    references: [
      {
        title: 'Vasa Museum (Vasamuseet) — purpose-built museum hall exterior and roof-piercing ship masts',
        url: 'https://en.wikipedia.org/wiki/Vasa_Museum',
      },
    ],
    build(b) {
      const copperWall = C.brickDark;
      const copperSeam = C.brownDark;
      const roofCol = C.brownDark;

      // Rectangular museum terrace plinth — a civic building footprint, not a hull or dock.
      b.box(88, 1.0, 60, C.sandstoneDark);
      b.translate(0, 1.0, 0, () => b.box(86, 0.3, 58, C.greyMid));

      // Tall main ship-hall volume: dark oxidised copper walls and steep long gable roof.
      b.translate(0, 1.3, 0, () => {
        b.box(82, 22, 34, copperWall);
        // Vertical standing-seam copper ribs along all four facades.
        for (let x = -39; x <= 39; x += 4.2) {
          for (const z of [-17.05, 17.05]) b.translate(x, 0.2, z, () => b.box(0.28, 21.6, 0.3, copperSeam));
        }
        for (let z = -14; z <= 14; z += 4.0) {
          for (const x of [-41.05, 41.05]) b.translate(x, 0.2, z, () => b.box(0.3, 21.6, 0.28, copperSeam));
        }
        band(b, 82, 34, 8.5, 0.45, 0.25, C.patinaDark);
        band(b, 82, 34, 20.8, 0.7, 0.45, copperSeam);

        // Upper clerestory slit windows around main hall above lower galleries.
        for (let x = -36; x <= 36; x += 5.2) {
          b.translate(x, 14.5, 17.06, () => b.box(1.6, 4.4, 0.25, C.glassDark));
          b.translate(x, 14.5, -17.06, () => b.box(1.6, 4.4, 0.25, C.glassDark));
        }

        // Main steep gable roof with patina copper ridges and secondary roof monitors.
        b.translate(0, 22, 0, () => {
          b.prismGable(84, 14.5, 36.5, roofCol, { axis: 'x', gableColor: copperWall });
          b.translate(0, 14.4, 0, () => b.box(80, 0.6, 0.9, C.patinaDark));
          // Raised roof ridge monitor vents along the long hall.
          for (const mx of [-31, 31]) {
            b.translate(mx, 10.5, 0, () => {
              b.box(8, 3.2, 6, copperWall);
              b.translate(0, 3.2, 0, () => b.prismGable(9, 3.0, 7, C.patinaDark, { axis: 'x' }));
            });
          }
        });
      });

      // South parallel gabled gallery wing on local +z (facing the quiz camera side).
      b.translate(-3, 1.3, 21.2, () => {
        b.box(70, 15, 15, copperWall);
        for (let x = -32; x <= 32; x += 4.0)
          b.translate(x, 0.2, 7.55, () => b.box(0.28, 14.6, 0.3, copperSeam));
        band(b, 70, 15, 13.8, 0.7, 0.4, C.patinaDark);
        for (let i = 0; i < 10; i++) {
          const x = -30 + i * 6.65;
          b.translate(x, 3.2, 7.52, () => {
            b.box(3.4, 7.8, 0.26, C.glassDark);
            b.translate(0, 7.8, 0.08, () => b.box(3.9, 0.35, 0.4, C.patinaDark));
          });
        }
        b.translate(0, 15, 0, () =>
          b.prismGable(72, 10.5, 16.8, C.brown, { axis: 'x', gableColor: copperWall }),
        );
        // Angular entrance canopy and museum plaque at centre-front.
        b.translate(-10, 0, 8.0, () => {
          b.box(12, 9.2, 1.4, copperSeam);
          b.translate(0, 2.0, 0.75, () => b.box(8.4, 6.8, 0.2, C.glass));
          b.translate(0, 8.4, 2.2, () => {
            b.box(14, 0.55, 5.2, C.patinaDark);
            b.translate(0, -3.5, -2.2, () => b.box(0.45, 3.6, 0.45, C.bronzeDark));
          });
          b.translate(10.5, 10.2, 0.3, () => {
            b.box(11, 1.6, 0.35, C.cream);
            for (let k = -4; k <= 4; k++)
              b.translate(k * 1.1, 0.35, 0.2, () => b.box(0.55, 0.9, 0.12, copperWall));
          });
        });
      });

      // Lower north gallery wing with its own parallel gable roof (multi-ridge silhouette).
      b.translate(2, 1.3, -21.5, () => {
        b.box(62, 12.5, 14, copperWall);
        for (let i = 0; i < 9; i++) {
          const x = -26 + i * 6.5;
          b.translate(x, 3.0, -7.05, () => b.box(2.8, 5.5, 0.24, C.glassDark));
        }
        b.translate(0, 12.5, 0, () =>
          b.prismGable(64, 8.8, 15.8, roofCol, { axis: 'x', gableColor: copperWall }),
        );
      });

      // Glazed east-end entrance screen set into the tall gable wall (local +x), firmly inside museum walls.
      b.translate(41.08, 1.3, 0, () => {
        b.translate(0, 1.2, 0, () => {
          b.box(0.35, 15.5, 20, C.glassDark);
          for (const z of [-8, -4, 0, 4, 8]) b.translate(0.2, 0, z, () => b.box(0.3, 15.6, 0.35, copperSeam));
          b.translate(0.2, 5.2, 0, () => b.box(0.3, 0.35, 20.2, copperSeam));
          b.translate(0.2, 10.4, 0, () => b.box(0.3, 0.35, 20.2, copperSeam));
        });
      });

      // Four reconstructed Vasa masts rising from inside the ship-hall roof (not from a standalone hull).
      // Each has a tapered lower mast, topmast, crosstrees, yards along local z and thin standing rigging to the roof.
      const masts = [
        { x: -25, top: 58, yardA: 19, yardB: 13 },
        { x: -7, top: 69, yardA: 24, yardB: 16 },
        { x: 11, top: 63, yardA: 21, yardB: 14 },
        { x: 28, top: 54, yardA: 17, yardB: 11 },
      ];
      for (const m of masts) {
        const baseY = 22.0;
        const lowerH = m.top - baseY - 10;
        b.translate(m.x, baseY, -1.2, () => {
          const wood = '#8c5a3c';
          b.cylinder(1.2, lowerH, 10, wood, { rTop: 0.65 });
          b.translate(0, lowerH - 0.3, 0, () => b.cylinder(0.62, 10.3, 8, wood, { rTop: 0.2 }));
          b.translate(0, lowerH - 0.5, 0, () => b.box(2.2, 0.55, 5.2, C.brownDark));
          b.beam([0, lowerH * 0.58, -m.yardA / 2], [0, lowerH * 0.58, m.yardA / 2], 0.9, wood);
          b.beam([0, lowerH + 3.0, -m.yardB / 2], [0, lowerH + 3.0, m.yardB / 2], 0.65, wood);
          // Shrouds to both sides of the roof and stays fore/aft along the ridge — all anchored on roof surfaces.
          const shroudY = lowerH - 1.2;
          for (const side of [-1, 1]) {
            for (const dx of [-3.2, 3.2]) {
              const az = side * 15.5;
              const worldZ = az - 1.2;
              const roofSurfaceY = 23.3 + 14.5 * (1 - Math.abs(worldZ) / 18.25) - 0.4;
              b.beam([0, shroudY, 0], [dx, roofSurfaceY - baseY, az], 0.13, C.slateDark);
            }
          }
          const ridgeLocalY = 23.3 + 14.5 * (1 - 1.2 / 18.25) - baseY - 0.3;
          b.beam([0, shroudY + 2, 0], [-13, ridgeLocalY, 0], 0.13, C.slateDark);
          b.beam([0, shroudY + 2, 0], [13, ridgeLocalY, 0], 0.13, C.slateDark);
        });
      }
    },
  },

  {
    id: 'riddarholmen-church',
    cityId: 'stockholm-gamla-stan',
    position: [-475.45, 194.19],
    yaw: 0.1386,
    camYaw: 0.8886,
    frontYaw: 0.8886,
    scaleNote:
      'Riddarholmskyrkan medieval stone/brick church (~68×36 m footprint) with polygonal choir, side chapel gables, buttressed lancet nave and western tower carrying a visibly open cast-iron lattice spire to ~80.5 m.',
    references: [
      {
        title: 'Riddarholmen Church (Riddarholmskyrkan) — medieval burial church and open cast-iron spire',
        url: 'https://en.wikipedia.org/wiki/Riddarholmen_Church',
      },
    ],
    build(b) {
      const stone = C.sandstone;
      const trim = C.stoneLight;

      // Nave along local x (centre z = -1.5), x from -27 to +28.
      b.translate(0.5, 0, -1.5, () => {
        b.box(56, 1.2, 19.5, C.sandstoneDark);
        b.box(55, 22, 18, stone);
        band(b, 55, 18, 21.3, 0.7, 0.4, trim);
        b.translate(0, 22, 0, () =>
          b.prismGable(56.5, 12.2, 20, C.slateDark, { axis: 'x', gableColor: stone }),
        );
        // Roof ridge cresting.
        for (let x = -24; x <= 24; x += 6)
          b.translate(x, 34.0, 0, () => b.box(0.25, 1.4, 0.25, C.bronzeDark));

        for (let x = -22; x <= 22; x += 7.4) {
          for (const s of [-1, 1]) {
            b.translate(x, 0, s * 9.4, () => {
              b.box(1.3, 21.5, 2.1, C.sandstoneDark);
              b.translate(0, 21.4, 0, () => b.cylinder(0.75, 3.0, 4, trim, { rTop: 0.05 }));
            });
          }
        }
      });

      // Clerestory Gothic windows above side chapel roofs, directly on nave ±z planes (z = -10.5 and +7.5).
      for (const side of ['front', 'back']) {
        const extent = side === 'front' ? 7.5 : 10.5;
        for (const u of [-19, -12, -5, 2, 9, 16])
          onWall(b, side, extent, u, 16.8, () =>
            framedWindow(b, 1.7, 4.2, { frame: trim, crown: 'pointed' }),
          );
      }

      // South cross-gabled chapels (local +z side), kept within z ≤ 16.8.
      for (let i = 0; i < 4; i++) {
        const cx = -19 + i * 12.5;
        b.translate(cx, 0, 10.6, () => {
          b.box(10.8, 14.2, 10.5, i % 2 === 0 ? C.brick : stone);
          band(b, 10.8, 10.5, 13.6, 0.5, 0.3, trim);
          b.translate(0, 14.2, 0, () =>
            b.prismGable(10.6, 5.4, 10.8, C.slateDark, {
              axis: 'z',
              gableColor: i % 2 === 0 ? C.brick : stone,
            }),
          );
          // Pointed lancet on outward +z chapel face.
          b.translate(0, 3.4, 5.28, () => framedWindow(b, 2.3, 7.2, { frame: trim, crown: 'pointed' }));
          for (const bx of [-5.1, 5.1])
            b.translate(bx, 0, 5.35, () => b.box(1.0, 14.0, 1.2, C.sandstoneDark));
        });
      }

      // North chapel aisle (local -z side).
      b.translate(-2, 0, -13.2, () => {
        b.box(42, 13.8, 8.6, stone);
        b.translate(0, 13.8, 0, () =>
          b.prismGable(43, 5.6, 9.6, C.slateDark, { axis: 'x', gableColor: stone }),
        );
        for (let i = 0; i < 5; i++) {
          const x = -16 + i * 8;
          b.translate(x, 3.2, -4.34, () => framedWindow(b, 2.0, 6.8, { frame: trim, crown: 'pointed' }));
          b.translate(x + 4, 0, -4.55, () => b.box(1.1, 13.6, 1.2, C.sandstoneDark));
        }
      });

      // Polygonal eastern choir apse (half embedded in nave east end) with steep faceted roof.
      b.translate(26.5, 0, -1.5, () => {
        b.cylinder(9.4, 1.1, 8, C.sandstoneDark);
        b.translate(0, 1.1, 0, () => b.cylinder(9.0, 19.5, 8, stone));
        b.translate(0, 20.6, 0, () => b.cylinder(9.8, 9.5, 8, C.slateDark, { rTop: 0.35 }));
        for (const deg of [-67.5, -22.5, 22.5, 67.5]) {
          const a = (deg * Math.PI) / 180;
          b.translate(Math.cos(a) * 8.35, 5.2, Math.sin(a) * 8.35, () =>
            b.rotateY(Math.PI / 2 - a, () => framedWindow(b, 1.9, 10.0, { frame: trim, crown: 'pointed' })),
          );
        }
        b.translate(0, 29.8, 0, () => b.cross(2.0, C.goldDark));
      });

      // Western masonry tower at local (-30, 0), carrying the open cast-iron lattice spire.
      b.translate(-30, 0, 0, () => {
        b.box(12.4, 1.2, 12.4, C.sandstoneDark);
        b.box(11, 32, 11, stone);
        for (const sx of [-1, 1])
          for (const sz of [-1, 1])
            b.translate(sx * 5.25, 0, sz * 5.25, () => b.box(1.8, 32.5, 1.8, C.sandstoneDark));
        for (const y of [10.5, 20.5, 31.2]) band(b, 11, 11, y, 0.55, 0.3, trim);

        for (const side of ['front', 'back', 'right', 'left']) {
          onWall(b, side, 5.5, 0, 3.5, () => framedWindow(b, 2.1, 5.8, { frame: trim, crown: 'pointed' }));
          onWall(b, side, 5.5, 0, 13.0, () => framedWindow(b, 1.8, 5.8, { frame: trim, crown: 'pointed' }));
          // Tall paired belfry lancets.
          for (const u of [-1.9, 1.9])
            onWall(b, side, 5.5, u, 22.4, () =>
              framedWindow(b, 1.45, 6.8, { frame: trim, crown: 'pointed' }),
            );
        }

        // Tower parapet cornice, corner pinnacles and solid roof deck beneath the open iron lantern.
        b.translate(0, 32, 0, () => {
          b.box(12.8, 1.1, 12.8, trim);
          b.translate(0, 1.0, 0, () => b.parapet(11.8, 11.8, 1.4, 0.5, stone));
          for (const sx of [-1, 1])
            for (const sz of [-1, 1])
              b.translate(sx * 5.4, 1.1, sz * 5.4, () => {
                b.box(1.7, 3.4, 1.7, trim);
                b.translate(0, 3.4, 0, () => b.cylinder(1.1, 3.6, 6, C.slateDark, { rTop: 0.06 }));
              });
        });

        // Open cast-iron lattice spire from y = 33.1 to ~80.5 m including gilded finial.
        openIronLatticeSpire(b, 0, 0, 33.1, 78.8);
      });
    },
  },
];
