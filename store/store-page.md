# itch.io store page kit — Atlas Quest: Europe

Everything below is ready to paste/upload on itch.io. All images and videos were captured from the
actual production release ZIP (`release/atlas-quest.zip`, `index.html` at ZIP root, relative paths).

## 1. Game file to upload

| Setting                                                          | Value                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| File                                                             | `release/atlas-quest.zip` (43.35 MB zipped, ~487.52 MiB extracted, 51 files)                      |
| "This file will be played in the browser"                        | **Checked** (this enables the HTML5 embed options)                                                |
| Download platform checkboxes (Windows / macOS / Linux / Android) | **Leave unchecked** — this is a browser build                                                     |
| Kind of project                                                  | **HTML5**                                                                                         |
| Classification                                                   | **Game**                                                                                          |
| Genre                                                            | **Educational** (or _Puzzle_ if you prefer broader discovery; _Educational_ is the most accurate) |
| Release status                                                   | **Released**                                                                                      |

The release ZIP passes itch limits: ≤ 1,000 files (51), ≤ 500 MiB extracted (487.52 MiB), ≤ 200 MiB per
file (largest is ~74.97 MiB), and no source maps or caches. Keep in mind the 500 MiB extracted ceiling
has only ~12.7 MiB of headroom — do not add extra maps or uncompressed audio to the bundle without
re-running `pnpm release:zip` first.

## 2. Metadata fields

- **Title:** `Atlas Quest: Europe`
- **Project URL slug:** `atlas-quest-europe` (or `atlas-quest` if available — changing the slug later is allowed)
- **Short summary or tagline:**
  ```

  ```

A landmark quiz in 3D European city maps. Orbit the streets, spot landmarks and explore freely.

```

You know the postcard. Can you find it in the streets? A 3D city-spotting game across Europe.

```

- **Pricing:** Start with **$0.00** (or **$0 / pay what you want**). Charging a paid minimum requires setting up itch's payout/tax profile first.
- **Tags** (type each and pick from itch's suggestions; itch allows up to 10 tags on the project edit screen):
  `educational`, `exploration`, `3d`, `isometric`, `quiz`, `geography`, `casual`, `singleplayer`, `atmospheric`, `low-poly`
- **AI / tool disclosure prompts:** answer any generative-AI questions in itch's submission flow honestly according to how you built and authored the project. (All landmark 3D models in the game were procedurally/authored via code and reviewed in rendered contact sheets; Wikimedia photos are human photographs with licences listed.)

## 3. Cover image

- **Recommended upload:** `store/cover-1260x1000.png` (2× retina master; itch scales it cleanly and it stays sharp on high-DPI screens).
- **Exact-size alternative:** `store/cover-630x500.png` (itch's 630 × 500 minimum size).
- Both show the real Colosseum diorama with the ATLAS QUEST title and EUROPE badge and match the in-game dark panel + gold `#ffd35a` palette.

## 4. Screenshots (upload in this order)

Upload from `store/screenshots/` and add the **alt text / caption** in itch's image edit dialog for accessibility.

| Order | File                        | Alt text / caption to paste                                                                                                                             |
| ----- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `01-grand-tour-quiz.png`    | Grand Tour quiz around the Parthenon in Athens, with five landmark answer choices and hint button.                                                      |
| 2     | `02-photo-blend.png`        | Photo blend mode crossfading a real photograph of the Colosseum into the 3D Rome diorama.                                                               |
| 3     | `03-fact-card-postcard.png` | Fact card for the Trevi Fountain after a first-attempt correct answer, showing a new postcard badge, reference photo, memorable fact and cited sources. |
| 4     | `04-city-explorer.png`      | City Explorer overlooking Westminster Palace and Big Ben in London with clickable labels, minimap and landmark list.                                    |
| 5     | `05-explorer-fact-card.png` | Docked Brandenburg Gate fact card beside the 3D Berlin diorama, keeping the landmark visible while exploring.                                           |
| 6     | `07-grand-tour-summary.png` | Grand Tour summary screen with an 800-point score, route summary and review button for missed landmarks.                                                |
| 7     | `06-travel-journal.png`     | Travel Journal postcard collection grid showing unlocked postcards and undiscovered city hints.                                                         |

(`06-travel-journal.png` is taller UI scrolled to the postcard grid; keeping it last puts the strongest action and UI shots first.)

## 5. Animated GIF & trailer video

- **`store/atlas-quest-trailer.gif`** (~5.6 MB, 640 × 400, loops forever, 8.8 s) shows Parthenon orbit → Colosseum photo crossfade → Brandenburg Gate fact card → London Explorer orbit.
- In itch's **Description** rich-text editor, place the cursor after the opening two paragraphs and click the editor's **Insert image** icon to upload this GIF. Uploading through itch's editor hosts it on itch's CDN (do not paste a `file://` path).
- Itch screenshots list itself only displays still images; GIFs autoplay inside the page description. If the GIF makes the page feel busy on mobile, you can leave it out — the still screenshots are self-sufficient.
- **`store/atlas-quest-trailer.mp4`** (~4.8 MB, 1280 × 800 H.264) is not embedded directly by itch's HTML5 player — upload it to YouTube or Vimeo (unlisted/public) and paste that URL on its own line in the Description editor; itch automatically embeds the video player.

## 6. Optional page banner / theme

- `store/banner-1920x480.png` is a wide banner showing Neuschwanstein, Parthenon and Brandenburg Gate with the logo.
- In itch, use **Edit game page → Theme editor** to customise colours. Matching palette:
- Background: `#0d0c12`
- Text: `#f7f4ea`
- Accent / links / buttons: `#ffd35a`
- Note: itch page header banner support depends on the theme editor version — if there is no header image slot, use the banner colours above and skip the banner image.

## 7. Embed options (shown after ticking "play in the browser")

| Option                           | Setting                                                                                                   |
| -------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Viewport width × height          | `1280` × `800` (16:10, matches screenshots; UI scales responsively to other sizes)                        |
| Fullscreen button                | **Enabled**                                                                                               |
| Automatically start on page load | **Off** (lets players click _Run game_, which is best for first-visit bundle downloads and audio unlock)  |
| Scrollbars                       | **Off**                                                                                                   |
| Mobile friendly                  | **On** (game has dedicated phone/landscape touch layouts and touch controls)                              |
| Community / comments             | Enable comments if you want player feedback; turn on feedback from non-owners to catch bug reports early. |

## 8. Store description — how to paste it cleanly

Itch uses a rich-text editor, not Markdown — pasting raw Markdown will show `**` and `#` characters literally.

1. Open `store/description-preview.html` in any browser.
2. Click **Select description text**, then copy (`Ctrl+C` / `⌘C`).
3. Click into itch's **Description** field and paste (`Ctrl+V` / `⌘V`). Headings, bullet lists, bold text and links paste as formatted rich text.
4. (Optional) Insert `atlas-quest-trailer.gif` via **Insert image** after the first paragraph, and paste a YouTube/Vimeo URL for the MP4 if you uploaded it.
5. Click **Save & View page** to preview the rendered layout (the page stays private while Visibility is **Draft**).

`store/description.html` contains the same text as a raw HTML fragment in case you prefer itch's HTML/source mode.

## 9. Pre-launch checklist on itch itself

Before switching Visibility from **Draft** to **Public**:

1. Open the page while logged in and click **Run game**. Confirm WebGL2 loads in itch's iframe and no red errors appear in browser devtools console.
2. Start a Grand Tour, finish a round, open the fact card, and reload the page — verify **Continue Tour** resumes from localStorage.
3. Open **City Explorer**, switch between 3–4 cities (e.g. London → Rome → Prague → Berlin) and confirm each `.pack` bundle downloads from itch's CDN with HTTP 200 and no CORS errors.
4. Test **Fullscreen** both via itch's embed button and via Settings → Toggle fullscreen; check **Escape** behaviour (browsers exit fullscreen on Escape first — click again or press Esc once more to open pause).
5. Test on a real phone or tablet (or browser device emulation as a first pass) — portrait and landscape, tap answer, hint, minimap and fact card close button. `docs/release-readiness.md` notes physical mobile memory/FPS is not yet measured on hardware, so spot-check a heavier city like Paris or London.
6. Check the page title, cover crop in itch's feed card, screenshot order and tag links. When happy, change **Visibility & access → Public** and **Save**.

## 10. Future updates

- Gameplay/content change: run `pnpm release:zip` and upload the new `release/atlas-quest.zip` to the same project (delete the old ZIP from Uploads or remove it, keep **"This file will be played in the browser"** checked on the new one). Players get the update immediately; their localStorage journal carries over because the itch origin stays the same.
- Re-capturing screenshots/cover after visual changes: from `atlas-duel/` run

```sh
node tools/store-assets.mjs   # screenshots + clean renders + cover + banner
node tools/store-trailer.mjs  # MP4 + GIF trailer (needs ffmpeg)
```

Add `--reuse-zip` to skip rebuilding the ZIP when it is already up to date.
