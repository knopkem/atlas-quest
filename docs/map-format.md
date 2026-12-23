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

Ground kinds currently use 0–15. Kind 5 is road and parking-lot paint; kind 15 is rubble. Road dashes and parking stall lines are generated during rasterization, not painted as separate meshes.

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
| 35     | u8             | reserved (0)                                 |
| 36     | u32            | deterministic seed                           |
| 40     | u8 × (`nx×nz`) | column height above `baseY`, in whole metres |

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

Kinds: 1 tree, 2 car, 3 lamp, 4 bench.

## Integrity and limits

Every chunk entry in the manifest has `path`, `byteLength`, and lowercase hex `sha256`. The runtime verifies exact length and digest, checks magic/version and allocation bounds, and rejects trailing data. Paths must be relative `.bin` files without parent traversal.

Attribution and licence links are in `attribution.json`, whose format is plain JSON and is displayed in the UI. Build diagnostics and provenance statistics are in `report.json`.
