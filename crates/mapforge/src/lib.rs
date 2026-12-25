pub mod atp1;
pub mod classify;
pub mod fetch;
pub mod geo;
pub mod lmr1;
pub mod osm;
pub mod pack;
pub mod raster;
pub mod reference;
pub mod spawns_type;

use std::path::{Path, PathBuf};

use geo::{Bounds, Projection};
use pack::{PackInput, write_map_pack};
use raster::{RasterOptions, spawns};
use serde::Serialize;

#[derive(Debug, Clone)]
pub struct BakeOptions {
    pub input: PathBuf,
    pub output: PathBuf,
    pub id: String,
    pub name: String,
    pub bounds: Bounds,
    pub resolution: f64,
    pub seed: u32,
    pub infer_props: bool,
    pub generated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BakeSummary {
    pub id: String,
    pub output: PathBuf,
    pub buildings: usize,
    pub props: usize,
    pub terrain_width: usize,
    pub terrain_height: usize,
}

pub fn bake(options: &BakeOptions) -> Result<BakeSummary, String> {
    let bounds = options.bounds.validate()?;
    if !matches!(options.resolution, 0.5 | 1.0 | 2.0) {
        return Err("resolution must be 0.5, 1, or 2 metres".into());
    }
    let metadata =
        std::fs::metadata(&options.input).map_err(|error| format!("cannot stat input: {error}"))?;
    if metadata.len() > 512 * 1024 * 1024 {
        return Err("input exceeds 512 MB safety limit; use a smaller bbox extract".into());
    }
    let data = osm::load_osm(&options.input, bounds)?;
    let projection = Projection::for_bounds(bounds);
    let output = raster::rasterize(
        &data,
        projection,
        &RasterOptions { bounds, resolution: options.resolution, infer_props: options.infer_props },
    );
    let spawn_count = 6.min((output.terrain.width * output.terrain.height).max(4) / 100).max(2);
    let chosen_spawns = spawns(&output.terrain, spawn_count);
    let stats = output.stats;
    let input = PackInput {
        id: options.id.clone(),
        name: options.name.clone(),
        seed: options.seed,
        bounds,
        resolution: options.resolution,
        generated_at: options.generated_at.clone(),
        stats,
        node_count: data.nodes.len(),
        way_count: data.ways.len(),
        relation_count: data.relations.len(),
        spawns: chosen_spawns,
        attribution: None,
        reference_ground: false,
    };
    write_map_pack(&options.output, &output.terrain, &output.buildings, &output.props, &input)?;
    Ok(BakeSummary {
        id: options.id.clone(),
        output: options.output.clone(),
        buildings: output.buildings.len(),
        props: output.props.len(),
        terrain_width: output.terrain.width,
        terrain_height: output.terrain.height,
    })
}

pub fn parse_bbox(text: &str) -> Result<Bounds, String> {
    let values: Vec<f64> = text
        .split(',')
        .map(|value| {
            value.trim().parse::<f64>().map_err(|_| format!("invalid bbox number {value}"))
        })
        .collect::<Result<_, _>>()?;
    if values.len() != 4 {
        return Err("bbox must contain west,south,east,north".into());
    }
    Bounds { west: values[0], south: values[1], east: values[2], north: values[3] }.validate()
}

pub fn bounds_from_center(text: &str, radius_metres: f64) -> Result<Bounds, String> {
    let values: Vec<f64> = text
        .split(',')
        .map(|value| {
            value.trim().parse::<f64>().map_err(|_| format!("invalid center number {value}"))
        })
        .collect::<Result<_, _>>()?;
    if values.len() != 2 || radius_metres <= 0.0 || radius_metres > 5_000.0 {
        return Err("center must be lon,lat and radius must be in (0, 5000] metres".into());
    }
    let lon = values[0];
    let lat = values[1];
    let dlat = radius_metres / 110_574.0;
    let dlon = radius_metres / (111_320.0 * lat.to_radians().cos().max(0.01));
    Bounds { west: lon - dlon, south: lat - dlat, east: lon + dlon, north: lat + dlat }.validate()
}

pub fn ensure_parent(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("cannot create {}: {error}", parent.display()))?;
    }
    Ok(())
}
