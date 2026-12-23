# Atlas Duel — implementation plan

## 1. Goal and scope

Build a standalone, production-oriented tank game and map compiler that can turn OpenStreetMap data for any city or district into a playable, destructible, low-palette 3D environment.

This repository is independent of the reference prototype. The prototype remains outside this repository as read-only reference material. All source code, comments, tests, documentation, command output, and user-interface text in this repository are English.

### In scope

- A Rust CLI, `mapforge`, that ingests `.osm.pbf` and `.osm` files and emits a versioned, chunked map pack.
- Optional Overpass bbox downloading with caching, timeouts, retries, and size limits.
- A Vite + strict TypeScript + WebGL2 application.
- Orthographic 3D rendering, a low-resolution palette post-process, directional shadows, procedural facades, instanced props, particles, and a 2D minimap.
- Terrain heightfield, building collision, projectile simulation, per-material blast damage, structural support and collapse, craters, rubble, and persistent damage between rounds.
- Solo gameplay against an A*-based opponent with line-of-sight and ballistic firing.
- Map selection and attribution, with offline runtime operation after map packs are built.
- Offline unit, property, golden, integration, and browser tests.
- A development-only Leipzig reference-fidelity track with paired camera captures, image diffs, measurable rendering metrics, and iterative comparison against the external original game. Where source-only OSM inference is insufficient, an offline importer may convert licensed reference geometry and textures into the built-in static Leipzig pack with attribution preserved.

### Out of scope

- Multiplayer, rooms, authoritative servers, and matchmaking.
- Runtime OSM or Overpass requests.
- Required elevation, aerial-imagery, or government data services. These remain optional provider interfaces; terrain defaults to flat without an elevation provider.
- Any runtime dependency on the external reference game or its source directory. Generic maps remain OSM-driven; Leipzig-specific reference data is only an optional offline input for the built-in comparison map.

## 2. Architecture

Use a pnpm workspace for TypeScript and a Cargo workspace for Rust. Avoid a UI framework, a game engine dependency, and an ECS framework; the rendering and simulation requirements are specific enough to justify focused modules.

```text
apps/game/                    Vite entry point, screens, HUD, controls
packages/core/                Math, matrices, seeded RNG, fixed-step loop, spatial grids
packages/map-format/          Manifest validation and binary map-pack readers
packages/world/               Terrain, buildings, voxels, damage, collision, navigation
packages/renderer/            WebGL2 resources, meshes, shaders, passes, instancing
packages/gameplay/            Tanks, projectiles, visibility, AI, rounds, effects
crates/mapforge/              Rust CLI and map-compiler library
fixtures/                     Small offline OSM fixtures
public/maps/                  Generated map packs and map registry
docs/                         Format and tagging specifications
```

The map compiler is a separate process from the browser. It outputs static files; deployment can be a plain static file server. Map packs are chunked so large inputs do not require one monolithic JSON document. The initial runtime loads building and prop chunks in parallel and terrain chunks on demand, while keeping all spatial index metadata available.

## 3. Map compiler pipeline

### Input and caching

- Primary input: local OSM PBF; small OSM XML extracts are supported for fixtures and development.
- A separate `fetch` command downloads bbox-filtered Overpass data, caches responses by query hash, uses bounded retries and timeouts, and refuses oversized responses.
- No network operations occur during `bake` unless `fetch` explicitly invokes it.

### Coordinate and geometry model

- Project WGS84 coordinates into a local tangent metric plane centred on the bounding-box centre, using ellipsoidal radii and accounting for latitude. This is accurate and distortion-free for the district-to-city extracts supported by the game.
- Represent x as east, z as south (local north is -z), and y as up.
- Parse nodes, ways, and multipolygon relations. Handle closed ways, outer/inner rings, relation member ordering where possible, duplicate points, winding, degenerate edges, and clipping at map bounds.
- Assign stable internal IDs derived from the OSM object type and ID. Seed deterministic variation from those IDs, never from iteration order or system time.

### Tag interpretation

Classification is data-driven and generic:

- Roads and paths use `highway` and optional `width`; defaults are documented by highway class.
- Land cover includes water, grass, forest, scrub, farmland, meadow, pedestrian plazas, parking, railway surfaces, and bare ground.
- Buildings accept `building`, `building:part`, and multipolygon building relations.
- Heights prefer `building:height` / `height`, then `building:levels` times a configured storey height plus a roof allowance, then deterministic defaults by building category.
- Facade classes cover masonry, modern blocks, offices, small residential, industrial halls, churches, retail, and glass skeleton buildings. `building:material` and `building:facade:material` influence glass/skeleton choices; landmark names never do.
- Colours prefer OSM colour tags and use a deterministic, weathered palette when absent.
- Roof colour and shape prefer `roof:colour` and `roof:shape`. Flat, gabled, hipped, pyramidal, and skillion hints influence raster column heights.
- Props use OSM trees, lamps, benches, and similar features. Optional deterministic inference adds parked cars on parking surfaces and street lamps on major roads.

Every inferred value is counted in the build report. Provenance distinguishes source observations from inference.

### Rasterization and chunks

- Ground resolution defaults to 0.5 m and is configurable to 1 m or 2 m.
- Buildings use 1 m local voxels inside an oriented bounding box with a polygon occupancy mask. Irregular footprints, courtyards, and rotated footprints remain irregular.
- Building columns contain quantized total heights in metres. Roof shapes are encoded into those column heights during rasterization.
- Terrain is rasterized in chunk-sized blocks. Later layers overwrite earlier ones by explicit priority: natural cover < parcels < roads < water, with props kept separately.
- Chunk files have ASCII magic, format version, record counts, explicit byte sizes, and no JSON-encoded numeric arrays.
- Binary files use little-endian values and fixed alignment; TypeScript readers validate headers, lengths, record counts, and allocation bounds before reading.

### Map pack layout

```text
public/maps/<map-id>/
  manifest.json
  attribution.json
  report.json
  terrain/<chunk-x>-<chunk-z>.bin
  buildings/<chunk-x>-<chunk-z>.bin
  props/<chunk-x>-<chunk-z>.bin
```

The manifest records:

- `formatVersion`, `generatorVersion`, map ID, display name, generation timestamp (metadata only), and content hash.
- Geographic bounds and the local metric projection parameters.
- Terrain resolution, chunk cell size, world width/depth, and terrain cell count.
- Per-chunk relative paths, byte lengths, bounding boxes, and SHA-256 digests.
- Building and prop counts and map capabilities.
- Suggested spawn points on connected, unblocked road cells.
- Source attribution strings and licence URLs.

`public/maps/index.json` is a registry of built maps used by the application.

### Reproducibility and reports

`report.json` contains feature counts, rejected/degenerate feature counts, inferred-height counts, inferred-prop counts, warnings, map size estimates, and timing per stage. Output content files are deterministic. Tests exclude manifest timestamp when comparing runs and otherwise compare all generated artifacts byte-for-byte.

## 4. TypeScript packages

### `core`

- 2D/3D vector and 4x4 matrix utilities.
- Seeded Mulberry32 RNG with deterministic range helpers.
- Fixed 60 Hz simulation clock with bounded catch-up and tab-visibility handling.
- Typed-array spatial hash and priority queue for A*.

### `map-format`

- Runtime manifest schema validation without accepting unknown malformed values.
- Chunk binary readers returning typed arrays.
- Fetch helper with HTTP status checks, content-length limits, and SHA-256 verification where supported by the environment.
- Errors include map ID, chunk path, and the violated invariant.

### `world`

- `Terrain`: bilinear height sampling, ground type sampling, crater/rubble mutation, dirty rectangles, and chunk rebuild notifications.
- `Building`: oriented local transforms, polygon-derived height grids, lazy interior voxel generation, exposed-surface meshing, and support state.
- `VoxelWorld`: material types for air, wall, ceiling, interior wall, pillar, glass, and open room; blast damage with material weights; room-to-air connectivity; bounded BFS structural support with masonry/concrete cantilever spans; full/partial collapse thresholds; deterministic seeded results.
- Terrain collision and prop collision. Tanks use multiple hull perimeter probes, slope limits, and wall sliding.
- Navigation grid at 4 m resolution, road-cost preferences, flood-fill connectivity, and A* with binary heap.

### `renderer`

Explicit WebGL2 pipeline with strict resource ownership:

1. Directional shadow pass into a 2048x2048 depth texture.
2. Low-resolution scene pass into color and depth targets.
3. Palette post-process with 4x4 Bayer dithering, depth outlines, fixed palette, and weather effects.
4. Nearest-neighbour upscale with sub-pixel camera translation.

Features:

- Orthographic camera at 42 degrees pitch, 90-degree stepped rotation, and zoom levels.
- Frustum/chunk culling, dirty-chunk mesh rebuilding with a per-frame time budget, instanced props and debris.
- Procedural building facades, roofs, damage interiors, road/ground patterns, and per-window night illumination.
- Instanced low-poly trees, cars, lamps, benches, tanks, projectiles, and debris.
- Two dithered visibility spheres around tanks (see-through bubbles), so buildings never permanently conceal a tank.
- Camera context-loss overlay and shader diagnostics containing shader stage and line number.

Shaders are standalone `.glsl` files imported through Vite and written in GLSL ES 3.00. No strings containing German are ported.

### `gameplay` and application UI

- Tanks have independent hull, turret, and gun matrices; deterministic hit boxes; reload times; front armour that absorbs one hit; side/rear/top hits destroy the tank.
- Projectiles use ballistic integration with substeps no larger than 0.4 m.
- Blasts damage buildings, craters affect terrain, and rubble modifies the same heightfield used by physics and rendering.
- Particle types for muzzle flash, smoke, dust, fire, sparks, debris, and smoke-screen clouds. Effects use non-deterministic randomness only for cosmetics and never influence simulation.
- Solo AI uses line of sight, road-preferring A*, hearing after shots, aim prediction, difficulty-dependent reaction time and dispersion, and repositioning after firing.
- Rounds preserve battle damage and wrecks. Destroyed tanks persist for later rounds.
- English UI: map selector, solo difficulty selector, weather and day/night toggles, controls help, pause, reload bar, armour state, score, minimap, and sound toggle.
- Audio uses synthesized Web Audio oscillators/noise with no external audio assets.

## 5. Verification strategy

### Rust tests

- Tag parsing and height/colour/roof inference.
- Ring closure, hole association, degenerate rings, rotation and projection.
- Ground raster priority and binary record sizes.
- Small XML and PBF fixtures producing golden records.
- Two consecutive bakes producing byte-identical content files.
- Corrupt/truncated binary output and invalid bbox rejection.

### TypeScript tests

- Matrix/rng invariants and coordinate transforms.
- Manifest and binary parser bounds checks.
- Terrain sampling and crater modification.
- Blast hole shapes, cantilever failures, partial/full collapse, and rubble.
- Projectile collision and front-armour behaviour.
- Navigation connectivity and pathfinding around obstacles.

### Browser and acceptance tests

- Headless browser loads every built-in map, compiles all shaders, and finishes with no page errors.
- Deterministic camera screenshots for visual smoke checks; tolerate only documented GPU-antialiasing differences by disabling antialiasing.
- Automated script starts the app, drives the tank, fires at a building, and asserts that voxel/material state and terrain state change.
- A real second city/district generated from OSM PBF proves that no Leipzig-specific data or identifiers are required.

## 6. Leipzig visual-fidelity process

1. Run the unmodified external reference and Atlas Duel in the same WebGL2 browser backend. Freeze simulation time, weather, camera target, yaw, zoom, and viewport for each paired capture.
2. Register both worlds in their shared metric coordinate system. Use named central-Leipzig views, close tank/prop views, and a short camera-motion sequence rather than unrelated menu screenshots.
3. Save original, Atlas, absolute-difference, blended, and per-region heatmap images plus machine-readable reports. Measure RGB error, luminance and palette distributions, edge density, structural similarity, and temporal stability. Keep raw pixel error separate from geometry disagreement so style changes cannot be justified by unrelated map movement.
4. Maintain a ranked discrepancy ledger. Address the largest verified category first: geometry registration and terrain, building walls/roofs, props and tanks, then lighting, particles, outlines, and post-processing. Do not compensate for missing geometry with generic shader noise.
5. Port exact reference formulas and geometry where applicable. If OSM-only data cannot reproduce the reference geometry, use the documented offline reference importer for the built-in Leipzig pack while preserving the generic `mapforge bake` workflow for other cities.
6. Repeat the same captures after every focused change and record metric deltas. A change is accepted only when the relevant views improve without a regression in the other views or in motion.
7. Finish with `pnpm verify:all`, a reproducible comparison report, and documented remaining differences. Reference captures and generated comparison artifacts stay out of production assets and the runtime network path.

## 7. Performance targets

On a typical desktop laptop for a 1 km x 1 km map:

- Initial playable load after map generation: under 5 seconds on localhost.
- Steady rendering target: 60 FPS with adaptive resolution scale; quality settings can reduce shadow and post-process resolution.
- No synchronous full-map mesh rebuild on a hit. Rebuild only affected building chunks and dirty ground chunks, bounded by a frame time budget.
- Map pack download size comparable to the prototype, approximately 3–6 MB uncompressed for a 1 km urban district, depending on OSM density.

Targets are verified with in-app debug metrics (frame time, visible chunks, draw calls, voxel rebuild count) rather than unmeasured assertions.

## 8. Implementation order

1. Scaffold repository, pnpm workspace, Cargo workspace, strict configuration, CI verification, and English-only documentation.
2. Implement `mapforge` CLI, geometry, classification, rasterization, binary writers, deterministic fixtures, and map registry generation.
3. Generate and commit a compact real-OSM default map plus one independent-city smoke-test map.
4. Implement core, map-format, and world modules with unit tests, especially voxel damage and structural support.
5. Implement WebGL2 renderer, shaders, meshing, instancing, and camera/post-process pipeline.
6. Implement gameplay, AI, effects, audio, HUD, minimap, map selection, and English menu.
7. Run full quality gates, browser tests, visual review, and documented production build.

## 9. Definition of done

- `mapforge bake` turns a supplied OSM PBF/XML extract into a playable map pack without modifying code.
- The app offers multiple generated maps, including Leipzig generated from real OSM and at least one non-German city or district.
- The solo game includes tank driving, aiming, firing, AI combat, building and ground destruction, structural collapse, rubble, rounds, weather, and day/night.
- All new code, comments, documentation, and UI are English.
- The Leipzig comparison command produces repeatable paired artifacts and shows a substantial, documented fidelity improvement over its initial baseline, with remaining differences explicitly listed.
- `pnpm verify` and `cargo test` pass, and a production Vite build succeeds.
