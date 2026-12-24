# Atlas Duel

Atlas Duel turns OpenStreetMap data into a playable, destructible 3D tank game. It is a new repository: a Rust map compiler produces versioned static map packs, and a strict TypeScript/WebGL2 engine renders and simulates them.

The look combines low-resolution 3D rendering, directional shadows, a fixed colour palette, ordered dithering, and pixelated nearest-neighbour scaling. Buildings are irregular 1 m voxel envelopes with lazy interiors, material-weighted blast damage, a structural support solver, collapse, craters, and rubble.

**Built-in maps:** Leipzig Centre (560 buildings from the licensed Leipzig reference dataset) and Prague Old Town (1,331 buildings compiled from real OpenStreetMap data). The generic `mapforge bake` workflow remains OSM-driven; Leipzig uses a separate offline reference importer for close visual fidelity.

## Quick start

Requirements:

- Node.js 22.12 or newer (24 recommended)
- pnpm 10 (`npm install -g pnpm@10.15.0` if needed)
- Rust stable with Cargo

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5173/`. Choose a map, difficulty, and weather, then click **▶ Play game**. The game runs entirely offline after map packs exist; it never contacts OSM while playing.

For the browser test suite, install Chromium once:

```bash
pnpm exec playwright install chromium
pnpm test:browser
```

## Compile any OpenStreetMap area

### 1. Download an extract with `mapforge`

```bash
cargo run -p mapforge --release -- fetch \
  --center 2.1734,41.3851 \
  --radius 512 \
  --output .cache/osm/barcelona.osm
```

`--center lon,lat --radius metres` accepts radii up to 5 km. Alternatively use `--bbox west,south,east,north`. Downloads are cached by query hash under `.cache/overpass` and bounded to 128 MB by default.

### 2. Bake a map pack

```bash
cargo run -p mapforge --release -- bake \
  --input .cache/osm/barcelona.osm \
  --output public/maps/barcelona \
  --id barcelona \
  --name "Barcelona Centre" \
  --center 2.1734,41.3851 \
  --radius 512 \
  --resolution 1
```

`bake` accepts `.osm` XML or `.osm.pbf` input, and `--resolution` can be `0.5`, `1`, or `2` metres. Baking updates `public/maps/index.json` atomically; refresh the browser to see the new map.

Output is written through a staging directory so an interrupted build does not leave a half-written map pack. Chunks have binary headers and SHA-256 digests, which the browser validates before use.

### Using an existing PBF or XML file

```bash
cargo run -p mapforge --release -- bake \
  --input data/my-city.osm.pbf \
  --output public/maps/my-city \
  --id my-city \
  --name "My City" \
  --bbox 13.36,51.33,13.38,51.35
```

`--bbox` uses geographic degrees. Keep bounding boxes small (at most 2 degrees wide/high, and normally a few kilometres): `mapforge` projects the extract into a local tangent plane for consistent metre-based physics. Input files are capped at 512 MB.

## Leipzig reference import and visual comparison

The built-in Leipzig pack can be regenerated offline from the licensed source directory containing `karte.json`, `boden.png`, `hoehe.png`, and `haus.png`:

```bash
cargo run -p mapforge --release -- reference-bake \
  --input ../daten \
  --output public/maps/leipzig-center \
  --id leipzig-center \
  --name "Leipzig Centre"
```

To produce paired original/Atlas screenshots, image diffs, registration overlays, regional heatmaps, and SSIM/RGB/palette metrics:

```bash
pnpm compare:visual
```

See [docs/visual-fidelity.md](docs/visual-fidelity.md) for endpoint configuration, metrics, baselines, and the measured fidelity ledger. The external original is development-only and is never contacted by the game.

## What comes from OSM vs what is inferred

Observed where present:

- Building footprints, multipolygon outer/inner rings, building parts.
- Height, building levels, colour, roof height, roof shape, and materials/colours.
- Roads and widths, waterways, water, forests, parks, land use, parking, and railway ways.
- Trees, lamps, and benches.

Inferred deterministically where missing:

- Building heights and facade style defaults.
- Directional roof profiles, per-cell materials, and seeded roof palettes.
- Tree crown dimensions and variant proportions when crown-diameter tags are absent.
- Some parked cars on parking polygons and street lamps on major roads.

Terrain elevation defaults to **flat**, because OSM does not provide a general elevation raster. The runtime already models heightfields and craters; the compiler’s terrain stage is the seam for an optional DEM provider.

See [docs/tagging.md](docs/tagging.md) and [docs/map-format.md](docs/map-format.md).

## Controls

| Input                | Action                      |
| -------------------- | --------------------------- |
| W A S D / Arrow keys | Drive and steer             |
| Mouse                | Aim turret                  |
| Left click / Space   | Fire                        |
| N                    | Smoke screen (2 per round)  |
| Mouse wheel, Q, E    | Zoom, rotate view           |
| R, T                 | Cycle weather, toggle night |
| M, Esc               | Toggle sound, pause         |

Front armour absorbs one hit and becomes damaged. A second front hit or any side, rear, or plunging hit destroys the tank. Damage, craters, rubble, and wrecks persist between rounds.

## Quality gates

```bash
# Format, lint, typecheck, unit tests, and production build
pnpm verify

# Rust tests and lints
cargo test --workspace
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings

# Real WebGL browser checks
pnpm test:browser
```

CI runs these checks on every push and pull request. It never downloads live OSM data during tests; parser and binary tests use offline fixtures.

## Production build and deployment

```bash
pnpm build
```

The static deployment directory is `dist/` and includes the built JS/CSS and every map pack under `public/maps`. Deploy it to any static HTTPS host. The browser verifies chunk lengths and SHA-256 hashes when Web Crypto is available. Correct `Content-Type` values and Brotli/gzip compression improve loading but are not required for correctness.

## Repository layout

- `crates/mapforge`: CLI, PBF/XML parsing, geometry, tag inference, rasterization, binary writers, Overpass download.
- `packages/core`: matrices, vectors, deterministic RNG, fixed-step clock, heaps, spatial hashes.
- `packages/map-format`: manifest validation and chunk binary readers.
- `packages/world`: terrain, building voxels, support/collapse, collision, A* navigation.
- `packages/renderer`: custom WebGL2 renderer, shaders, models, instancing, shadows, post-processing.
- `packages/gameplay`: tanks, projectiles, armour, AI, weather, effects, rounds.
- `apps/game`: Vite entry point, UI, controls, HUD/minimap, sound.
- `public/maps`: generated, ready-to-play map packs.

## Data licence

Own source code is available under the MIT licence (`LICENSE`). OSM map data is © OpenStreetMap contributors and licensed under ODbL 1.0. The Leipzig reference pack also contains adapted building, elevation, tree and aerial data © GeoSN under dl-de/by-2-0. The UI and `attribution.json` in each map pack carry the required attribution and links. Inferred data does not remove attribution obligations for source data.
