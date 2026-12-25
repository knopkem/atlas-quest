# M0 — Atlas Duel to Atlas Quest handoff inventory

Baseline recorded on 2025/2026 handoff before removing combat code (commit `c2f8ae1`).

## Measured baseline

- Static map payload: `public/maps/` is **43 MB** uncompressed across **2,196 files** (`leipzig-center` 20 MB, `prague-old-town` 22 MB, plus `index.json`). Each city has hundreds of separate `.bin` chunk requests, exceeding practical itch.io file-count and HTTP-overhead budgets.
- Production shell build before conversion: `index.html` 4.19 kB (1.53 kB gzip), CSS 4.92 kB (1.79 kB gzip), JS 145.31 kB (46.93 kB gzip), source map 448.85 kB.
- Baseline verification: `pnpm verify` passed (Prettier, ESLint, `tsc`, 20 Vitest tests in 5 files, Vite production build).
- Reusable rendering fidelity: orthographic 42° diorama camera, 64-colour palette post-process, ordered Bayer dithering, 2048² shadow map, reference ground classes, directional roofs, roof palettes, roof furniture, instanced trees/cars/lamps/benches.

## Code inventory and removal boundaries

| Area                                                                     | Disposition                            | Notes                                                                                                                                                                                                             |
| ------------------------------------------------------------------------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/core` (math, matrices, `SeededRandom`, `hash32`, spatial hash) | **Keep & reuse**                       | Extend with journal persistence/migrations and async LRU cache.                                                                                                                                                   |
| `packages/map-format/src/manifest.ts`                                    | **Keep**                               | `MapManifest` validation reused unchanged inside ATP1 manifest section.                                                                                                                                           |
| `packages/map-format/src/binary.ts`                                      | **Keep decoders; replace loader flow** | `decodeTerrainChunk`, `decodeBuildingChunk`, `decodePropChunk` slice directly from ATP1 sections. Replace HTTP-per-chunk `loadMapPack` with whole-bundle `ATP1` loading, progress, hash checks, and cancellation. |
| `crates/mapforge` OSM / PBF / raster / reference import                  | **Keep**                               | Build-time only; produces generic city geometry with preserved fidelity.                                                                                                                                          |
| `crates/mapforge/src/pack.rs`                                            | **Keep as intermediate format**        | Legacy directory pack stays as compiler/test fixture; `ATP1` consolidates it for production.                                                                                                                      |
| `crates/mapforge` new modules                                            | **Add**                                | `lmr1.rs` (GLB validation + `LMR1` writer), `atp1.rs` (`ATP1` writer), `landmark` and `bundle` CLI subcommands.                                                                                                   |
| `packages/world/src/terrain.ts`, `building.ts`, `mesh.ts`                | **Simplify**                           | Keep heightfield sampling and envelope/reference meshing; remove voxel allocation, craters, rubble, blast damage, collapse solver, and prop-crush state that only served combat.                                  |
| `packages/world/src/navigation.ts`                                       | **Delete if unused**                   | A* ground navigation only existed for tank AI.                                                                                                                                                                    |
| `packages/gameplay` (`game.ts`, `tank.ts`, `effects.ts`)                 | **Delete package**                     | Tanks, armour, projectiles, AI, smoke screens, damage scores, wrecks. No hidden combat mode. Remove from workspace links and `tsconfig` paths if listed.                                                          |
| `packages/renderer/src/models.ts`                                        | **Trim**                               | Keep static environment models (trees, lamps, benches, optionally parked cars as static scenery). Remove tank hull/turret/track/cannon models. Add explicit landmark mesh registration in `AtlasRenderer`.        |
| `packages/renderer/src/renderer.ts`                                      | **Reuse & extend**                     | Keep shadow, scene, palette and upscale passes; add registered `LMR1` meshes drawn in both shadow and colour passes with GPU disposal and continuous zoom/pitch support.                                          |
| `apps/game/src/session.ts`                                               | **Replace**                            | Replaced by a non-combat `CityView` session owning camera rig, quiz/explorer interaction, labels and minimap.                                                                                                     |
| `apps/game/src/main.ts`, `apps/game/index.html`, `style.css`             | **Replace**                            | Start, loading, Grand Tour, fact card, Explorer, Journal, Settings, attribution UI.                                                                                                                               |
| `apps/game/src/sound.ts`                                                 | **Replace**                            | Small non-combat WebAudio UI chimes with mute and click-to-play unlock; remove engine loops, cannon fire, explosions.                                                                                             |

## Vertical-slice landmark list and sources

City packs are local-tangent projections (x east, z south, y up, metres). Every quiz-ready landmark receives an explicitly authored `.glb` model compiled to `LMR1` and reviewed camera presets.

### Prague Old Town (`prague-old-town`, OSM + verified architectural references)

1. **Old Town Hall Tower** (`old-town-hall-tower`, Q2332231, Staroměstská radnice) — Gothic 70 m tower, clock face, open gallery, spire. Sources: en.wikipedia.org/wiki/Old_Town_Hall_(Prague), cs.wikipedia.org/wiki/Staroměstská_radnice.
2. **Church of Our Lady before Týn** (`church-of-our-lady-before-tyn`, Q1453427) — twin Gothic spires with four satellite turrets and front gable. Source: en.wikipedia.org/wiki/Church_of_Our_Lady_before_Týn.
3. **Church of St. Nicholas (Old Town)** (`st-nicholas-church-old-town`, Q2595999) — Baroque Dientzenhofer church with green copper dome and bell tower. Source: en.wikipedia.org/wiki/St._Nicholas_Church,_Old_Town.
4. **Estates Theatre** (`estates-theatre`, Stavovské divadlo) — Neoclassical facade, triple-arched portico and triangular pediment. Source: en.wikipedia.org/wiki/Estates_Theatre.
5. **St. James Church** (`st-james-church-prague`, Q970834) — Basilica with prominent tall Gothic brick bell tower. Source: en.wikipedia.org/wiki/Church_of_Saint_James_the_Greater_(Prague).
6. **Spanish Synagogue** (`spanish-synagogue-prague`, Q990003) — Moorish Revival cube with central dome and twin flanking towers. Source: en.wikipedia.org/wiki/Spanish_Synagogue_(Prague).
7. **New Town Hall (Prague)** (`new-town-hall-prague`, Q12041278) — Art Nouveau / neo-Gothic civic hall with clock tower and corner dome. Source: en.wikipedia.org/wiki/New_Town_Hall_(Prague). (Metadata reviewed; Explorer/fact metadata plus model candidate.)
8. **Rudolfinum** (`rudolfinum-prague`, Q1130137) — Neo-Renaissance concert hall with columned portico. Source: en.wikipedia.org/wiki/Rudolfinum. (Metadata reviewed; Explorer/fact metadata plus model candidate.)

### Leipzig Centre (`leipzig-center`, OSM + verified architectural references)

1. **Old Town Hall** (`old-town-hall-leipzig`, Q439431) — Renaissance long facade, steep dormered roof and offset clock tower with cupola. Source: en.wikipedia.org/wiki/Old_Town_Hall,_Leipzig.
2. **St. Thomas Church** (`st-thomas-church-leipzig`, Q170402) — Gothic hall church with square west tower and Baroque spire. Source: en.wikipedia.org/wiki/St._Thomas_Church,_Leipzig.
3. **St. Nicholas Church** (`st-nicholas-church-leipzig`, Q694286) — Neoclassical/Gothic hall church with west tower and spire. Source: en.wikipedia.org/wiki/St._Nicholas_Church,_Leipzig.
4. **Kroch High-rise** (`krochhochhaus-leipzig`, Q1789670) — Early Leipzig high-rise with rooftop clock pavilion and cupola. Source: en.wikipedia.org/wiki/Krochhochhaus.
5. **City-Hochhaus Leipzig** (`city-hochhaus-leipzig`, Q471329) — 142.5 m slender tower with vertical ribs and stepped crown. Source: en.wikipedia.org/wiki/City-Hochhaus_Leipzig.
6. **Paulinum** (`paulinum-leipzig`, Q2063901) — University hall and auditorium echoing Gothic church massing with a rectangular tower. Source: en.wikipedia.org/wiki/Paulinum.
7. **Museum of Fine Arts (Leipzig)** (`museum-of-fine-arts-leipzig`, Q566661) — Modern glazed cube with recessed lantern. Source: en.wikipedia.org/wiki/Museum_der_bildenden_Künste. (Exploration candidate.)

### Berlin Mitte (`berlin-mitte`, OSM bake at build time + verified references)

Planned early in M3/M7 to prove new OSM generation outside the two initial maps: Brandenburg Gate (`brandenburg-gate`, Q169520), Reichstag (`reichstag-berlin`, Q27362), Berlin Cathedral (`berlin-cathedral`, Q178986), French Cathedral (`french-cathedral-berlin`), Konzerthaus Berlin (`konzerthaus-berlin`), and Altes Museum / St. Hedwig's Cathedral depending on final bake bounds.
