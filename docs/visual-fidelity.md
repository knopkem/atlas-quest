# Leipzig visual-fidelity workflow

Atlas Duel includes a development-only comparison harness for the external original Leipzig game. It does not execute reference code during normal play, tests, builds, or deployment.

## Run a comparison

Start Atlas Duel with `pnpm dev`, then run:

```bash
pnpm compare:visual
```

Defaults:

- Original game: `http://127.0.0.1:8765/`
- Atlas Duel: `http://127.0.0.1:5173/?map=leipzig-center`
- Reference source directory: the repository's parent directory
- Output: `test-results/visual-fidelity/`

If either HTTP endpoint is unavailable, the command starts a local server and stops only the process it started. Override endpoints when necessary:

```bash
REFERENCE_URL=http://127.0.0.1:9000/ \
ATLAS_URL=http://127.0.0.1:5173/?map=leipzig-center \
pnpm compare:visual
```

The command verifies page titles and fails rather than comparing against an unrelated service. Both renderers use the same Chromium WebGL2/SwiftShader backend, a 1280×800 viewport, clear-day weather, fixed time, and raw canvas captures without HUD elements.

## Captures and metrics

The fixed pose set contains:

- Market square
- Old Town Hall
- Augustusplatz
- Southern buildings and props
- Two positions from one market camera translation
- A controlled player-tank close-up with matching hull, turret and gun angles

Each pose produces:

- `POSE-reference.png`
- `POSE-atlas.png`
- `POSE-diff.png` — amplified absolute RGB difference
- `POSE-overlay.png` — reference in red, Atlas in cyan for registration checks
- `POSE-heatmap.png` — 8×5 regional error heatmap
- `report.json` — all pose, regional and aggregate metrics

Metrics are:

- Normalized RGB mean absolute error and RMSE
- Windowed luminance SSIM
- Quantized RGB and luminance histogram distances
- Reference/Atlas edge densities and their delta
- Per-region MAE and SSIM

These measurements complement visual review; SSIM alone is not a fidelity target. Exact palette substitutions, lazy mesh completion, and camera registration must also be checked. The harness drains the terrain work queue and gives visible buildings a fixed settle period before capturing, so unfinished geometry is not mistaken for a shader defect.

Save or check a baseline:

```bash
pnpm compare:visual -- --save-baseline docs/visual-baseline.json
pnpm compare:visual -- --check docs/visual-baseline.json
```

The check fails when average SSIM falls by more than 0.005 or MAE increases by more than 0.002. This optional check is intentionally separate from `verify:all`, because the external reference is not a repository dependency.

## Offline Leipzig import

Generic cities continue to use `mapforge bake` with OSM XML/PBF. The built-in Leipzig comparison map uses a separate offline importer for the licensed source dataset:

```bash
cargo run -p mapforge --release -- reference-bake \
  --input ../daten \
  --output public/maps/leipzig-center \
  --id leipzig-center \
  --name "Leipzig Centre" \
  --generated-at "2026-12-23T00:00:00Z"
```

The input directory contains `karte.json`, `boden.png`, `hoehe.png`, and `haus.png`. The importer preserves:

- 560 building envelopes and their local coordinates
- Directional roof-edge heights and per-cell roof materials
- The per-building wall and 11-entry roof colour palettes
- Original ground kind, elevation and aerial brightness bytes
- 1,734 trees, 1,068 cars, and 1,318 lamps/benches
- Exact model variants, yaw, crown dimensions, and the original spawn locations

The generated pack is static and committed. The source directory is never read by the browser. Attribution for OpenStreetMap and GeoSN is retained in `attribution.json`. Re-running a normal OSM `bake` for this output replaces the reference pack with an OSM-inferred pack.

## Fidelity ledger and measured result

The first registered OSM baseline is preserved in `docs/visual-baseline-osm.json`. It established that unrelated camera registration and OSM inference dominated the initial differences.

| Stage                                          | Average RGB MAE | Average SSIM | Main finding                                |
| ---------------------------------------------- | --------------: | -----------: | ------------------------------------------- |
| Initial OSM baseline, six environment poses    |          17.79% |        0.060 | Different coordinates and inferred geometry |
| Reference data, camera and rendering alignment |           4.94% |        0.721 | Same six environment poses                  |
| Final including controlled tank close-up       |           4.69% |        0.736 | Seven-pose aggregate                        |
| Controlled tank close-up                       |           3.17% |        0.825 | Hull, turret, gun, colours and shadow       |

The largest individual corrections were:

1. Importing the exact source geometry and preserving directional roof data.
2. Using the original camera height formula (`lowResolutionHeight × √2 / zoom`).
3. Restoring per-cell ground kind/brightness and squared plaza brightness.
4. Using the original seeded noise texture and cloud-shadow formulas.
5. Restoring the whole-pixel scene camera and fractional nearest-neighbour upscale.
6. Porting facade styles, per-building seeds, roof palettes, tree models and source colours.

## Generic-city fidelity

The reference improvements are not restricted to the Leipzig importer. Generic OSM bakes also emit directional roof edges, per-cell materials, and seeded roof palettes, then render through the same intact mesher and facade shaders. Tree crown proportions are derived from crown-diameter tags or height-based inference. Large plazas without aerial imagery receive deterministic low-frequency tone variation rather than fabricated aerial bytes.

This means a newly baked city receives the same rendering fidelity automatically while keeping its own footprints, heights, colours, roads, and local character. It does not copy Leipzig landmarks or force the Leipzig palette onto every building. Prague Old Town was rebaked and visually reviewed with the same fixed clear-day camera and mesh-draining procedure used for the reference comparisons.

Remaining differences are primarily local shadow-texel coverage, small tree-silhouette/weathering differences, and palette choices at object edges. Rain, snow, night lighting, particle effects and damaged-building interiors are not part of this fixed baseline; they require their own paired poses before making parity claims.

When making another change, review the same pairs and regional heatmaps, record the metric delta, and reject changes that merely trade one large discrepancy for another. Do not use generic noise to hide missing source geometry.
