# Atlas Quest — implementation and production plan

**Document status:** authoritative product and engineering plan for the next worker/agent.

**Product:** Atlas Quest, an offline-capable European city and landmark learning game.

**Target release:** static HTML5 game hosted on itch.io, with desktop and touch support.
**Supersedes:** the Atlas Duel combat-game plan. The renderer, map compiler, city packs and visual-fidelity work are reusable; combat is not part of the new product.

---

## 1. Product definition

Atlas Quest teaches players to recognize European cities and landmarks by letting them inspect low-poly 3D city scenes, answer geographic questions, read short verified facts, and freely explore cities.

The product combines two complementary experiences:

1. **Grand Tour:** a structured quiz journey through landmarks and cities.
2. **City Explorer:** free, non-combat exploration with clickable landmark labels and fact cards.

Additional question types and exploration challenges build on the same content without requiring new maps.

### Product pillars

- **Learn by looking:** architecture, streets, water and urban layout are the primary clues.
- **Respect the player:** no forced timer, no lives system, no punitive failure loop, and clear explanations after every answer.
- **Recognizable landmarks:** quiz landmarks use explicitly authored geometry; generic OSM geometry alone is not assumed to be sufficient.
- **Explore freely:** the player can inspect a city without being locked into a fixed quiz camera.
- **Offline at runtime:** maps, models, text and images are static assets. OSM, Wikidata and Wikipedia are build-time inputs only.
- **Broad but curated content:** automatic city generation scales the world; human review ensures that questions, facts and camera views are good.
- **Consistent visual language:** retain the current low-resolution, low-palette, detailed diorama rendering rather than pursuing photorealism.

### Explicitly out of scope

- Tanks, weapons, projectiles, armour, combat AI, destruction, scores based on damage, or combat UI.
- Multiplayer, accounts, authoritative servers, matchmaking, global leaderboards or chat.
- A realistic helicopter/flight simulator.
- Runtime scraping or requests to OSM, Overpass, Wikidata, Wikipedia or Wikimedia Commons.
- Raw photogrammetry or photorealistic landmark scans in the browser.
- Unverified AI-written facts or automatically selected quiz landmarks without quality review.
- Launching with every European city. Content expands after the core loop and asset pipeline are proven.

---

## 2. Game modes and detailed behaviour

### 2.1 Grand Tour — primary mode

A standard tour contains **10 rounds**. A round proceeds as follows:

1. Select a seeded city and quiz-ready landmark, avoiding recent repeats.
2. Load the city and essential landmark assets with visible progress.
3. Place the camera at the landmark's validated quiz preset.
4. Hide landmark labels and identifying UI. Begin a slow automatic orbit unless reduced motion is enabled.
5. Allow the player to orbit, pan within the allowed area, and zoom between the preset limits.
6. Present **four choices by default**. Settings may allow three or five choices.
7. Allow optional hints. Hints reduce the round's score but never block progress.
8. On a correct answer:
   - Show positive, non-colour-only feedback.
   - Award first-attempt or assisted score.
   - Open the landmark fact card.
   - Add or update the landmark's journal postcard.
9. On an incorrect answer:
   - Explain that the selected choice is incorrect and identify any eliminated choice.
   - Allow one retry.
   - After a second miss, reveal the correct answer and open the same educational fact card.
   - Add the landmark to the review queue.
   - Allow the player to continue; never hard-lock the tour behind a correct answer.
10. After the fact card, preload the next city and advance when the player chooses **Continue**.
11. At tour completion, show a route summary, first-attempt score, reviewed landmarks and newly unlocked postcards.

Default scoring is local and informational, not competitive:

- Correct on first attempt without a hint: 100 points.
- Correct on first attempt after a hint: 60 points.
- Correct on retry: 40 points.
- Revealed answer: 0 points, but still counted as visited and reviewed.

Scoring must not affect which content is available.

### 2.2 Question types

The initial release supports:

- **Landmark recognition:** “Which landmark is this?”
- **City recognition:** “Which city are you in?”

Later content milestones add:

- **Country recognition.**
- **Landmark Hunt:** locate a named landmark in the city or on its minimap.
- **Category matching:** match a landmark to its function, period or architectural category.
- **Two-step expert rounds:** identify the city, then the landmark.

Rules for choices:

- Exactly one unambiguous correct answer.
- No duplicate display names or aliases among choices.
- Distractors should be plausible, preferably from the same category or difficulty band.
- Landmark-name choices may include the city only after the city has been revealed.
- Avoid repeating a city in consecutive rounds unless the active pool is too small.
- Do not repeat a landmark until every eligible landmark in the active pool has appeared, except for review questions.
- Randomness is seeded. A tour can be reproduced from its seed for tests and daily challenges.

### 2.3 Hints

Hints are selected in this order when applicable:

1. Reveal the landmark category or country.
2. Zoom out to a wider validated city view.
3. Eliminate two incorrect choices.

The UI explains that hints affect score only. Reduced-motion users receive an instant camera transition.

### 2.4 Fact cards and travel journal

Every answered landmark opens a fact card containing:

- English name and local-language name.
- City and country.
- Category.
- A short verified description, normally 40–90 words.
- One memorable, verified fact.
- Optional licensed photograph.
- Source and licence links.
- A button to revisit the landmark in City Explorer.

The local journal stores:

- Visited and correctly identified landmarks.
- Best attempt result.
- Postcard unlock state.
- Review queue and recent errors.
- Completed tours and optional daily-tour result.
- Settings and content/schema version.

Journal progress is local to the browser. No login is required.

### 2.5 City Explorer

The player selects a city and explores with all quiz-ready and exploration-only landmarks available.

Features required for the initial release:

- Arcade drone-style movement, not realistic flight physics.
- Landmark labels projected from world coordinates.
- Label overlap reduction and priority based on distance/importance.
- Click/tap picking for labels and landmark geometry.
- Fact cards and journal integration.
- A toggle for labels, local names and minimap.
- A reset-view control and clear city boundaries.

Controls:

- WASD / arrow keys: horizontal movement.
- Mouse drag: orbit or look.
- Mouse wheel: zoom or camera distance.
- Space / Ctrl: raise / lower the free-flight camera.
- Touch: one-finger orbit, two-finger pan/zoom, explicit altitude buttons.
- Escape: pause or close the current panel.

The camera is constrained by soft ground and city bounds. Building collision is not required for the initial explorer; a collision-free educational camera is preferable to getting stuck.

### 2.6 Optional presentation, not MVP

A visible helicopter model, rotor animation and sound may later reskin City Explorer. This must not introduce simulation complexity, crashes, weapons or difficult flight controls. A perspective-camera mode may also be evaluated after the orthographic diorama experience is complete.

---

## 3. Launch content scope

### 3.1 Vertical slice

Use existing **Prague** and **Leipzig** packs for the first end-to-end implementation. Add **Berlin** early to prove that new OSM city generation and curation work outside the two existing maps.

The vertical slice requires at least **six explicitly modelled, quiz-ready landmarks across two cities**, not six automatically tagged buildings.

### 3.2 Initial public release

Target **eight cities with at least six quiz-ready landmarks each**, for a minimum of **48 reviewed landmark questions**:

- Berlin
- Vienna
- Paris
- Amsterdam
- Barcelona
- Copenhagen
- Prague
- London

Leipzig may be included as a bonus high-fidelity city. The exact release set may change if landmark modelling or licensing becomes a bottleneck; a smaller complete release is preferable to unreviewed content.

### 3.3 Post-release expansion candidates

- Rotterdam
- Munich
- Stockholm
- Helsinki
- Warsaw
- Brussels
- Strasbourg
- Lyon
- Madrid
- Milan
- Gdańsk
- Rome, after specialised landmark workflows mature

City selection must consider open areas for navigation, landmark diversity, available source data and modelling effort—not only OSM road coverage.

---

## 4. Landmark content policy

### 4.1 Candidate discovery

Build-time tools gather candidates from:

- OSM `wikipedia` and `wikidata` tags.
- `historic=church`, `cathedral`, `castle`, `monument`, `memorial`, `ruins`, `city_gate`.
- `building=church`, `cathedral`.
- `amenity=townhall`, `theatre`, `arts_centre`.
- `tourism=attraction`, `viewpoint`.
- `man_made=tower`.
- Museums, major stations, bridges, heritage sites and significant public buildings.
- Wikidata items with coordinates and curated instance-of filters.

Automatic discovery produces **candidates only**. Importance must not be inferred from tags alone.

### 4.2 Human review criteria

A landmark is suitable for Grand Tour only when it has:

- Recognizable geometry at the game's normal zoom range.
- A verified name, location, category and summary.
- At least one validated, unobstructed quiz camera.
- A sensible exploration label anchor.
- Plausible, unambiguous distractors.
- Complete source and licence metadata.
- A model and image budget within the defined limits.

Use these content statuses:

- `candidate`: automatically discovered, not reviewed.
- `needs-model`: facts may be valid, geometry is inadequate.
- `exploration-only`: labelled in Explorer, excluded from visual questions.
- `quiz-ready`: facts, geometry, camera and choices reviewed.
- `disabled`: retained in source data but excluded from builds.

### 4.3 Explicit landmark modelling

Quiz landmarks are explicitly authored from photographs, plans, public-domain drawings, photogrammetry references, or other lawful sources. Generic city geometry remains around them.

Modelling requirements:

- Match the current stylized low-poly visual language.
- Prioritize silhouette, roofline, towers, facade rhythm and distinctive structural features.
- Use shared palette materials and compact texture atlases.
- Use a real-world metre scale and a documented local origin.
- Do not ship raw scan data.
- Keep a source/references record for every model.
- Typical target: **0.5–2 MB compressed per landmark**, including geometry and textures.
- Complex exceptions require an explicit review of download and GPU cost.

Recommended source workflow:

1. Curated source model is authored as `.glb` with metre units and Y-up.
2. An offline `mapforge landmark` or equivalent content command validates scale, materials and bounds.
3. The compiler emits a compact versioned `LMR1` mesh/material payload.
4. Runtime uses the existing custom WebGL renderer; no full glTF runtime or general 3D engine is added.
5. A contact-sheet tool renders each landmark from all quiz and exploration camera presets.

### 4.4 Wikipedia, Wikidata and images

- Wikidata metadata is fetched and cached at build time.
- Wikipedia summaries are fetched at build time with a descriptive User-Agent, timeouts, retries and rate limiting.
- Store page URL, language, revision/access date and licence metadata.
- Facts must be manually reviewed and kept short.
- Wikimedia photographs are optional and require per-image author, source and licence records.
- Do not hotlink Wikipedia or Commons at runtime.
- Wikidata facts are generally CC0; Wikipedia text and Commons images require their respective attribution/licence handling.
- OSM ODbL and GeoSN attribution must remain intact where used.

---

## 5. Content schemas and validation

Exact field names may be refined during implementation, but the following information is mandatory. Use stable lowercase kebab-case IDs.

```json
{
  "id": "brandenburg-gate",
  "cityId": "berlin-mitte",
  "name": "Brandenburg Gate",
  "localName": "Brandenburger Tor",
  "aliases": ["Brandenburger Tor"],
  "countryCode": "DE",
  "category": "city-gate",
  "status": "quiz-ready",
  "difficulty": 1,
  "importance": 100,
  "position": { "x": 0, "y": 0, "z": 0 },
  "wgs84": { "lon": 13.3777, "lat": 52.5163 },
  "labelAnchor": { "x": 0, "y": 28, "z": 0 },
  "model": {
    "section": "landmarks/brandenburg-gate.lmr",
    "bounds": { "min": [0, 0, 0], "max": [1, 1, 1] },
    "sourceRevision": "reviewed-source-version"
  },
  "quizCamera": {
    "target": [0, 12, 0],
    "yaw": 0.785,
    "zoomIndex": 2,
    "orbitSeconds": 18,
    "minZoomIndex": 1,
    "maxZoomIndex": 4
  },
  "explorerCamera": {
    "target": [0, 10, 0],
    "yaw": -0.785,
    "zoomIndex": 1
  },
  "summary": "Reviewed English summary.",
  "fact": "Reviewed memorable fact.",
  "sources": [
    { "type": "wikipedia", "url": "https://en.wikipedia.org/...", "accessedAt": "..." }
  ],
  "image": {
    "section": "images/brandenburg-gate.webp",
    "alt": "Descriptive alternative text",
    "author": "Attribution",
    "sourceUrl": "https://commons.wikimedia.org/...",
    "license": "SPDX-or-explicit-license"
  }
}
```

The root content index contains lightweight city and question metadata so question selection does not require downloading every city pack.

`content validate` must fail on:

- Duplicate IDs or aliases that create ambiguous choices.
- Missing city references, models, camera presets or source metadata.
- Quiz-ready landmarks without a validated model and camera.
- Positions outside city bounds.
- Non-finite coordinates or invalid model bounds.
- Missing attribution/licence fields.
- Unreferenced or unexpectedly large production assets.
- A city with fewer than six quiz-ready landmarks for the public release profile.

---

## 6. Static asset packaging and loading

### 6.1 Why packaging must change

The current two-city build is approximately 43 MB uncompressed and contains about 2,196 files. Itch's HTML5 ZIP limits require a different layout. Chunked files also create unnecessary HTTP overhead.

### 6.2 City bundle format

Consolidate each city's terrain, buildings, props, landmark models, facts and optional images into one indexed static bundle.

Recommended format: `ATP1`.

- ASCII magic `ATP1`.
- u32 container version = 1.
- u32 manifest byte length.
- u32 index byte length.
- UTF-8 manifest JSON.
- UTF-8 section index JSON.
- Binary section blob.

Each section index entry contains:

- Logical path/name.
- Blob-relative u32 offset.
- u32 byte length.
- SHA-256 digest.
- Content type where relevant.

Existing binary terrain/building/prop decoders can be reused by slicing their original bytes from the blob. The container reader must bounds-check every section and reject trailing, overlapping or malformed entries.

Runtime loading must not depend on HTTP Range support. Download the full per-city bundle, then read sections locally.

Production files may be served as `.pack.gz` or Brotli after verifying itch's headers in its preview environment. Keep an uncompressed fallback build path for diagnosis.

### 6.3 Loading flow

1. Load app shell and root content index.
2. Select the seeded question queue.
3. Fetch only the current city bundle and essential assets.
4. Report bytes loaded and a determinate/indeterminate progress state.
5. Verify bundle and section hashes before creating world state.
6. Build the quiz landmark and essential nearby geometry first.
7. Start the round once the validated view is usable.
8. Decode optional photographs and nonessential details after the question appears.
9. Preload the next city while the fact card is visible.
10. Cache at most two city bundles in memory; evict least-recently-used entries.
11. Dispose previous GPU meshes, textures and labels deterministically.

Use `AbortController` when leaving a loading view. Loading, cancellation and corrupted-content states must all have readable UI.

### 6.4 Asset budgets

| Category | Target |
| --- | ---: |
| Initial app shell and question index | Under 2 MB compressed |
| Typical first-question download | Under 15 MB compressed |
| Generic city map | Usually 0.5–5 MB compressed |
| Landmark model and textures | Usually 0.5–2 MB compressed |
| Optional fact-card image | 100–300 KB |
| Eight-city public release | Target 50–130 MB total upload |
| Single city resident GPU/system memory | Review against a 300 MB mobile target |

These are engineering budgets, not reasons to omit required educational content. Exceptions must be measured and documented.

---

## 7. Runtime architecture

Retain the current custom TypeScript/Vite/WebGL2 architecture and the OSM/reference visual-fidelity work. Do not introduce React, Three.js, a general game engine or an ECS framework.

Recommended ownership:

```text
apps/game/
  Start, tour, explorer, journal, settings and fact-card UI
packages/core/
  Math, seeded RNG, persistence helpers, async utilities
packages/map-format/
  Existing binary readers, ATP1 container and content-schema readers
packages/world/
  City geometry, static landmark instances, spatial queries and camera bounds
packages/renderer/
  WebGL meshes, materials, labels, camera paths and GPU resource ownership
packages/quiz/
  Question selection, distractors, scoring, review queue and tour state
packages/exploration/
  Orbit/free-flight controls, landmark picking and guided transitions
crates/mapforge/
  OSM bake, reference import, landmark compilation and ATP1 pack writing
tools/
  Wikidata/Wikipedia fetch, curation, validation, contact sheets and release checks
content/
  Human-reviewed city/landmark metadata and model source records
public/cities/
  Generated static per-city bundles and previews
```

### Required runtime transitions

- Remove combat input, tank entities, projectiles, AI combat, health/armour, wrecks and destruction from the active application.
- Replace them with tour state and exploration controllers rather than layering quiz logic on top of `SoloGame`.
- After the new loop is stable, delete unused combat-only code and tests. Do not leave dead gameplay paths or hidden combat menus.
- Reuse terrain/building meshing, generic city fidelity, palette rendering, static models and camera math.
- Simplify destruction-only voxel/interior work where it no longer serves the product and materially costs memory.

### Camera and rendering requirements

- Preserve the current orthographic diorama renderer for MVP.
- Implement smooth validated orbit paths around each quiz landmark.
- Allow bounded user zoom/pan without losing the landmark completely.
- Disable automatic orbit for reduced-motion users.
- Ensure labels are hidden in quiz mode and available in Explorer.
- Keep explicit landmark meshes registered in the same depth/shadow pipeline as city geometry.
- Provide clear GPU disposal when changing cities.

### UI architecture

Screens/panels:

- Home: Continue Tour, New Grand Tour, City Explorer, Journal, Settings.
- Loading: city name only if the question rules allow it, progress, cancellation.
- Quiz: prompt, round count, choices, hint, camera help and score.
- Result: answer feedback and fact card.
- Explorer: city selector, labels, minimap and controls.
- Journal: postcards, review list and tour history.
- Settings: choice count, reduced motion, sound, text size and progress reset.

Accessibility requirements:

- Full keyboard operation and visible focus.
- Number keys 1–5 select choices.
- Screen-reader labels and polite live regions for answer feedback.
- No information conveyed by colour alone.
- Reduced-motion support.
- Touch targets of at least 44 CSS pixels.
- Responsive layout for itch embeds and mobile fullscreen.
- Descriptive alternative text for educational images.

---

## 8. Persistence, daily tours and privacy

Use versioned `localStorage` for the initial release. Include migrations and a safe reset when data is corrupt.

Persist only local game progress and preferences. Do not collect personal data or add analytics without a later explicit decision.

A daily tour seed is derived from the UTC date and a release content version. It is reproducible locally and needs no server. No global leaderboard is promised.

---

## 9. Testing and quality gates

Existing `pnpm verify:all`, Rust tests and WebGL browser tests remain the baseline. Extend them for the new product.

### Unit tests

- ATP1 header, section bounds, hash validation, malformed/overlapping sections.
- Content schema and licence validation.
- Seeded tour reproducibility and repeat avoidance.
- Distractor quality, choice ordering and alias ambiguity.
- Scoring, hints, retry/reveal behaviour and review queue.
- Persistence migrations and corrupt-data recovery.
- Cache eviction and cancellation helpers.

### Content integration tests

- Every quiz-ready landmark has a model, reviewed facts and valid cameras.
- Every city meets the release landmark-count threshold.
- All referenced assets exist and remain within budgets.
- No disabled/candidate landmark appears in a release question pool.
- Contact-sheet generation completes for all quiz cameras.

### Browser tests

- Complete a tour with correct, retry and revealed-answer paths.
- Use every hint type and both three/five-choice settings.
- Open a fact card, unlock a postcard and review a missed landmark.
- Explore a city, select labels and reopen a landmark from the journal.
- Switch cities repeatedly and check for WebGL errors/resource leaks.
- Run without external network access.
- Run from a nested relative base path, not only `/` on the dev server.
- Exercise keyboard, touch emulation and reduced-motion behaviour.

### Visual and performance tests

- Fixed screenshots for every quiz camera.
- No landmark is hidden by foreground geometry at its initial camera.
- Labels do not make Explorer unusable.
- Measure compressed first-question bytes, decode time and city-switch memory.
- Target smooth desktop rendering and a tested 30 FPS mobile baseline on supported hardware.

---

## 10. Itch.io release requirements

Itch's HTML5 documentation currently specifies:

- At most **1,000 extracted files**.
- At most **500 MB total extracted content**.
- At most **200 MB per extracted file**.
- Relative, case-sensitive asset paths.
- A ZIP containing `index.html` at its root.

Release engineering tasks:

1. Set Vite `base: './'` and make all map/content URLs relative.
2. Produce a release ZIP from the static build with no source/cache files.
3. Add a release script that checks file count, extracted size, largest file, path lengths and filename case collisions.
4. Test the exact ZIP under a nested local HTTP path before upload.
5. Upload to a private/draft itch project and test its actual iframe/CDN behaviour.
6. Verify compressed bundle response headers in itch preview.
7. Test fullscreen, resizing, click-to-play audio activation, touch mode and repeat visits.
8. Provide a downloadable build only as an optional fallback, not as a substitute for fixing the HTML5 package.

Do not require an external CDN or backend for the release.

---

## 11. Milestones and exit criteria

Work in order. Do not start mass landmark modelling before M3 proves the pipeline.

### M0 — Product handoff and repository alignment

**Deliverables**

- Replace combat-facing product text with Atlas Quest documentation.
- Inventory reusable renderer/map code and combat-only code.
- Record current asset sizes and baseline tests.
- Define the initial vertical-slice landmark list and sources.

**Exit gate**

- A worker can identify the new architecture and removal boundaries.
- Existing tests pass before new gameplay changes begin.

### M1 — Relative static build and city bundle foundation

**Deliverables**

- ATP1 writer/reader and per-city consolidated bundles.
- Relative URL handling and nested-path test server.
- Demand loading, progress, cancellation and city disposal.
- Release ZIP size/file-count validator.

**Exit gate**

- One existing city loads from one bundle under a nested relative path.
- No runtime external requests.
- Bundle corruption tests pass.
- Current map fidelity is unchanged.

### M2 — Landmark schema, curation and fact pipeline

**Deliverables**

- City/landmark schemas and root question index.
- Cached Wikidata/Wikipedia build-time fetch tools.
- Human-reviewed status workflow and attribution records.
- `content validate` and initial candidate lists.

**Exit gate**

- Valid/invalid fixture coverage is comprehensive.
- At least 12 vertical-slice landmarks have reviewed metadata and source records.
- Runtime requires no encyclopedia API.

### M3 — Explicit landmark model vertical slice

**Deliverables**

- GLB-to-LMR1 offline compiler and runtime renderer integration.
- Camera preset validation and contact-sheet generator.
- At least six explicitly modelled, quiz-ready landmarks across two cities.

**Exit gate**

- Every vertical-slice landmark is recognizable in a blind visual review.
- Models meet scale, budget and attribution requirements.
- Contact sheets show no obstructed initial views.

### M4 — Grand Tour playable loop

**Deliverables**

- Seeded tours, landmark/city questions, distractors and choices.
- Orbit/zoom/pan controls and hints.
- Correct/retry/reveal flow, scoring and result fact cards.
- Next-city preloading.

**Exit gate**

- A complete 10-round tour works end to end.
- Repeat avoidance and deterministic tests pass.
- No combat code is reachable from the application.

### M5 — City Explorer and landmark labels

**Deliverables**

- Arcade free-flight/orbit controls and touch support.
- Label projection, prioritization, overlap handling and picking.
- Explorer fact cards, minimap and reset-view controls.

**Exit gate**

- A player can find and open every enabled landmark in a city.
- Labels remain usable at all supported view sizes.
- City switching does not accumulate GPU resources.

### M6 — Journal, accessibility and product polish

**Deliverables**

- Versioned journal, postcards, review queue and tour summary.
- Settings, reduced motion, keyboard/screen-reader support and responsive UI.
- Optional local sound with mute and click-to-play compatibility.

**Exit gate**

- Progress survives reload and schema migration.
- All core actions are keyboard accessible.
- A missed landmark can be reviewed without starting a new tour.

### M7 — Initial release content production

**Deliverables**

- Eight cities with at least 48 reviewed quiz-ready landmarks in total.
- Explicit models, cameras, facts, choices and optional licensed photographs.
- Generic city visual review and content contact sheets.

**Exit gate**

- Release content validation passes with no placeholders.
- Every question has exactly one unambiguous answer.
- Asset and memory budgets are documented and exceptions approved.

### M8 — Itch.io release candidate

**Deliverables**

- Production ZIP, release checks and draft itch page.
- Browser compatibility and loading/memory report.
- Attribution/licence page and clear controls/help.

**Exit gate**

- The exact release ZIP works in itch's iframe.
- File-count and size limits pass.
- Full tours and Explorer work with no console/WebGL errors.
- A first-time player can understand and complete a round without external instructions.

### M9 — Post-release expansion

**Deliverables**

- Additional curated cities and landmarks.
- Landmark Hunt, country/category questions and guided tours.
- Optional helicopter presentation and localization.

**Exit gate**

- New content uses the same validation and budget gates.
- No expansion delays or destabilizes the initial release.

---

## 12. Worker execution rules

- Read `AGENTS.md`, this plan and relevant format/architecture docs before editing.
- Keep the custom renderer and static/offline architecture. Do not introduce a general engine or server.
- Implement milestones in order and keep changes scoped to their acceptance gates.
- Commit the plan and major milestone work separately with clear messages.
- Use English identifiers, comments, documentation and UI.
- Preserve seeded question behaviour and stable content IDs.
- Never replace curated landmark facts with unverified generated text.
- Never ship candidate-only landmarks as quiz questions.
- Do not add external runtime requests for maps, facts or images.
- Do not keep combat as a hidden mode or leave dead combat UI.
- Measure download and memory costs when adding asset types.
- Run all relevant tests after each milestone and document any remaining content or visual limitations.
- If a landmark cannot be made recognizable within budget, mark it `exploration-only` or `needs-model` rather than lowering question quality.

---

## 13. Initial release definition of done

The initial release is complete when:

- The game contains no combat or tank gameplay.
- Grand Tour and City Explorer are fully usable.
- At least eight cities and 48 explicitly reviewed quiz-ready landmarks ship.
- Every quiz landmark has explicit recognizable geometry and a validated camera.
- Facts and images have verified source/licence metadata.
- Progress, review and accessibility features work locally.
- All runtime assets are static and demand-loaded.
- The production ZIP meets itch's file/size/path limits and works in its iframe.
- Unit, content, browser, visual and release checks pass.
- The player can learn and review landmarks without needing an account, network API or external instructions.
