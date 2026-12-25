# Atlas Quest: Europe — expansion and production plan

**Document status:** authoritative execution plan for the next worker/agent.

**Supersedes:** the original Atlas Quest implementation plan. The original M0–M9 game build is already implemented; do not repeat it.

**Current product:** Atlas Quest, an offline-capable static HTML5 landmark quiz and city-exploration game.

**Current chapter:** **Atlas Quest: Europe**.

**Target release:** the existing itch.io HTML5 release, expanded from 9 to 23 fully playable European city maps, with a multi-city Germany tour pack and desktop, keyboard and touch support retained.

**Expansion status:** implemented in code and content production (Europe/Germany packs, 23 city maps, 100 quiz-ready landmarks). Final verification results are recorded in `docs/release-readiness.md`.

---

## 1. Worker quick start

1. Read `AGENTS.md`, this plan and `docs/architecture.md` before editing.
2. Run `git status --short` and inspect existing diffs. The working tree contained in-progress model/camera work when this plan was authored. Do not revert, overwrite or commit unrelated user work.
3. Establish the current baseline with focused tests, then `pnpm verify` if the baseline is expected to be stable. Record pre-existing failures rather than attributing them to this expansion.
4. Implement the milestones in section 12 in order. Do not begin with 46 unreviewed landmark JSON files or mass model generation.
5. Complete Rome, Lisbon and one compact German satellite-map feasibility pass before committing to the remaining mass-content work. These expose ancient-site modelling, geographically dispersed cities and small one/two-landmark bundle costs earliest.
6. Keep incomplete additions out of the quiz pool with `needs-model`. Only mark a landmark `quiz-ready` after its facts, model, photo, cameras and distractors pass review.
7. Run the quality gates relevant to every milestone. A final response must distinguish executed checks from checks not run.
8. Do not change the curated city or landmark list silently. If a listed landmark is blocked by licensing, geometry, map size or recognizability, document the blocker and request a scope decision.

Useful commands from the repository root:

```sh
pnpm dev
pnpm verify
pnpm verify:all
pnpm content:validate
pnpm bake:cities
pnpm models:build
pnpm models:preview -- --city <city-id>
pnpm images:fetch
pnpm cameras:optimize
pnpm build && pnpm contact-sheets
pnpm release:zip
```

Network access is permitted only in explicit build-time fetch tools. Validation, tests and gameplay must remain offline.

---

## 2. Existing baseline to preserve

The committed baseline described by `README.md` contains:

- 9 bundled cities: Berlin, Vienna, Paris, Amsterdam, Barcelona, Copenhagen, Prague, London and Leipzig.
- 54 reviewed `quiz-ready` landmarks, six per city.
- 6 additional `exploration-only` landmark records.
- 60 landmark metadata records in total.
- 8 represented country codes: DE, FR, AT, CZ, ES, GB, NL and DK.
- A 10-round seeded Grand Tour, landmark/city questions, five answer choices by default, three hint stages, retry/reveal flow and 100/60/40/0 scoring.
- Reference-photo blending, fact cards, postcards, review queue, daily tours, local journal persistence and settings.
- City Explorer with labels, picking, minimap navigation and free-flight/orbit controls.
- Explicit low-poly GLB models compiled to LMR1 and city content consolidated into ATP1 `.pack` bundles.
- Build-time-only OSM, Wikipedia, Wikidata and Wikimedia inputs.
- Relative static asset URLs, nested-path support and a two-city LRU bundle cache.
- Approximately 220.1 MiB of current city `.pack` files and approximately 222 MB extracted release content. Re-measure these figures during implementation; do not treat them as final.

### Existing behaviour must not regress

- Seeded tour order, choices and compiler output remain deterministic; never use `Math.random()` for quiz or tour outcomes.
- Existing city IDs, landmark IDs and `atlas-quest:journal` storage key remain stable.
- Existing postcards, review entries, settings and compatible saved rounds remain usable after the content-version update.
- Existing models, camera presets and map packs are not gratuitously regenerated or restyled.
- Existing Prague and Leipzig maps under `public/maps/` remain test fixtures; do not routine-rebake or hand-edit their chunks.
- Leipzig remains in the production Atlas Quest: Europe release and joins the Germany tour pack, but is excluded from the Europe standard/daily tour pool. Its six quiz-ready and two exploration-only records are retained without requiring new Leipzig modelling. Treat it as regional/higher-difficulty content, not as a reason to displace more internationally recognizable additions.
- The custom TypeScript/Vite/WebGL2 architecture remains. Do not introduce React, Three.js, a general game engine, ECS framework, backend or runtime encyclopedia/map APIs.
- Runtime coordinates remain x=east, z=south, y=up, in metres. Binary formats remain little-endian and versioned.
- Runtime URLs remain relative and work from nested paths inside itch's iframe.

### Working-tree safeguard

At planning time, uncommitted changes existed in:

- `content/camera-presets.json`
- `tools/generate-landmarks.mjs`
- `tools/model-lib.mjs`
- `tools/model-preview.mjs`
- `tools/models/{amsterdam,barcelona,berlin,copenhagen,leipzig,paris,prague,vienna}.mjs`

This list may be stale when the worker starts. Inspect the actual tree and adapt to the current APIs rather than applying the examples in this plan blindly. Preserve unrelated modifications.

---

## 3. Expansion objective and final content totals

Deliver a **fully playable content expansion**, not a metadata-only import.

Add the six originally planned standalone cities with exactly six new `quiz-ready` landmarks each:

- Rome
- Athens
- Lisbon
- Budapest
- Warsaw
- Stockholm

Also add a **Germany tour pack** containing Berlin and Leipzig's existing content plus ten new landmarks across eight additional German city maps:

- Munich
- Cologne
- Hamburg
- Schwangau
- Dresden
- Heidelberg
- Potsdam
- Aachen

The Germany pack is a logical national tour spanning separate city ATP1 bundles, not one giant German map. Other country packs can later reuse the same structure.

Final production totals:

| Metric | Current | Added | Required final |
| --- | ---: | ---: | ---: |
| Bundled city maps | 9 | 14 | **23** |
| Quiz-ready landmarks | 54 | 46 | **100** |
| Exploration-only records | 6 | 0 | **6** |
| Total landmark metadata records | 60 | 46 | **106** |
| Represented countries, including landmarks in enclaves | 8 | 7 | **15** |
| New licensed reference photographs | 0 | 46 | **46** |
| New explicit landmark models | 0 | 46 | **46** |
| Europe tour-pack quiz landmarks across 22 maps, excluding Leipzig | 48 | 46 | **94** |
| Germany tour-pack quiz landmarks, including Berlin and Leipzig | 12 | 10 | **22** |
| German city maps in the Germany tour pack | 2 | 8 | **10** |

The seven newly represented country codes are IT, GR, PT, HU, PL, SE and VA. Vatican City is represented by St. Peter's Basilica within the Rome city pack; Rome's primary city country remains IT.

Each of the six standalone expansion cities must have six `quiz-ready` landmarks. German satellite maps may intentionally contain only one or two; each must have at least one, and the Germany tour pack must contain exactly 22 quiz-ready landmarks across ten maps. No partial city or country pack may be presented as complete.

Leipzig remains in production because its content is already implemented and reviewed, but it is **Germany-only quiz content**. Exclude its six quiz-ready landmarks from the Europe tour/daily pool through an explicit Europe-pack exclusion, include them in Germany, and retain Leipzig in Explorer and review mode. Do not spend this milestone rebuilding Leipzig unless an existing quality gate fails.

### Importance policy

The purpose of this expansion is to add Europe's most important and recognizable monuments, not to maximize record count.

Select content using:

1. Cultural and historical significance, including UNESCO and national heritage recognition.
2. International recognizability and educational value.
3. A distinctive exterior silhouette at normal quiz zoom.
4. Geographic relevance to the selected city.
5. Lawful source, model-reference and photograph availability.

OSM tags and visitor popularity alone do not establish importance. New landmark importance ratings should normally be **85–100**, with global icons at or near 100. Difficulty must reflect visual recognizability, not prestige.

Do not add restaurants, minor attractions, generic museums, additional exploration-only filler, alternate landmarks or mass OSM candidate dumps to reach a target.

---

## 4. Product naming and future-world structure

### 4.1 Naming decision

Keep **Atlas Quest** as the permanent global brand. Use **Atlas Quest: Europe** as the visible name of this chapter/release.

Future chapters can use:

- Atlas Quest: Asia
- Atlas Quest: Africa
- Atlas Quest: North America
- Atlas Quest: South America
- Atlas Quest: Oceania

A later combined mode may be called **World Tour**. Those chapters and the combined mode are not part of this implementation.

Do not rename:

- the repository or package identifiers;
- `AtlasQuestApp` and other internal symbols;
- the journal storage key;
- existing content IDs or asset paths.

Required visible-text updates include:

- Home/chapter presentation in `apps/game/index.html`.
- Home document title in `apps/game/src/main.ts`.
- HTML metadata and current-release copy.
- `README.md` product description.
- Release attribution in `tools/release-lib.mjs` so it does not permanently describe the whole product as Europe-only.
- Relevant architecture/release documentation.

The base game title may remain `Atlas Quest` in shared gameplay screens; the home and release identity must clearly show the Europe chapter.

### 4.2 Continent-aware city schema

Add a required city field:

```json
{
  "continentId": "europe"
}
```

Use lowercase kebab-case continent IDs. Define a shared TypeScript union that can accommodate:

- `europe`
- `asia`
- `africa`
- `north-america`
- `south-america`
- `oceania`
- `antarctica`

All 23 city maps in this release use `europe`.

Update:

- `CityContent` and `parseCityContent` in `packages/map-format/src/content.ts`;
- city validation and fixtures in `packages/map-format/src/content.test.ts`;
- `hydrateCities` in `tools/content-lib.mjs`;
- every entry in `content/cities.source.json`;
- the generated `public/content/index.json`;
- quiz conversion/types where needed to keep tour and distractor pools continent-scoped.

This is additive content metadata. Do not change ATP1, LMR1 or the root content `formatVersion`; regenerate all maintained source and index records together.

### 4.3 Explicit additional-country support

A city pack is geographic and can cross a national boundary or contain an enclave. Add an optional city field:

```json
{
  "countryCode": "IT",
  "additionalCountryCodes": ["VA"]
}
```

Rules:

- `countryCode` remains the city's primary country.
- `additionalCountryCodes` defaults to an empty list and contains unique uppercase two-letter codes.
- It must not repeat the primary country code.
- A landmark's `countryCode` must match either the primary code or an explicitly declared additional code.
- Existing cities need no additional code and retain their current validation behaviour.
- Rome declares VA solely so St. Peter's Basilica remains correctly attributed to Vatican City.
- Do not globally disable the city/landmark country-consistency check.

Propagate this field through source hydration, parsing and validation. Add positive and negative tests.

### 4.4 Continent and tour/distractor scoping

Introduce one explicit active-chapter value, initially `europe`, in the application layer.

- Standard and daily tours select only quiz-ready landmarks allowed by the selected tour pack within the active continent.
- Landmark and city distractors come from the same scoped pack pool.
- The current Explorer contains only European cities; do not build a disabled or speculative multi-continent selector.
- Isolate the scope lookup/filter so a later chapter selector does not require rewriting tour generation.
- Keep deterministic behaviour for a fixed content version, continent, tour pack, seed and settings.
- The content-version bump may change tour ordering because the pool expanded; identical inputs after the bump must remain reproducible.
- Review/journal records retain their landmark IDs. Do not delete progress because a new continent field was introduced.
- Contact-sheet and content-validation tooling must be able to audit all shipped content, not accidentally hide a future inactive chapter or country pack.

`packages/quiz/src/choices.ts` currently has European fallback city labels. Scope those labels to the Europe chapter or place them behind a continent-specific fallback registry. Never use European fallback answers for a future non-European target. With 23 playable city maps, normal Europe city questions should not need fallback labels.

### 4.5 Logical tour packs are not ATP1 city bundles

Use two distinct terms and data structures:

- A **tour pack** is a curated logical collection used to scope Grand Tour questions.
- A **city bundle** is the existing binary ATP1 `.pack` containing one map and its assets.

The Germany tour pack must span multiple existing city bundles. Do not create a monolithic `germany.pack`, duplicate German models into another binary bundle or force every German city onto one map.

Add a root/source `tourPacks` collection with an explicit Europe pack and a Germany pack. Recommended shape:

```json
{
  "id": "germany",
  "name": "Germany",
  "kind": "country",
  "continentId": "europe",
  "countryCode": "DE",
  "cityIds": [
    "berlin-mitte",
    "leipzig-center",
    "munich-centre",
    "cologne-centre",
    "hamburg-hafencity",
    "schwangau-castles",
    "dresden-altstadt",
    "heidelberg-old-town",
    "potsdam-sanssouci",
    "aachen-centre"
  ]
}
```

The Europe pack has `kind: "continent"`, `id: "europe"`, `continentId: "europe"` and `excludedCityIds: ["leipzig-center"]`. A continent pack otherwise includes all quiz-ready landmarks in that continent. An optional `excludedCityIds` list supports country-only content without pretending that the city is on another continent. A country pack includes only quiz-ready landmarks with its declared `countryCode` in its explicitly listed city maps. This prevents a future multi-country city from leaking the wrong nationality into a country tour.

Validation must enforce:

- Unique tour-pack IDs and valid continent/country/city references.
- No unknown or duplicate city IDs in a pack's inclusion/exclusion lists, and no city simultaneously included and excluded by the same pack.
- No empty enabled pack; a country pack needs at least six quiz-ready landmarks before appearing in the UI.
- Leipzig present in Germany and absent from Europe standard/daily tours despite remaining `continentId: "europe"` in the geographic city schema.
- At least one quiz-ready landmark per German satellite map.
- The existing six-per-city release rule for standalone cities that are not delegated to a multi-city **country** pack.
- For maps belonging to a multi-city country pack, validation at that country-pack level rather than requiring six models in every map. The Europe continent pack must never waive standalone-city requirements.
- Exactly 22 Germany-pack landmarks, 94 Europe-pack landmarks and 100 production quiz-ready landmarks in integration tests.

Future country packs reuse this metadata only after they have enough curated playable content. Do not add empty buttons for them now.

### 4.6 Tour-pack UI, persistence and review behaviour

- Add a home tour-pack selector with **Europe** as default and **Germany** as the first country pack.
- Standard and custom-seed Grand Tours use the selected pack. A ten-round Germany tour samples its 22 landmarks using the existing seeded no-repeat rules.
- Daily Tour remains Europe-wide in this milestone and is labelled accordingly; do not add separate country dailies yet.
- Use the selected pack for both questions and distractors. The same numeric seed in different packs is allowed to produce different routes.
- Store `packId` in active tours, saved sessions and tour-history entries. Missing values normally migrate to `europe` without deleting existing progress. For a legacy standard saved route containing Leipzig, assign `germany` so the exact route remains valid. If an incompatible legacy daily route contains Leipzig, discard only that saved session with a clear explanation while preserving postcards, review entries and history; never crash or silently run a Leipzig round in a new Europe tour.
- Home postcard totals show 94 for Europe and 22 for Germany when the corresponding pack is selected.
- City Explorer continues to list all 23 production city maps, including Germany-only Leipzig, regardless of the selected tour pack.
- Review mode uses explicit missed landmark IDs from all 100 production quiz landmarks, so missed Leipzig questions remain reviewable after a Germany tour and selecting Germany does not hide other European misses. Keep a separate all-production review pool scoped by continent rather than accidentally filtering review targets out of the controller's distractor pool.
- Contact sheets and automated content audits always cover all 100 production quiz landmarks, not only the selected pack.

---

## 5. Locked landmark shortlist and stable IDs

Use the following IDs and English/local names as the authoring baseline. Verify local names, aliases, QIDs and coordinates against Wikidata/Wikipedia and official sources before marking records reviewed. Minor spelling corrections are allowed; changing the selected monument is a scope decision.

Selection references include UNESCO's Historic Centre of Rome (list 91), Acropolis (404), Monastery of the Hieronymites and Tower of Belém (263), Budapest Danube/Castle Quarter (400), Historic Centre of Warsaw (30), and official Stockholm/Warsaw tourism sources. These sources support selection and corroboration; do not copy their text unless its licence permits it.

### 5.1 Rome — `rome-historic-centre`

Primary country: **IT**. Additional country: **VA**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `colosseum` | Colosseum | Colosseo | Global icon; complete elliptical exterior, not a generic round arena. |
| `roman-forum` | Roman Forum | Foro Romano | Model a documented representative archaeological core; do not overlap the Colosseum model. |
| `pantheon-rome` | Pantheon | Pantheon | Portico, rotunda, dome and oculus-related roof silhouette. |
| `trevi-fountain` | Trevi Fountain | Fontana di Trevi | Include the architectural facade and sculptural fountain composition. |
| `spanish-steps` | Spanish Steps | Scalinata di Trinità dei Monti | Recognizable stair fan and Trinità dei Monti skyline. |
| `st-peters-basilica` | St. Peter's Basilica | Basilica di San Pietro in Vaticano | Landmark country **VA**; facade, dome and square context without mislabelling it Italian. |

Selection source: <https://whc.unesco.org/en/list/91/>.

Do not add Castel Sant'Angelo, Piazza Navona, the Altar of the Fatherland or other Roman alternates in this milestone.

### 5.2 Athens — `athens-historic-centre`

Country: **GR**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `parthenon` | Parthenon | Παρθενώνας | Do not also add a parent Acropolis quiz landmark; that would duplicate/overlap the site. |
| `erechtheion` | Erechtheion | Ερέχθειο | Caryatid porch must be recognizable. |
| `propylaea-athens` | Propylaea | Προπύλαια | Monumental entrance complex. |
| `temple-of-athena-nike` | Temple of Athena Nike | Ναός Αθηνάς Νίκης | Small but significant; use a camera that preserves detail and avoids Propylaea overlap. |
| `temple-of-olympian-zeus` | Temple of Olympian Zeus | Ναός του Ολυμπίου Διός | Surviving Corinthian columns and archaeological setting. |
| `panathenaic-stadium` | Panathenaic Stadium | Παναθηναϊκό Στάδιο | Horseshoe marble seating and track silhouette. |

Selection source: <https://whc.unesco.org/en/list/404/>.

The four Acropolis structures must have separate, non-overlapping explicit footprints and unambiguous cameras. Do not replace them with one generic Acropolis mesh and six labels.

### 5.3 Lisbon — `lisbon-tagus-centre`

Country: **PT**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `belem-tower` | Belém Tower | Torre de Belém | UNESCO landmark; river setting and defensive silhouette are essential. |
| `jeronimos-monastery` | Jerónimos Monastery | Mosteiro dos Jerónimos | UNESCO landmark; long Manueline church/cloister composition. |
| `monument-to-the-discoveries` | Monument to the Discoveries | Padrão dos Descobrimentos | Distinctive prow-like profile and figure staircase. |
| `sao-jorge-castle` | São Jorge Castle | Castelo de São Jorge | Hilltop fortified walls/towers, not one generic castle block. |
| `lisbon-cathedral` | Lisbon Cathedral | Sé de Lisboa | Fortress-like Romanesque facade and twin towers. |
| `praca-do-comercio` | Praça do Comércio | Praça do Comércio | One ensemble record including arcaded square, equestrian statue and Rua Augusta Arch; do not create a separate arch record. |

Selection source: <https://whc.unesco.org/en/list/263/>.

The pack must include both Belém and the old centre. Do not silently drop the two UNESCO landmarks to make a smaller map.

### 5.4 Budapest — `budapest-danube-centre`

Country: **HU**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `hungarian-parliament` | Hungarian Parliament Building | Országház | Neo-Gothic river facade, dome and spires. |
| `buda-castle` | Buda Castle | Budavári Palota | Palace complex on Castle Hill. |
| `fishermans-bastion` | Fisherman's Bastion | Halászbástya | Towers, terraces and arcades. |
| `matthias-church-budapest` | Matthias Church | Mátyás-templom | Patterned roof and distinctive tower. |
| `szechenyi-chain-bridge` | Széchenyi Chain Bridge | Széchenyi lánchíd | Full suspension span and stone towers; validate the large oriented footprint. |
| `st-stephens-basilica-budapest` | St. Stephen's Basilica | Szent István-bazilika | Dome and twin bell towers; avoid name/alias collisions with Vienna records. |

Selection source: <https://whc.unesco.org/en/list/400/>.

### 5.5 Warsaw — `warsaw-old-town`

Country: **PL**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `royal-castle-warsaw` | Royal Castle | Zamek Królewski w Warszawie | Castle Square facade and clock tower. |
| `old-town-market-place-warsaw` | Old Town Market Place | Rynek Starego Miasta w Warszawie | Model the perimeter facade ensemble and Mermaid setting, not a single generic townhouse. |
| `warsaw-barbican` | Warsaw Barbican | Barbakan Warszawski | Fortified gate and adjoining wall silhouette. |
| `st-johns-archcathedral-warsaw` | St. John's Archcathedral | Archikatedra św. Jana w Warszawie | Gothic brick facade and roofline. |
| `sigismunds-column` | Sigismund's Column | Kolumna Zygmunta III Wazy | Column and statue at Castle Square; avoid overlap with the Royal Castle. |
| `palace-of-culture-and-science` | Palace of Culture and Science | Pałac Kultury i Nauki | Complete stepped socialist-realist tower, approximately 237 m including spire. |

Selection source: <https://whc.unesco.org/en/list/30/> and official Warsaw tourism guidance.

### 5.6 Stockholm — `stockholm-gamla-stan`

Country: **SE**.

| ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- |
| `royal-palace-stockholm` | Royal Palace | Stockholms slott | Large palace massing and waterfront/courtyard facades. |
| `stockholm-cathedral` | Stockholm Cathedral | Storkyrkan | Brick church and tower in Gamla stan. |
| `stockholm-city-hall` | Stockholm City Hall | Stockholms stadshus | Waterfront facade and Three Crowns tower. |
| `swedish-parliament-house` | Swedish Parliament House | Riksdagshuset | Parliament complex on Helgeandsholmen. |
| `vasa-museum` | Vasa Museum | Vasamuseet | Model the museum exterior, not an exposed standalone ship; facts explain the vessel inside. |
| `riddarholmen-church` | Riddarholmen Church | Riddarholmskyrkan | Cast-iron openwork spire and historic church body. |

Selection source: official Visit Stockholm/Visit Sweden guidance, including <https://www.visitstockholm.com/see-do/attractions/stockholm-highlights/>.

Drottningholm Palace, Skansen and other important but out-of-scope attractions are not additions in this milestone.

### 5.7 Germany tour pack — `germany`

Country: **DE**. The pack contains 22 quiz-ready landmarks across ten city maps. Its two exploration-only records in Berlin and two in Leipzig remain available in Explorer but never enter the quiz pool.

Retain the existing Berlin quiz set without renaming IDs:

- `brandenburg-gate`
- `reichstag-berlin`
- `berlin-cathedral`
- `st-hedwig-cathedral-berlin`
- `konzerthaus-berlin`
- `french-cathedral-berlin`

Retain the existing Leipzig quiz set without renaming IDs or requiring new models:

- `st-thomas-church-leipzig`
- `city-hochhaus-leipzig`
- `old-town-hall-leipzig`
- `paulinum-leipzig`
- `krochhochhaus-leipzig`
- `st-nicholas-church-leipzig`

Add exactly these ten German landmarks:

| City map | ID | English name | Local-name baseline | Notes |
| --- | --- | --- | --- | --- |
| `munich-centre` | `frauenkirche-munich` | Frauenkirche, Munich | Dom zu Unserer Lieben Frau | Twin onion-domed towers and long brick nave. |
| `munich-centre` | `new-town-hall-munich` | New Town Hall, Munich | Neues Rathaus | Marienplatz facade, tower and Glockenspiel context. |
| `cologne-centre` | `cologne-cathedral` | Cologne Cathedral | Kölner Dom | UNESCO landmark; twin Gothic spires must dominate the silhouette. |
| `hamburg-hafencity` | `elbe-philharmonie` | Elbphilharmonie | Elbphilharmonie | Brick warehouse base and wave-like glass roof in HafenCity. |
| `schwangau-castles` | `neuschwanstein-castle` | Neuschwanstein Castle | Schloss Neuschwanstein | Internationally recognizable castle, alpine setting and towers. |
| `dresden-altstadt` | `frauenkirche-dresden` | Frauenkirche, Dresden | Frauenkirche Dresden | Stone dome, bell-shaped dome silhouette and Neumarkt context. |
| `dresden-altstadt` | `zwinger-dresden` | Zwinger | Dresdner Zwinger | Baroque courtyard ensemble and pavilions; document the represented boundary. |
| `heidelberg-old-town` | `heidelberg-castle` | Heidelberg Castle | Heidelberger Schloss | Hillside red-sandstone ruin/palace silhouette above the old town. |
| `potsdam-sanssouci` | `sanssouci-palace` | Sanssouci Palace | Schloss Sanssouci | UNESCO Potsdam palace ensemble, Rococo facade and terraced vineyard context. |
| `aachen-centre` | `aachen-cathedral` | Aachen Cathedral | Aachener Dom | UNESCO landmark; Palatine Chapel/octagon and later choir form a distinctive ensemble. |

Selection corroboration includes UNESCO Cologne Cathedral (list 292), Aachen Cathedral (list 3), Palaces and Parks of Potsdam and Berlin (list 416), and official city/heritage sources for the other sites.

The German satellite maps intentionally contain one or two new landmarks each. They are compact national-tour stops, not incomplete six-landmark city releases. Keep their map bounds and generic geometry as small as educational context permits.

Do not add Hohenzollern Bridge, Nymphenburg Palace, Nuremberg, Würzburg, Rothenburg ob der Tauber or further German attractions in this milestone. They may be considered in a later Germany-pack expansion after this 22-landmark set is complete and measured.

---

## 6. Curated metadata and source pipeline

### 6.1 Dedicated expansion query files

Create:

- `content/wiki-queries-europe-expansion.json` with exactly 36 records for Rome, Athens, Lisbon, Budapest, Warsaw and Stockholm;
- `content/wiki-queries-germany-expansion.json` with exactly ten records for the new Germany-pack landmarks.

Do not duplicate the existing Berlin or Leipzig records in either query file. The two files contain 46 new IDs in total.

Each query should contain, where applicable:

- `id`, `name`, `localName`, `enTitle`, `localTitle` and `localLang`;
- Wikidata `qid`;
- `category`, `difficulty` and `importance`;
- a documented selection note or source reference if useful to reviewers.

Use local-language codes including `it`, `el`, `pt`, `hu`, `pl`, `sv` and `de`. St. Peter's may use Italian for its local name while retaining country VA.

`tools/content.mjs` currently requests Wikidata labels only in `en|cs|de`. Change this to derive the language set from `en` plus all query `localLang` values, with stable deduplication. Preserve explicit query overrides and cached build-time behaviour.

Use per-ID review cache records so fetching this expansion cannot overwrite another query group's review summary. Do not delete or rewrite existing query files or cached content for unrelated groups.

### 6.2 No mass candidate import

Do not run `content candidates` for the 14 new city maps and do not add 14 large `content/candidates/*.json` dumps.

The existing nine candidate files, including Leipzig's, are legacy review fixtures and remain untouched. Tests must not assume that every future city needs a candidate dump or that candidate-file count equals production-city count.

### 6.3 Reviewed landmark generator

Follow the existing deterministic M7 pattern with dedicated expansion generators, recommended as:

- `tools/generate-europe-expansion-landmarks.mjs` for the 36 standalone-city records;
- `tools/generate-germany-expansion-landmarks.mjs` for the ten new German records.

They should read only:

- their respective expansion queries;
- fetched/review cache records;
- the relevant compiled model manifest entries;
- map manifests/terrain for ground height and local coordinates;
- reviewed camera overrides;
- the image-attribution manifest;
- explicitly reviewed summary/fact/local-name/alias text.

Together they must write only the 46 corresponding new `content/landmarks/<id>.json` records. Register them in `tools/build-bundles.mjs` without changing the output of the existing generators or regenerating Berlin/Leipzig records with different IDs.

Requirements for each final record:

- Stable schema-v1 ID and city reference.
- Correct landmark country code, including VA for St. Peter's.
- 40–90-word original reviewed English summary.
- One concise verified memorable fact, normally at least 20 characters and substantively useful.
- Verified local name and non-ambiguous aliases.
- Wikidata P625 coordinates reconciled with measured OSM placement.
- Wikipedia URL, title, language, exact revision, access date and licence.
- Wikidata and OSM source/licence records.
- `reviewedBy` and actual `reviewedAt` date.
- Correct ground-relative position, label anchor, footprint radius and model bounds.
- Validated quiz and explorer cameras.
- A locally bundled, attributed reference image.

Do not paste an unreviewed Wikipedia extract into `summary` and call it reviewed. Do not invent dates, architects, dimensions or historical claims that are absent from the cited sources. Official heritage/tourism pages may corroborate selection and facts, but their copyrighted text is not automatically reusable.

### 6.4 Photographs

For each of the 46 new landmarks, obtain a legally reusable exterior photograph at build time and store:

- `content/images/<id>.webp`;
- complete `content/images-manifest.json` attribution;
- the image reference in the landmark record;
- the embedded image section in the city ATP1 pack.

Photo selection rules:

- Show the landmark's current, recognizable exterior from a useful quiz-comparison angle.
- Avoid maps, diagrams, logos, flags, interiors, nighttime silhouettes, event photos and distant cityscapes.
- Vasa Museum must show the museum exterior, not merely the ship inside.
- Composite sites should show the same part/ensemble represented by the model.
- Preserve author, source URL, licence and alternative text. No hotlinking at runtime.
- Keep images below the existing 400 KiB integration ceiling, targeting roughly 100–300 KiB where quality permits.

Add a targeted image-fetch mode such as `--only <id,id,...>` for safe iteration. It may explicitly include reviewed `needs-model` records so photos can be prepared before final promotion. Targeted runs must merge with, not erase, existing manifest entries. Default full-run behaviour must continue to cover every quiz-ready landmark.

---

## 7. Map acquisition, coordinates and packaging

### 7.1 City source entries

Add all 14 new city IDs from section 5 to `content/cities.source.json` and `content/city-bake-sources.json`: six standalone expansion maps plus eight German satellite maps. Add the root/source `tourPacks` definitions for Europe and Germany, including Europe's Leipzig exclusion.

For each new map:

- `mapDir`: `.cache/maps/<city-id>`;
- `bundlePath`: `cities/<city-id>.pack`;
- `previewPath`: `previews/<city-id>.png`;
- `continentId`: `europe`;
- primary/additional country codes as specified;
- deterministic seed and fixed `generatedAt` value;
- a bounding box derived from the selected landmarks and their required surrounding context.

Do not put these production maps under `public/maps/`; keep them reproducible in `.cache/maps/` like the other non-fixture release cities.

Bounding boxes must include:

- every complete landmark footprint, not just its centre;
- quiz/explorer camera targets and allowed pan context;
- enough streets, water and skyline to make the city recognizable;
- the Danube/bridge context in Budapest;
- the Tagus/Belém and old-city context in Lisbon;
- Stockholm's waterfront/Gamla stan/City Hall/Vasa context;
- St. Peter's and the other five Roman landmarks in the Rome pack;
- Marienplatz context for Munich's two landmarks;
- cathedral/old-town context in Cologne, Dresden and Aachen;
- HafenCity/waterfront context in Hamburg;
- the castle and necessary old-town/terrain context in Schwangau and Heidelberg;
- Sanssouci's palace and terrace context in Potsdam.

Use resolution 1.0 as the normal starting point. Lisbon may require coarser generic terrain, such as 2.0 metres, because of its east–west span; full landmark geometry must remain metre-accurate. Any resolution change requires visual and memory comparison and a documented result.

Only `mapforge fetch` may contact Overpass. Cache OSM under `.cache/osm/`, retain rate limits/timeouts and never call it from tests or gameplay. If Lisbon needs a larger extract limit, make it an explicit per-bake setting with a safe default rather than removing the limit.

### 7.2 Targeted generation safety

Add or preserve city/ID filters in generation tools so expansion work does not rewrite the whole corpus unnecessarily.

Recommended interfaces:

```sh
pnpm bake:cities -- --city rome-historic-centre,lisbon-tagus-centre
node tools/author-europe-expansion-models.mjs
node tools/build-bundles.mjs --city rome-historic-centre --skip-landmarks
pnpm cameras:optimize -- --city rome-historic-centre
pnpm contact-sheets -- --city rome-historic-centre
pnpm images:fetch -- --only colosseum,pantheon-rome
```

Exact CLI spelling may follow existing conventions, but the safety properties are mandatory:

- Targeted bakes do not touch other map outputs.
- Targeted model authoring cleans only the new cities' temporary LMR directories.
- Shared compiled-model and image manifests merge entries deterministically.
- Targeted camera optimisation merges existing `content/camera-presets.json` entries rather than replacing the file with only the target subset.
- Targeted bundle builds update selected city bundles and then write a complete root index containing all 23 city maps and both tour packs.
- Filtered contact-sheet runs do not delete existing reports/previews.
- A final unfiltered release build/validation remains reproducible and complete.

This is especially important because model and camera files already have unrelated in-progress edits.

### 7.3 Bundle and memory budgets

Measure every new city after baking and again after adding models/photos.

| Budget | Requirement |
| --- | --- |
| Initial app shell + root index | Remain below 2 MB compressed. |
| Typical first-question city download | Target below 15 MB compressed; document exceptions. |
| Generic city map | Normally 0.5–5 MB compressed; large-city exceptions require measurements. |
| Landmark model | Preserve the existing `<2 MiB` uncompressed integration ceiling per LMR1 and the 0.5–2 MB compressed target where applicable. |
| Reference photograph | `<400 KiB` hard integration ceiling; approximately 100–300 KiB target. |
| Individual city bundle | Keep below the existing 100 MiB integration-test ceiling where practical; never approach itch's 200 MiB per-file limit without an explicit reviewed exception. |
| German one/two-landmark satellite bundle | Target **12 MiB or less uncompressed** and **5 MiB or less compressed** where educational context and visual quality permit. Measure before producing all eight. |
| Total extracted release | **500 MiB hard maximum**; engineering target **450 MiB or less** to preserve headroom. |
| Per-city resident memory | Review against the existing 300 MB mobile target; report estimates separately from physical-device results. |
| Extracted file count / largest file | At most 1,000 files / 200 MB each, enforced by release tooling. |

Do not reduce educational or visual quality merely to claim a budget pass. The 14 additional city maps make aggregate size a first-class risk: measure the whole release after each milestone rather than assessing packs only in isolation. If the hard release ceiling cannot be met, stop before final packaging and request a packaging/scope decision. Do not silently replace the selected monuments with cheaper, less important ones or remove Leipzig to solve a packaging failure.

---

## 8. Explicit models, placement and cameras

### 8.1 Model specifications and authoring registry

Add one spec module per new city under `tools/models/`:

- `tools/models/rome.mjs`
- `tools/models/athens.mjs`
- `tools/models/lisbon.mjs`
- `tools/models/budapest.mjs`
- `tools/models/warsaw.mjs`
- `tools/models/stockholm.mjs`
- `tools/models/munich.mjs`
- `tools/models/cologne.mjs`
- `tools/models/hamburg.mjs`
- `tools/models/schwangau.mjs`
- `tools/models/dresden.mjs`
- `tools/models/heidelberg.mjs`
- `tools/models/potsdam.mjs`
- `tools/models/aachen.mjs`

Add dedicated non-legacy authoring entry points, recommended as:

- `tools/author-europe-expansion-models.mjs` with spec version `atlas-europe-expansion-v1.0.0`;
- `tools/author-germany-expansion-models.mjs` with spec version `atlas-germany-expansion-v1.0.0`.

Do not reauthor Berlin or Leipzig merely to put them in the Germany tour pack; logical pack membership requires no geometry duplication.

Register the new modules/spec version in:

- `package.json`'s full `models:build` pipeline;
- `tools/model-preview.mjs` or its current replacement/registry;
- shared model tooling as required;
- bundle generation.

Adapt to in-progress `model-lib.mjs` and `model-preview.mjs` changes rather than reverting them to the interfaces shown in older code.

### 8.2 Geometry requirements

Each model must:

- Be authored from scratch with the existing primitives/helpers and visual language.
- Use metre units, Y-up and a documented ground-level footprint-centre origin.
- Use real proportions and documented architectural references.
- Preserve silhouette, roofline, towers, facade rhythm and distinctive structural details at quiz scale.
- Use compact palette geometry/materials; no raw scans or redistributed third-party meshes.
- Include `content/models/src/<id>.glb` and `content/models/sources/<id>.json` with provenance, scale note, triangle count, references and rights note.
- Compile through `mapforge landmark` to LMR1 and pass finite-vertex, bounds, material and index checks.
- Stay within the authoring extent limit. Large ensembles such as the Chain Bridge or Roman Forum must be scoped/documented accurately; do not shrink them to false proportions just to pass a compiler limit.
- Avoid every other explicit landmark footprint under the existing oriented-box overlap test.

Ancient sites require reusable, careful treatment of columns, entablatures, broken walls, archaeological ground and stepped ruins. They must not look like intact generic Greek temples unless the surviving structure actually has that form.

Composite squares/archaeological ensembles require a documented model boundary. Do not suppress a huge generic-city area merely to make a simple model visible.

### 8.3 OSM alignment and terrain

- Reconcile Wikidata coordinates with the actual OSM footprint centre and relevant building parts.
- Convert WGS84 through the city manifest projection; never hand-guess local x/z.
- Sample terrain for ground y. Do not assume y=0 in Athens, Rome, Lisbon, Budapest or other elevated sites.
- Measure yaw against OSM and reference imagery.
- Suppress only generic envelopes overlapping the oriented explicit footprint plus the existing clearance rule.
- Check nearby props/roads/water for obvious intersections.
- Never change an existing spec's position/yaw without re-checking OSM alignment and camera presets.

### 8.4 Cameras and visual review

For each new landmark:

1. Generate authored front/quiz and explorer presets from measured bounds.
2. Use isolated front/back and city-context previews during modelling.
3. Optimize yaw against real generic-city occlusion.
4. Verify initial framing, zoom limits and orbit path.
5. Set a sensible elevated label anchor and exploration camera.
6. Render quiz and explorer contact sheets in real WebGL2.
7. Compare model, city context and licensed photograph.

Final acceptance:

- All 100 production quiz-ready presets render with `gl.getError() === 0`.
- No new landmark is materially hidden by generic foreground geometry at its initial view.
- The landmark is recognizable without its label or photo giving away the answer.
- The entire required silhouette is in frame or any crop is an intentional documented exception.
- Contact sheets report zero browser errors and zero external requests.
- Existing 54 presets remain valid; investigate regressions rather than automatically accepting changed screenshots.

Only after these checks may a new record be promoted to `quiz-ready`.

---

## 9. File-by-file implementation map

The worker should expect changes in the following areas. This is a map, not permission to rewrite each file wholesale.

### Product/schema/runtime

- `apps/game/index.html` — Europe chapter identity, tour-pack selector and current-release description.
- `apps/game/src/main.ts` — home title, continent/tour-pack filtering, pack-aware saved sessions/history, Leipzig exclusion and complete content/test APIs.
- `packages/map-format/src/content.ts` — city `continentId`, optional `additionalCountryCodes`, root `tourPacks`, pack membership parsing and standalone-versus-multi-city validation.
- `packages/map-format/src/content.test.ts` — valid/invalid schema, country/enclave, pack membership/exclusion and release-threshold cases.
- `packages/quiz/src/types.ts` and conversion call sites — continent/pack propagation needed by scoped pools.
- `packages/quiz/src/choices.ts` — Europe-specific fallback registry and scope-safe distractors.
- `packages/quiz/src/quiz.test.ts` — deterministic continent/pack pools, choices and regressions.
- `packages/core/src/journal.ts` and tests — optional `packId` migration/defaulting without changing the storage key or discarding existing progress.

### Curated source and generated content

- `content/cities.source.json` — all city continent fields, 14 new city definitions, Europe/Germany tour-pack metadata and Leipzig's Europe-pack exclusion; bump `contentVersion` once per coherent release change.
- `content/city-bake-sources.json` — 14 deterministic map bakes.
- `content/wiki-queries-europe-expansion.json` — exactly 36 curated standalone-city queries.
- `content/wiki-queries-germany-expansion.json` — exactly ten curated German queries.
- `content/landmarks/<id>.json` — 46 final reviewed new records; retain all existing Berlin/Leipzig IDs.
- `content/models/src/<id>.glb` — 46 generated source models.
- `content/models/sources/<id>.json` — 46 provenance records.
- `content/models/compiled-manifest.json` — merged deterministic model records without duplicated German entries.
- `content/images/<id>.webp` — 46 local photographs.
- `content/images-manifest.json` — merged attribution.
- `content/camera-presets.json` — merged optimized presets, preserving existing work.

### Tools

- `tools/content.mjs` — query-driven local-language fetching and safe cache handling.
- `tools/content-lib.mjs` — hydrate continent/additional-country fields and root tour packs.
- `tools/generate-europe-expansion-landmarks.mjs` — 36-record deterministic generator.
- `tools/generate-germany-expansion-landmarks.mjs` — ten-record deterministic generator.
- `tools/author-europe-expansion-models.mjs` — standalone-city model group.
- `tools/author-germany-expansion-models.mjs` — German satellite model group.
- `tools/models/{rome,athens,lisbon,budapest,warsaw,stockholm}.mjs` — standalone-city geometry specs.
- `tools/models/{munich,cologne,hamburg,schwangau,dresden,heidelberg,potsdam,aachen}.mjs` — German satellite geometry specs.
- `tools/models/common.mjs` and `tools/model-primitives.mjs` — only shared helpers genuinely reused by multiple specs.
- `tools/model-lib.mjs` — integrate, do not revert existing changes.
- `tools/model-preview.mjs` — register new cities/spec version and preserve isolated-preview guarantees.
- `tools/bake-cities.mjs` — targeted city support and optional per-city extract limit if needed.
- `tools/build-bundles.mjs` — register the new generator and safe targeted bundling.
- `tools/fetch-images.mjs` — targeted ID fetching with manifest merge semantics.
- `tools/optimize-cameras.mjs` — targeted city support and preset merge semantics.
- `tools/contact-sheets.mjs` — optional targeted reporting/previews and final all-content audit.
- `tools/release-lib.mjs` — chapter-aware attribution text.

### Generated production files

- `public/cities/<new-city-id>.pack` — 14 complete ATP1 city bundles.
- `public/previews/<new-city-id>.png` — 14 city overview previews.
- `public/content/index.json` — all 23 city maps, 106 non-candidate landmark records and both tour packs, with current hashes/byte lengths.

Commit generated packs/index/previews together with their source changes when a commit is requested. Never commit `.cache` or temporary contact-sheet output as production content.

### Tests and documentation

- `tests/content-integration.test.ts` — final totals, 23-map release coverage, Europe/Germany pack counts, Leipzig exclusion, model/image/bundle checks and candidate-fixture independence.
- `tests/browser.spec.ts` — new-city Explorer/tour smoke coverage, pack selection, Leipzig pack behaviour and existing resource checks.
- `tests/release.test.ts` — only if release behaviour changes; retain hard limits.
- `README.md` — final counts, cities, tour packs and chapter naming.
- `docs/architecture.md` — continent scope, logical tour packs versus ATP1 bundles, additional-country rule and new pipeline registration.
- `docs/release-readiness.md` — newly measured counts, sizes, budgets and visual/browser results; no copied estimates presented as measurements.
- `AGENTS.md` — update product description/pipeline notes only where the expansion changes contributor guidance.

---

## 10. Test requirements

### 10.1 Schema and quiz unit tests

Add coverage for:

- Parsing every supported continent ID and rejecting invalid values.
- Missing `continentId` in maintained source data.
- Default empty `additionalCountryCodes`.
- Duplicate primary/additional codes and malformed country codes.
- Rome accepting a VA landmark only when VA is explicitly declared.
- A city rejecting an undeclared landmark country.
- Existing single-country city behaviour remaining unchanged.
- Standard/daily pools excluding a fixture from another continent.
- Europe excluding Leipzig while Germany includes it, with Leipzig still geographically marked `europe`.
- Germany containing exactly Berlin, Leipzig and the eight new German maps, with 22 quiz landmarks and only DE records.
- Standalone cities retaining the six-per-city rule while valid multi-city **country-pack** members may contain one or two; the Europe continent pack alone never relaxes the rule.
- Empty/unknown/duplicate pack references and simultaneous inclusion/exclusion failing validation.
- Landmark and city distractors remaining in the active continent and selected tour pack.
- No European external fallback city appearing for a non-European fixture.
- Deterministic plans/choices with identical content, continent, pack and seed.
- Existing journal/storage compatibility, saved landmark IDs, ordinary missing `packId` defaulting to Europe, Leipzig standard routes migrating to Germany, and incompatible legacy daily sessions failing gracefully without erasing progress.
- Europe review mode retaining access to missed Leipzig questions even though Europe standard/daily tours exclude them.

### 10.2 Content integration tests

Update hard-coded release expectations to:

- 23 production city maps.
- 100 production quiz-ready landmarks.
- 6 exploration-only records.
- 106 total non-candidate metadata records.
- 94 Europe-pack and 22 Germany-pack quiz landmarks.
- Leipzig excluded from Europe standard/daily membership but included in Germany, Explorer and review.
- Six quiz-ready landmarks in each of the six standalone expansion cities.
- Exactly one or two new quiz landmarks in each German satellite map as locked in section 5.7.
- Exactly the locked 46 new IDs; no unplanned filler or duplicated Berlin/Leipzig records.
- St. Peter's `countryCode === "VA"` and Rome declaring VA.
- `continentId === "europe"` on all 23 city maps.

Retain and run all existing checks for:

- Bundle existence, byte length and SHA-256.
- ATP1 section/model/image presence and decodability.
- Model bounds matching LMR1 geometry.
- Per-model and per-image size limits.
- Model provenance records.
- Explicit-footprint non-overlap.
- No candidate/disabled landmarks entering release pools or bundles.
- City preview existence and bundle-size ceilings.
- Release-profile validation with zero errors and zero unexpected warnings.

Do not replace the existing nine candidate files or make their count grow automatically with the city count.

### 10.3 Browser and visual tests

Retain the full existing browser suite and add targeted coverage that:

- Loads each new city map in Explorer and confirms its locked one, two or six landmarks and their labels/fact cards.
- Opens St. Peter's and verifies Vatican City is displayed correctly.
- Runs at least one seeded round for every new city map without relying on photograph text to identify the answer.
- Completes a Germany-pack tour containing both existing and new German content and verifies Europe standard/daily pools never select Leipzig.
- Verifies Leipzig remains accessible in Explorer and its missed questions remain reviewable after a Germany tour.
- Switches among large/new cities repeatedly while preserving the two-bundle LRU bound and bounded GPU resources.
- Verifies home chapter naming, pack selection and totals of 94 for Europe and 22 for Germany.
- Restores saved tours with the correct `packId` and migrates legacy sessions to Europe.
- Runs from the extracted release ZIP under a nested path with external requests blocked.
- Preserves keyboard, touch, reduced-motion and saved-tour behaviour.

Generate final contact sheets for all 23 city maps and manually review all 46 new landmarks. Automated visibility metrics support, but do not replace, recognizability review.

### 10.4 Required final commands

Run from the repository root after dependencies and Chromium are installed:

```sh
pnpm content:validate
pnpm exec vitest run packages/map-format/src/content.test.ts packages/quiz/src/quiz.test.ts tests/content-integration.test.ts
pnpm verify:all
pnpm build
pnpm contact-sheets
pnpm release:zip
```

`pnpm verify:all` includes format, lint, typecheck, Vitest, production build, Rust tests/fmt/clippy and Playwright. If a command cannot be run, report the exact reason and remaining risk; never claim it passed.

---

## 11. Release and documentation gates

Before calling the expansion complete:

1. Rebuild all 14 new city bundles from their committed source definitions and verify that logical tour-pack membership does not duplicate any binary assets.
2. Regenerate the root index and verify bundle hashes/lengths.
3. Produce the release ZIP and validate CRCs, paths, file count, total extracted size and largest file.
4. Test the exact archive under a nested path with no external network.
5. Record measured compressed and uncompressed sizes per new city and for the total release.
6. Record memory estimates separately from actual desktop/mobile measurements.
7. Update `README.md` and `docs/release-readiness.md` with final, not projected, totals.
8. Preserve complete OSM, Wikipedia, Wikidata, Commons, model and GeoSN attribution.
9. Leave itch account upload and physical-device testing clearly marked as human-required if credentials/hardware are unavailable.

Do not claim the game is worldwide after this milestone. The shipped chapter is Europe; the schema is merely prepared for later chapters.

---

## 12. Ordered milestones and exit gates

### M0 — Baseline, scope lock and worker safety

- [ ] Read contributor/architecture documents and inspect the actual working tree.
- [ ] Record baseline content counts, pack sizes and test status.
- [ ] Identify current in-progress model/camera API changes.
- [ ] Confirm the locked scope: six standalone cities, eight German satellite maps and 46 new landmarks.
- [ ] Confirm final pools: 100 production quiz landmarks, 94 Europe-pack landmarks and 22 Germany-pack landmarks.
- [ ] Confirm Leipzig is retained in production/Germany/Explorer/review but excluded from Europe standard/daily tours.
- [ ] Confirm no existing user work will be reset or overwritten.

**Exit gate:** baseline and outstanding work are understood; no expansion content has been marked ready.

### M1 — Global chapter schema, tour packs and Europe branding

- [ ] Add/hydrate/validate `continentId`, `additionalCountryCodes` and root `tourPacks`.
- [ ] Mark existing cities `europe` and add Rome's VA declaration when its source entry is introduced.
- [ ] Add Europe/Germany pack filtering, including Leipzig's explicit Europe-pack exclusion and Germany inclusion.
- [ ] Implement standalone six-per-city versus multi-city country-pack-level validation; never let the Europe continent pack waive city requirements.
- [ ] Add pack-aware active/saved/history state with legacy `packId` migration.
- [ ] Apply Atlas Quest: Europe presentation without renaming persistence/internal IDs.
- [ ] Add schema, scope, determinism and compatibility tests.

**Exit gate:** all existing nine cities still load; the existing content yields 48 Europe-pack and 12 Germany-pack quiz landmarks; Leipzig remains available in Explorer/review; existing saves retain their IDs/progress.

### M2 — Curated metadata and map feasibility

- [ ] Add the 36-entry Europe and ten-entry Germany query files plus local-language fetching.
- [ ] Gather exact QIDs, revisions, coordinates and source records for all 46 additions.
- [ ] Draft and review summaries/facts without promoting incomplete records.
- [ ] Add 14 map source definitions with deterministic settings and both tour-pack definitions.
- [ ] Bake Rome, Lisbon and one representative German satellite map first; verify all selected footprints fit with context.
- [ ] Measure map/chunk sizes, gzip size, terrain dimensions, estimated memory and aggregate release size.
- [ ] Implement safe targeted generation before running tools that would overwrite shared files.

**Exit gate:** Rome, Lisbon and the satellite-map format are geographically and technically viable within asset budgets, source data is traceable, and large/aggregate-map risks have measured results. If hard budgets cannot be met, stop and request a packaging decision without removing Leipzig or substituting monuments.

### M3 — Rome and ancient-site pipeline pilot

- [ ] Complete six reviewed Rome models and source records.
- [ ] Handle St. Peter's VA attribution correctly.
- [ ] Establish reusable ancient/ruins modelling techniques without generic duplicated temples.
- [ ] Acquire and attribute six suitable photographs.
- [ ] Align models with OSM/terrain and optimize/review cameras.
- [ ] Build the Rome ATP1 bundle and run integration/browser/visual checks.

**Exit gate:** Rome has six genuinely quiz-ready landmarks, a usable bundle and reviewed contact sheets. Do not proceed to mass production if these six are not recognizable.

### M4 — Lisbon dispersed-city pilot

- [ ] Complete all six Lisbon models, including both UNESCO Belém landmarks and the old-centre ensemble.
- [ ] Validate the large map's terrain resolution, generic geometry cost and river context.
- [ ] Acquire photos, validate cameras and build the bundle.
- [ ] Measure first-question download, extracted bundle size and memory estimate.
- [ ] Run integration/browser/visual checks.

**Exit gate:** Lisbon retains all six locked landmarks and meets the hard release constraints, or the worker stops with a documented packaging blocker rather than substituting content.

### M5 — Germany multi-city tour pack

- [ ] Complete the ten locked models across Munich, Cologne, Hamburg, Schwangau, Dresden, Heidelberg, Potsdam and Aachen.
- [ ] Keep satellite maps compact and compare actual sizes with the 12 MiB uncompressed / 5 MiB compressed targets.
- [ ] Add reviewed German metadata/photos/cameras and build the eight new bundles.
- [ ] Reuse Berlin and Leipzig assets without duplication or unnecessary rework.
- [ ] Verify Germany contains 22 landmarks across ten maps and Europe continues to exclude Leipzig.
- [ ] Run Germany-tour, pack-persistence, integration, browser and contact-sheet checks.

**Exit gate:** the Germany pack is a complete 22-landmark national tour, all eight satellite maps have their locked content, and the aggregate release remains within hard budgets.

### M6 — Athens and Budapest

- [ ] Complete Athens' four separate Acropolis structures plus Olympian Zeus and the Panathenaic Stadium.
- [ ] Resolve small-structure cameras, elevation and all footprint overlaps.
- [ ] Complete Budapest's six models, including the full Chain Bridge and hill/river alignment.
- [ ] Add reviewed metadata/photos/cameras and build both bundles.
- [ ] Run focused integration, browser and contact-sheet review.

**Exit gate:** both cities have six quiz-ready landmarks each and no generic/overlapping stand-ins.

### M7 — Warsaw and Stockholm

- [ ] Complete Warsaw's Old Town ensembles, Sigismund's Column and Palace of Culture and Science.
- [ ] Complete Stockholm's waterfront/civic models and Vasa Museum exterior.
- [ ] Add reviewed metadata/photos/cameras and build both bundles.
- [ ] Run focused integration, browser and contact-sheet review.

**Exit gate:** all 23 production city maps and all 46 new IDs are present; standalone cities satisfy the six-per-city rule, German satellites satisfy their locked counts, and no extras were introduced.

### M8 — Full release candidate

- [ ] Perform the final deterministic rebuild and complete root-index/tour-pack update.
- [ ] Run all unit, integration, Rust, browser and visual checks.
- [ ] Review all 46 new contact sheets and check the existing 54 quiz views, including Leipzig, for regressions.
- [ ] Verify final production totals of 100 quiz landmarks, 94 Europe-pack landmarks and 22 Germany-pack landmarks.
- [ ] Verify the 500 MiB hard release ceiling and document the 450 MiB headroom target result.
- [ ] Build/test the nested-path offline release ZIP.
- [ ] Update README, architecture, contributor and measured release-readiness documentation.
- [ ] Report any remaining human-only itch/physical-device checks explicitly.

**Exit gate:** section 13 is fully satisfied with evidence.

---

## 13. Expansion definition of done

The expansion is complete only when all of the following are true:

- [ ] The visible release/chapter is **Atlas Quest: Europe**, while the global Atlas Quest identity and existing save compatibility remain intact.
- [ ] Exactly six standalone expansion cities, eight German satellite maps and 46 new quiz-ready landmarks from the locked lists ship.
- [ ] Production contains 23 city maps, 100 quiz-ready landmarks, 6 exploration-only records and 106 total non-candidate landmark records.
- [ ] Every new map has its locked one, two or six explicit models, matching licensed photos, reviewed facts, valid cameras, preview and ATP1 bundle.
- [ ] The Europe tour pack contains 94 quiz landmarks and excludes Leipzig; the Germany tour pack contains 22 landmarks across ten maps and includes Leipzig.
- [ ] Leipzig remains available in Explorer and review without new modelling or duplication, and no other Leipzig content is removed to meet scope or size targets.
- [ ] All current and new cities declare `continentId: "europe"`; standard/daily tours and distractors are correctly continent- and pack-scoped.
- [ ] Tour-pack selection, saved-session/history `packId` migration and Europe/Germany postcard totals work deterministically.
- [ ] Rome correctly supports St. Peter's as VA without weakening country validation elsewhere.
- [ ] No unreviewed AI/Wikipedia text, mass candidate imports, runtime external requests or third-party scan meshes were introduced.
- [ ] Every new landmark is recognizable in visual review, has one unambiguous answer and passes footprint/camera/asset validation.
- [ ] Existing gameplay, models, camera views, journals and accessibility features have no unexplained regressions.
- [ ] `pnpm content:validate`, focused tests and `pnpm verify:all` pass.
- [ ] Final contact sheets complete with no browser/WebGL errors or external requests, and visual exceptions are documented.
- [ ] The release ZIP passes itch file/path/size limits and works offline under a nested path.
- [ ] Documentation contains final measured totals and clearly separates automated results, visual review and human-required platform/device checks.

---

## 14. Worker execution rules

- Keep changes scoped to this expansion and preserve unrelated user work.
- Do not reimplement the already completed core game or reintroduce combat/multiplayer/backend features.
- Use English identifiers, comments, documentation and UI; preserve correct native diacritics in local names.
- Keep source IDs stable and use lowercase kebab-case for new IDs.
- Never use `Math.random()` for quiz, tour or deterministic compiler outcomes.
- Never fetch OSM/Wikipedia/Wikidata/Wikimedia at runtime or in offline tests.
- Never mark a landmark quiz-ready to satisfy a count while its model, facts, image or camera is incomplete.
- Never silently swap a locked landmark for a less important alternative.
- Never erase shared manifests, camera presets or compiled-model entries during targeted generation.
- Do not routine-rebake existing fixture maps or rewrite existing packs without a source-driven reason.
- Measure large-map download and memory costs before mass-producing content.
- Keep generated production bundles, hashes and root index synchronized.
- Do not commit unless the user asks; if a commit is requested, keep plan, schema/tooling and major content milestones logically separated where practical.
- If blocked after reasonable investigation, report the exact failing command/check, relevant artifact sizes and the smallest decision needed. Do not conceal incomplete work behind a passing-looking summary.

---

## 15. Future chapters — deliberately deferred

The current work should make later additions straightforward without implementing them now.

Deferred until separately planned:

- Non-European city content and chapter-selection UI.
- A combined World Tour.
- Additional country tour packs beyond Germany, including per-country daily tours.
- Country/category question types, Landmark Hunt and other new game modes.
- Additional European cities such as Madrid, Milan, Helsinki, Brussels or Rotterdam.
- Additional monuments in the six standalone cities beyond the locked 36.
- Additional German cities or landmarks beyond the locked ten additions, including Nuremberg, Würzburg, Rothenburg ob der Tauber, Nymphenburg Palace or Hohenzollern Bridge.
- Localization of the full UI.
- Runtime accounts, analytics, leaderboards or server features.

Future workers should add new continent/city content through the same curated, explicitly modelled, offline-bundle pipeline and must not infer that the existence of `continentId` alone completes world support.
