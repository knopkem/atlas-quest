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
pnpm exec vitest run packages/world/src/world.test.ts -t 'produces identical damage'
cargo test -p mapforge --test integration xml_bake_is_deterministic_and_has_expected_binary_records
pnpm exec playwright install chromium  # once per machine; verify:all does not install it
pnpm exec playwright test tests/browser.spec.ts
```

- Vitest discovers only `packages/**/*.test.ts` and `tests/**/*.test.ts`; tests under `apps/` are not included.
- Playwright starts or reuses the dev server on port 5173 and runs serially with real WebGL2 through SwiftShader. Use it for renderer/shader and map-loading changes; unit tests do not compile the shaders.
- Tests are offline. Rust integration tests create temporary XML/PBF fixtures, while `packages/map-format/src/binary.test.ts` reads the committed Leipzig and Prague map packs. Do not replace these fixtures with live OSM downloads.

## Architecture and invariants

Atlas Quest replaces the Atlas Duel tank game. Combat is not part of the product and must not be kept as a hidden mode. Read `PLAN.md` and `docs/migration-inventory.md` for the migration boundaries.

- `crates/mapforge` is a separate static-asset producer (OSM bake, reference import, GLB->LMR1 landmark compiler, ATP1 bundle writer). The browser has no Rust, OSM-library, backend, or runtime-Overpass/Wikipedia dependency.
- App flow: `apps/game/src/main.ts` -> UI screens and `CityView` session -> `CityWorld` (static geometry + landmark meshes) + `AtlasRenderer`, with `packages/quiz` (Grand Tour), `packages/exploration` (camera, labels, picking), and `packages/core` (journal persistence and LRU cache).
- Workspace packages export TypeScript directly from `src/index.ts`; there is no per-package build step. Keep the existing custom TypeScript/WebGL2 design: no UI frameworks, game engines, Three.js, or ECS frameworks.
- Seeded question selection, tour plans, choices, and compiler output must use seeded randomness (`SeededRandom`, `hash32`) and stable iteration; never use `Math.random()` for quiz or tour outcomes.
- World coordinates are x=east, z=south, y=up, in metres. Binary formats are little-endian and versioned (`TRN1`, `BLD1`, `PRP1`, `LMR1`, `ATP1`).
- Runtime asset URLs must be relative (`new URL('...', document.baseURI)` with Vite `base: './'`) so the game works from any nested path inside itch's iframe. Never hotlink external services.

## Map packs and format changes

`public/maps/` contains committed generated deployment assets and test fixtures, not disposable build output. Avoid routine rebakes or hand-editing generated chunks. Unit and browser tests expect both existing maps.

The versioned map format is a cross-language contract. When changing it, update the Rust writer (`crates/mapforge/src/pack.rs`), TypeScript manifest/binary readers (`packages/map-format/`), `docs/map-format.md`, tests, and affected packs together. Preserve length/digest validation and version checks.

Generate a visible map with `pnpm bake -- ...`, using `--output public/maps/<id>` and a lowercase kebab-case `--id`. `bake` writes `index.json` in the output directory's parent, so another output parent will not update the app's registry. It accepts local `.osm` or `.osm.pbf` input and either `--center lon,lat` or `--bbox west,south,east,north`; only the separate `pnpm fetch-osm -- ...` command accesses the network. See `README.md` for complete examples.

Rebakes set a fresh manifest timestamp by default. Fix `BakeOptions.generated_at` (or the hidden CLI `--generated-at`) for byte-identical reproducibility checks. `PLAN.md` is the detailed design/scope source; `docs/architecture.md` documents runtime ownership and performance-sensitive behavior.
