# AGENTS.md

## Commands

Run commands from the repository root. Requires Node.js >=22.12 (CI uses 24), pnpm 10.15.0, and Rust >=1.85.

```sh
pnpm install --frozen-lockfile
pnpm dev          # Vite on http://127.0.0.1:5173
pnpm verify       # format:check -> lint -> typecheck -> Vitest -> production build
pnpm verify:all   # verify plus Rust tests/fmt/clippy and Playwright
```

Use the root `dev`/`build` scripts, not a generic Vite invocation: `apps/game/vite.config.ts` points Vite at `apps/game`, serves the root `public/`, and writes the root `dist/`. `pnpm format` formats the whole repository; for a focused change use `pnpm exec prettier --write <paths>`.

## Focused verification

```sh
pnpm exec vitest run packages/world/src/world.test.ts
pnpm exec vitest run packages/world/src/world.test.ts -t 'suppresses generic envelopes'
cargo test -p mapforge --test integration xml_bake_is_deterministic_and_has_expected_binary_records
pnpm exec playwright install chromium  # once per machine; verify:all does not install it
pnpm exec playwright test tests/browser.spec.ts
```

- Vitest discovers only `packages/**/*.test.ts` and `tests/**/*.test.ts`; tests under `apps/` are not included.
- Playwright matches only `tests/**/*.spec.ts` (configured via `testMatch` so Vitest `*.test.ts` files never run inside Playwright) and runs serially with real WebGL2 through SwiftShader. `tests/browser.spec.ts` builds `release/atlas-quest.zip` itself in `beforeAll` and serves the extracted archive under a nested path via `tools/static-server.mjs` (no dev server required).
- `pnpm test:browser` expects Chromium installed (`pnpm exec playwright install chromium` once per machine).
- Tests are offline. Rust integration tests create temporary XML/PBF fixtures, while `packages/map-format/src/binary.test.ts` reads the committed Leipzig and Prague map packs. Do not replace these fixtures with live OSM downloads.

## Architecture and invariants

Atlas Quest is a custom TypeScript/WebGL2 landmark quiz and city exploration game. Its current chapter is **Atlas Quest: Europe** with Europe and Germany logical tour packs (`RootContentIndex.tourPacks`) designed to extend to other continents. See `PLAN.md` for product scope and `docs/architecture.md` for runtime ownership.

- `crates/mapforge` is a separate static-asset producer (OSM bake, reference import, GLB->LMR1 landmark compiler, ATP1 bundle writer). The browser has no Rust, OSM-library, backend, or runtime-Overpass/Wikipedia dependency.
- App flow: `apps/game/src/main.ts` -> UI screens and `CityView` session -> `CityWorld` (static geometry + landmark meshes) + `AtlasRenderer`, with `packages/quiz` (Grand Tour), `packages/exploration` (camera, labels, picking), and `packages/core` (journal persistence and LRU cache).
- Workspace packages export TypeScript directly from `src/index.ts`; there is no per-package build step. Keep the existing custom TypeScript/WebGL2 design: no UI frameworks, game engines, Three.js, or ECS frameworks.
- Seeded question selection, tour plans, choices, and compiler output must use seeded randomness (`SeededRandom`, `hash32`) and stable iteration; never use `Math.random()` for quiz or tour outcomes.
- World coordinates are x=east, z=south, y=up, in metres. Binary formats are little-endian and versioned (`TRN1`, `BLD1`, `PRP1`, `LMR1`, `ATP1`).
- Runtime asset URLs must be relative (`new URL('...', document.baseURI)` with Vite `base: './'`) so the game works from any nested path inside itch's iframe. Never hotlink external services.

## Map packs and format changes

`public/maps/` contains committed map pack fixtures used by unit tests (`prague-old-town`, `leipzig-center`). Avoid routine rebakes or hand-editing those chunks. Production runtime loads consolidated `ATP1` bundles in `public/cities/` plus `public/content/index.json` (committed so `pnpm verify`, `pnpm test:browser` and `pnpm release:zip` work offline without `.cache`). Regenerate those bundles with `pnpm bake:cities` (OSM maps into `.cache/maps`), `pnpm models:build` and `pnpm contact-sheets` for previews, then commit updated `.pack` files and `public/content/index.json` together.

Landmark geometry specs live in `tools/models/<city>.mjs` (shared architectural helpers in `tools/models/common.mjs` and primitives in `tools/model-primitives.mjs`, compiled by `tools/model-lib.mjs` via `author-models.mjs` / `author-m7-models.mjs` and the expansion author scripts registered in `tools/expansion-model-registry.mjs`). Never change a spec's `position` or `yaw` without re-checking OSM alignment and camera presets. For geometry-only iteration use `pnpm models:preview -- --city <slug>` (writes only to `.cache/model-preview/`, never touches `content/` or `public/`).

The versioned map format is a cross-language contract. When changing it, update the Rust writer (`crates/mapforge/src/pack.rs`), TypeScript manifest/binary readers (`packages/map-format/`), `docs/map-format.md`, tests, and affected packs together. Preserve length/digest validation and version checks.

Generate a visible map with `pnpm bake -- ...`, using `--output public/maps/<id>` and a lowercase kebab-case `--id`. `bake` writes `index.json` in the output directory's parent, so another output parent will not update the app's registry. It accepts local `.osm` or `.osm.pbf` input and either `--center lon,lat` or `--bbox west,south,east,north`; only the separate `pnpm fetch-osm -- ...` command accesses the network. See `README.md` for complete examples.

Rebakes set a fresh manifest timestamp by default. Fix `BakeOptions.generated_at` (or the hidden CLI `--generated-at`) for byte-identical reproducibility checks. `PLAN.md` is the detailed design/scope source; `docs/architecture.md` documents runtime ownership and performance-sensitive behavior.
