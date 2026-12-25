# Architecture notes — Atlas Quest

Atlas Quest is an offline-capable, static HTML5 geography game. Its product scope is documented in [PLAN.md](../PLAN.md).

## Boundary between build-time compiler and runtime

`crates/mapforge` is a pure static-asset producer. The browser has no Rust, OSM parser, Overpass client, encyclopedia client or backend dependency. Network access for OSM (Overpass), Wikidata and Wikipedia happens **only** in explicit build-time tools and is cached on disk.

Build-time pipeline:

1. **Generic city geometry:** `mapforge fetch` downloads a local `.osm` extract into `.cache/osm/` (only step that touches Overpass). `mapforge bake` compiles it into a versioned map pack (`TRN1` terrain chunks, `BLD1` directional-roof building chunks, `PRP1` prop chunks, `manifest.json`, `attribution.json`). Existing fixture maps in `public/maps/` (Prague and Leipzig reference) are preserved for unit tests and visual baselines. 21 additional OSM maps live in `.cache/maps/` and are reproducible from `content/city-bake-sources.json` via `pnpm bake:cities` (including targeted `--city` runs and optional `noInferredProps` / verified-land `landPatches` settings).
2. **Candidate discovery:** `pnpm content -- candidates --osm <file.osm> --city <id>` writes `content/candidates/<id>.json` with `status: "candidate"` records only. Candidates never enter release builds directly.
3. **Verified facts and licences:** `pnpm content -- fetch-wiki [--queries <file>]` fetches MediaWiki summaries and Wikidata claims with a descriptive User-Agent, timeouts, retries, 429 `Retry-After` handling and a >=2 s request interval, caching responses in `.cache/wiki/`. Human/agent review writes curated 40–90 word summaries and memorable facts with exact Wikipedia `lastrevid`, URL, language, access date and `CC BY-SA 4.0` / `CC0-1.0` / `ODbL-1.0` licences into `content/landmarks/<id>.json`.
4. **Explicit landmark models:** curated architectural models are authored from scratch in metre units (Y-up, local origin at ground footprint centre). Per-city model specifications live in `tools/models/<city>.mjs` with shared helpers in `tools/models/common.mjs` and primitives in `tools/model-primitives.mjs`; `tools/author-models.mjs` and `tools/author-m7-models.mjs` run them through `tools/model-lib.mjs`, writing standard `.glb` files under `content/models/src/` with per-model provenance records in `content/models/sources/`. `mapforge landmark` validates scale, bounds, materials and indices and compiles GLB to compact `LMR1` payloads. `tools/model-preview.mjs` compiles preview LMRs into `.cache/model-preview/` and renders isolated front/back and city-context screenshots for visual review without rewriting bundles or metadata.
5. **Consolidated city bundles:** `mapforge bundle` packs a map pack's manifest/chunks/attribution, reviewed `content/landmarks.json`, all referenced `.lmr` models and all referenced `images/<id>.webp` reference photographs into one contiguous `ATP1` file in `public/cities/<cityId>.pack`. It rejects missing or unreferenced `.lmr` files and validates WebP headers. `tools/build-bundles.mjs` then computes whole-bundle SHA-256 and byte length and writes `public/content/index.json`. Reference photos are downloaded at build time only by `tools/fetch-images.mjs` (`pnpm images:fetch`, Wikimedia `pageimages`/`imageinfo` with author/licence extmetadata and cached responses under `.cache/wiki-images/`); the browser never fetches photos from the network.

- **Continent and tour-pack metadata:** `CityContent` carries `continentId` and optional `additionalCountryCodes` (used for Rome including Vatican City St. Peter's Basilica). Root `tourPacks` entries are logical quiz collections distinct from binary ATP1 city bundles. The `europe` continent pack excludes `leipzig-center`; the `germany` country pack explicitly includes Berlin, Leipzig and eight German satellite maps. `landmarksForTourPack()` filters quiz-ready content by pack, continent and landmark country. Per-city release thresholds of six apply to standalone cities; maps belonging to a multi-city country pack require at least one quiz landmark and the country pack at least six. `LandmarkContent.suppressionRadius` optionally enlarges generic OSM building-envelope suppression around complex sites without affecting explicit-model overlap tests.
- **Quiz reference photo crossfade:** `packages/quiz/src/photo-blend.ts` (`PhotoBlendCycle`) is a pure timer state machine (`idle -> fade-in -> resolve -> fade-out`, default 3.0 s full-opacity resolve hold, early trigger after ~1.1 rad rotation during idle, instant snap under reduced motion). `AtlasQuestApp` updates `#quiz-photo-overlay` from `CityView.onFrame`, reading `images/<id>.webp` from the loaded bundle via a revoked-on-replace Blob URL (`pointer-events: none` so 3D rotation never blocks). Alt text and caption stay answer-neutral during the round.

6. **Validation and contact sheets:** `pnpm content:validate` runs release-profile schema/source/licence/model-section checks (`>=6` quiz-ready landmarks per city). `pnpm contact-sheets` renders every quiz and explorer camera preset in real WebGL2 under a nested relative base path, saves per-preset and per-city labelled contact sheets, and measures framing, occlusion and `gl.getError()`. `pnpm cameras:optimize` searches candidate yaws by line-of-sight visibility of landmark mesh vertices and records reviewed presets in `content/camera-presets.json`.

## Runtime asset packaging and loading

- Vite is configured with `base: './'`. `apps/game/index.html` references built assets as `./assets/...`, and all runtime fetches use `assetUrl(relativePath)` built from `document.baseURI` (normalised with a trailing slash). No root-absolute `/...` URLs are used.
- At boot the app fetches only `content/index.json` (~181 KB uncompressed, ~33 KB gzip). Root metadata contains lightweight city entries (bundle path, byte length, SHA-256, world bounds) and all reviewed landmark question/fact/camera metadata. Question selection therefore never downloads city packs.
- City bundles are downloaded whole through `loadCityBundle` (no HTTP `Range` requests). Loading streams bytes via `ReadableStream.getReader()` to report determinate progress (or indeterminate state when `Content-Length` is absent), honours `AbortSignal`, verifies whole-bundle byte length and SHA-256 (from root index), verifies ATP1 structure and every section's SHA-256, and only then constructs world state.
- `CityBundleCache` (`packages/map-format/src/bundle-cache.ts`) caches **at most two resolved bundles** in LRU order, deduplicates concurrent requests, and aborts downloads when their last subscriber cancels. While a fact card is shown, the next tour city is preloaded in the background.
- When switching cities, the previous `CityView.dispose()` cancels its animation frame, removes all window/canvas input listeners and calls `AtlasRenderer.dispose()`, which deletes landmark meshes, building meshes, terrain meshes, instanced model meshes, textures, framebuffers, programs and particle buffers. A fresh `CityView` and `AtlasRenderer` are then installed on the same canvas. Browser tests switch cities repeatedly and assert bounded GPU mesh counts and `gl.getError() === 0`.
- Map chunks are decoded directly from local section slices (`Atp1Bundle.loadMapPack()` -> `decodeTerrainChunk` / `decodeBuildingChunk` / `decodePropChunk`), reusing the versioned map-format decoders with unchanged length checks.

## Runtime ownership

```text
apps/game/src/main.ts      Screen flow (home, loading, quiz, summary, modals), tour state machine,
                           journal/settings/about UI, focus trapping, keyboard shortcuts,
                           sound unlock, global error UI and test/contact-sheet API.
apps/game/src/city-view.ts Per-city session: owns CityWorld, AtlasRenderer, OrbitCameraController,
                           pointer/touch/wheel/keyboard input, label layout on overlay canvas,
                           minimap, label and geometry picking, vertex-visibility camera checks.
apps/game/src/sound.ts     WebAudio chimes (correct/wrong/reveal/hint/postcard).
apps/game/src/minimap.ts   Static top-down palette minimap builder.

packages/core              Vec/mat math, SeededRandom (Mulberry32), hash32, SpatialHash,
                           versioned JournalStore (v2 with migrations and corrupt-JSON recovery),
                           AsyncLruCache with per-entry AbortController.
packages/map-format        Manifest and binary chunk decoders, ATP1 reader/writer, LMR1 reader,
                           content schemas & validator, CityBundleCache.
packages/world             Static Terrain (height, kind, sourceBrightness), Building envelope and
                           reference meshing, CityWorld spatial queries, landmark footprint
                           suppression (2D oriented-box SAT) and world bounds.
packages/renderer          Custom WebGL2 orthographic diorama renderer (2048² shadow map, low-res
                           colour/depth targets, 64-colour palette post-process, Bayer dither,
                           nearest upscale). Orthographic eye stands 2 km from focus with a 1–4001 m
                           clip range so low-pitch and wide zoom views never slice geometry with
                           near/far planes; a ground apron surrounds the map rectangle and the
                           post shader skips cloud shade on background pixels. Registered LMR1
                           meshes render in the same shadow and colour passes. Supports
                           cameraPitch and continuous zoom index (down to -4).
packages/quiz              Seeded createTourPlan, buildChoices (landmark and city questions,
                           alias-collision filtering, curated European city fallback labels
                           when playable map count is below choiceCount (fixed at 5 in settings)), scoring (100/60/40/0),
                           RoundController hints/retry/reveal state machine, dailyTourSeed.
packages/exploration       OrbitCameraController (quiz auto-orbit, bounded quiz pan/zoom, explorer
                           WASD/altitude, reduced-motion snap), computeVisibleLabels (priority +
                           greedy overlap reduction), label and ray-AABB geometry picking.
```

## Determinism and content invariants

- Question selection, tour order, distractor choice and choice position order all use `SeededRandom` seeded from tour seed and round index. `Math.random()` is not used for quiz or tour outcomes. A tour's planned rounds are stored in `savedSession` so reloading mid-tour resumes the exact same rounds and choices.
- A standard tour has 10 rounds from `quiz-ready` landmarks only. `candidate`, `needs-model`, `exploration-only` and `disabled` landmarks never enter question pools. Repeat avoidance does not repeat a landmark until the active pool is exhausted and avoids consecutive cities when pool composition permits. Custom seeds and UTC daily seeds (`YYYY-MM-DD` + content version) are reproducible.
- Explicit landmark models are placed at measured OSM footprint centres (and tower parts placed with inverse-transformed measured offsets). Generic OSM building envelopes overlapping the landmark's oriented model bounds (plus 15% clearance) are excluded from `CityWorld` so generic shells never double-render or interpenetrate explicit models. `tests/content-integration.test.ts` also asserts no two explicit landmark model rectangles overlap within a city.

## Gameplay flow

- **Grand Tour:** `TourPlan` + `RoundController` drive rounds. Correct first attempt without hints = 100 points, after hints = 60, correct on the one retry = 40, revealed = 0. A wrong first submission disables and names the ruled-out choice and allows one retry; a second miss reveals the answer and adds the landmark to `reviewQueue`. Hints run in order: mild architectural detail from the description -> specific description clue -> eliminate two incorrect choices (`packages/quiz/src/hints.ts` derives non-leaking sentences/clauses from `summary` and `fact`, filtering out landmark name/localName/aliases/tokens, city, country and nationality words). Hints affect score only and never block progress.
- Every completed round opens a fact card with outcome banner (icon + text, never colour alone), English and local names, city/country/category, 40–90 word summary, memorable fact, source/licence links and (when a correct answer unlocks one) a non-colour-only postcard-unlocked badge. Fact card Continue and the HUD's Continue button both advance; Escape closes the modal without trapping progress.
- **City Explorer:** orbit/free-flight camera with WASD/arrow movement, Space/Ctrl altitude (plus on-screen altitude buttons), drag orbit, pinch/wheel zoom, soft ground/city bounds, labels (overlap-reduced, distance/importance prioritised), local-name switch (labels and minimap stay on), reset view and label/geometry/landmark-list fact card access. Clicking or dragging on the minimap moves the camera target to the corresponding world position (via `computeMinimapLayout` / `minimapPointToWorld` in `packages/exploration/src/minimap.ts`, so drawing and hit-testing share one mapping).
- **Journal & persistence:** `JournalStore` persists version-2 JSON under `atlas-quest:journal` in `localStorage`, migrating v1 shapes and recovering safely from corrupt JSON. It stores per-landmark best result/postcard, review queue and recent errors, recent landmarks, completed tours and daily results, saved active-tour session and settings. Reviewing from the journal (fact card, Explorer, or review quiz) does not require starting a new standard tour.

## Rendering frame and landmark material integration

1. Shadow pass: 2048² depth comparison map with texel-snapped light frustum, rendering terrain, generic building meshes, registered landmark meshes and static instanced props.
2. Scene pass: orthographic camera (default 42° pitch, adjustable via `cameraPitch`), low-resolution targets with pixel snapping and continuous zoom scale.
3. Post pass: sRGB conversion, outlines, cloud shade, weather/brightness adjustments, Bayer dithering and weighted 64-colour palette mapping.
4. Upscale pass: nearest-neighbour upscale with fractional camera shift.

`LMR1` meshes expand to the renderer's 12-float vertex layout with material kind `120` (`>=102`, distinct from ground/building style kinds and prop instance tint kind `101`). The fragment shader therefore preserves each vertex's palette colour while retaining normal directional lighting, shadows and outlines. Landmark local colours use the renderer's palette hex values linearised and quantised by the compiler to a compact <=256-entry material table.
