use std::fs;
use std::io::Read;
use std::path::PathBuf;

use flate2::read::ZlibDecoder;
use serde_json::Value;

use crate::geo::{OrientedBox, Point};
use crate::pack::{AttributionInput, PackInput, write_map_pack};
use crate::raster::{BuildStats, CompiledBuilding, CompiledProp, TerrainGrid, sample_height};
use crate::{BakeSummary, bounds_from_center};

const SIZE: usize = 2048;
pub(crate) const ROOF_COLOURS: [[u8; 3]; 11] = [
    [176, 88, 60],
    [122, 64, 52],
    [86, 90, 100],
    [104, 152, 128],
    [198, 200, 196],
    [144, 140, 130],
    [94, 92, 92],
    [104, 122, 70],
    [92, 122, 142],
    [182, 160, 122],
    [64, 56, 52],
];
const BRICK_COLOURS: [[u8; 3]; 4] = [[150, 84, 62], [134, 74, 58], [166, 98, 72], [118, 72, 62]];
const GLASS_LANDMARKS: [&str; 5] =
    ["Universitätskirche", "Kustodie", "Bildenden Künste", "Bildende Künste", "Höfe am Brühl"];

#[derive(Debug, Clone)]
pub struct ReferenceBakeOptions {
    pub input: PathBuf,
    pub output: PathBuf,
    pub id: String,
    pub name: String,
    pub center: String,
    pub radius: f64,
    pub seed: u32,
    pub generated_at: Option<String>,
}

#[derive(Clone)]
struct ReferenceRandom(u32);

impl ReferenceRandom {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut value = self.0;
        value = (value ^ (value >> 15)).wrapping_mul(1 | value);
        value ^= value.wrapping_add((value ^ (value >> 7)).wrapping_mul(61 | value));
        (value ^ (value >> 14)) as f64 / 4_294_967_296.0
    }

    fn range(&mut self, minimum: f64, maximum: f64) -> f64 {
        minimum + (maximum - minimum) * self.next()
    }
}

fn decode_png(bytes: &[u8]) -> Result<(usize, usize, Vec<u8>), String> {
    if bytes.len() < 8 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return Err("reference image is not a PNG".into());
    }
    let mut offset = 8;
    let mut width = 0usize;
    let mut height = 0usize;
    let mut compressed = Vec::new();
    while offset + 12 <= bytes.len() {
        let length = u32::from_be_bytes(bytes[offset..offset + 4].try_into().unwrap()) as usize;
        let kind = &bytes[offset + 4..offset + 8];
        let end = offset.checked_add(12 + length).ok_or("PNG chunk length overflow")?;
        if end > bytes.len() {
            return Err("truncated PNG chunk".into());
        }
        let data = &bytes[offset + 8..offset + 8 + length];
        if kind == b"IHDR" {
            if length != 13 || data[8] != 8 || data[9] != 0 || data[10..13] != [0, 0, 0] {
                return Err("reference PNG must be non-interlaced 8-bit greyscale".into());
            }
            width = u32::from_be_bytes(data[0..4].try_into().unwrap()) as usize;
            height = u32::from_be_bytes(data[4..8].try_into().unwrap()) as usize;
        } else if kind == b"IDAT" {
            compressed.extend_from_slice(data);
        }
        offset = end;
    }
    if width == 0 || height == 0 || compressed.is_empty() {
        return Err("PNG is missing dimensions or image data".into());
    }
    let mut raw = Vec::new();
    ZlibDecoder::new(compressed.as_slice())
        .read_to_end(&mut raw)
        .map_err(|error| format!("invalid PNG deflate stream: {error}"))?;
    let stride = width + 1;
    if raw.len() != stride * height {
        return Err("PNG decompressed length does not match its dimensions".into());
    }
    let mut result = Vec::with_capacity(width * height);
    for row in raw.chunks_exact(stride) {
        if row[0] != 0 {
            return Err("reference PNG uses an unsupported row filter".into());
        }
        result.extend_from_slice(&row[1..]);
    }
    Ok((width, height, result))
}

fn read_png(path: &PathBuf) -> Result<Vec<u8>, String> {
    let bytes =
        fs::read(path).map_err(|error| format!("cannot read {}: {error}", path.display()))?;
    let (_, _, data) = decode_png(&bytes)?;
    Ok(data)
}

fn array<'a>(value: &'a Value, key: &str) -> Result<&'a Vec<Value>, String> {
    value
        .get(key)
        .and_then(Value::as_array)
        .ok_or_else(|| format!("reference JSON is missing {key}"))
}

fn number(record: &[Value], index: usize) -> Result<f64, String> {
    record
        .get(index)
        .and_then(Value::as_f64)
        .ok_or_else(|| format!("invalid reference number at tuple index {index}"))
}

fn usize_number(record: &[Value], index: usize) -> Result<usize, String> {
    let value = number(record, index)?;
    if value < 0.0 || value > usize::MAX as f64 {
        return Err(format!("reference index {index} is out of range"));
    }
    Ok(value as usize)
}

fn colour(record: &[Value], index: usize) -> Result<[u8; 3], String> {
    let values = record.get(index).and_then(Value::as_array).ok_or("invalid reference colour")?;
    if values.len() != 3 {
        return Err("reference colour must have three channels".into());
    }
    Ok([
        values[0].as_u64().ok_or("invalid red channel")? as u8,
        values[1].as_u64().ok_or("invalid green channel")? as u8,
        values[2].as_u64().ok_or("invalid blue channel")? as u8,
    ])
}

fn linear_channel(value: f64) -> f64 {
    if value <= 0.04045 { value / 12.92 } else { ((value + 0.055) / 1.055).powf(2.4) }
}

fn root_byte(value: f64) -> u8 {
    (value.clamp(0.0, 1.0).sqrt() * 255.0).round() as u8
}

pub(crate) fn reference_colour(input: [u8; 3], saturation: f64, index: usize) -> [u8; 3] {
    let mut values = input.map(|channel| f64::from(channel) / 255.0);
    if values[0] > values[1] * 1.9 {
        let brick = BRICK_COLOURS[index % BRICK_COLOURS.len()];
        for channel in 0..3 {
            values[channel] = values[channel] * 0.15 + f64::from(brick[channel]) / 255.0 * 0.85;
        }
    }
    let grey = values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
    values.map(|channel| root_byte(linear_channel(grey + (channel - grey) * saturation)))
}

fn build_terrain(ground: Vec<u8>, heights: Vec<u8>) -> Result<TerrainGrid, String> {
    if ground.len() != SIZE * SIZE || heights.len() != SIZE * SIZE {
        return Err(format!("ground and elevation images must be {SIZE}x{SIZE}"));
    }
    Ok(TerrainGrid {
        width: SIZE,
        height: SIZE,
        cell_size: 0.5,
        min_x: -512.0,
        min_z: -512.0,
        heights: heights.into_iter().map(|value| f32::from(value) * 0.25 - 10.0).collect(),
        kinds: ground,
        occupied: vec![false; SIZE * SIZE],
    })
}

fn build_buildings(records: &[Value], image: &[u8]) -> Result<Vec<CompiledBuilding>, String> {
    let mut buildings = Vec::with_capacity(records.len());
    for (index, record) in records.iter().enumerate() {
        let values = record.as_array().ok_or("building record must be an array")?;
        let nx = usize_number(values, 3)?;
        let nz = usize_number(values, 4)?;
        let offset = usize_number(values, 5)?;
        let cells = nx.checked_mul(nz).ok_or("building dimensions overflow")?;
        if nx == 0
            || nz == 0
            || nx > 512
            || nz > 512
            || offset.checked_add(cells * 6).is_none_or(|end| end > image.len())
        {
            return Err(format!("building {index} has invalid dimensions or source offset"));
        }
        let angle = -number(values, 2)? * std::f64::consts::PI / 180.0;
        let cos = (angle.cos() * 1e6).round() / 1e6;
        let sin = (angle.sin() * 1e6).round() / 1e6;
        let mut heights = vec![0u8; cells];
        let mut roof_votes = [0usize; 11];
        for cell in 0..cells {
            let wall = image[offset + cell];
            if wall == 0 {
                continue;
            }
            let roof = image[offset + cells..offset + cells * 5].chunks_exact(4).nth(cell).unwrap();
            let edge = roof.iter().copied().min().unwrap();
            heights[cell] = wall.saturating_add(edge >> 2);
            let material = image[offset + cells * 5 + cell] as usize;
            roof_votes[material.min(10)] += 1;
        }
        let roof_material = roof_votes
            .iter()
            .enumerate()
            .max_by_key(|(_, votes)| *votes)
            .map(|(index, _)| index)
            .unwrap_or(5);
        let name = values.get(11).and_then(Value::as_str).unwrap_or("");
        let mut style = usize_number(values, 7)? as u8;
        if GLASS_LANDMARKS.iter().any(|part| name.contains(part))
            || (name == "Universität Leipzig"
                && values[9][2].as_f64().unwrap_or(0.0)
                    > values[9][0].as_f64().unwrap_or(1.0) * 1.3)
        {
            style = 10;
        }
        let seed = ((index as f64 * 0.6180339).fract() * 255.0).floor() as u32;
        buildings.push(CompiledBuilding {
            id: index as u32 + 1,
            obb: OrientedBox {
                origin: Point { x: number(values, 0)?, z: number(values, 1)? },
                nx,
                nz,
                cos,
                sin,
            },
            base_y: number(values, 6)? as f32,
            style,
            wall_color: reference_colour(colour(values, 9)?, 0.75, index),
            roof_color: reference_colour(ROOF_COLOURS[roof_material], 0.85, index),
            seed,
            flags: 1,
            heights,
            roof_edges: image[offset + cells..offset + cells * 5].to_vec(),
            roof_materials: image[offset + cells * 5..offset + cells * 6].to_vec(),
            roof_palette: ROOF_COLOURS
                .iter()
                .flat_map(|color| reference_colour(*color, 0.85, index))
                .collect(),
            inferred_height: false,
        });
    }
    Ok(buildings)
}

fn build_props(
    trees: &[Value],
    cars: &[Value],
    objects: &[Value],
    terrain: &TerrainGrid,
    stats: &mut BuildStats,
) -> Result<Vec<CompiledProp>, String> {
    let mut props = Vec::with_capacity(trees.len() + cars.len() + objects.len());
    let mut random = ReferenceRandom(4711);
    for record in trees {
        let values = record.as_array().ok_or("tree record must be an array")?;
        let x = number(values, 0)?;
        let z = number(values, 1)?;
        let mut height = number(values, 3)?;
        let mut radius = (number(values, 4)? + 0.6).min(5.2);
        let mut variant = 0u8;
        if height > 8.0 {
            height = 8.0 + (height - 8.0) * 0.34;
        }
        if height < 3.6 {
            variant = 5;
            radius = radius.clamp(1.2, 2.2);
        } else if usize_number(values, 2)? == 1 {
            let selector = random.next();
            variant = if height / radius > 3.3 {
                3
            } else if selector > 0.9 {
                4
            } else if selector > 0.5 {
                2
            } else {
                1
            };
        } else {
            radius = radius.min(height * 0.33);
        }
        let vertical_variation = random.range(0.8, 1.22);
        let horizontal = radius.max(height * 0.2) * vertical_variation;
        let leaf = u8::from(random.next() >= 0.5) * 16;
        let yaw = random.range(0.0, std::f64::consts::TAU) as f32;
        let scale_x = horizontal * random.range(0.94, 1.08);
        let scale_z = horizontal * 0.96;
        props.push(CompiledProp {
            x: x as f32,
            z: z as f32,
            base_height: sample_height(terrain, Point { x, z }) as f32 - 0.12,
            yaw,
            kind: 1,
            variant: variant + leaf,
            color_index: (scale_x * 4.0).round().clamp(1.0, 255.0) as u8,
            flags: ((scale_z / scale_x) * 16.0).round().clamp(1.0, 255.0) as u8,
            scale: (height * vertical_variation) as f32,
        });
        stats.source_trees += 1;
    }
    for record in cars {
        let values = record.as_array().ok_or("car record must be an array")?;
        let x = number(values, 0)?;
        let z = number(values, 1)?;
        props.push(CompiledProp {
            x: x as f32,
            z: z as f32,
            base_height: sample_height(terrain, Point { x, z }) as f32,
            yaw: number(values, 2)? as f32,
            kind: 2,
            variant: (random.next() * 4.4).floor().min(4.0) as u8,
            color_index: usize_number(values, 3)? as u8,
            flags: 0,
            scale: 1.0,
        });
    }
    for record in objects {
        let values = record.as_array().ok_or("object record must be an array")?;
        let x = number(values, 0)?;
        let z = number(values, 1)?;
        let kind = usize_number(values, 3)?;
        if kind > 1 {
            return Err("unsupported reference object kind".into());
        }
        props.push(CompiledProp {
            x: x as f32,
            z: z as f32,
            base_height: sample_height(terrain, Point { x, z }) as f32,
            yaw: number(values, 2)? as f32,
            kind: if kind == 0 { 3 } else { 4 },
            variant: 0,
            color_index: 0,
            flags: 0,
            scale: 1.0,
        });
        if kind == 0 {
            stats.source_lamps += 1;
        } else {
            stats.source_benches += 1;
        }
    }
    Ok(props)
}

pub fn bake_reference(options: &ReferenceBakeOptions) -> Result<BakeSummary, String> {
    let json: Value = serde_json::from_slice(
        &fs::read(options.input.join("karte.json"))
            .map_err(|error| format!("cannot read reference map JSON: {error}"))?,
    )
    .map_err(|error| format!("invalid reference map JSON: {error}"))?;
    let terrain = build_terrain(
        read_png(&options.input.join("boden.png"))?,
        read_png(&options.input.join("hoehe.png"))?,
    )?;
    let buildings =
        build_buildings(array(&json, "haeuser")?, &read_png(&options.input.join("haus.png"))?)?;
    let mut stats = BuildStats::default();
    let props = build_props(
        array(&json, "baeume")?,
        array(&json, "autos")?,
        array(&json, "dinge")?,
        &terrain,
        &mut stats,
    )?;
    stats
        .warnings
        .push("Licensed reference import; coordinates use the source local Leipzig frame.".into());
    let spawn_points: [(f64, f64); 6] = [
        (322.0, 88.0),
        (-122.0, -82.0),
        (-60.0, -330.0),
        (-372.0, 300.0),
        (20.0, 330.0),
        (-250.0, 120.0),
    ];
    let spawns = spawn_points
        .iter()
        .enumerate()
        .map(|(index, current)| {
            let next = spawn_points[(index + 1) % spawn_points.len()];
            (current.0, current.1, (next.0 - current.0).atan2(next.1 - current.1))
        })
        .collect();
    let bounds = bounds_from_center(&options.center, options.radius)?;
    let input = PackInput {
        id: options.id.clone(),
        name: options.name.clone(),
        seed: options.seed,
        bounds,
        resolution: 0.5,
        generated_at: options.generated_at.clone(),
        stats,
        node_count: 0,
        way_count: 0,
        relation_count: 0,
        spawns,
        attribution: Some(AttributionInput {
            sources: vec!["OpenStreetMap contributors".into(), "GeoSN".into()],
            attribution: "Map data © OpenStreetMap contributors (ODbL 1.0); building, elevation, tree and aerial data © GeoSN (dl-de/by-2-0), adapted.".into(),
            license_urls: vec![
                "https://www.openstreetmap.org/copyright".into(),
                "https://opendatacommons.org/licenses/odbl/".into(),
                "https://www.govdata.de/dl-de/by-2-0".into(),
            ],
            notes: "Built from the licensed Leipzig reference dataset offline. Generic cities continue to use the OSM map compiler.".into(),
        }),
        reference_ground: true,
    };
    write_map_pack(&options.output, &terrain, &buildings, &props, &input)?;
    Ok(BakeSummary {
        id: options.id.clone(),
        output: options.output.clone(),
        buildings: buildings.len(),
        props: props.len(),
        terrain_width: terrain.width,
        terrain_height: terrain.height,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::Compression;
    use flate2::write::ZlibEncoder;
    use std::io::Write;

    fn chunk(kind: &[u8; 4], data: &[u8], output: &mut Vec<u8>) {
        output.extend_from_slice(&(data.len() as u32).to_be_bytes());
        output.extend_from_slice(kind);
        output.extend_from_slice(data);
        output.extend_from_slice(&0u32.to_be_bytes());
    }

    #[test]
    fn decodes_unfiltered_greyscale_png_without_colour_conversion() {
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(&[0, 8, 0x18]).unwrap();
        let compressed = encoder.finish().unwrap();
        let mut png = b"\x89PNG\r\n\x1a\n".to_vec();
        let mut header = Vec::new();
        header.extend_from_slice(&2u32.to_be_bytes());
        header.extend_from_slice(&1u32.to_be_bytes());
        header.extend_from_slice(&[8, 0, 0, 0, 0]);
        chunk(b"IHDR", &header, &mut png);
        chunk(b"IDAT", &compressed, &mut png);
        chunk(b"IEND", &[], &mut png);
        assert_eq!(decode_png(&png).unwrap(), (2, 1, vec![8, 0x18]));
    }

    #[test]
    fn reference_colour_matches_sqrt_encoded_linear_channels() {
        let colour = reference_colour([203, 186, 150], 0.75, 0);
        assert!(colour.iter().all(|channel| *channel > 0));
        assert!(colour[0] >= colour[1] && colour[1] >= colour[2]);
    }
}
