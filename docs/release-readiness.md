# Release readiness, budgets and verification report

Measured for the Atlas Quest static build with 9 bundled cities (the 8 initial release cities from `PLAN.md` §3.2 plus Leipzig as a bonus high-fidelity city) and 54 explicit, reviewed `quiz-ready` landmarks (6 per city; 48 across the 8 target cities) plus 6 `exploration-only` metadata records.

## itch.io HTML5 limits

| Limit                                           | Itch requirement |                                                                 Atlas Quest measured | Status                                                                       |
| ----------------------------------------------- | ---------------: | -----------------------------------------------------------------------------------: | ---------------------------------------------------------------------------- |
| Extracted file count                            |         <= 1,000 |                                                                         **23 files** | Pass                                                                         |
| Total extracted size                            |        <= 500 MB |                                                                          **~199 MB** | Pass                                                                         |
| Largest single file                             |        <= 200 MB |                                                    **37.9 MB** (`berlin-mitte.pack`) | Pass                                                                         |
| `index.html` at ZIP root                        |         Required |                                                     Present, built with `base: './'` | Pass                                                                         |
| Case-sensitive relative paths / case collisions |         Required | All relative, unique lower/kebab paths, validator checks case-insensitive collisions | Pass                                                                         |
| Source maps / caches / fixtures in ZIP          |      Not shipped |                                                      Only `index.html`, `assets/*.js | css`, `cities/_.pack`, `content/_.json`, `previews/*.png`, `ATTRIBUTION.txt` | Pass |

`node tools/release.mjs` writes `release/atlas-quest.zip` (~12.5 MB compressed upload) and `release/release-report.json` (including whole-ZIP SHA-256 and per-file sizes). The release validator parses the ZIP central directory and local headers, inflates each entry, verifies CRC-32 and byte sizes, enforces limits and path hygiene, and cross-checks the archive with Python's stdlib `python3 -m zipfile -t`.

**Header-independent `.pack` files:** uncompressed `.pack` files are shipped inside the ZIP intentionally so the game never depends on a host serving `Content-Encoding: gzip` for custom `.pack.gz` extensions. Bundle gzip ratios are measured below (0.49–3.34 MB per city); precompressed `.pack.gz` delivery can be evaluated later if itch preview response headers are verified on a real itch account.

## Asset budgets (`PLAN.md` §6.4)

| Category                                             |                         Target |                                                                                                                                                      Measured | Status                                                                                         |
| ---------------------------------------------------- | -----------------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------: | ---------------------------------------------------------------------------------------------- |
| Initial app shell + root question index (compressed) |                         < 2 MB |                                                              JS ~56.9 kB gzip + CSS ~3.05 kB gzip + HTML ~4.33 kB gzip + index ~32.9 kB gzip ≈ **97 kB gzip** | Pass (~20× under budget)                                                                       |
| Typical first-question download (compressed)         |                        < 15 MB |                                                          Every city bundle is **0.49–3.34 MB gzip** (11.9–37.9 MB uncompressed on non-gzipped static servers) | Pass compressed; uncompressed Berlin is 37.9 MB                                                |
| Generic city map (compressed)                        |                       0.5–5 MB |                                                                                                       **0.49–3.34 MB gzip** including landmark models & facts | Pass                                                                                           |
| Landmark model + textures                            |                       0.5–2 MB |                             **24.5–336.7 KB uncompressed** per `LMR1` model (vertex-colour palette models need no texture atlases; total 54 models = 6.09 MB) | Pass (smaller than target band, by design)                                                     |
| Fact-card photograph                                 |            100–300 KB optional |                                                                No external photographs shipped in this release (`image` optional); facts & source links local | N/A (optional)                                                                                 |
| Total release upload                                 |          50–130 MB target band |                                                                                                                 **12.5 MB ZIP / 199 MB extracted** (9 cities) | Smaller upload; extracted well under 500 MB cap                                                |
| Per-city resident memory                             | Review vs 300 MB mobile target | Static `CityWorld` removed voxel interiors, scorch/original height copies (~24 MB/city saved) and A* nav grids; terrain arrays for ~2–4.4M cells + GPU meshes | Within target on desktop WebGL2; hardware mobile FPS still to be measured on a physical device |

## Camera validation and visual contact sheets

Commands (offline, production build, served under `/nested/atlas/`):

```bash
pnpm build
pnpm contact-sheets      # test-results/contact-sheets/*.png + report.json, public/previews/*.png
```

Measured across all 54 `quiz-ready` presets (`test-results/contact-sheets/report.json` from the last run):

- **54 / 54** initial quiz views render with `gl.getError() === 0`.
- **54 / 54** have unobstructed line-of-sight to sampled landmark silhouette/core points (`unobstructedSampleFraction = 1`).
- **0** browser console/page errors and **0** external network requests (non-local requests are routed to `internetdisconnected`).
- Camera yaw/zoom presets were chosen using `pnpm cameras:optimize`, which scores candidate yaws by projecting up to 350 sampled vertices per landmark model and ray-testing visibility against generic city geometry (`content/camera-presets.json` records chosen yaws and per-landmark in-frame/visible fractions).
- Visual review of generated contact sheets drove explicit fixes before release: removal of overlapping generic envelopes (15% clearance margin), correction of Notre-Dame nave orientation and Amsterdam Centraal tower-axis alignment, exposing Karlskirche Trajan columns and Conciergerie turrets, raising Hofburg/Museum domes above pitched roofs, and correcting Sainte-Chapelle lancet window placement. `Børsen` is explicitly modelled with its historic dragon-tail spire and its fact card explains the 2024 fire that toppled it.

To regenerate contact sheets after model changes, re-run `pnpm build && pnpm contact-sheets` (screenshots are written to git-ignored `test-results/`).

## Automated browser test coverage (against extracted production ZIP)

`pnpm test:browser` builds `release/atlas-quest.zip`, extracts it to `.cache/release-extracted`, serves it via `tools/static-server.mjs` under `/itch/deep/nested/` (non-`/` base path) and runs Chromium with real WebGL2 (SwiftShader):

1. Nested relative paths, relative asset URLs, no combat DOM or combat strings, no `packages/gameplay`, About panel keyboard open/Escape, fullscreen toggle graceful handling, zero external requests and zero console/page errors.
2. Complete 10-round tour mixing hints 1–3, assisted correct (60 pts + postcard badge), first-miss explanation + retry correct (40 pts), two misses -> reveal + review queue, Escape modal close without lock, number-key 1–5 selection and clean first attempts (+100), 800-point summary and 7/10 first-attempt summary, plus reviewing a missed landmark directly from Journal without a tour and reopening it in Explorer.
3. 3-choice setting, reduced-motion auto-orbit disabled vs normal auto-orbit active, reload persistence and exact Continue Tour resumption of round 2 and plan order, and reproducible Daily Tour seeds.
4. Corrupt `localStorage` JSON recovery and v1 -> v2 journal/settings migration.
5. Explorer labels, local-name toggle, minimap toggle, altitude buttons, landmark list fact cards, on-canvas label click picking, reset view, and six repeated city switches asserting bundle cache <=2, exact 6 registered landmark GPU meshes per city, bounded GPU mesh counts and `gl.getError() === 0`.
6. Touch/mobile emulation at 390×844 (`tap` controls, >=44 px touch targets, toggles, altitude) and viewport resize without errors.

Unit and content integration tests (93+ tests) cover ATP1 structure/overlap/trailing/hash errors, LMR1 bounds/index errors, schemas/licences/ambiguous aliases/release count thresholds, non-overlap of all 54 model footprints, bundle LRU eviction and abort cancellation, journal migrations and cache disposal, seeded tours/distractors/hints/scoring, label overlap reduction/picking and release ZIP validation.

## Attribution and help surfaces in the release

- **Home -> Data, licences & how to play** opens an in-game modal explaining round rules, controls, keyboard shortcuts and ODbL / GeoSN / CC BY-SA 4.0 / CC0 / MIT licences with external reference links (links are user-clicked only, never fetched).
- Every fact card lists per-source links, licences and exact Wikipedia revision IDs, and the local names, categories and sources.
- The ZIP root also contains `ATTRIBUTION.txt`, and `ATTRIBUTION` is embedded in each city bundle (`attribution.json`).

## Steps requiring a human itch.io account (not executable offline)

The following `PLAN.md` §10 items need credentials/project ownership on itch.io and physical devices:

1. Create a **private/draft** HTML5 project on itch.io and upload `release/atlas-quest.zip` (select "This file will be played in the browser").
2. Test the game inside **itch's actual iframe/CDN** (cross-origin isolation not required by this build; check iframe sizing and relative fetch behaviour).
3. Check actual response headers in itch preview if precompressed `.pack.gz` delivery is ever enabled (not needed by default uncompressed `.pack`).
4. Test native browser **fullscreen**, touch devices and audio activation on physical desktop/mobile hardware and measure real mobile frame rates.
