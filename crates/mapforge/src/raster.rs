use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::classify::{self, RoofShape, ground, hash_random};
use crate::geo::{Bounds, OrientedBox, Point, Polygon, Projection, point_segment_distance};
use crate::osm::{SourceData, SourceWay, Tags, deduplicate_relation_ways};
use crate::reference::{ROOF_COLOURS, reference_colour};

#[derive(Debug)]
pub struct TerrainGrid {
    pub width: usize,
    pub height: usize,
    pub cell_size: f64,
    pub min_x: f64,
    pub min_z: f64,
    pub heights: Vec<f32>,
    pub kinds: Vec<u8>,
    pub occupied: Vec<bool>,
}

impl TerrainGrid {
    pub fn cell_center(&self, x: usize, z: usize) -> Point {
        Point {
            x: self.min_x + (x as f64 + 0.5) * self.cell_size,
            z: self.min_z + (z as f64 + 0.5) * self.cell_size,
        }
    }

    pub fn grid_coordinates(&self, point: Point) -> (f64, f64) {
        ((point.x - self.min_x) / self.cell_size, (point.z - self.min_z) / self.cell_size)
    }

    pub fn index_at(&self, point: Point) -> Option<usize> {
        let (u, v) = self.grid_coordinates(point);
        if u < 0.0 || v < 0.0 || u >= self.width as f64 || v >= self.height as f64 {
            return None;
        }
        let x = u.floor() as usize;
        let z = v.floor() as usize;
        Some(z * self.width + x)
    }

    pub fn kind_at(&self, point: Point) -> u8 {
        self.index_at(point).map(|index| self.kinds[index]).unwrap_or(ground::GRASS)
    }

    pub fn is_occupied(&self, point: Point) -> bool {
        self.index_at(point).is_some_and(|index| self.occupied[index])
    }
}

#[derive(Debug, Clone)]
pub struct CompiledBuilding {
    pub id: u32,
    pub obb: OrientedBox,
    pub base_y: f32,
    pub style: u8,
    pub wall_color: [u8; 3],
    pub roof_color: [u8; 3],
    pub seed: u32,
    pub flags: u8,
    pub heights: Vec<u8>,
    pub roof_edges: Vec<u8>,
    pub roof_materials: Vec<u8>,
    pub roof_palette: Vec<u8>,
    pub inferred_height: bool,
}

#[derive(Debug, Clone)]
pub struct CompiledProp {
    pub x: f32,
    pub z: f32,
    pub base_height: f32,
    pub yaw: f32,
    pub kind: u8,
    pub variant: u8,
    pub color_index: u8,
    pub flags: u8,
    pub scale: f32,
}

#[derive(Debug, Default, Clone, Serialize)]
pub struct BuildStats {
    pub building_relations: usize,
    pub building_ways: usize,
    pub rejected_buildings: usize,
    pub inferred_building_heights: usize,
    pub clipped_building_columns: usize,
    pub road_segments_rasterized: usize,
    pub surface_polygons: usize,
    pub source_trees: usize,
    pub source_lamps: usize,
    pub source_benches: usize,
    pub inferred_trees: usize,
    pub inferred_cars: usize,
    pub inferred_lamps: usize,
    pub dropped_props: usize,
    pub warnings: Vec<String>,
}

pub struct RasterOutput {
    pub terrain: TerrainGrid,
    pub buildings: Vec<CompiledBuilding>,
    pub props: Vec<CompiledProp>,
    pub stats: BuildStats,
}

pub struct RasterOptions {
    pub bounds: Bounds,
    pub resolution: f64,
    pub infer_props: bool,
}

struct PolygonFeature {
    polygon: Polygon,
    kind: u8,
    priority: u8,
    source_way: i64,
}

pub fn rasterize(
    data: &SourceData,
    projection: Projection,
    options: &RasterOptions,
) -> RasterOutput {
    let min_x_raw = projection.to_local(options.bounds.west, options.bounds.center().1).x;
    let max_x_raw = projection.to_local(options.bounds.east, options.bounds.center().1).x;
    let min_z_raw = projection.to_local(options.bounds.center().0, options.bounds.north).z;
    let max_z_raw = projection.to_local(options.bounds.center().0, options.bounds.south).z;
    let width = ((max_x_raw - min_x_raw) / options.resolution).ceil().max(1.0) as usize;
    let height = ((max_z_raw - min_z_raw) / options.resolution).ceil().max(1.0) as usize;
    let mut terrain = TerrainGrid {
        width,
        height,
        cell_size: options.resolution,
        min_x: -((width as f64 * options.resolution) * 0.5),
        min_z: -((height as f64 * options.resolution) * 0.5),
        heights: vec![0.0; width * height],
        kinds: vec![ground::GRASS; width * height],
        occupied: vec![false; width * height],
    };
    let mut stats = BuildStats::default();

    let relation_ways = deduplicate_relation_ways(data);
    let mut features: Vec<PolygonFeature> = Vec::new();
    let mut building_relation_ids = HashSet::new();
    for relation in data.relations.values() {
        if relation.tags.get("type").map(String::as_str) != Some("multipolygon") {
            continue;
        }
        let is_building =
            relation.tags.contains_key("building") || relation.tags.contains_key("building:part");
        if is_building {
            building_relation_ids.insert(relation.id);
            stats.building_relations += 1;
        } else if let Some(kind) = classify::ground_kind_for_tags(&relation.tags) {
            let priority = if kind == ground::WATER { 2 } else { 1 };
            for polygon in data.relation_polygons(relation, projection) {
                if polygon.area() > 4.0 {
                    features.push(PolygonFeature {
                        polygon,
                        kind,
                        priority,
                        source_way: relation.id,
                    });
                }
            }
        }
    }

    for way in data.ways.values() {
        if relation_ways.contains(&way.id) {
            continue;
        }
        let closed = way.refs.len() >= 4 && way.refs.first() == way.refs.last();
        if closed {
            if let Some(kind) = classify::ground_kind_for_tags(&way.tags) {
                let priority = if kind == ground::WATER { 2 } else { 1 };
                for polygon in data.way_polygons(way, projection) {
                    if polygon.area() > 4.0 {
                        features.push(PolygonFeature {
                            polygon,
                            kind,
                            priority,
                            source_way: way.id,
                        });
                    }
                }
            }
        }
        if way.tags.contains_key("highway")
            || way.tags.get("railway").is_some_and(|value| value == "rail")
        {
            raster_polyline(
                &mut terrain,
                data,
                way,
                projection,
                &mut stats.road_segments_rasterized,
            );
        }
    }
    features.sort_by_key(|feature| (feature.priority, feature.source_way));
    for feature in &features {
        if feature.kind != ground::COURTYARD {
            raster_polygon(&mut terrain, &feature.polygon, feature.kind);
            stats.surface_polygons += 1;
        }
    }
    for way in data.ways.values() {
        if relation_ways.contains(&way.id) || !has_road_markings(way) {
            continue;
        }
        let points = data.way_points(way, projection);
        raster_road_markings(&mut terrain, &points, classify::road_width(&way.tags));
    }
    raster_crosswalks(data, projection, &mut terrain);

    let mut buildings = Vec::new();
    for relation in data.relations.values() {
        if !building_relation_ids.contains(&relation.id) {
            continue;
        }
        for polygon in data.relation_polygons(relation, projection) {
            add_building(
                &polygon,
                &relation.tags,
                &format!("r{}", relation.id),
                &mut terrain,
                &mut buildings,
                &mut stats,
            );
        }
    }
    for way in data.ways.values() {
        if relation_ways.contains(&way.id)
            || (!way.tags.contains_key("building") && !way.tags.contains_key("building:part"))
        {
            continue;
        }
        stats.building_ways += 1;
        for polygon in data.way_polygons(way, projection) {
            add_building(
                &polygon,
                &way.tags,
                &format!("w{}", way.id),
                &mut terrain,
                &mut buildings,
                &mut stats,
            );
        }
    }
    buildings.sort_by_key(|building| building.id);

    let mut props = Vec::new();
    collect_node_props(data, projection, &terrain, &mut props, &mut stats);
    if options.infer_props {
        infer_props(data, projection, &mut terrain, &mut props, &mut stats);
    }

    RasterOutput { terrain, buildings, props, stats }
}

fn raster_polygon(terrain: &mut TerrainGrid, polygon: &Polygon, kind: u8) {
    if polygon.outer.len() < 3 {
        return;
    }
    let min_x = polygon.outer.iter().map(|point| point.x).fold(f64::INFINITY, f64::min);
    let max_x = polygon.outer.iter().map(|point| point.x).fold(f64::NEG_INFINITY, f64::max);
    let min_z = polygon.outer.iter().map(|point| point.z).fold(f64::INFINITY, f64::min);
    let max_z = polygon.outer.iter().map(|point| point.z).fold(f64::NEG_INFINITY, f64::max);
    let x0 = ((min_x - terrain.min_x) / terrain.cell_size).floor().max(0.0) as usize;
    let x1 = (((max_x - terrain.min_x) / terrain.cell_size).ceil() as usize).min(terrain.width);
    let z0 = ((min_z - terrain.min_z) / terrain.cell_size).floor().max(0.0) as usize;
    let z1 = (((max_z - terrain.min_z) / terrain.cell_size).ceil() as usize).min(terrain.height);
    for z in z0..z1 {
        for x in x0..x1 {
            let point = terrain.cell_center(x, z);
            if polygon.contains(point) {
                terrain.kinds[z * terrain.width + x] = kind;
            }
        }
    }
}

fn raster_polyline(
    terrain: &mut TerrainGrid,
    data: &SourceData,
    way: &SourceWay,
    projection: Projection,
    counter: &mut usize,
) {
    let is_rail = way.tags.get("railway").is_some_and(|value| value == "rail")
        && !way.tags.contains_key("highway");
    let kind = if is_rail {
        ground::RAIL
    } else {
        classify::ground_kind_for_tags(&way.tags).unwrap_or(ground::ASPHALT)
    };
    let half_width = if is_rail { 2.0 } else { classify::road_width(&way.tags) * 0.5 };
    let points = data.way_points(way, projection);
    for (a, b) in points.iter().zip(points.iter().skip(1)) {
        if a.distance(*b) < 0.05 {
            continue;
        }
        let min_x = a.x.min(b.x) - half_width - terrain.cell_size;
        let max_x = a.x.max(b.x) + half_width + terrain.cell_size;
        let min_z = a.z.min(b.z) - half_width - terrain.cell_size;
        let max_z = a.z.max(b.z) + half_width + terrain.cell_size;
        let x0 = ((min_x - terrain.min_x) / terrain.cell_size).floor().max(0.0) as usize;
        let x1 = (((max_x - terrain.min_x) / terrain.cell_size).ceil() as usize).min(terrain.width);
        let z0 = ((min_z - terrain.min_z) / terrain.cell_size).floor().max(0.0) as usize;
        let z1 =
            (((max_z - terrain.min_z) / terrain.cell_size).ceil() as usize).min(terrain.height);
        for z in z0..z1 {
            for x in x0..x1 {
                let point = terrain.cell_center(x, z);
                if point_segment_distance(point, *a, *b).distance
                    <= half_width + terrain.cell_size * 0.4
                {
                    terrain.kinds[z * terrain.width + x] = kind;
                }
            }
        }
        *counter += 1;
    }
}

fn has_road_markings(way: &SourceWay) -> bool {
    if way.tags.get("lane_markings").is_some_and(|value| value == "no")
        || way.tags.get("lanes").is_some_and(|value| value == "1")
    {
        return false;
    }
    matches!(
        way.tags.get("highway").map(String::as_str).unwrap_or(""),
        "primary"
            | "secondary"
            | "tertiary"
            | "residential"
            | "unclassified"
            | "motorway"
            | "trunk"
    )
}

fn raster_road_markings(terrain: &mut TerrainGrid, points: &[Point], width: f64) {
    if points.len() < 2 || width < 6.0 {
        return;
    }
    let step = (terrain.cell_size * 0.45).clamp(0.12, 0.28);
    let mut travelled = 0.0;
    for (a, b) in points.iter().zip(points.iter().skip(1)) {
        let length = a.distance(*b);
        if length < 0.05 {
            continue;
        }
        let ux = (b.x - a.x) / length;
        let uz = (b.z - a.z) / length;
        let mut along = 0.0;
        while along < length {
            let distance = travelled + along;
            let phase = (distance - 1.0).rem_euclid(7.0);
            if distance >= 1.0 && phase < 2.8 {
                let point = Point { x: a.x + ux * along, z: a.z + uz * along };
                paint_cell(terrain, point, ground::MARKING);
            }
            along += step;
        }
        travelled += length;
    }
}

fn paint_cell(terrain: &mut TerrainGrid, point: Point, kind: u8) {
    let (u, v) = terrain.grid_coordinates(point);
    if u < 0.0 || v < 0.0 || u >= terrain.width as f64 || v >= terrain.height as f64 {
        return;
    }
    let x = u.floor() as usize;
    let z = v.floor() as usize;
    let index = z * terrain.width + x;
    if terrain.kinds[index] == ground::ASPHALT {
        terrain.kinds[index] = kind;
    }
}

fn raster_crosswalks(data: &SourceData, projection: Projection, terrain: &mut TerrainGrid) {
    for node in data.nodes.values() {
        if !node.tags.get("highway").is_some_and(|value| value == "crossing") {
            continue;
        }
        let point = projection.to_local(node.lon, node.lat);
        let mut nearest: Option<(Point, Point, f64, f64, f64)> = None;
        for way in data.ways.values() {
            if !matches!(
                way.tags.get("highway").map(String::as_str).unwrap_or(""),
                "primary"
                    | "secondary"
                    | "tertiary"
                    | "residential"
                    | "unclassified"
                    | "service"
                    | "motorway"
                    | "trunk"
                    | "living_street"
            ) {
                continue;
            }
            let contains_crossing = way.refs.contains(&node.id);
            let width = classify::road_width(&way.tags);
            let points = data.way_points(way, projection);
            for (a, b) in points.iter().zip(points.iter().skip(1)) {
                let result = point_segment_distance(point, *a, *b);
                let score = result.distance + if contains_crossing { 0.0 } else { 1000.0 };
                if nearest.is_none_or(|current| score < current.4) {
                    nearest = Some((*a, *b, result.distance, width, score));
                }
            }
        }
        let Some((a, b, distance, width, _)) = nearest else { continue };
        if distance > 12.0 {
            continue;
        }
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let length = dx.hypot(dz);
        if length < 0.01 {
            continue;
        }
        let ux = dx / length;
        let uz = dz / length;
        let px = -uz;
        let pz = ux;
        let half_width = (width * 0.5 - 0.6).max(1.0);
        let mut across = -half_width;
        while across <= half_width + 0.01 {
            for along in -7..=7 {
                for stripe_width in -1..=1 {
                    let u = along as f64 * 0.2;
                    let v = across + stripe_width as f64 * 0.16;
                    let position =
                        Point { x: point.x + ux * u + px * v, z: point.z + uz * u + pz * v };
                    paint_cell(terrain, position, ground::MARKING);
                }
            }
            across += 0.9;
        }
    }
}

fn roof_material(spec: &classify::BuildingSpec, seed: u32) -> u8 {
    let [red, green, blue] = spec.roof_color.map(f64::from);
    if blue > red * 1.08 {
        return 8;
    }
    if green > red * 1.05 && green > blue * 0.9 {
        return if seed & 1 == 0 { 3 } else { 7 };
    }
    if red > green * 1.25 {
        return (seed % 2) as u8;
    }
    let luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    if (red - green).abs() < 24.0 && (green - blue).abs() < 24.0 {
        return if luminance > 175.0 {
            4
        } else if luminance > 115.0 {
            5
        } else {
            6
        };
    }
    match spec.style {
        classify::style::HALL | classify::style::OFFICE | classify::style::GLASS => {
            5 + (seed % 2) as u8
        }
        classify::style::CHURCH => 2,
        _ => (seed % 3) as u8,
    }
}

fn add_building(
    polygon: &Polygon,
    tags: &Tags,
    identity: &str,
    terrain: &mut TerrainGrid,
    buildings: &mut Vec<CompiledBuilding>,
    stats: &mut BuildStats,
) {
    if polygon.area() < 12.0 {
        stats.rejected_buildings += 1;
        return;
    }
    let Some(obb) = crate::geo::oriented_box(&polygon.outer) else {
        stats.rejected_buildings += 1;
        return;
    };
    if obb.nx > 512 || obb.nz > 512 {
        stats.warnings.push(format!("{identity}: footprint exceeds 512 m local grid; skipped"));
        stats.rejected_buildings += 1;
        return;
    }
    let spec = classify::building_spec(tags, identity);
    if spec.inferred_height {
        stats.inferred_building_heights += 1;
    }
    let seed = classify::stable_seed(identity);
    let roof_material = roof_material(&spec, seed);
    let mut heights = vec![0u8; obb.nx * obb.nz];
    let mut roof_edges = vec![0u8; obb.nx * obb.nz * 4];
    let roof_materials = vec![roof_material; obb.nx * obb.nz];
    for v in 0..obb.nz {
        for u in 0..obb.nx {
            let world = obb.world_of(u as f64 + 0.5, v as f64 + 0.5);
            if !polygon.contains(world) {
                continue;
            }
            let wall = spec.wall_height.round().clamp(1.0, 255.0) as u8;
            let corners = [
                roof_offset(&spec, u as f64, v as f64, obb.nx as f64, obb.nz as f64),
                roof_offset(&spec, u as f64 + 1.0, v as f64, obb.nx as f64, obb.nz as f64),
                roof_offset(&spec, u as f64, v as f64 + 1.0, obb.nx as f64, obb.nz as f64),
                roof_offset(&spec, u as f64 + 1.0, v as f64 + 1.0, obb.nx as f64, obb.nz as f64),
            ];
            let cell = v * obb.nx + u;
            let mut minimum = u8::MAX;
            for (edge, offset) in corners.into_iter().enumerate() {
                let value = (offset * 4.0).round().clamp(0.0, 255.0) as u8;
                minimum = minimum.min(value);
                roof_edges[cell * 4 + edge] = value;
            }
            heights[cell] = wall.saturating_add(minimum >> 2);
            if u16::from(wall) + u16::from(minimum >> 2) > 255 {
                stats.clipped_building_columns += 1;
            }
            let (gx, gz) = (
                (world.x - terrain.min_x) / terrain.cell_size,
                (world.z - terrain.min_z) / terrain.cell_size,
            );
            let ix = gx.floor() as isize;
            let iz = gz.floor() as isize;
            for dz in -2..=2 {
                for dx in -2..=2 {
                    let xx = ix + dx;
                    let zz = iz + dz;
                    if xx >= 0
                        && zz >= 0
                        && (xx as usize) < terrain.width
                        && (zz as usize) < terrain.height
                    {
                        let px = terrain.min_x + (xx as f64 + 0.5) * terrain.cell_size;
                        let pz = terrain.min_z + (zz as f64 + 0.5) * terrain.cell_size;
                        let point = Point { x: px, z: pz };
                        if polygon.contains(point) {
                            let index = zz as usize * terrain.width + xx as usize;
                            terrain.occupied[index] = true;
                            if terrain.kinds[index] == ground::WATER {
                                terrain.kinds[index] = ground::PAVEMENT;
                            }
                        }
                    }
                }
            }
        }
    }
    if !heights.iter().any(|height| *height > 0) {
        stats.rejected_buildings += 1;
        return;
    }
    let base_y = sample_height(terrain, obb.origin);
    let id = u32::try_from(buildings.len() + 1).unwrap_or(u32::MAX);
    buildings.push(CompiledBuilding {
        id,
        obb,
        base_y: base_y as f32,
        style: spec.style,
        wall_color: reference_colour(spec.color, 0.75, seed as usize),
        roof_color: reference_colour(ROOF_COLOURS[roof_material as usize], 0.85, seed as usize),
        seed,
        flags: 1,
        heights,
        roof_edges,
        roof_materials,
        roof_palette: ROOF_COLOURS
            .iter()
            .flat_map(|color| reference_colour(*color, 0.85, seed as usize))
            .collect(),
        inferred_height: spec.inferred_height,
    });
}

fn roof_offset(spec: &classify::BuildingSpec, u: f64, v: f64, nx: f64, nz: f64) -> f64 {
    if spec.roof_height <= 0.0 || spec.roof_shape == RoofShape::Flat {
        return 0.0;
    }
    let along_x = nx >= nz;
    let cross = if along_x { (v / nz - 0.5).abs() * 2.0 } else { (u / nx - 0.5).abs() * 2.0 };
    let value = match spec.roof_shape {
        RoofShape::Flat => 0.0,
        RoofShape::Gabled => (1.0 - cross).max(0.0),
        RoofShape::Skillion => (v / nz).clamp(0.0, 1.0),
        RoofShape::Hipped | RoofShape::Pyramidal => {
            let edge = (u / nx).min(1.0 - u / nx).min(v / nz).min(1.0 - v / nz) * 2.0;
            (edge * (nx.min(nz) / nx.max(nz))).clamp(0.0, 1.0)
        }
    };
    spec.roof_height * value
}

pub fn sample_height(terrain: &TerrainGrid, point: Point) -> f64 {
    let (u, v) = terrain.grid_coordinates(point);
    let u = (u - 0.5).clamp(0.0, terrain.width.saturating_sub(1) as f64);
    let v = (v - 0.5).clamp(0.0, terrain.height.saturating_sub(1) as f64);
    let x0 = u.floor() as usize;
    let z0 = v.floor() as usize;
    let x1 = (x0 + 1).min(terrain.width - 1);
    let z1 = (z0 + 1).min(terrain.height - 1);
    let tx = u - x0 as f64;
    let tz = v - z0 as f64;
    let h00 = terrain.heights[z0 * terrain.width + x0] as f64;
    let h10 = terrain.heights[z0 * terrain.width + x1] as f64;
    let h01 = terrain.heights[z1 * terrain.width + x0] as f64;
    let h11 = terrain.heights[z1 * terrain.width + x1] as f64;
    (h00 * (1.0 - tx) + h10 * tx) * (1.0 - tz) + (h01 * (1.0 - tx) + h11 * tx) * tz
}

fn collect_node_props(
    data: &SourceData,
    projection: Projection,
    terrain: &TerrainGrid,
    props: &mut Vec<CompiledProp>,
    stats: &mut BuildStats,
) {
    for node in data.nodes.values() {
        if node.tags.is_empty() {
            continue;
        }
        let point = projection.to_local(node.lon, node.lat);
        if point.x < terrain.min_x
            || point.z < terrain.min_z
            || point.x >= terrain.min_x + terrain.width as f64 * terrain.cell_size
            || point.z >= terrain.min_z + terrain.height as f64 * terrain.cell_size
        {
            continue;
        }
        if terrain.is_occupied(point) {
            continue;
        }
        let seed = classify::stable_seed(&format!("n{}", node.id));
        let base_height = sample_height(terrain, point) as f32;
        let yaw = (hash_random(seed, 1) * std::f64::consts::TAU) as f32;
        if node.tags.get("natural").is_some_and(|value| value == "tree") {
            let mut height = node
                .tags
                .get("height")
                .and_then(|value| classify::parse_length(value))
                .unwrap_or_else(|| 8.0 + hash_random(seed, 2) * 8.0);
            if height > 8.0 {
                height = 8.0 + (height - 8.0) * 0.34;
            }
            let tagged_diameter =
                ["diameter_crown", "crown:diameter", "diameter"].iter().find_map(|key| {
                    node.tags.get(*key).and_then(|value| classify::parse_length(value))
                });
            let variation = 0.8 + hash_random(seed, 4) * 0.42;
            let mut radius = tagged_diameter.map_or(height * 0.24, |diameter| diameter * 0.5);
            radius = radius.clamp(height * 0.2, (height * 0.45).min(5.2));
            if height < 3.6 {
                radius = radius.clamp(1.2, 2.2);
            }
            let horizontal = radius * variation;
            props.push(CompiledProp {
                x: point.x as f32,
                z: point.z as f32,
                base_height: base_height - 0.12,
                yaw,
                kind: 1,
                variant: ((seed % 6) + ((seed >> 3) & 1) * 16) as u8,
                color_index: (horizontal * 4.0).round().clamp(1.0, 255.0) as u8,
                flags: 15,
                scale: (height * variation) as f32,
            });
            stats.source_trees += 1;
        } else if node.tags.get("highway").is_some_and(|value| value == "street_lamp") {
            props.push(CompiledProp {
                x: point.x as f32,
                z: point.z as f32,
                base_height,
                yaw,
                kind: 3,
                variant: 0,
                color_index: 0,
                flags: 0,
                scale: 1.0,
            });
            stats.source_lamps += 1;
        } else if node.tags.get("amenity").is_some_and(|value| value == "bench") {
            props.push(CompiledProp {
                x: point.x as f32,
                z: point.z as f32,
                base_height,
                yaw,
                kind: 4,
                variant: 0,
                color_index: 0,
                flags: 0,
                scale: 1.0,
            });
            stats.source_benches += 1;
        }
    }
}

fn parking_yaw(obb: &OrientedBox) -> f64 {
    obb.sin.atan2(obb.cos)
}

fn infer_props(
    data: &SourceData,
    projection: Projection,
    terrain: &mut TerrainGrid,
    props: &mut Vec<CompiledProp>,
    stats: &mut BuildStats,
) {
    let mut parking_count = 0usize;
    let mut lamp_count = 0usize;
    let mut prop_cells: HashMap<(i32, i32), Vec<usize>> = HashMap::new();
    for (index, prop) in props.iter().enumerate() {
        prop_cells
            .entry(((prop.x / 4.0).floor() as i32, (prop.z / 4.0).floor() as i32))
            .or_default()
            .push(index);
    }
    for way in data.ways.values() {
        if way.tags.get("amenity").is_some_and(|value| value == "parking") {
            for polygon in data.way_polygons(way, projection) {
                raster_parking_stall_lines(terrain, &polygon);
                let Some(obb) = crate::geo::oriented_box(&polygon.outer) else { continue };
                if obb.nx > 512 || obb.nz > 512 {
                    continue;
                }
                let mut row = 0u32;
                let mut row_start = 1.0;
                while row_start + 3.1 < obb.nz as f64 - 1.0 && parking_count < 20_000 {
                    let v = row_start + 3.1;
                    let mut u = 1.55;
                    while u < obb.nx as f64 - 1.0 && parking_count < 20_000 {
                        let seed = classify::stable_seed(&format!(
                            "parking-{}-{}-{}",
                            way.id, row, u as u32
                        ));
                        let world = obb.world_of(
                            u + (hash_random(seed, 4) - 0.5) * 0.12,
                            v + (hash_random(seed, 5) - 0.5) * 0.12,
                        );
                        let cell = ((world.x / 4.0).floor() as i32, (world.z / 4.0).floor() as i32);
                        let mut too_close = false;
                        for cz in cell.1 - 1..=cell.1 + 1 {
                            for cx in cell.0 - 1..=cell.0 + 1 {
                                if let Some(indices) = prop_cells.get(&(cx, cz)) {
                                    too_close |= indices.iter().any(|index| {
                                        let other = &props[*index];
                                        (other.x as f64 - world.x).hypot(other.z as f64 - world.z)
                                            < 2.15
                                    });
                                }
                            }
                        }
                        if polygon.contains(world)
                            && !terrain.is_occupied(world)
                            && !too_close
                            && hash_random(seed, 3) < 0.58
                        {
                            let angle = parking_yaw(&obb) + (hash_random(seed, 6) - 0.5) * 0.04;
                            let index = props.len();
                            props.push(CompiledProp {
                                x: world.x as f32,
                                z: world.z as f32,
                                base_height: sample_height(terrain, world) as f32,
                                yaw: angle as f32,
                                kind: 2,
                                variant: (seed % 5) as u8,
                                color_index: ((seed >> 4) % 8) as u8,
                                flags: 1,
                                scale: 1.0,
                            });
                            prop_cells.entry(cell).or_default().push(index);
                            parking_count += 1;
                        }
                        u += 3.1;
                    }
                    row += 1;
                    row_start += 6.2;
                }
                stats.inferred_cars = parking_count;
            }
        }
        let Some(highway) = way.tags.get("highway").map(String::as_str) else { continue };
        if !matches!(highway, "primary" | "secondary" | "tertiary" | "residential" | "unclassified")
            || lamp_count >= 15_000
        {
            continue;
        }
        let points = data.way_points(way, projection);
        let width = classify::road_width(&way.tags);
        for (a, b) in points.iter().zip(points.iter().skip(1)) {
            let length = a.distance(*b);
            if length < 20.0 || lamp_count >= 15_000 {
                continue;
            }
            let steps = (length / 36.0).floor().max(1.0) as usize;
            for step in 1..=steps {
                if lamp_count >= 15_000 {
                    break;
                }
                let t = step as f64 / (steps as f64 + 1.0);
                let dx = b.x - a.x;
                let dz = b.z - a.z;
                let length_xz = dx.hypot(dz).max(0.001);
                let side = if step % 2 == 0 { 1.0 } else { -1.0 };
                let offset = side * (width * 0.5 + 1.0);
                let point = Point {
                    x: a.x + dx * t - dz / length_xz * offset,
                    z: a.z + dz * t + dx / length_xz * offset,
                };
                if point.x <= terrain.min_x
                    || point.z <= terrain.min_z
                    || point.x >= terrain.min_x + terrain.width as f64 * terrain.cell_size
                    || point.z >= terrain.min_z + terrain.height as f64 * terrain.cell_size
                    || terrain.is_occupied(point)
                {
                    continue;
                }
                props.push(CompiledProp {
                    x: point.x as f32,
                    z: point.z as f32,
                    base_height: sample_height(terrain, point) as f32,
                    yaw: (-dx).atan2(-dz) as f32,
                    kind: 3,
                    variant: 0,
                    color_index: 0,
                    flags: 1,
                    scale: 1.0,
                });
                lamp_count += 1;
            }
        }
        stats.inferred_lamps = lamp_count;
    }
    // Keep props deterministic and bound their count even on dense parking-heavy extracts.
    if props.len() > 60_000 {
        stats.dropped_props = props.len() - 60_000;
        props.truncate(60_000);
    }
}

fn raster_parking_stall_lines(terrain: &mut TerrainGrid, polygon: &Polygon) {
    if polygon.outer.is_empty() {
        return;
    }
    let Some(obb) = crate::geo::oriented_box(&polygon.outer) else { return };
    if obb.nx > 512 || obb.nz > 512 {
        return;
    }
    let mut v = 1.0;
    while v < obb.nz as f64 - 1.0 {
        let mut u = 0.0;
        while u < obb.nx as f64 {
            let end = (v + 6.2).min(obb.nz as f64);
            let steps = ((end - v) / 0.35).ceil().max(1.0) as usize;
            for step in 0..=steps {
                let point = obb.world_of(u, v + (end - v) * step as f64 / steps as f64);
                let (gx, gz) = terrain.grid_coordinates(point);
                if gx >= 0.0
                    && gz >= 0.0
                    && (gx as usize) < terrain.width
                    && (gz as usize) < terrain.height
                {
                    let index = (gz as usize) * terrain.width + gx as usize;
                    if terrain.kinds[index] == ground::PARKING {
                        terrain.kinds[index] = ground::MARKING;
                    }
                }
            }
            u += 3.1;
        }
        v += 6.2;
    }
}

pub fn spawns(terrain: &TerrainGrid, count: usize) -> Vec<(f64, f64, f64)> {
    let mut road_candidates = Vec::new();
    let mut open_candidates = Vec::new();
    for z in 4..terrain.height.saturating_sub(4) {
        for x in 4..terrain.width.saturating_sub(4) {
            if (x + z) % 2 != 0 {
                continue;
            }
            let point = terrain.cell_center(x, z);
            if terrain.occupied[z * terrain.width + x]
                || terrain.kinds[z * terrain.width + x] == ground::WATER
            {
                continue;
            }
            if matches!(
                terrain.kinds[z * terrain.width + x],
                ground::ASPHALT | ground::PARKING | ground::PLAZA
            ) {
                road_candidates.push(point);
            } else {
                open_candidates.push(point);
            }
        }
    }
    let mut candidates = road_candidates;
    if candidates.len() < count.max(8) {
        candidates.extend(open_candidates);
    }
    candidates.sort_by(|a, b| {
        (a.x * a.x + a.z * a.z)
            .total_cmp(&(b.x * b.x + b.z * b.z))
            .then(a.x.total_cmp(&b.x))
            .then(a.z.total_cmp(&b.z))
    });
    let mut chosen: Vec<Point> = Vec::new();
    if candidates.is_empty() {
        chosen.push(Point { x: -20.0, z: -20.0 });
        chosen.push(Point { x: 20.0, z: 20.0 });
    } else {
        let first = candidates[0];
        chosen.push(first);
        for _ in 1..count {
            let next = candidates
                .iter()
                .max_by(|a, b| {
                    let da = chosen
                        .iter()
                        .map(|point| point.distance(**a))
                        .fold(f64::INFINITY, f64::min);
                    let db = chosen
                        .iter()
                        .map(|point| point.distance(**b))
                        .fold(f64::INFINITY, f64::min);
                    da.total_cmp(&db).then(b.x.total_cmp(&a.x)).then(b.z.total_cmp(&a.z))
                })
                .copied()
                .unwrap_or(first);
            chosen.push(next);
        }
    }
    (0..chosen.len())
        .map(|index| {
            let next = chosen[(index + 1) % chosen.len()];
            let current = chosen[index];
            (current.x, current.z, (next.x - current.x).atan2(next.z - current.z))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn road_dashes_keep_their_phase_across_way_segments() {
        let width = 32;
        let height = 8;
        let mut terrain = TerrainGrid {
            width,
            height,
            cell_size: 1.0,
            min_x: -16.0,
            min_z: -4.0,
            heights: vec![0.0; width * height],
            kinds: vec![ground::ASPHALT; width * height],
            occupied: vec![false; width * height],
        };
        let points =
            [Point { x: -10.0, z: 0.0 }, Point { x: 0.0, z: 0.0 }, Point { x: 10.0, z: 0.0 }];
        raster_road_markings(&mut terrain, &points, 8.0);
        assert_eq!(terrain.kind_at(Point { x: 0.25, z: 0.0 }), ground::MARKING);
        assert_eq!(terrain.kind_at(Point { x: 1.25, z: 0.0 }), ground::ASPHALT);
    }

    #[test]
    fn parking_yaw_aligns_vehicle_forward_with_stall_depth() {
        let angle = std::f64::consts::FRAC_PI_4;
        let obb = OrientedBox {
            origin: Point::default(),
            nx: 30,
            nz: 20,
            cos: angle.cos(),
            sin: angle.sin(),
        };
        let yaw = parking_yaw(&obb);
        let forward = Point { x: -yaw.sin(), z: -yaw.cos() };
        let depth = Point { x: obb.sin, z: obb.cos };
        assert!((forward.x * depth.x + forward.z * depth.z + 1.0).abs() < 1e-12);
    }
}
