# OSM tagging and inference rules

## Coordinate conventions

Input coordinates are WGS84 longitude/latitude. The compiler projects into a local tangent metric plane centred on the bounding-box midpoint:

- x increases east, z increases south (so local north is -z), y is up.
- Heights and widths are metres.
- Building local grids are oriented bounding boxes derived by minimum-area edge-angle candidates. Polygon occupancy inside that box preserves irregular outlines and courtyards.

## Buildings

A way qualifies when it has `building` or `building:part` and is not a member of a multipolygon relation. A `type=multipolygon` relation qualifies when it has `building` or `building:part`. Member ways of processed multipolygon relations are not emitted a second time.

Relation outer members are stitched from open way segments using shared endpoints, reversed as needed. Inner rings are attached to the first outer polygon containing their first vertex. Rings smaller than 3 distinct points, polygon areas under 12 m², and local grids larger than 512×512 are reported and skipped.

### Height priority

1. `height` or `building:height` (metres; common `ft` strings are converted).
2. `building:levels × 3.05 + 1.4`, using `building:levels:max` only as fallback.
3. Deterministic default from facade class times a seeded factor.

All inferred values are counted in `report.json`. Column heights include a roof offset and are rounded to whole metres for the voxel model.

### Facade classes

| Class        | Examples of inputs                                                   |
| ------------ | -------------------------------------------------------------------- |
| Masonry      | apartments, multi-storey residential, generic multi-storey buildings |
| Modern block | generic buildings with 7+ levels                                     |
| Office       | office/commercial with many levels                                   |
| House        | house, detached                                                      |
| Hall         | garage, shed, industrial, warehouse, silo                            |
| Church       | church, cathedral, chapel, mosque, synagogue, temple                 |
| Retail       | retail, supermarket, mall, kiosk, smaller commercial                 |
| Civic        | civic, public, townhall, hospital, school, university, train_station |
| Glass        | `facade:material=glass` or `building:material=glass`                 |

Names never trigger special classes.

### Colours and roofs

`building:colour`/`building:color` and `roof:colour`/`roof:color` accept `#rrggbb` and a small named-colour vocabulary. Absent colours come from a seeded palette by class. Walls use the same saturation-aware colour transform as the reference renderer. Roof colours select one of eleven material profiles (red/dark tile, slate, metal, light/dark gravel, green, blue, or tan) while preserving tag-derived hue classes.

`roof:shape` supports flat, gabled, hipped, pyramidal, and skillion. Without tags, houses and a seeded subset of masonry buildings get gabled roofs; office/hall/glass classes default to flat. `roof:height` overrides inferred roof height. Every building emits four directional corner heights per occupied column, a roof material, and a seeded eleven-entry palette. This gives generic cities the same sloped-roof geometry and facade/roof variation as the reference mesher without requiring Leipzig data.

## Ground surfaces

Ground starts as grass. Polygon layers are ordered by priority and source ID so water is applied after ordinary land cover. Roads are rasterized as polyline corridors using `width` when present and class defaults otherwise.

Supported `highway` surfaces distinguish asphalt roads, paved footways/cycleways, plazas, and pedestrian areas. Major roads receive deterministic dashed centre markings with continuous spacing across OSM way segments. `highway=crossing` nodes generate full-width zebra stripes aligned to their vehicular road, never to a nearby footpath. Parking polygons receive stall stripes. Paint is encoded as ground kind 5 rather than extra geometry. Water comes from `natural=water`, waterway area tags, bays, ponds, lakes, and swimming pools. Forests, scrub, farmland/dirt, parking, grass/meadow, parks/gardens, railways, and plazas have dedicated ground kinds. Maps without aerial imagery use deterministic low-frequency tone variation on plazas and paving instead of the reference's per-cell aerial brightness.

## Props and spawns

- Trees: nodes with `natural=tree`; height uses `height` or a deterministic 8–16 m estimate. Heights above 8 m use the reference's compressed crown profile. Crown diameter can come from `diameter_crown`, `crown:diameter`, or `diameter`; otherwise it is inferred from height and deterministic variation. Variant, yaw, and horizontal/vertical proportions are seeded independently of building placement.
- Lamps: nodes with `highway=street_lamp`, plus optional inference along major roads every ~36 m at road edge + 1 m.
- Benches: nodes with `amenity=bench`.
- Cars: inferred only on `amenity=parking` polygons in deterministic 3.1 m × 6.2 m layouts. Cars are centred in stalls, approximately 58% of stalls are occupied, and candidates too close to existing props or inside building occupancy are rejected. Inferred props can be disabled with `--no-inferred-props`.

Props falling inside raster building occupancy are skipped. Spawn candidates come from unblocked road cells near the map interior and are expanded to multiple candidates for round selection. The runtime also checks hull clearance and chooses an initial heading with open space ahead.

## Attribution and provenance

OSM data remains under ODbL. Inferred values are documented in `report.json`, and `attribution.json` warns users that heights, roofs, colours, and some props can be estimates.
