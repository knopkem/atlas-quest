# Atlas Quest

[Atlas Quest](https://drpool123.itch.io/atlas-quest-europe) is an offline-capable, static HTML5 game for learning European cities and landmarks. It turns OpenStreetMap and curated architectural models into low-resolution, palette-rendered 3D city dioramas in which you inspect skylines, answer questions, read verified facts, collect postcards, and explore freely.

The release content build ships **23 bundled city maps** with **100 explicitly modelled, reviewed quiz-ready landmarks** and 6 additional `exploration-only` landmark records. The default **Europe** tour pack draws from **94 landmarks**; the **Germany** tour pack draws from **22 landmarks** across Berlin, Leipzig and eight new German city maps. Leipzig is included in Germany tours and City Explorer but excluded from Europe standard/daily tours. Every fact card cites verified sources, licences and exact Wikipedia revisions.

Product scope and detailed design are documented in [PLAN.md](PLAN.md), and runtime/pipeline ownership in [docs/architecture.md](docs/architecture.md).

## Game modes

- **Grand Tour:** a seeded 10-round journey of landmark and city recognition questions, scoped by the selected tour pack (**Europe** or **Germany**). You can orbit, pan within limits, zoom, and take up to three score-affecting hints derived from the landmark's real description (an architectural detail, then a specific clue, then eliminating two choices). As you rotate around a landmark, a pre-downloaded reference photograph crossfades in, holds clearly resolved for 3 seconds and fades back to the diorama (toggleable via **Photo blend** in the top bar or Settings). A wrong first answer gives one retry; a second miss reveals the answer and adds the landmark to your review list. Every answered question opens a fact card (with the reference photograph included).
- **City Explorer:** free exploration of a city with clickable landmark labels, a minimap (click or drag on it to move the camera quickly), docked fact cards (right side on large screens, bottom sheet on phones) so landmarks stay visible while you keep exploring, and a reset-view control. Keyboard, mouse, and touch controls are supported, with layouts adapting to phones, landscape screens, tablets, and desktop.
- **Journal & Settings:** postcards, missed-landmark review, tour history, daily seeded tours, and settings (reduced motion, text size, sound, photo blend; 5 answer choices by default) are stored locally in your browser. No account, login, or analytics is used.

## Quick start

Requirements:

- Node.js 22.12 or newer (24 recommended)
- pnpm 10.15 (`npm install -g pnpm@10.15.0` if needed)
- Rust stable (>= 1.85) with Cargo

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5173/`. All runtime assets (city bundles, landmark models, facts, and the content index) are static files served from the same origin. The game never contacts OSM, Overpass, Wikidata, Wikipedia, or Wikimedia at runtime.

For browser tests (real WebGL2 via SwiftShader):

```bash
pnpm exec playwright install chromium   # once per machine
pnpm test:browser
```

## Content tools and static bundles

Cities ship as single indexed `ATP1` bundles (`public/cities/<cityId>.pack`) so a release ZIP stays well under itch.io's 1,000-file limit. Each bundle consolidates the city manifest, terrain, building and prop chunks, attribution, compiled `LMR1` landmark models, and reviewed landmark metadata. The browser downloads a whole city bundle on demand, verifies SHA-256 digests, and caches at most two cities in memory.

Reviewed metadata, model specs (`tools/models/`) and pre-downloaded WebP reference photos (`content/images/`, manifest in `content/images-manifest.json`) live under `content/`. Common commands:

```bash
pnpm content validate                       # schema, source/licence and model reference checks
pnpm content:validate                       # release-profile check (>=6 quiz-ready landmarks per city)
pnpm bake:cities -- --offline               # rebuild intermediate OSM maps from cached extracts (omit --offline to fetch)
pnpm images:fetch                          # build-time Wikimedia reference photos -> content/images/*.webp + attribution
pnpm models:build                           # author GLBs -> mapforge LMR1 -> ATP1 city bundles (models + photos) + content index
pnpm cameras:optimize                       # line-of-sight camera yaw selection in real WebGL2 -> content/camera-presets.json
pnpm build && pnpm contact-sheets           # render quiz/explorer contact sheets, previews and occlusion metrics
cargo run -p mapforge --release -- landmark --help
cargo run -p mapforge --release -- bundle --help
```

See [docs/architecture.md](docs/architecture.md) for runtime ownership and pipeline details, [docs/map-format.md](docs/map-format.md) for `ATP1`/`LMR1` binary layouts, and [docs/release-readiness.md](docs/release-readiness.md) for measured budgets and itch release checks.

### OpenStreetMap compilation (build-time only)

`mapforge` compiles local `.osm` or `.osm.pbf` extracts offline:

```bash
# Only `fetch` accesses the network. It caches responses and sends a descriptive User-Agent.
cargo run -p mapforge --release -- fetch \
  --center 13.391,52.5175 --radius 1200 \
  --output .cache/osm/berlin.osm

cargo run -p mapforge --release -- bake \
  --input .cache/osm/berlin.osm \
  --output public/maps/berlin-mitte \
  --id berlin-mitte \
  --name "Berlin Mitte" \
  --center 13.391,52.5175 --radius 1200 --resolution 1
```

Committed directories in `public/maps/` are also unit-test fixtures. Leipzig's reference map can be rebuilt offline with `mapforge reference-bake` from its licensed GeoSN source data (see the attribution in its map pack).

Landmark models are specified per city in `tools/models/<city>.mjs` and compiled by `pnpm models:build`. For fast isolated geometry review without rewriting bundles or metadata, run `pnpm models:preview -- --city paris,berlin` (outputs contact sheets and OSM alignment context under `.cache/model-preview/`).

## Release packaging

```bash
pnpm build
pnpm release:zip
```

`tools/release.mjs` builds `release/atlas-quest.zip` with `index.html` at the ZIP root, relative (`./`) asset URLs, and only production files. It verifies itch.io limits: at most 1,000 extracted files, at most 500 MB total extracted bytes, at most 200 MB per extracted file, safe relative case-sensitive paths with no case collisions, and reasonable path lengths. Bundles inside the ZIP stay uncompressed (`.pack`) so playback never depends on a host sending `Content-Encoding: gzip`; gzip-compressed transfer sizes are measured and reported separately.

To test the exact build under a nested relative path offline:

```bash
node tools/static-server.mjs --root dist --mount /nested/atlas/ --port 4173
# open http://127.0.0.1:4173/nested/atlas/
```

### Store page assets (itch.io cover, screenshots, trailer and copy)

With `release/atlas-quest.zip` built, generate ready-to-upload itch store assets from the exact archive contents into `store/`:

```bash
node tools/store-assets.mjs    # 7 gameplay screenshots, clean hero renders, 630x500 + 1260x1000 covers, 1920x480 banner
node tools/store-trailer.mjs   # deterministic 8.8s MP4 (H.264) + looping GIF (needs ffmpeg on PATH)
```

Pass `--reuse-zip` to either script to skip rebuilding the ZIP when it is already current. `store/store-page.md` contains the field-by-field itch settings and `store/description-preview.html` provides one-click selection of the rich-text description for pasting into itch's Description editor.

## Controls

| Context    | Input                          | Action                                   |
| ---------- | ------------------------------ | ---------------------------------------- |
| Grand Tour | Left drag / Q, E               | Orbit camera                             |
| Grand Tour | Right drag or Shift + drag     | Pan within allowed area                  |
| Grand Tour | Mouse wheel / +, -             | Zoom within preset limits                |
| Quiz       | 1–5 / Enter / click            | Select a choice                          |
| Quiz       | H                              | Use next hint                            |
| Explorer   | W A S D / Arrow keys           | Move horizontally                        |
| Explorer   | Mouse drag / one-finger drag   | Orbit view                               |
| Explorer   | Mouse wheel / two-finger pinch | Zoom                                     |
| Explorer   | Space / Ctrl                   | Raise / lower camera                     |
| Explorer   | Click or drag on minimap       | Move camera target to that map position  |
| Anywhere   | Escape                         | Close fact card, pause panel, or go Home |

## Quality gates

```bash
pnpm verify          # format:check -> lint -> typecheck -> Vitest -> production build
cargo test --workspace
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
pnpm test:browser
pnpm verify:all      # all of the above
```

## Repository layout

- `apps/game`: start, tour, explorer, journal, settings, fact-card UI, input, and sound.
- `packages/core`: math, matrices, seeded RNG, journal persistence/migrations, async LRU cache.
- `packages/map-format`: binary readers, ATP1 city bundles, LMR1 landmark meshes, content schemas.
- `packages/world`: static terrain/building geometry and meshing.
- `packages/renderer`: custom WebGL2 renderer, depth/shadow pipeline, custom landmark meshes.
- `packages/quiz`: seeded tours, distractors, scoring, hints, retry/reveal flow.
- `packages/exploration`: bounded orbit and free-flight cameras, label layout, picking.
- `crates/mapforge`: OSM bake, reference import, GLB→LMR1 compiler, ATP1 bundle writer.
- `content`: human-reviewed landmark metadata, candidate lists, camera presets and authored GLB model source records.
- `public/cities`: generated static ATP1 city bundles committed for offline tests and release builds.
- `tools`: content validation/fetch helpers, model authoring, bundle build, camera optimisation, contact sheets, release ZIP and static servers.

## Data and model licences

Own source code is available under the MIT licence (`LICENSE`). OSM map data is © OpenStreetMap contributors and licensed under ODbL 1.0. The Leipzig reference pack also contains adapted building, elevation, tree, and aerial data © GeoSN under dl-de/by-2-0. Attribution is embedded in every city bundle and shown in the app's attribution screen. Landmark facts carry source and licence records in `content/` and on every fact card. Model source records in `content/models/sources/` document architectural references and authorship.
