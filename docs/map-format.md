# Map pack format version 1

All binary files are little-endian. Offsets below are byte offsets. Floats are IEEE-754 binary32. Strings and identifiers live only in `manifest.json`.

## Terrain chunks (`TRN1`)

| Offset       | Type          | Meaning                     |
| ------------ | ------------- | --------------------------- |
| 0            | 4 ASCII bytes | `TRN1`                      |
| 4            | u16           | version = 1                 |
| 6            | u16           | chunk width in cells        |
| 8            | u16           | chunk height in cells       |
| 10           | u16           | reserved (0)                |
| 12           | i16 × cells   | elevation in quarter metres |
| 12 + 2×cells | u8 × cells    | ground kind                 |

Ground kinds normally use 0–15. Kind 5 is road and parking-lot paint; kind 15 is rubble. Road dashes and parking stall lines are generated during rasterization, not painted as separate meshes.

When the optional manifest field `features.referenceGround` is true, each terrain kind byte instead contains the original four-bit ground class in its high nibble and four-bit aerial-brightness level in its low nibble. At load time the class is mapped to shader kinds 128–143 and brightness is preserved separately. This keeps source-specific data out of normal road/building material IDs and preserves per-cell values even when terrain quads are merged.

Cells are row-major, with world z increasing by row. The manifest provides chunk coordinates `x,z`; local cell `(cx,cz)` is global cell `(x×chunkCells+cx, z×chunkCells+cz)`.

## Building chunks (`BLD1`)

Header: `BLD1`, u16 version = 1, u16 record count. Each record is 40 bytes plus `nx × nz` bytes:

| Offset | Type           | Meaning                                      |
| ------ | -------------- | -------------------------------------------- |
| 0      | u32            | stable internal ID                           |
| 4, 8   | f32, f32       | origin x, z (centre of local OBB)            |
| 12, 16 | f32, f32       | cosine and sine of local orientation         |
| 20, 22 | u16, u16       | local cell counts `nx`, `nz`                 |
| 24     | f32            | base elevation y                             |
| 28     | u8             | facade style                                 |
| 29–31  | u8 × 3         | wall RGB                                     |
| 32–34  | u8 × 3         | roof RGB                                     |
| 35     | u8             | feature flags                                |
| 36     | u32            | deterministic seed                           |
| 40     | u8 × (`nx×nz`) | column height above `baseY`, in whole metres |

Flag bit 0 marks a directional-roof building. It is followed by `4 × nx × nz` directional roof-edge bytes, `nx × nz` roof-material bytes, and 33 bytes for the eleven-colour roof palette. Current reference and OSM bakes emit this payload; legacy packs may use flags 0 with no trailing payload. Readers use the flag to calculate the exact record length and reject truncation or trailing data.

Local coordinates `(u,v)` convert to world by:
`x = originX + (u - nx/2) × cos + (v - nz/2) × sin`,
`z = originZ - (u - nx/2) × sin + (v - nz/2) × cos`.

A zero height means no building. Non-zero columns describe wall/roof envelopes, not rectangular assumptions: zero cells inside `nx × nz` preserve courtyards and non-rectangular footprints.

## Prop chunks (`PRP1`)

Header: `PRP1`, u16 version = 1, u16 record count. Each record is exactly 24 bytes:

| Offset         | Type | Meaning                             |
| -------------- | ---- | ----------------------------------- |
| 0, 4, 8, 12    | f32  | x, z, base elevation, yaw           |
| 16, 17, 18, 19 | u8   | kind, variant, palette index, flags |
| 20             | f32  | uniform scale multiplier            |

Kinds: 1 tree, 2 car, 3 lamp, 4 bench. For reference trees, `variant` stores model 0–5 plus 16 for the second leaf variant. `palette index` stores horizontal crown radius in quarter metres and `flags` stores the depth/width ratio in sixteenths. Other tree records use variant 0–15, palette index 0, and the renderer's default aspect ratio.

## Integrity and limits

Every chunk entry in the manifest has `path`, `byteLength`, and lowercase hex `sha256`. The runtime verifies exact length and digest, checks magic/version and allocation bounds, and rejects trailing data. Paths must be relative `.bin` files without parent traversal.

Attribution and licence links are in `attribution.json`, whose format is plain JSON and is displayed in the UI. Build diagnostics and provenance statistics are in `report.json`.

## Landmark mesh format (`LMR1`)

`LMR1` is the compiled runtime format for explicit, authored landmark geometry. Source models are standard glTF 2.0 binary `.glb` files with metre units and Y-up coordinates; `mapforge landmark` compiles them offline. It is not a general glTF runtime.

All values are little-endian. Total byte length is exact — readers reject trailing or missing bytes.

| Offset | Type         | Meaning                                           |
| ------ | ------------ | ------------------------------------------------- |
| 0      | ASCII `LMR1` | Magic                                             |
| 4      | u32          | Version = 1                                       |
| 8      | u32          | `vertexCount` (1..2,000,000)                      |
| 12     | u32          | `indexCount` (>=3, multiple of 3, <=6,000,000)    |
| 16     | u32          | `materialCount` (1..256)                          |
| 20     | u32          | Flags (0)                                         |
| 24     | f32 × 6      | Local bounds `minX, minY, minZ, maxX, maxY, maxZ` |

Following the 48-byte header:

1. **Material table:** `materialCount × 4` bytes: `r`, `g`, `b` (sRGB bytes from glTF material `baseColorFactor` or `COLOR_0`) and `kind` (currently `120`).
2. **Vertices:** `vertexCount × 20` bytes:
   - `0, 4, 8`: f32 `x`, `y`, `z` in metres relative to the landmark's local origin (ground-level footprint centre).
   - `12, 13, 14`: i8 `nx`, `ny`, `nz` (normal components quantised to -127..127).
   - `15`: u8 pad (0).
   - `16`: u16 `materialIndex` (must be `< materialCount`).
   - `18`: u16 reserved (0).
3. **Indices:** `indexCount × u32` triangle indices, each `< vertexCount`.

Declared bounds must match vertex positions within 0.01 m. At runtime `decodeLmr1` expands vertices into the renderer's 12-float layout `(pos3, normal3, uv2, linearRgb3, kind)`, converting sRGB material bytes with `(c/255)^2` to match generic building colour encoding. Material kind `120` preserves vertex colour in `mesh.frag` while participating in normal lighting, shadows and outlines.

### Placement

Landmark content records store:

- `position`: local map coordinates `(x, y, z)` in metres (ground elevation sampled from terrain).
- `model.section`: logical section path inside the city bundle (`landmarks/<id>.lmr`).
- `model.bounds`: local `min` and `max` arrays matching the `LMR1` header.
- `model.yaw`: placement yaw around Y in radians, using the same rotation convention as the renderer (`worldX = localX*cos(yaw) + localZ*sin(yaw)`, `worldZ = -localX*sin(yaw) + localZ*cos(yaw)`).

The renderer places each landmark with `modelMatrix(position, model.yaw)` and uploads it directly via `uploadMesh` (no per-triangle texture atlas needed). Typical `LMR1` payload sizes are 24–340 KB uncompressed.

## City bundle container (`ATP1`)

`ATP1` consolidates one city's map chunks, attribution, explicit landmark models and reviewed metadata into a single static file so itch.io HTML5 ZIP archives stay far below the 1,000-file limit.

Layout (all little-endian):

| Offset      |      Size | Content                                  |
| ----------- | --------: | ---------------------------------------- |
| 0           |         4 | ASCII magic `ATP1`                       |
| 4           |         4 | u32 container version = 1                |
| 8           |         4 | u32 UTF-8 manifest JSON byte length      |
| 12          |         4 | u32 UTF-8 section index JSON byte length |
| 16          |  variable | Manifest JSON (object)                   |
| next        |  variable | Section index JSON (array of entries)    |
| after index | remaining | Contiguous binary section blob           |

Each section index entry is an object:

```json
{
  "path": "landmarks/brandenburg-gate.lmr",
  "offset": 0,
  "byteLength": 140344,
  "sha256": "64 lowercase hex characters",
  "contentType": "application/octet-stream"
}
```

Rules enforced by the TypeScript `parseAtp1`/`openAtp1` readers:

- `offset` and `byteLength` are non-negative integers and blob-relative; `offset + byteLength <= blob length`.
- Logical paths are safe relative paths (no leading `/`, backslashes, empty segments or `..` segments) and unique.
- Sections sorted by `offset` must be **exactly contiguous** from 0 to the end of the blob: overlapping entries, unreferenced gaps and trailing bytes are all rejected.
- Section SHA-256 digests are verified before use; the city loader also verifies whole-bundle `byteLength` and SHA-256 from `public/content/index.json`.
- Runtime never relies on HTTP Range requests: the whole `.pack` is fetched with a regular GET (streaming progress via `ReadableStream`).

City bundle manifest fields (`bundleVersion: 1`): `cityId`, `mapId`, `name`, optional `countryCode`, `mapManifestPath` (`"map/manifest.json"`), `attributionPath` (`"attribution.json"`), `landmarksPath` (`"content/landmarks.json"`), and writer-populated `blobByteLength`. Legacy map sections are placed under `map/<original relative path>`; the embedded `map/manifest.json` paths map 1:1 to `map/` sections.

## Root content index (`public/content/index.json`)

`formatVersion: 1`, `contentVersion` string, `cities` and `landmarks` arrays. It contains everything needed for question selection, choice building, labels, cameras and fact cards without opening a city bundle. Each city entry includes `bundlePath` (relative path such as `"cities/berlin-mitte.pack"`), `byteLength` and `sha256` of the packed bundle. Landmarks carry `schemaVersion: 1` and the mandatory fields described in `PLAN.md` §5, validated by `packages/map-format/src/content.ts`.
