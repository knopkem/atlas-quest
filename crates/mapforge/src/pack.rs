use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use chrono::Utc;
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::geo::Bounds;
use crate::raster::{BuildStats, CompiledBuilding, CompiledProp, TerrainGrid};
use crate::spawns_type::Spawn;

const FORMAT_VERSION: u32 = 1;
const GENERATOR_VERSION: &str = env!("CARGO_PKG_VERSION");
const TERRAIN_CHUNK_CELLS: usize = 64;
const ASSET_CHUNK_METRES: u32 = 128;

#[derive(Debug, Clone)]
pub struct AttributionInput {
    pub sources: Vec<String>,
    pub attribution: String,
    pub license_urls: Vec<String>,
    pub notes: String,
}

#[derive(Debug, Clone)]
pub struct PackInput {
    pub id: String,
    pub name: String,
    pub seed: u32,
    pub bounds: Bounds,
    pub resolution: f64,
    pub generated_at: Option<String>,
    pub stats: BuildStats,
    pub node_count: usize,
    pub way_count: usize,
    pub relation_count: usize,
    pub spawns: Vec<(f64, f64, f64)>,
    pub attribution: Option<AttributionInput>,
    pub reference_ground: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct BoundsJson {
    west: f64,
    south: f64,
    east: f64,
    north: f64,
    center_lon: f64,
    center_lat: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProjectionJson {
    name: &'static str,
    center_lon: f64,
    center_lat: f64,
    equatorial_radius_metres: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorldJson {
    min_x: f64,
    min_z: f64,
    width: f64,
    depth: f64,
    min_height: f32,
    max_height: f32,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ChunkRef {
    x: usize,
    z: usize,
    path: String,
    byte_length: usize,
    sha256: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AssetChunkRef {
    path: String,
    byte_length: usize,
    sha256: String,
    count: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerrainJson {
    cell_size: f64,
    width: usize,
    height: usize,
    chunk_cells: usize,
    chunks: Vec<ChunkRef>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct AssetGroupJson {
    chunk_size_metres: u32,
    total_count: usize,
    chunks: Vec<AssetChunkRef>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ManifestJson {
    format_version: u32,
    generator_version: &'static str,
    id: String,
    name: String,
    generated_at: String,
    content_hash: String,
    seed: u32,
    bounds: BoundsJson,
    projection: ProjectionJson,
    world: WorldJson,
    terrain: TerrainJson,
    buildings: AssetGroupJson,
    props: AssetGroupJson,
    spawns: Vec<Spawn>,
    attribution_file: &'static str,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    features: Option<FeaturesJson>,
}

#[derive(Debug, Serialize)]
struct AttributionJson {
    sources: Vec<String>,
    attribution: String,
    license_urls: Vec<String>,
    notes: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct FeaturesJson {
    reference_ground: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ReportJson {
    format_version: u32,
    map_id: String,
    node_count: usize,
    way_count: usize,
    relation_count: usize,
    building_count: usize,
    prop_count: usize,
    stats: BuildStats,
}

fn put_u16(buffer: &mut Vec<u8>, value: u16) {
    buffer.extend_from_slice(&value.to_le_bytes());
}

fn put_u32(buffer: &mut Vec<u8>, value: u32) {
    buffer.extend_from_slice(&value.to_le_bytes());
}

fn put_f32(buffer: &mut Vec<u8>, value: f32) {
    buffer.extend_from_slice(&value.to_le_bytes());
}

fn digest_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn write_file(root: &Path, relative: &str, bytes: &[u8]) -> io::Result<()> {
    let path = root.join(relative);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(path, bytes)
}

fn write_json<T: Serialize>(root: &Path, relative: &str, value: &T) -> io::Result<()> {
    let mut bytes = serde_json::to_vec_pretty(value).map_err(io::Error::other)?;
    bytes.push(b'\n');
    write_file(root, relative, &bytes)
}

fn build_terrain_chunks(terrain: &TerrainGrid, stage: &Path) -> io::Result<Vec<ChunkRef>> {
    let mut refs = Vec::new();
    for cz in 0..terrain.height.div_ceil(TERRAIN_CHUNK_CELLS) {
        for cx in 0..terrain.width.div_ceil(TERRAIN_CHUNK_CELLS) {
            let start_x = cx * TERRAIN_CHUNK_CELLS;
            let start_z = cz * TERRAIN_CHUNK_CELLS;
            let width = TERRAIN_CHUNK_CELLS.min(terrain.width - start_x);
            let height = TERRAIN_CHUNK_CELLS.min(terrain.height - start_z);
            let mut buffer = Vec::with_capacity(12 + width * height * 3);
            buffer.extend_from_slice(b"TRN1");
            put_u16(&mut buffer, 1);
            put_u16(&mut buffer, width as u16);
            put_u16(&mut buffer, height as u16);
            put_u16(&mut buffer, 0);
            for z in 0..height {
                for x in 0..width {
                    let value = terrain.heights[(start_z + z) * terrain.width + start_x + x];
                    let quantized =
                        (value * 4.0).round().clamp(f32::from(i16::MIN), f32::from(i16::MAX))
                            as i16;
                    buffer.extend_from_slice(&quantized.to_le_bytes());
                }
            }
            for z in 0..height {
                for x in 0..width {
                    buffer.push(terrain.kinds[(start_z + z) * terrain.width + start_x + x]);
                }
            }
            let path = format!("terrain/{cx}-{cz}.bin");
            write_file(stage, &path, &buffer)?;
            refs.push(ChunkRef {
                x: cx,
                z: cz,
                path,
                byte_length: buffer.len(),
                sha256: digest_hex(&buffer),
            });
        }
    }
    Ok(refs)
}

fn building_chunk_key(building: &CompiledBuilding, terrain: &TerrainGrid) -> (i64, i64) {
    let x =
        ((building.obb.origin.x - terrain.min_x) / f64::from(ASSET_CHUNK_METRES)).floor() as i64;
    let z =
        ((building.obb.origin.z - terrain.min_z) / f64::from(ASSET_CHUNK_METRES)).floor() as i64;
    (x.max(0), z.max(0))
}

fn build_building_chunks(
    buildings: &[CompiledBuilding],
    terrain: &TerrainGrid,
    stage: &Path,
) -> io::Result<Vec<AssetChunkRef>> {
    let mut groups: BTreeMap<(i64, i64), Vec<&CompiledBuilding>> = BTreeMap::new();
    for building in buildings {
        groups.entry(building_chunk_key(building, terrain)).or_default().push(building);
    }
    let mut refs = Vec::new();
    let mut serial = 0usize;
    for records in groups.into_values() {
        for part in records.chunks(60_000) {
            let mut buffer = Vec::new();
            buffer.extend_from_slice(b"BLD1");
            put_u16(&mut buffer, 1);
            put_u16(&mut buffer, part.len() as u16);
            for building in part {
                put_u32(&mut buffer, building.id);
                put_f32(&mut buffer, building.obb.origin.x as f32);
                put_f32(&mut buffer, building.obb.origin.z as f32);
                put_f32(&mut buffer, building.obb.cos as f32);
                put_f32(&mut buffer, building.obb.sin as f32);
                put_u16(&mut buffer, building.obb.nx as u16);
                put_u16(&mut buffer, building.obb.nz as u16);
                put_f32(&mut buffer, building.base_y);
                buffer.push(building.style);
                buffer.extend_from_slice(&building.wall_color);
                buffer.extend_from_slice(&building.roof_color);
                buffer.push(building.flags);
                put_u32(&mut buffer, building.seed);
                buffer.extend_from_slice(&building.heights);
                if building.flags & 1 != 0 {
                    buffer.extend_from_slice(&building.roof_edges);
                    buffer.extend_from_slice(&building.roof_materials);
                    buffer.extend_from_slice(&building.roof_palette);
                }
            }
            let path = format!("buildings/part-{serial}.bin");
            write_file(stage, &path, &buffer)?;
            refs.push(AssetChunkRef {
                path,
                byte_length: buffer.len(),
                sha256: digest_hex(&buffer),
                count: part.len(),
            });
            serial += 1;
        }
    }
    Ok(refs)
}

fn build_prop_chunks(props: &[CompiledProp], stage: &Path) -> io::Result<Vec<AssetChunkRef>> {
    let mut refs = Vec::new();
    for (serial, part) in props.chunks(60_000).enumerate() {
        let mut buffer = Vec::with_capacity(8 + part.len() * 24);
        buffer.extend_from_slice(b"PRP1");
        put_u16(&mut buffer, 1);
        put_u16(&mut buffer, part.len() as u16);
        for prop in part {
            put_f32(&mut buffer, prop.x);
            put_f32(&mut buffer, prop.z);
            put_f32(&mut buffer, prop.base_height);
            put_f32(&mut buffer, prop.yaw);
            buffer.extend_from_slice(&[prop.kind, prop.variant, prop.color_index, prop.flags]);
            put_f32(&mut buffer, prop.scale);
        }
        let path = format!("props/part-{serial}.bin");
        write_file(stage, &path, &buffer)?;
        refs.push(AssetChunkRef {
            path,
            byte_length: buffer.len(),
            sha256: digest_hex(&buffer),
            count: part.len(),
        });
    }
    Ok(refs)
}

pub fn write_map_pack(
    output: &Path,
    terrain: &TerrainGrid,
    buildings: &[CompiledBuilding],
    props: &[CompiledProp],
    input: &PackInput,
) -> Result<(), String> {
    if !input.id.chars().next().is_some_and(|c| c.is_ascii_lowercase())
        || !input.id.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        || input.id.len() > 64
    {
        return Err("map id must be lowercase kebab-case (letters, digits, hyphens)".into());
    }
    let parent = output.parent().unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent).map_err(|error| format!("cannot create output parent: {error}"))?;
    let directory_name = output.file_name().and_then(|name| name.to_str()).unwrap_or("map");
    let stage: PathBuf = parent.join(format!(".{directory_name}.stage-{}", std::process::id()));
    if stage.exists() {
        fs::remove_dir_all(&stage)
            .map_err(|error| format!("cannot clear staging directory: {error}"))?;
    }
    fs::create_dir_all(&stage)
        .map_err(|error| format!("cannot create staging directory: {error}"))?;

    let result = (|| -> Result<(), String> {
        let terrain_chunks =
            build_terrain_chunks(terrain, &stage).map_err(|error| error.to_string())?;
        let building_chunks =
            build_building_chunks(buildings, terrain, &stage).map_err(|error| error.to_string())?;
        let prop_chunks = build_prop_chunks(props, &stage).map_err(|error| error.to_string())?;
        let min_height = terrain.heights.iter().copied().fold(f32::INFINITY, f32::min);
        let max_height = terrain.heights.iter().copied().fold(f32::NEG_INFINITY, f32::max);
        let (center_lon, center_lat) = input.bounds.center();
        let attribution = match input.attribution.clone() {
            Some(custom) => AttributionJson {
                sources: custom.sources,
                attribution: custom.attribution,
                license_urls: custom.license_urls,
                notes: custom.notes,
            },
            None => AttributionJson {
                sources: vec!["OpenStreetMap contributors".into()],
                attribution: "Map data © OpenStreetMap contributors, licensed under ODbL 1.0".into(),
                license_urls: vec![
                    "https://www.openstreetmap.org/copyright".into(),
                    "https://opendatacommons.org/licenses/odbl/".into(),
                ],
                notes: "Building heights, roof shapes, colours, terrain elevation, and some props may be inferred where source tags are absent. Terrain is flat unless supplied by an elevation provider.".into(),
            },
        };
        write_json(&stage, "attribution.json", &attribution).map_err(|error| error.to_string())?;

        let report = ReportJson {
            format_version: FORMAT_VERSION,
            map_id: input.id.clone(),
            node_count: input.node_count,
            way_count: input.way_count,
            relation_count: input.relation_count,
            building_count: buildings.len(),
            prop_count: props.len(),
            stats: input.stats.clone(),
        };
        write_json(&stage, "report.json", &report).map_err(|error| error.to_string())?;

        let mut hash_input = String::new();
        for entry in &terrain_chunks {
            hash_input.push_str(&entry.sha256);
        }
        for entry in &building_chunks {
            hash_input.push_str(&entry.sha256);
        }
        for entry in &prop_chunks {
            hash_input.push_str(&entry.sha256);
        }
        let spawns: Vec<Spawn> = input
            .spawns
            .iter()
            .map(|(x, z, heading)| Spawn { x: *x, z: *z, heading: *heading })
            .collect();
        let manifest = ManifestJson {
            format_version: FORMAT_VERSION,
            generator_version: GENERATOR_VERSION,
            id: input.id.clone(),
            name: input.name.clone(),
            generated_at: input.generated_at.clone().unwrap_or_else(|| Utc::now().to_rfc3339()),
            content_hash: digest_hex(hash_input.as_bytes()),
            seed: input.seed,
            bounds: BoundsJson {
                west: input.bounds.west,
                south: input.bounds.south,
                east: input.bounds.east,
                north: input.bounds.north,
                center_lon,
                center_lat,
            },
            projection: ProjectionJson {
                name: "local-tangent",
                center_lon,
                center_lat,
                equatorial_radius_metres: 6_371_008.8,
            },
            world: WorldJson {
                min_x: terrain.min_x,
                min_z: terrain.min_z,
                width: terrain.width as f64 * terrain.cell_size,
                depth: terrain.height as f64 * terrain.cell_size,
                min_height,
                max_height,
            },
            terrain: TerrainJson {
                cell_size: terrain.cell_size,
                width: terrain.width,
                height: terrain.height,
                chunk_cells: TERRAIN_CHUNK_CELLS,
                chunks: terrain_chunks,
            },
            buildings: AssetGroupJson {
                chunk_size_metres: ASSET_CHUNK_METRES,
                total_count: buildings.len(),
                chunks: building_chunks,
            },
            props: AssetGroupJson {
                chunk_size_metres: ASSET_CHUNK_METRES,
                total_count: props.len(),
                chunks: prop_chunks,
            },
            spawns,
            attribution_file: "attribution.json",
            features: input.reference_ground.then_some(FeaturesJson { reference_ground: true }),
        };
        write_json(&stage, "manifest.json", &manifest).map_err(|error| error.to_string())?;

        if output.exists() {
            fs::remove_dir_all(output)
                .map_err(|error| format!("cannot replace old map pack: {error}"))?;
        }
        fs::rename(&stage, output).map_err(|error| format!("cannot publish map pack: {error}"))?;
        update_registry(
            parent,
            &manifest.id,
            &manifest.name,
            buildings.len(),
            terrain.width * terrain.height,
        )
        .map_err(|error| error.to_string())?;
        Ok(())
    })();

    if result.is_err() && stage.exists() {
        let _ = fs::remove_dir_all(&stage);
    }
    result
}

fn update_registry(
    maps_root: &Path,
    id: &str,
    name: &str,
    building_count: usize,
    terrain_cells: usize,
) -> io::Result<()> {
    let path = maps_root.join("index.json");
    let mut entries: Vec<serde_json::Value> = if path.exists() {
        let content = fs::read_to_string(&path)?;
        serde_json::from_str::<serde_json::Value>(&content)
            .ok()
            .and_then(|value| value.get("maps").cloned())
            .and_then(|maps| serde_json::from_value(maps).ok())
            .unwrap_or_default()
    } else {
        Vec::new()
    };
    entries.retain(|entry| entry.get("id").and_then(|value| value.as_str()) != Some(id));
    entries.push(serde_json::json!({
        "id": id,
        "name": name,
        "path": format!("/maps/{id}/manifest.json"),
        "buildingCount": building_count,
        "terrainCellCount": terrain_cells,
    }));
    entries.sort_by(|a, b| {
        a.get("id").and_then(|v| v.as_str()).cmp(&b.get("id").and_then(|v| v.as_str()))
    });
    let mut bytes =
        serde_json::to_vec_pretty(&serde_json::json!({ "formatVersion": 1, "maps": entries }))?;
    bytes.push(b'\n');
    fs::write(path, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_feature_uses_the_typescript_manifest_casing() {
        let json = serde_json::to_string(&FeaturesJson { reference_ground: true }).unwrap();
        assert_eq!(json, "{\"referenceGround\":true}");
    }
}
