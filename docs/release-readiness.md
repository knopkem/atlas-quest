# Release readiness, budgets and verification report

Measured for the **Atlas Quest: Europe** build with **23 bundled city maps**, **100 explicit `quiz-ready` landmarks**, and **6 `exploration-only` metadata records** (106 landmark metadata records total).

Tour-pack scope:

- **Europe:** 94 quiz-ready landmarks across 22 city maps. Leipzig is excluded from Europe standard/daily tours but retained in City Explorer and review mode.
- **Germany:** 22 quiz-ready landmarks across ten German city maps (Berlin, Leipzig and eight satellite maps).

## itch.io HTML5 limits

| Limit                                                   |               itch requirement |                                              Atlas Quest measured | Status                    |
| ------------------------------------------------------- | -----------------------------: | ----------------------------------------------------------------: | ------------------------- |
| Extracted file count                                    |                       <= 1,000 |                                                      **51 files** | Pass                      |
| Total extracted size                                    | <= 500 MiB (524,288,000 bytes) | **511,188,342 bytes** (487.51 MiB as reported by release tooling) | Pass — ~12.7 MiB headroom |
| Largest single file                                     |                     <= 200 MiB |                                  **78,616,306 bytes** (74.97 MiB) | Pass                      |
| `index.html` at ZIP root                                |                       Required |                                  Present, built with `base: './'` | Pass                      |
| Safe case-sensitive relative paths / no case collisions |                       Required |                  Pass (release validator and Python `zipfile -t`) | Pass                      |
| Source maps / caches / fixtures in ZIP                  |                    Not shipped |                                     Only release production files | Pass                      |

`release/atlas-quest.zip` is **43.34 MB** compressed (`45,450,153` bytes). The release script validates the central directory, CRC-32, byte lengths, path hygiene and case collisions, and cross-checks with Python's `zipfile -t`. Production `.pack` files are uncompressed inside the ZIP so playback never depends on a host sending `Content-Encoding: gzip`.

**Headroom note:** the optional 450 MiB engineering headroom target is not met because the release now contains 23 maps (pack data alone is ~483.6 MiB), but the **hard 500 MiB itch limit passes with ~12.7 MiB headroom**. Future expansions should account for that limited headroom before adding maps.

## Asset budgets

| Category                        |                         Target / ceiling |                                                                                   Measured | Status            |
| ------------------------------- | ---------------------------------------: | -----------------------------------------------------------------------------------------: | ----------------- |
| Initial app shell + root index  |                        < 2 MB compressed |  JS ~65.2 kB gzip + CSS ~3.4 kB gzip + HTML ~4.6 kB gzip; root index small fraction of app | Pass              |
| Typical first-question download |                       < 15 MB compressed |                                   City bundles are **~0.18–4.35 MB gzip** depending on map | Pass              |
| Individual LMR1 model           | < 2 MiB uncompressed integration ceiling | Maximum **2,074,028 bytes** (< 2,097,152); all 100 models decode and match metadata bounds | Pass              |
| Fact-card photograph            |    < 400 KiB ceiling; ~100–300 KB target |                                    All 100 WebP images embedded; maximum **170,690 bytes** | Pass              |
| Model overlap                   |       No overlapping explicit footprints |                          **0 overlaps** across all models in every city (oriented-box SAT) | Pass              |
| Per-city resident memory        |      Review against 300 MB mobile target |                        Desktop browser tests pass; physical mobile memory not yet measured | Open device check |

Generic terrain sizing for several large new maps uses 2 m cells rather than 1 m to stay within the total release size ceiling. Building envelopes and explicit landmark geometry remain metre-accurate. Verified building land under Stockholm City Hall/Vasa Museum and Dresden Zwinger is protected by deterministic `landPatches` in `content/city-bake-sources.json` (and building footprints replace erroneous water ground in `mapforge`).

## Visual and camera verification

Command: `pnpm build && pnpm contact-sheets` (real WebGL2 in headless Chromium, production `dist/`, nested `/nested/atlas/` path).

- **100 / 100** quiz presets rendered (`gl.getError() === 0` for all).
- **100 / 100** had `unobstructedSampleFraction === 1` (sampled landmark vertices unobstructed).
- **0** browser console/page errors and **0** external network requests.
- All 23 city overview preview images were generated under `public/previews/` and verified by `tests/content-integration.test.ts`.
- Visual review iterated over contact sheets: replaced generic fallback silhouettes for Dresden Frauenkirche, Zwinger, Heidelberg, Sanssouci and Aachen; strengthened Neuschwanstein towers and crag; fixed Elbphilharmonie glass roof/end-cap appearance; removed ground-level gaps on the Spanish Steps; fixed camera choices for Cologne Cathedral, Athena Nike, Fisherman's Bastion, Discovery Monument, Munich Town Hall and Warsaw Royal Castle; and repaired erroneous water raster on verified building land.

## Automated verification

Run in the repository root:

- `pnpm content:validate` — passes release profile: **23 cities, 106 metadata records**, every city and country tour pack meeting its configured thresholds.
- `pnpm verify` — passes Prettier, ESLint, TypeScript, **110 Vitest tests** (including 100-model bundle integration and 100-landmark hint-leak checks), and production build.
- `cargo test --workspace`, `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings` — pass.
- `pnpm test:browser` / `pnpm verify:all` — **8 Playwright tests** against the extracted production ZIP under a deep nested path: offline/relative URLs, 10-round tour with hints/retry/reveal/review, photo blend, reduced motion and saved-tour resume, legacy journal migration, Explorer and GPU disposal, Europe/Germany pack pools and **all 14 new city bundles**, and responsive mobile touch layouts, orientation changes and touch-only quiz and Explorer paths.

## Attribution and runtime invariants

- Every fact card lists Wikipedia (exact revision), Wikidata and OSM sources with licence and access metadata.
- Commons reference photographs carry author, licence and source URL in `images-manifest.json` and inside each ATP1 bundle.
- Explicit model provenance is stored in `content/models/sources/` and authored GLBs in `content/models/src/`.
- Runtime performs **no** requests to Overpass, OSM APIs, Wikipedia, Wikidata or Wikimedia; all content is static and loaded from local relative URLs.

## Steps requiring a human itch.io account or physical devices

1. Upload `release/atlas-quest.zip` to a private/draft itch.io HTML5 project and test inside itch's actual iframe/CDN.
2. Verify production response headers on itch (and only then consider precompressed `.pack.gz` delivery).
3. Test fullscreen, touch controls and audio activation on physical desktop/mobile hardware, and measure mobile FPS and per-city resident memory on physical devices.
