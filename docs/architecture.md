# Architecture notes

## Boundary between compiler and runtime

`mapforge` is a pure producer of versioned static assets. The TypeScript application has no compiler dependency, no OSM library, and no native runtime component. Its only build-time relationship to `mapforge` is the documented binary format.

The manifest is validated before any chunk is fetched. Every chunk is length-checked, SHA-256-checked, and decoded with bounds-checked `DataView` accessors. Records cannot allocate more than their containing buffer permits.

`mapforge reference-bake` is an optional offline importer for the licensed Leipzig source dataset. It reuses the same static pack writer and hash validation, preserving directional roof data, source colour palettes, exact prop placement, and original ground bytes. `features.referenceGround` selects the reference ground decoder and shader rules; generic OSM packs omit it. The original source directory is never a runtime dependency. See `docs/visual-fidelity.md` for the comparison harness and measured baselines.

Generic OSM bakes emit the same directional roof and palette payload. Roof profiles are derived from tags or seeded class defaults, wall/roof colours use the reference saturation-aware transform, and tree crowns use tag/height-derived proportions. This keeps the fidelity improvements automatic for new cities without copying Leipzig geometry or colours.

## Determinism boundaries

Compiler output and gameplay physics use seeded PRNGs (`SeededRandom`, Mulberry32) and stable iteration order. Damage takes an explicit numeric seed. Modelled state that influences hits includes:

- Terrain heights and building voxels.
- Tank position, heading, turret angle, gun elevation, armour, and reload.
- Projectile positions and velocities.
- Smoke-screen positions and lifetimes.
- Navigation occupancy.

Cosmetic effects use `Math.random()` and never feed simulation state. They can differ between runs without changing game outcomes.

## Voxel and support model

Buildings start with compact 1 m column heights. An intact building renders only exposed shell walls and roofs. Interiors are generated lazily on the first damaging hit. Material values distinguish wall, slab, interior partition, pillar, glass, room air, and exterior air.

A blast carves an ellipsoidal footprint in building-local space, scaled by material vulnerability and deterministic variance. Glass fragments and large areas shatter more readily; pillars resist.

Support is solved layer-by-layer using bounded-cost BFS:

- Ground and region boundary cells act as supports for partial analyses.
- Vertical continuation preserves previous-layer support.
- Masonry/partitions cost 2 to hang from, slabs/glass cost 1 to propagate through.
- Masonry span is 4 cells; skeleton/concrete span is 5.
- Glass cannot support material above it.

Disconnected voxels are removed and returned to rubble masses. When initial ground support drops below 55% or cumulative removed mass exceeds 42%, full-building failure is triggered.

## Rendering frame

1. Shadow pass: directional light, 2048² depth map with comparison filtering, texel-snapped light frustum, polygon offset.
2. Scene pass: orthographic camera at 42° pitch, low-resolution colour and depth targets. Camera height is `lowResolutionHeight × √2 / zoom`; the scene camera snaps to whole low-resolution pixels. Terrain, buildings, model matrices, and instanced props share one vertex format and three small model programs.
   Camera-aligned visibility cylinders cut soft ordered-dither openings through occluding buildings and tree crowns; they never discard ground or tank meshes. The cylinder test removes foreground geometry at any building height rather than only fragments close to the tank in 3D space.
3. Post pass: sRGB conversion, depth/object outlines, cloud shade reconstructed at world positions using the seeded 512² noise texture, screen/world-locked style weather, camera-offset Bayer dithering, and a 64-colour weighted palette search. Clouds and dithering therefore remain attached to the city during camera travel instead of crawling across the ground.
4. Upscale pass: nearest-neighbour sampling with the fractional camera translation applied at output resolution, matching the snapped scene camera.

All GPU objects belong to `AtlasRenderer` or are replaced atomically in mesh maps. `dispose()` deletes VAOs, VBOs, EBOs, instance buffers, textures, framebuffers, and programs. A context-loss handler stops rendering and shows a readable error instead of leaving a frozen screen.

## Performance behaviour

- Terrain chunks are merged horizontally and rebuilt only when dirty and visible.
- Damaged buildings are queued by ID and rebuilt with a per-frame millisecond budget.
- Intact buildings get lazy mesh creation limited to a few buildings per frame.
- Props and physical debris are grouped into one instanced draw per model type. Tank tracks crush cars and benches with debris feedback; trees and lamps store an impact direction and advance through an accelerating fall animation in the fixed simulation step. Smoke, fire, flashes, and dust use a separate instanced camera-facing quad pass with quantized pixel cells and Bayer-dithered fade, avoiding solid cube-shaped smoke.
- Collision uses a 16 m spatial hash and oriented local voxel lookups rather than iterating every city building.
- Navigation uses a 4 m grid and binary-heap A*, with local dirty-cell updates after impacts.

## Why there is no multiplayer or backend

The requested scope is solo gameplay. Static map packs and client-side simulation avoid a server dependency and make offline play trivial. Multiplayer would require an explicit deterministic lockstep protocol and input/timestamp sequencing, not simply exposing simulation methods over WebSockets.
