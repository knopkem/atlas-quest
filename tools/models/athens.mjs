/**
 * Curated architectural model specifications for athens-historic-centre.
 * Authored in real metres, Y-up, local origin at ground-level placement footprint centre.
 * Local +X maps to world (cos(yaw), -sin(yaw)); local +Z maps to world (sin(yaw), cos(yaw)).
 */
import { C } from './common.mjs';

const MARBLE = C.cream;
const MARBLE_HI = C.white;
const MARBLE_WARM = C.sandstoneLight;
const ROCK = C.sandstone;
const ROCK_DARK = C.sandstoneDark;
const RELIEF_DARK = C.greyMid;

/** Doric column: no base, entasis taper, echinus + square abacus. Broken columns omit capital. */
function doricColumn(b, r, h, col = MARBLE, { broken = false, seg = 12 } = {}) {
  if (broken) {
    const shaftH = Math.max(0.6, h - 0.35);
    b.cylinder(r, shaftH, seg, col, { rTop: r * 0.96, capTop: true });
    // Rough fractured drum surface on top.
    b.translate(r * 0.14, shaftH - 0.05, -r * 0.12, () =>
      b.cylinder(r * 0.52, 0.42, 7, MARBLE_WARM, { rTop: r * 0.32 }),
    );
    return;
  }
  const capH = r * 1.05;
  const shaftH = h - capH;
  b.cylinder(r, shaftH, seg, col, { rTop: r * 0.81, capTop: false });
  b.translate(0, shaftH - 0.04, 0, () => {
    b.cylinder(r * 0.85, capH * 0.42, seg, col, { rTop: r * 1.28, capTop: false });
    b.translate(0, capH * 0.42, 0, () => b.box(r * 2.85, capH * 0.63, r * 2.85, MARBLE_HI));
  });
}

/** Ionic column: Attic base (plinth + torus mouldings), tapered shaft, volute bolster capital. */
function ionicColumn(b, r, h, col = MARBLE) {
  const baseH = r * 0.85;
  const capH = r * 1.25;
  b.box(r * 2.95, baseH * 0.36, r * 2.95, MARBLE_HI);
  b.translate(0, baseH * 0.36, 0, () => b.cylinder(r * 1.34, baseH * 0.34, 12, col, { rTop: r * 1.22 }));
  b.translate(0, baseH * 0.7, 0, () => b.cylinder(r * 1.14, baseH * 0.3, 12, col, { rTop: r * 1.02 }));
  const shaftH = h - baseH - capH;
  b.translate(0, baseH, 0, () => b.cylinder(r, shaftH, 12, col, { rTop: r * 0.84, capTop: false }));
  b.translate(0, h - capH, 0, () => {
    // Echinus band under volutes.
    b.cylinder(r * 0.92, capH * 0.24, 12, col, { rTop: r * 1.25 });
    // Bolster + twin spiral volute drums facing along local Z (front/back faces of entablature).
    b.translate(0, capH * 0.22, 0, () => {
      b.box(r * 2.5, capH * 0.46, r * 1.7, col);
      for (const sx of [-1, 1]) {
        b.translate(sx * r * 1.22, capH * 0.24, 0, () =>
          b.rotateX(Math.PI / 2, () => b.cylinder(r * 0.52, r * 2.05, 10, MARBLE_HI)),
        );
      }
      b.translate(0, capH * 0.46, 0, () => b.box(r * 3.35, capH * 0.32, r * 2.35, MARBLE_HI));
    });
  });
}

/** Corinthian column: Attic base, tall shaft, flared acanthus capital with leaf ring and abacus. */
function corinthianColumn(b, r, h, col = MARBLE) {
  const baseH = r * 0.8;
  const capH = r * 1.85;
  b.box(r * 2.9, baseH * 0.38, r * 2.9, MARBLE_HI);
  b.translate(0, baseH * 0.38, 0, () => b.cylinder(r * 1.3, baseH * 0.62, 12, col, { rTop: r * 1.08 }));
  const shaftH = h - baseH - capH;
  b.translate(0, baseH, 0, () => b.cylinder(r, shaftH, 14, col, { rTop: r * 0.85, capTop: false }));
  b.translate(0, h - capH, 0, () => {
    b.cylinder(r * 0.9, capH * 0.78, 12, col, { rTop: r * 1.5, capTop: false });
    // Two tiers of acanthus leaves around the bell.
    for (let tier = 0; tier < 2; tier++) {
      const n = 8;
      const yy = capH * (0.06 + tier * 0.3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + tier * (Math.PI / n);
        b.rotateY(a, () =>
          b.translate(0, yy, r * (1.04 + tier * 0.14), () =>
            b.rotateX(0.22, () => b.box(r * 0.52, capH * 0.34, r * 0.22, MARBLE_WARM)),
          ),
        );
      }
    }
    b.translate(0, capH * 0.78, 0, () => {
      b.box(r * 3.25, capH * 0.22, r * 3.25, MARBLE_HI);
      b.translate(0, capH * 0.22, 0, () => b.box(r * 2.8, capH * 0.08, r * 2.8, MARBLE_HI));
    });
  });
}

/** Classical entablature along local X (or rotated by rotY) with architrave, triglyphs/metopes, cornice. */
function entablatureX(b, cx, y, cz, length, depth, { height = 3.0, rotY = 0, dentils = false } = {}) {
  b.translate(cx, y, cz, () =>
    b.rotateY(rotY, () => {
      b.box(length, height * 0.43, depth * 0.88, MARBLE);
      const friezeH = height * 0.34;
      b.translate(0, height * 0.43, 0, () => b.box(length, friezeH, depth * 0.9, MARBLE_WARM));
      const step = dentils ? 0.85 : 1.32;
      const count = Math.max(2, Math.floor((length - 0.5) / step));
      for (let i = 0; i <= count; i++) {
        const x = -length / 2 + 0.45 + ((length - 0.9) * i) / count;
        if (dentils) {
          // Ionic dentil course blocks.
          for (const sz of [-1, 1])
            b.translate(x, height * 0.43 + friezeH * 0.72, sz * (depth * 0.46), () =>
              b.box(0.28, 0.3, 0.3, MARBLE_HI),
            );
        } else {
          // Triglyph blocks proud of the frieze on both faces.
          for (const sz of [-1, 1])
            b.translate(x, height * 0.43, sz * (depth * 0.45 + 0.04), () =>
              b.box(0.52, friezeH, 0.12, C.slateLight),
            );
        }
      }
      b.translate(0, height * 0.77, 0, () => b.box(length + 0.35, height * 0.23, depth + 0.45, MARBLE_HI));
    }),
  );
}

/** Sculpted caryatid column-figure standing at local y=0, capital abacus flush at y=h. */
function caryatid(b, h = 2.45) {
  const r = 0.27;
  b.box(0.72, 0.12, 0.72, MARBLE_HI);
  // Pleated peplos skirt with vertical drapery folds.
  const skirtH = h * 0.52;
  b.translate(0, 0.12, 0, () => {
    b.cylinder(r, skirtH, 12, MARBLE, { rTop: r * 0.82 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.rotateY(a, () =>
        b.translate(0, 0.02, r * 0.92, () => b.box(0.065, skirtH * 0.94, 0.07, MARBLE_WARM)),
      );
    }
  });
  // Torso, shoulders and arms held close (classical contrapposto hint via one knee bend offset).
  const torsoY = 0.12 + skirtH;
  b.translate(0, torsoY, 0, () => {
    b.cylinder(r * 0.84, h * 0.2, 10, MARBLE, { rTop: r * 1.06 });
    b.translate(0, h * 0.2, 0, () => b.box(r * 2.1, h * 0.045, r * 1.3, MARBLE));
    for (const sx of [-1, 1]) {
      b.translate(sx * r * 0.95, -h * 0.11, r * 0.16, () => b.box(0.1, h * 0.23, 0.12, MARBLE));
    }
  });
  // Head + polos headdress directly supporting the capital block.
  const headY = torsoY + h * 0.245;
  b.translate(0, headY, 0, () => {
    b.cylinder(0.16, h * 0.1, 10, MARBLE, { rTop: 0.14 });
    b.translate(0, h * 0.1, 0, () => b.cylinder(0.2, h * 0.085, 12, MARBLE_HI, { rTop: 0.23 }));
    b.translate(0, h * 0.185, 0, () => b.box(0.8, h - (headY + h * 0.185), 0.8, MARBLE_HI));
  });
}

/** Stepped crepidoma with `steps` rectangular marble courses, returns top Y. */
function crepidoma(b, w, d, y0, steps, stepH, inset, col = MARBLE) {
  for (let i = 0; i < steps; i++) {
    b.translate(0, y0 + i * stepH, 0, () =>
      b.box(w - i * 2 * inset, stepH, d - i * 2 * inset, i === steps - 1 ? col : MARBLE_WARM),
    );
  }
  return y0 + steps * stepH;
}

/** Fallen column drum lying on its side with axis along local X. */
function fallenDrum(b, x, y, z, r, len, yaw = 0, col = MARBLE) {
  b.translate(x, y, z, () => b.rotateY(yaw, () => b.rotateZ(Math.PI / 2, () => b.cylinder(r, len, 14, col))));
}

/** Irregular stepped ashlar ruin wall along local X (centred at cx, base y0, thickness t, depth along z). */
function ruinedWallX(b, cx, y0, cz, len, t, heights, col = MARBLE) {
  const segW = len / heights.length;
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i];
    if (h <= 0) continue;
    b.translate(cx - len / 2 + (i + 0.5) * segW, y0, cz, () => b.box(segW + 0.02, h, t, col));
  }
}

export default [
  {
    id: 'parthenon',
    cityId: 'athens-historic-centre',
    position: [-553.64, -148.96],
    yaw: 0.3248,
    camYaw: 1.0748,
    frontYaw: 1.0748,
    scaleNote:
      'Peripteral Doric octastyle temple ruin on a three-step crepidoma (~69.5×31 m stylobate over ~80×42 m limestone terrace), 46 outer columns at 10.4 m with missing/stubbed shafts, surviving north triglyph entablature, fragmented pediments and partial roof patch.',
    references: [{ title: 'Parthenon', url: 'https://en.wikipedia.org/wiki/Parthenon' }],
    build(b) {
      // Low Acropolis limestone outcrop terrace pad (map terrain is flat) + marble crepidoma.
      b.box(80, 0.85, 42.5, ROCK_DARK);
      b.translate(0.4, 0.85, -0.2, () => b.box(78.2, 0.95, 40.6, ROCK));
      const y0 = crepidoma(b, 74.4, 34.4, 1.8, 3, 0.5, 1.55, MARBLE); // top y = 3.3, top 71.3 x 31.3

      // Peripteral 8 x 17 Doric colonnade. Ruin pattern: north mostly intact, south heavily gapped.
      const halfX = 33.2;
      const halfZ = 14.2;
      const colH = 10.4;
      const r = 0.95;
      const xs = [];
      for (let i = 0; i < 17; i++) xs.push(-halfX + (2 * halfX * i) / 16);
      const zs = [];
      for (let i = 0; i < 8; i++) zs.push(-halfZ + (2 * halfZ * i) / 7);

      // Track which perimeter segments are supported by full columns for entablature placement.
      const northFull = [];
      for (let i = 0; i < 17; i++) {
        let frac = 1; // 1 = full, 0 < frac < 1 broken height fraction, 0 = missing
        if (i === 2 || i === 14) frac = 0;
        if (i === 3) frac = 0.42;
        northFull.push(frac);
      }
      const southFrac = [1, 0, 0.38, 0, 0.24, 0, 0.65, 1, 1, 1, 1, 1, 1, 0.52, 0, 1, 1];
      const eastFrac = [1, 1, 0.46, 1, 1, 1, 0.7, 1];
      const westFrac = [1, 0.62, 1, 0.33, 1, 0, 0.5, 1];

      const putCol = (x, z, frac) => {
        b.translate(x, y0, z, () => {
          if (frac === 0) {
            // Empty column position: low drum remnant pad flush with stylobate.
            b.cylinder(r * 1.05, 0.32, 12, MARBLE_WARM);
          } else {
            doricColumn(b, r, frac >= 0.999 ? colH : colH * frac, MARBLE, { broken: frac < 0.999 });
          }
        });
      };

      for (let i = 0; i < 17; i++) {
        if (i !== 0 && i !== 16) {
          putCol(xs[i], -halfZ, northFull[i]);
          putCol(xs[i], halfZ, southFrac[i]);
        }
      }
      for (let i = 0; i < 8; i++) {
        putCol(-halfX, zs[i], westFrac[i]);
        if (i !== 0 && i !== 7) putCol(halfX, zs[i], eastFrac[i]);
        else putCol(halfX, zs[i], i === 0 ? westFrac[0] : southFrac[16]);
      }

      // Surviving entablature runs only where columns reach full height (north continuous, south middle, ends partial).
      const entY = y0 + colH;
      entablatureX(b, 0, entY, -halfZ, 2 * halfX + 2.4, 2.2, { height: 3.1 });
      entablatureX(b, 8.5, entY, halfZ, 31, 2.2, { height: 3.1 });
      // East & west end architraves (along local Z, rotated).
      entablatureX(b, halfX, entY, -4.1, 20.2, 2.2, { height: 3.1, rotY: Math.PI / 2 });
      entablatureX(b, -halfX, entY, -7.2, 14.1, 2.2, { height: 3.1, rotY: Math.PI / 2 });

      // Fragmented pediments on east (+X) and west (-X): stepped tympanum remnants + broken raking cornices.
      for (const [px, sideScale] of [
        [halfX, 1],
        [-halfX, 0.62],
      ]) {
        b.translate(px, entY + 3.1, 0, () => {
          // Tympanum stepped courses (ruined, asymmetric heights along width).
          const stepsN = 6;
          for (let s = 0; s < stepsN; s++) {
            const spanZ = (halfZ * 2 - 1) * (1 - s / (stepsN + 0.3));
            const h = 0.72;
            const shiftZ = sideScale < 1 && s > 2 ? -3.5 * (s - 2) * 0.4 : 0;
            if (sideScale < 1 && s > 3) continue;
            b.translate(0, s * h, shiftZ, () => b.box(1.15, h, spanZ, MARBLE_WARM));
          }
          // Raking cornice beams along both slopes (partial on west).
          for (const sz of [-1, 1]) {
            const reach = sideScale < 1 && sz > 0 ? 0.52 : 0.96;
            const a = [0, 0.25, sz * (halfZ + 0.9)];
            const apex = [0, 4.85, 0];
            const mid = [a[0], a[1] + (apex[1] - a[1]) * reach, a[2] + (apex[2] - a[2]) * reach];
            b.beam(a, mid, 0.85, MARBLE_HI);
          }
          // Scattered pediment sculpture blocks along the base.
          for (const zz of [-8, -4.5, 5.5, 9.5]) {
            if (sideScale < 1 && zz > 0) continue;
            b.translate(0.2, 0.1, zz, () => b.box(1.1, 1.35, 1.9, MARBLE));
          }
        });
      }

      // Fragmented marble roof patch over east end of cella (ridge parallel to long X axis).
      b.translate(20.5, entY + 3.1, 0, () => {
        b.prismGable(14.5, 3.1, 17.5, MARBLE_WARM, { axis: 'x', gableColor: MARBLE });
        for (let i = -3; i <= 3; i++) {
          const zz = i * 2.3;
          const topY = 3.1 * (1 - Math.abs(zz) / 8.75);
          b.translate(0, topY - 0.1, zz, () => b.box(14.6, 0.22, 0.32, MARBLE_HI));
        }
      });

      // Cella (naos) inner ashlar walls: segmented ruined tops, pronaos/opisthodomos door openings.
      const cellaHalfX = 25.5;
      const cellaHalfZ = 10.2;
      b.translate(0, y0, 0, () => b.box(52.5, 0.35, 21.5, MARBLE_WARM));
      ruinedWallX(
        b,
        0,
        y0 + 0.35,
        -cellaHalfZ,
        50.5,
        1.05,
        [5.8, 7.4, 9.8, 10.8, 10.2, 8.4, 6.2, 7.1, 4.5, 6.8],
        MARBLE_WARM,
      );
      ruinedWallX(
        b,
        -1.5,
        y0 + 0.35,
        cellaHalfZ,
        47.5,
        1.05,
        [3.2, 4.8, 2.1, 5.5, 6.4, 4.0, 3.5, 2.2, 4.1, 3.0],
        MARBLE,
      );
      // East and west cross-walls flanking open cella doorways (dark doorway recess).
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          b.translate(sx * cellaHalfX, y0 + 0.35, sz * 7.1, () =>
            b.box(1.1, sx > 0 ? 8.4 : 6.2, 6.2, MARBLE_WARM),
          );
        }
        b.translate(sx * cellaHalfX, y0 + 8.2, 0, () => b.box(1.2, 1.2, 8.4, MARBLE)); // door lintel fragment
        b.translate(sx * (cellaHalfX - 0.6), y0 + 0.35, 0, () => b.box(0.2, 6.4, 5.2, C.brownDark));
      }
      // Interior two-storey colonnade remnants along cella sides.
      for (let i = -4; i <= 4; i++) {
        if (i === -2 || i === 3) continue;
        const h = i % 3 === 0 ? 7.2 : 4.4 + ((i * i) % 3);
        b.translate(i * 4.6, y0 + 0.35, -7.2, () => doricColumn(b, 0.56, h, MARBLE, { broken: h < 7 }));
      }

      // Fallen column drums lying on the steps and around the south flank.
      const drumSpots = [
        [-22, 18.6, 0.25],
        [-19.5, 19.8, -0.4],
        [-16.5, 18.9, 0.9],
        [-9, 19.5, 0.1],
        [-6.2, 20.4, 0.7],
        [19, 19.2, -0.3],
        [22.4, 20.1, 0.5],
        [28, 18.4, 1.1],
        [-38.5, 8, 0.2],
        [-38.8, 3.5, 1.4],
      ];
      for (const [dx, dz, a] of drumSpots) fallenDrum(b, dx, 2.25, dz, 0.92, 1.65, a, MARBLE_WARM);
    },
  },

  {
    id: 'erechtheion',
    cityId: 'athens-historic-centre',
    position: [-574.98, -209.4],
    yaw: 0.3248,
    camYaw: 1.0748,
    frontYaw: 1.0748,
    scaleNote:
      'Asymmetric Ionic Erechtheion complex (~28×25 m main footprint on ~32×30 m rock podium): east 6-column Ionic portico, projecting tall north porch with pediment, west engaged columns/windows, and south caryatid porch with six sculpted column-figures.',
    references: [{ title: 'Erechtheion', url: 'https://en.wikipedia.org/wiki/Erechtheion' }],
    build(b) {
      // Rock podium base (local +X = east front, -Z = north porch, +Z = south caryatid porch).
      b.box(31, 1.0, 25.5, ROCK_DARK);
      b.translate(0.6, 1.0, -0.4, () => b.box(29.4, 1.2, 24.2, ROCK));
      // Stepped temple terraces.
      const baseY = 2.2;
      crepidoma(b, 25.8, 12.6, baseY, 2, 0.3, 0.45, MARBLE); // top y = 2.8

      // Main cella body: dressed ashlar marble walls with string courses and uneven ruined roofline.
      b.translate(-1.2, 2.8, 0, () => {
        b.box(21.5, 8.6, 11.2, MARBLE);
        for (let k = 1; k < 8; k++) b.translate(0, k * 1.08, 0, () => b.box(21.56, 0.09, 11.26, MARBLE_WARM));
        // Frieze band + dentil cornice along long sides (Erechtheion dark Eleusinian limestone frieze).
        b.translate(0, 8.6, 0, () => {
          b.box(21.8, 0.75, 11.4, RELIEF_DARK);
          b.translate(0, 0.75, 0, () => b.box(22.5, 0.45, 12.1, MARBLE_HI));
          b.translate(0, 1.2, 0, () =>
            b.prismGable(22.3, 2.3, 11.6, MARBLE_WARM, { axis: 'x', gableColor: MARBLE }),
          );
        });
        // Remove-looking roof break: stepped partial cap covers west half cleanly (partial gable section above).
      });
      // Partial roof over eastern bay for jagged silhouette.
      b.translate(6.8, 11.4 + 0.75, 0, () => b.box(2.8, 0.5, 12.2, MARBLE_HI));

      // East portico: 6 Ionic columns on local +X facing east, on 2-step stylobate.
      const eastY = 2.8;
      for (const z of [-5.1, -3.05, -1.0, 1.0, 3.05, 5.1]) {
        b.translate(13.2, eastY, z, () => ionicColumn(b, 0.5, 8.4, MARBLE));
        // Recessed dark window/door openings behind the east colonnade.
        b.translate(11.2, eastY + 0.6, z * 0.92, () => b.box(0.5, 5.6, 1.15, C.brownDark));
      }
      entablatureX(b, 13.2, eastY + 8.4, 0, 12.8, 2.2, { height: 2.5, rotY: Math.PI / 2, dentils: true });
      // Fragment of east pediment raking cornice.
      b.translate(13.2, eastY + 10.9, 0, () => {
        for (const sz of [-1, 1]) {
          const reach = sz < 0 ? 0.85 : 0.45;
          b.beam([0, 0.2, sz * 6.2], [0, 0.2 + 2.4 * reach, sz * 6.2 * (1 - reach)], 0.55, MARBLE_HI);
        }
      });

      // North porch (tall, projecting toward local -Z on west-centre), high podium, pedimented Ionic portico.
      const nx = -4.4;
      b.translate(nx, 0, -10.4, () => {
        // High podium wall from rock base up to 4.3 m with moulded base & cornice.
        b.box(10.6, 1.1, 10.6, MARBLE_WARM);
        b.translate(0, 1.1, 0, () => b.box(10.1, 2.1, 10.1, MARBLE));
        b.translate(0, 3.2, 0, () => b.box(10.8, 0.5, 10.8, MARBLE_HI));
      });
      const northY = 3.9;
      const northColH = 8.7;
      for (const cx of [-4.35, -1.45, 1.45, 4.35]) {
        b.translate(nx + cx, northY, -14.9, () => ionicColumn(b, 0.56, northColH, MARBLE));
      }
      // Side return columns of the north porch (one on each side wall).
      for (const sx of [-1, 1]) {
        b.translate(nx + sx * 4.35, northY, -11.2, () => ionicColumn(b, 0.56, northColH, MARBLE));
        // Coffer side architrave along Z.
        b.translate(nx + sx * 4.35, northY + northColH, -12.6, () => b.box(1.7, 1.9, 6.6, MARBLE));
      }
      // North porch back wall & dark doorway recess into building.
      b.translate(nx, northY, -5.9, () => {
        b.box(9.2, 8.7, 0.8, MARBLE_WARM);
        b.box(3.4, 6.6, 0.95, C.brownDark);
      });
      entablatureX(b, nx, northY + northColH, -14.9, 11.2, 2.3, { height: 2.35, dentils: true });
      // North porch pediment (triangular gable facing local -Z): full crisp pediment using prismGable ridge along Z? Use custom face along X.
      b.translate(nx, northY + northColH + 2.35, -14.9, () => {
        // Gable prism with ridge along Z rotated so triangle faces -Z: rotateY(PI/2) maps local X -> -Z world direction.
        b.rotateY(Math.PI / 2, () => {
          b.prismGable(2.5, 2.5, 11.4, MARBLE_WARM, { axis: 'x', gableColor: MARBLE });
        });
        for (const sx of [-1, 1]) b.beam([sx * 5.9, 0.15, 1.35], [0, 2.75, 1.35], 0.55, MARBLE_HI);
      });

      // South Caryatid Porch near the WEST end (local x ≈ -7.4, local +Z), on solid parapet wall.
      const cx = -7.4;
      b.translate(cx, 0, 8.9, () => {
        // Projecting podium/parapet from y=2.2 to y=5.3.
        b.box(7.8, 0.9, 6.6, MARBLE_WARM);
        b.translate(0, 0.9, 0, () => b.box(7.4, 1.9, 6.2, MARBLE));
        b.translate(0, 2.8, 0, () => b.box(8.0, 0.4, 6.8, MARBLE_HI));
      });
      const carY = 5.3;
      const carH = 2.45;
      // Six sculpted column-figures: 4 across the south front, 2 at the back corners.
      for (const ox of [-2.85, -0.95, 0.95, 2.85]) {
        b.translate(cx + ox, carY, 11.35, () => caryatid(b, carH));
      }
      for (const ox of [-2.85, 2.85]) {
        b.translate(cx + ox, carY, 6.65, () => caryatid(b, carH));
      }
      // Caryatid entablature + flat stone ceiling roof (famously flat-roofed, no tall pediment).
      entablatureX(b, cx, carY + carH, 9.0, 7.9, 6.4, { height: 1.25, dentils: true });
      b.translate(cx, carY + carH + 1.25, 9.0, () => b.box(7.7, 0.45, 6.2, MARBLE_WARM));

      // Asymmetric west facade: engaged Ionic columns and four famous windows between them.
      for (let i = 0; i < 4; i++) {
        const z = -4.2 + i * 2.8;
        b.translate(-12.1, 2.8, z, () => {
          b.box(0.45, 8.2, 0.65, MARBLE_HI);
          b.translate(0, 8.2, 0, () => b.box(0.6, 0.45, 0.95, MARBLE_HI));
          if (i < 3) b.translate(-0.15, 3.4, 1.4, () => b.box(0.2, 2.5, 1.1, C.brownDark));
        });
      }
      // South-west small side stair & base mouldings break up the massing.
      for (let s = 0; s < 5; s++) {
        b.translate(-13.4 - s * 0.35, 0.6 + (4 - s) * 0.32, 8.5, () => b.box(0.7, 0.32, 4.2, MARBLE_WARM));
      }
    },
  },

  {
    id: 'propylaea-athens',
    cityId: 'athens-historic-centre',
    position: [-692.02, -165.24],
    yaw: -1.3522,
    camYaw: -0.6022,
    frontYaw: -0.6022,
    scaleNote:
      'Winged Propylaea gateway (~47×28 m overall) rotated to its OSM orientation: west hexastyle Doric facade facing local +Z (WSW), cross-wall with five open passage doorways, interior Ionic column rows, north Pinacotheca wing and smaller set-back south wing.',
    references: [
      {
        title: 'Propylaea (Acropolis of Athens)',
        url: 'https://en.wikipedia.org/wiki/Propylaea_(Acropolis_of_Athens)',
      },
    ],
    build(b) {
      // Local +Z = west entrance approach (front), local X spans north wing (-X) to south wing (+X).
      // Keep all local Z <= 12.4 so the Athena Nike OBB (local Z >= ~16.3 here) never overlaps.
      b.translate(-2.5, 0, -1.5, () => {
        b.box(43, 1.1, 25.5, ROCK_DARK);
        b.translate(0, 1.1, 0, () => b.box(41.5, 0.8, 24, ROCK));
      });

      // Stepped marble platform of central hall & front approach stairs.
      const y0 = 2.6;
      b.translate(0, 1.9, -1.5, () => {
        b.box(24.8, 0.35, 22.2, MARBLE_WARM);
        b.box(23.6, 0.7, 21.2, MARBLE);
      });
      // Approach steps at front (+Z) kept compact inside local z <= 11.8.
      for (let s = 0; s < 4; s++) {
        b.translate(0, 1.9 + s * 0.175, 10.9 - s * 0.55, () => b.box(20.5, 0.18, 0.9, MARBLE));
      }

      const colH = 9.2;
      const xs = [-9.4, -5.8, -2.2, 2.2, 5.8, 9.4]; // 6 Doric columns, wider central intercolumniation

      // West hexastyle Doric portico (6 columns facing +Z at z = +7.6).
      for (const x of xs) {
        b.translate(x, y0, 7.6, () => doricColumn(b, 0.86, colH, MARBLE));
      }
      entablatureX(b, 0, y0 + colH, 7.6, 22.4, 2.5, { height: 2.8 });

      // East hexastyle Doric portico facing -Z at z = -11.0 (partial entablature).
      for (const x of xs) {
        b.translate(x, y0, -11.0, () => doricColumn(b, 0.86, colH, MARBLE));
      }
      entablatureX(b, 0, y0 + colH, -11.0, 22.4, 2.5, { height: 2.8 });

      // Cross-wall with FIVE genuine open passage openings at z = +3.2 (six masonry piers + lintel).
      const crossZ = 3.2;
      const openings = [
        { c: -7.6, w: 1.7 },
        { c: -3.9, w: 2.1 },
        { c: 0, w: 3.0 },
        { c: 3.9, w: 2.1 },
        { c: 7.6, w: 1.7 },
      ];
      const wallLeft = -11.2;
      const wallRight = 11.2;
      let cursor = wallLeft;
      const wallH = 8.6;
      for (const op of openings) {
        const l = op.c - op.w / 2;
        const r = op.c + op.w / 2;
        if (l > cursor) {
          b.translate((cursor + l) / 2, y0, crossZ, () => b.box(l - cursor, wallH, 2.4, MARBLE_WARM));
        }
        // Door jamb trim & relieving lintel block proud on both faces.
        for (const sz of [-1, 1]) {
          b.translate(op.c, y0 + wallH - 0.65, crossZ + sz * 1.24, () =>
            b.box(op.w + 0.7, 0.55, 0.14, MARBLE_HI),
          );
        }
        cursor = r;
      }
      if (wallRight > cursor) {
        b.translate((cursor + wallRight) / 2, y0, crossZ, () =>
          b.box(wallRight - cursor, wallH, 2.4, MARBLE_WARM),
        );
      }
      // Continuous lintel + ceiling beams over the 5 passages (leaves openings below clear).
      b.translate(0, y0 + wallH, crossZ, () => b.box(23, 0.65, 2.7, MARBLE));

      // Interior Ionic columns: 2 rows of 3 taller Ionic columns flanking the central ramp aisle.
      for (const ix of [-4.7, 4.7]) {
        for (const iz of [-8.2, -3.9, 0.4]) {
          b.translate(ix, y0, iz, () => ionicColumn(b, 0.64, 10.8, MARBLE));
        }
        // Longitudinal Ionic architraves connecting interior rows (partial spans).
        b.translate(ix, y0 + 10.8, -4.0, () => b.box(1.6, 1.0, 10.4, MARBLE_HI));
      }
      // Transverse coffered ceiling beams across central hall (some missing for ruin realism).
      for (const bz of [-8.2, -5.6, -3.9, -1.5]) {
        b.translate(0, y0 + 11.8, bz, () => b.box(21.8, 0.85, 0.9, MARBLE_WARM));
      }

      // Fragmented pediment above west portico (raking cornices + partial tympanum) & partial roof over east bay.
      b.translate(0, y0 + colH + 2.8, 7.6, () => {
        b.rotateY(Math.PI / 2, () => {
          // Low stepped tympanum fragment (leaves top centre open).
          b.box(2.2, 0.7, 21.5, MARBLE_WARM);
          b.box(1.6, 0.7, 15.5, MARBLE_WARM);
          b.translate(0, 0.7, 0, () => b.box(1.4, 0.65, 11.2, MARBLE_WARM));
        });
        for (const sx of [-1, 1]) {
          const reach = sx < 0 ? 0.92 : 0.68;
          b.beam([sx * 11.4, 0.2, 1.35], [sx * 11.4 * (1 - reach), 0.2 + 3.6 * reach, 1.35], 0.7, MARBLE_HI);
        }
      });
      // Partial gabled roof slabs over rear (east) part of hall.
      b.translate(0, y0 + colH + 2.8, -8.6, () => b.prismGable(5.6, 2.4, 21.0, MARBLE_WARM, { axis: 'z' }));

      // NORTH WING (-X, Pinacotheca): projects west/forward (+Z) with 3-column Doric porch.
      const nWingX = -19.0;
      const nFrontZ = 8.2;
      b.translate(nWingX, 0, -1.2, () => {
        b.box(11.8, 1.1, 18.6, MARBLE_WARM); // base to y=1.1 (sits on rock)
        b.translate(0, 1.1, 0, () => {
          // Main body back/side walls; front left open behind the 3 Doric columns.
          b.box(11.2, 7.2, 16.8, MARBLE); // y = 1.1..8.3 local here? Keep explicit global below
        });
      });
      // Rebuild north wing cleanly in global local-Y coordinates for crisp heights:
      // (previous block is a solid raised wing mass from y=1.1 to y=8.3; add entablature, columns and roof)
      for (const cx of [-3.7, 0, 3.7]) {
        b.translate(nWingX + cx, 2.2, nFrontZ + 1.4, () => doricColumn(b, 0.68, 8.0, MARBLE));
      }
      // Portico base platform for north wing front columns (from ground to 2.2).
      b.translate(nWingX, 1.9, nFrontZ + 1.4, () => b.box(11.4, 0.3, 2.8, MARBLE));
      entablatureX(b, nWingX, 2.2 + 8.0, nFrontZ + 1.4, 11.6, 2.1, { height: 2.1 });
      // Connect north wing inner entablature back to main block.
      b.translate(nWingX, 10.2, -1.2, () => b.box(11.8, 1.2, 18.6, MARBLE));
      b.translate(nWingX, 11.4, -1.2, () => b.prismGable(18.8, 2.3, 12.0, MARBLE_WARM, { axis: 'z' }));

      // SOUTH WING (+X): smaller and set back (front stops well short of Athena Nike bastion).
      const sWingX = 16.6;
      b.translate(sWingX, 1.9, -2.6, () => b.box(9.2, 6.2, 15.6, MARBLE));
      for (const cx of [-2.8, 0, 2.8]) {
        b.translate(sWingX + cx, y0, 5.4, () => doricColumn(b, 0.62, 7.2, MARBLE));
      }
      entablatureX(b, sWingX, y0 + 7.2, 5.4, 9.4, 1.9, { height: 1.85 });
      b.translate(sWingX, 1.9 + 6.2, -2.6, () => b.box(9.6, 0.9, 16.0, MARBLE_WARM));
      // Partial roof strip on south wing back half.
      b.translate(sWingX, 2.6 + 6.2 + 0.9, -5.8, () =>
        b.prismGable(8.8, 1.8, 9.4, MARBLE_WARM, { axis: 'z' }),
      );
    },
  },

  {
    id: 'temple-of-athena-nike',
    cityId: 'athens-historic-centre',
    position: [-710.52, -143.66],
    yaw: -0.0841,
    camYaw: 0.6659,
    frontYaw: 0.6659,
    scaleNote:
      'Tiny amphiprostyle Ionic temple of Athena Nike (~8.8×5.4 m temple) with four-column Ionic porticos on both short (+X east and -X west) ends, perched on a ~10.8×7.6 m battered ashlar bastion rising ~8.7 m above ground; total height ~15.6 m.',
    references: [
      { title: 'Temple of Athena Nike', url: 'https://en.wikipedia.org/wiki/Temple_of_Athena_Nike' },
    ],
    build(b) {
      // Tall bastion podium (compact ~10.8 x 7.6 m maximum, ashlar courses + cornice).
      b.box(10.6, 0.8, 7.4, ROCK_DARK);
      b.translate(0, 0.8, 0, () => b.box(10.2, 7.3, 7.0, MARBLE_WARM));
      for (let k = 1; k <= 6; k++) {
        b.translate(0, 0.8 + k * 1.05, 0, () => b.box(10.25, 0.08, 7.05, ROCK_DARK));
      }
      // Bastion parapet/cornice moulding at y = 8.1..8.7.
      b.translate(0, 8.1, 0, () => b.box(10.8, 0.6, 7.6, MARBLE_HI));

      // Two-step crepidoma on bastion top (y = 8.7 -> 9.4).
      const topY = crepidoma(b, 8.8, 5.8, 8.7, 2, 0.35, 0.4, MARBLE);

      // Small cella body with east doorway and frieze moulding (amphiprostyle: no side peripteros).
      b.translate(0, topY, 0, () => {
        b.box(5.4, 3.65, 4.1, MARBLE);
        // Doorway on east front facing the Propylaea passage, window niches on side walls.
        b.translate(2.72, 0, 0, () => b.box(0.12, 2.6, 1.25, C.brownDark));
        for (const sz of [-1, 1]) {
          for (const wx of [-1.2, 1.2]) {
            b.translate(wx, 1.7, sz * 2.06, () => b.box(0.55, 1.1, 0.1, C.brownDark));
          }
        }
      });

      // FOUR Ionic columns at EACH short end (+X east and -X west): 8 columns total, 4 per portico.
      const colH = 3.65;
      for (const sx of [-1, 1]) {
        for (const z of [-1.62, -0.54, 0.54, 1.62]) {
          b.translate(sx * 3.45, topY, z, () => ionicColumn(b, 0.27, colH, MARBLE));
        }
      }

      // Continuous Ionic entablature with frieze + dentils spanning temple and both 4-column porticos.
      b.translate(0, topY + colH, 0, () => {
        b.box(8.4, 0.5, 5.2, MARBLE);
        b.translate(0, 0.5, 0, () => {
          b.box(8.4, 0.45, 5.2, MARBLE_WARM);
          // Small relief plaques along the continuous battle frieze.
          for (let i = -6; i <= 6; i++) {
            for (const sz of [-1, 1])
              b.translate(i * 0.62, 0.05, sz * 2.61, () => b.box(0.26, 0.34, 0.06, MARBLE_HI));
          }
        });
        b.translate(0, 0.95, 0, () => b.box(8.9, 0.25, 5.75, MARBLE_HI));
      });
      // Low-pitched gabled marble roof with gable pediments facing ±X (over the 4-column ends).
      b.translate(0, topY + colH + 1.2, 0, () =>
        b.prismGable(8.7, 1.45, 5.5, MARBLE_WARM, { axis: 'x', gableColor: MARBLE }),
      );
    },
  },

  {
    id: 'temple-of-olympian-zeus',
    cityId: 'athens-historic-centre',
    position: [16.08, 95.22],
    yaw: -0.1205,
    camYaw: 0.6295,
    frontYaw: 0.6295,
    scaleNote:
      'Open-air ruin of the Olympieion on a ~112×47 m three-step crepidoma: 16 standing 17.2 m Corinthian columns (13 in the SE corner cluster plus the separate 3-column group) with only isolated architrave fragments, no roof, and numerous fallen column drums.',
    references: [
      {
        title: 'Temple of Olympian Zeus, Athens',
        url: 'https://en.wikipedia.org/wiki/Temple_of_Olympian_Zeus,_Athens',
      },
    ],
    build(b) {
      // Wide three-step crepidoma (local X long axis), shifted slightly to match OSM footprint centre.
      b.translate(-5.5, 0, 0, () => {
        b.box(112, 0.8, 47, ROCK_DARK);
        b.box(109.2, 1.6, 45.4, MARBLE_WARM);
        b.box(106.6, 2.4, 44, MARBLE);
        // Inner cella foundation trace walls on the open stylobate (low 0.7 m ruins).
        b.translate(-2, 2.4, 0, () => {
          for (const sz of [-1, 1]) {
            b.translate(0, 0, sz * 13.5, () => b.box(74, 0.7, 1.6, ROCK));
          }
          for (const sx of [-1, 1]) {
            b.translate(sx * 37, 0, 0, () => b.box(1.6, 0.7, 28.5, ROCK));
          }
        });
      });

      const y0 = 2.4;
      const colH = 17.2;
      const r = 0.88;

      // 13-column corner group: outer row of 7 and inner row of 6 near local +X, -Z corner.
      const groupA = [];
      for (let i = 0; i < 7; i++) groupA.push([22.5 + i * 4.35, -18.6, i]);
      for (let i = 0; i < 6; i++) groupA.push([24.7 + i * 4.35, -14.2, i + 10]);
      // 3-column group at opposite (-X) end, matching the famous separated cluster.
      for (let i = 0; i < 3; i++) groupA.push([-49.0 + i * 4.35, -18.6, i + 20]);

      for (const [x, z] of groupA) {
        b.translate(x, y0, z, () => {
          b.box(2.55, 0.32, 2.55, MARBLE_WARM);
          b.translate(0, 0.32, 0, () => corinthianColumn(b, r, colH - 0.32, MARBLE));
        });
      }

      // Only isolated surviving architrave blocks on top of the main corner group (NO intact roof).
      // Outer row indices 1..2 and 3..4 bridged by single architrave spans, plus one broken block.
      const archY = y0 + colH;
      for (const [cx, len] of [
        [24.675, 4.35],
        [33.375, 4.35],
      ]) {
        b.translate(cx, archY, -18.6, () => {
          b.box(len, 1.55, 2.1, MARBLE);
          b.translate(0, 1.55, 0, () => b.box(len + 0.2, 0.42, 2.4, MARBLE_HI));
        });
      }
      // Single half-architrave slab resting on one inner-row column.
      b.translate(29.05, archY, -14.2, () => b.box(2.3, 1.35, 2.0, MARBLE_WARM));

      // Fallen 17th column: long train of drums lying in a rough line on the platform (fell 1852).
      for (let i = 0; i < 12; i++) {
        const x = -24 + i * 2.05;
        const z = 5.5 + Math.sin(i * 0.9) * 0.9 + i * 0.22;
        fallenDrum(
          b,
          x,
          y0 + 0.88,
          z,
          r * 0.96,
          1.85,
          0.12 + Math.sin(i * 1.7) * 0.16,
          i % 3 === 0 ? MARBLE_WARM : MARBLE,
        );
      }

      // Scattered fallen column drums and carved capital fragments across the stylobate & surroundings.
      const drums = [
        [-38, 12, 0.4],
        [-35.4, 14.8, 1.3],
        [-31, 17.5, 0.2],
        [-16, 17.8, 2.1],
        [-13.5, 19.6, 0.7],
        [-4, 14.2, 1.8],
        [2.5, 16.5, 0.5],
        [7.5, 13.8, 2.4],
        [15, 15.6, -0.6],
        [19.2, 18.4, 1.1],
        [28, 8.5, 0.3],
        [31.2, 11.4, 1.6],
        [36, 6.2, 2.0],
        [39.5, -3.5, 0.9],
        [41, 4.4, 1.4],
        [-44, -6, 0.8],
        [-40.5, -1.5, 2.2],
        [-28, -24.8, 0.5],
        [-25.2, -23.4, 1.9],
        [5, -24.6, 0.4],
      ];
      for (const [dx, dz, a] of drums) {
        // Ground level under outer drums is 0 (off platform) vs 2.4 on platform — place a low pad so y=0 is respected.
        const onPlat = Math.abs(dx + 5.5) < 52 && Math.abs(dz) < 21;
        if (onPlat) fallenDrum(b, dx, y0 + 0.88, dz, 0.86, 1.55, a, MARBLE_WARM);
        else fallenDrum(b, dx, 0.86, dz, 0.86, 1.55, a, MARBLE_WARM);
      }
      // Two toppled Corinthian capital blocks lying on the ground.
      for (const [kx, kz] of [
        [12, 10.5],
        [-30, 9.2],
      ]) {
        b.translate(kx, 0.1, kz, () =>
          b.rotateY(0.6, () => {
            b.cylinder(1.05, 1.3, 10, MARBLE, { rTop: 1.45 });
            b.translate(0, 1.3, 0, () => b.box(2.9, 0.4, 2.9, MARBLE_HI));
          }),
        );
      }
    },
  },

  {
    id: 'panathenaic-stadium',
    cityId: 'athens-historic-centre',
    position: [710.52, 208.49],
    yaw: 0.5492,
    camYaw: 1.2992,
    frontYaw: 1.2992,
    scaleNote:
      'Open horseshoe (U-shaped) marble Panathenaic Stadium (~252 m long × ~126 m wide outer tiers) oriented to its OSM long axis (yaw 0.5492): straight sides open at the north arched entrance facade (local -Z) and closed by the curved marble sphendone at local +Z, sandy track and 16 stepped white marble seating tiers.',
    references: [{ title: 'Panathenaic Stadium', url: 'https://en.wikipedia.org/wiki/Panathenaic_Stadium' }],
    build(b) {
      const zOpen = -124; // local -Z open north end
      const zc = 64; // curve centre Z for southern semicircular end (local +Z)
      const straightLen = zc - zOpen; // 188 m straight sides
      const straightMid = (zOpen + zc) / 2; // -30
      const rIn = 25; // inner seating radius / half-width
      const rows = 16;
      const tread = 2.15;
      const riser = 1.32;
      const seg = 36;
      const outerR = rIn + rows * tread; // 59.4 m

      // Low limestone embankment plinth under the U of seating (does not close the horseshoe).
      for (const sx of [-1, 1]) {
        b.translate(sx * ((rIn + outerR) / 2 + 1.2), 0, straightMid, () =>
          b.box(outerR - rIn + 2.6, 0.7, straightLen + 2.5, ROCK_DARK),
        );
      }
      b.translate(0, 0, zc, () => {
        b.lathe(
          [
            [outerR + 2.4, 0],
            [outerR + 2.4, 0.7],
            [rIn - 1.2, 0.7],
            [rIn - 1.2, 0],
          ],
          seg,
          ROCK_DARK,
          { arc: Math.PI, startAngle: 0 },
        );
      });

      // 16 stepped white marble seating tiers (straight wings + semicircular sphendone, solid from ground).
      for (let r = 0; r < rows; r++) {
        const inner = rIn + r * tread;
        const outer = inner + tread + 0.06; // slight overlap avoids light cracks
        const h = (r + 1) * riser;
        const col = r % 4 === 3 ? MARBLE : r % 2 === 0 ? MARBLE_HI : C.stoneLight;
        // Straight side tiers running along local Z from zOpen to zc.
        for (const sx of [-1, 1]) {
          b.translate(sx * (inner + (outer - inner) / 2), 0, straightMid, () =>
            b.box(outer - inner, h, straightLen, col),
          );
        }
        // Curved semicircular end (a in [0, PI] -> x = R cos a, z = zc + R sin a).
        b.translate(0, 0, zc, () => {
          b.lathe(
            [
              [outer, 0],
              [outer, h],
              [inner, h],
              [inner, 0],
            ],
            seg,
            col,
            { arc: Math.PI, startAngle: 0 },
          );
        });
      }

      // Outer perimeter colonnade/arcade parapet crowning the top tier along the curve and sides.
      for (const sx of [-1, 1]) {
        b.translate(sx * (outerR + 0.9), rows * riser - 2.5, straightMid, () =>
          b.box(1.6, 3.4, straightLen, MARBLE_WARM),
        );
      }
      b.translate(0, rows * riser - 2.5, zc, () => {
        b.lathe(
          [
            [outerR + 1.7, 0],
            [outerR + 1.7, 3.6],
            [outerR - 0.1, 3.6],
            [outerR - 0.1, 0],
          ],
          seg,
          MARBLE_WARM,
          { arc: Math.PI, startAngle: 0 },
        );
      });

      // Inner marble balteus parapet wall separating track from first tier (openings for track access).
      for (const sx of [-1, 1]) {
        for (let segI = 0; segI < 8; segI++) {
          const l = straightLen / 8;
          const z = zOpen + (segI + 0.5) * l;
          b.translate(sx * (rIn - 2.6), 0, z, () => b.box(0.9, 1.5, l * 0.74, MARBLE_HI));
        }
      }

      // U-shaped sandy ochre track floor + inner arena (open U, not a closed oval track).
      const trackHalfW = rIn - 3.1; // ~21.9 m half-width
      b.translate(0, 0, straightMid, () => b.box(trackHalfW * 2, 0.55, straightLen, C.ochrePale));
      b.translate(0, 0, zc, () => b.cylinder(rIn - 3.1, 0.56, seg, C.ochrePale));
      // White lane lines along the straight track + starting line sill at z = zOpen + 14.
      for (let lane = -3; lane <= 3; lane++) {
        b.translate(lane * 5.2, 0.55, straightMid, () => b.box(0.18, 0.04, straightLen - 6, MARBLE_HI));
      }
      b.translate(0, 0.55, zOpen + 14, () => b.box(trackHalfW * 1.85, 0.06, 0.45, MARBLE_HI));

      // Monumental arched entrance facade across the open north mouth (local z = zOpen - 1.5).
      // 9 open round arches (1 wide central triumphal arch + 4 narrower arches on each side), leaving the
      // stadium itself an open horseshoe — no bowl enclosing wall at the ends of the track.
      const facadeZ = zOpen - 1.4;
      // Central wide arch.
      b.translate(0, 0, facadeZ, () => {
        b.archWall(16, 13.2, 4.4, 8.6, 8.0, 4.4, MARBLE, { trimColor: MARBLE_HI });
        b.translate(0, 13.2, 0, () => b.box(16.6, 0.7, 5.0, MARBLE_HI));
      });
      // Flanking arch modules on either side (8 modules of width 11.2 m reaching x = ±52.8, plus outer piers to ±61).
      const modW = 11.2;
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const cx = sx * (8 + modW * (k + 0.5));
          b.translate(cx, 0, facadeZ, () => {
            b.archWall(modW + 0.06, 10.6, 4.0, 4.6, 5.4, 2.4, MARBLE, { trimColor: MARBLE_WARM });
            b.translate(0, 10.6, 0, () => b.box(modW + 0.2, 0.6, 4.5, MARBLE_HI));
          });
        }
        // Outer corner pier blocks tying facade ends into the straight seating tiers.
        b.translate(sx * 56.5, 0, facadeZ + 0.6, () => b.box(8.4, 10.8, 5.0, MARBLE_WARM));
        b.translate(sx * 56.5, 10.8, facadeZ + 0.6, () => b.box(8.8, 0.6, 5.4, MARBLE_HI));
      }
      // Central arch attic block / small pediment accent.
      b.translate(0, 13.9, facadeZ, () => b.prismGable(14.5, 1.8, 4.4, MARBLE_WARM, { axis: 'z' }));

      // Arched vomitorium entrances in the inner curved retaining wall (small dark arch niches).
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * (k + 0.5)) / 7;
        const rr = rIn - 0.35;
        b.translate(Math.cos(a) * rr, 0.5, zc + Math.sin(a) * rr, () => {
          b.rotateY(-a + Math.PI / 2, () => {
            b.box(2.2, 2.6, 0.5, C.brownDark);
          });
        });
      }
    },
  },
];
