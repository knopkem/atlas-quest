use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use clap::{Parser, Subcommand};
use mapforge::atp1::{Atp1InputSection, sections_from_map_dir, write_atp1};
use mapforge::fetch::fetch_overpass;
use mapforge::lmr1::{LandmarkCompileOptions, compile_glb, validate_lmr1};
use mapforge::reference::{ReferenceBakeOptions, bake_reference};
use mapforge::{BakeOptions, bake, bounds_from_center, ensure_parent, parse_bbox};
use serde::Deserialize;
use tracing_subscriber::EnvFilter;

#[derive(Debug, Parser)]
#[command(
    name = "mapforge",
    version,
    about = "Offline compiler for Atlas Quest city packs, landmark models and ATP1 bundles"
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// Compile an existing local .osm.pbf or .osm file.
    Bake {
        #[arg(long)]
        input: PathBuf,
        #[arg(long)]
        output: PathBuf,
        #[arg(long)]
        id: String,
        #[arg(long)]
        name: Option<String>,
        #[arg(long, conflicts_with = "center", help = "west,south,east,north")]
        bbox: Option<String>,
        #[arg(long, help = "center longitude,latitude")]
        center: Option<String>,
        #[arg(long, default_value_t = 512.0)]
        radius: f64,
        #[arg(long, default_value_t = 0.5)]
        resolution: f64,
        #[arg(long, default_value_t = 42)]
        seed: u32,
        #[arg(long)]
        no_inferred_props: bool,
        #[arg(long, hide = true)]
        generated_at: Option<String>,
    },
    /// Import the licensed Leipzig reference dataset without a runtime dependency.
    ReferenceBake {
        #[arg(long, help = "directory containing karte.json and the three PNGs")]
        input: PathBuf,
        #[arg(long)]
        output: PathBuf,
        #[arg(long)]
        id: String,
        #[arg(long)]
        name: Option<String>,
        #[arg(long, default_value = "12.3765,51.3398")]
        center: String,
        #[arg(long, default_value_t = 512.0)]
        radius: f64,
        #[arg(long, default_value_t = 42)]
        seed: u32,
        #[arg(long, hide = true)]
        generated_at: Option<String>,
    },
    /// Download an Overpass XML extract and optionally bake it immediately.
    Fetch {
        #[arg(long, default_value = "https://overpass-api.de/api/interpreter")]
        endpoint: String,
        #[arg(long, conflicts_with = "center")]
        bbox: Option<String>,
        #[arg(long)]
        center: Option<String>,
        #[arg(long, default_value_t = 512.0)]
        radius: f64,
        #[arg(long)]
        output: PathBuf,
        #[arg(long, default_value = ".cache/overpass")]
        cache_dir: PathBuf,
        #[arg(long, default_value_t = 128)]
        max_megabytes: usize,
        #[arg(long)]
        force: bool,
    },
    /// Compile and validate curated GLB landmark models into compact LMR1 meshes.
    Landmark {
        /// Single source GLB (conflicts with --batch).
        #[arg(long, conflicts_with = "batch")]
        input: Option<PathBuf>,
        #[arg(long, requires = "input")]
        output: Option<PathBuf>,
        /// JSON file with items: [{input, output, expectedHeight?, toleranceRatio?, maxExtent?}].
        #[arg(long)]
        batch: Option<PathBuf>,
        #[arg(long)]
        expected_height: Option<f32>,
        #[arg(long, default_value_t = 0.2)]
        tolerance_ratio: f32,
        #[arg(long, default_value_t = 600.0)]
        max_extent: f32,
    },
    /// Consolidate a map pack directory, reviewed landmark metadata and LMR1 models into one ATP1 bundle.
    Bundle {
        #[arg(long)]
        map_dir: PathBuf,
        #[arg(long)]
        landmarks_json: PathBuf,
        #[arg(long)]
        models_dir: PathBuf,
        #[arg(long)]
        images_dir: Option<PathBuf>,
        #[arg(long)]
        city_id: String,
        #[arg(long)]
        name: String,
        #[arg(long)]
        country: Option<String>,
        #[arg(long)]
        output: PathBuf,
        #[arg(long)]
        report: Option<PathBuf>,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LandmarkBatchItem {
    input: PathBuf,
    output: PathBuf,
    expected_height: Option<f32>,
    tolerance_ratio: Option<f32>,
    max_extent: Option<f32>,
}

#[derive(Debug, Deserialize)]
struct LandmarkBatch {
    items: Vec<LandmarkBatchItem>,
}

fn selected_bounds(
    bbox: Option<String>,
    center: Option<String>,
    radius: f64,
) -> Result<mapforge::geo::Bounds, String> {
    match (bbox, center) {
        (Some(value), None) => parse_bbox(&value),
        (None, Some(value)) => bounds_from_center(&value, radius),
        (None, None) => {
            Err("provide either --bbox west,south,east,north or --center lon,lat".into())
        }
        (Some(_), Some(_)) => Err("--bbox and --center are mutually exclusive".into()),
    }
}

fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .with_target(false)
        .init();
    if let Err(error) = run(Cli::parse()) {
        eprintln!("error: {error}");
        std::process::exit(1);
    }
}

fn collect_lmr_files(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), String> {
    if !dir.exists() {
        return Ok(());
    }
    let entries = fs::read_dir(dir).map_err(|e| format!("read {}: {e}", dir.display()))?;
    for entry in entries {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.is_dir() {
            collect_lmr_files(&path, out)?;
        } else if path.extension().is_some_and(|ext| ext == "lmr") {
            out.push(path);
        }
    }
    Ok(())
}

fn run(cli: Cli) -> Result<(), String> {
    match cli.command {
        Command::Bake {
            input,
            output,
            id,
            name,
            bbox,
            center,
            radius,
            resolution,
            seed,
            no_inferred_props,
            generated_at,
        } => {
            let bounds = selected_bounds(bbox, center, radius)?;
            let display_name = name.unwrap_or_else(|| id.replace('-', " "));
            let summary = bake(&BakeOptions {
                input,
                output,
                id,
                name: display_name,
                bounds,
                resolution,
                seed,
                infer_props: !no_inferred_props,
                generated_at,
            })?;
            println!(
                "Built {}: {} buildings, {} props, terrain {}x{} -> {}",
                summary.id,
                summary.buildings,
                summary.props,
                summary.terrain_width,
                summary.terrain_height,
                summary.output.display()
            );
        }
        Command::ReferenceBake { input, output, id, name, center, radius, seed, generated_at } => {
            let display_name = name.unwrap_or_else(|| id.replace('-', " "));
            let summary = bake_reference(&ReferenceBakeOptions {
                input,
                output,
                id,
                name: display_name,
                center,
                radius,
                seed,
                generated_at,
            })?;
            println!(
                "Imported {}: {} buildings, {} props, terrain {}x{} -> {}",
                summary.id,
                summary.buildings,
                summary.props,
                summary.terrain_width,
                summary.terrain_height,
                summary.output.display()
            );
        }
        Command::Fetch {
            endpoint,
            bbox,
            center,
            radius,
            output,
            cache_dir,
            max_megabytes,
            force,
        } => {
            let bounds = selected_bounds(bbox, center, radius)?;
            ensure_parent(&output)?;
            let path = fetch_overpass(
                &endpoint,
                bounds,
                &output,
                &cache_dir,
                max_megabytes * 1024 * 1024,
                force,
            )?;
            println!("Downloaded OSM XML to {}", path.display());
        }
        Command::Landmark {
            input,
            output,
            batch,
            expected_height,
            tolerance_ratio,
            max_extent,
        } => {
            if let Some(batch_path) = batch {
                let raw = fs::read(&batch_path)
                    .map_err(|e| format!("read {}: {e}", batch_path.display()))?;
                let spec: LandmarkBatch = serde_json::from_slice(&raw)
                    .map_err(|e| format!("parse batch {}: {e}", batch_path.display()))?;
                let mut compiled = Vec::new();
                for item in spec.items {
                    let report = compile_glb(
                        &item.input,
                        &item.output,
                        &LandmarkCompileOptions {
                            expected_height: item.expected_height,
                            height_tolerance_ratio: item.tolerance_ratio.unwrap_or(0.2),
                            max_extent_metres: item.max_extent.unwrap_or(600.0),
                        },
                    )?;
                    println!(
                        "LMR1 {}: {} tris, {} materials, {} bytes, height {:.1} m",
                        item.input.display(),
                        report.triangle_count,
                        report.material_count,
                        report.byte_length,
                        report.height_metres
                    );
                    compiled.push(report);
                }
                println!("Compiled {} landmark models", compiled.len());
            } else {
                let input = input.ok_or("landmark requires --input or --batch")?;
                let output = output.ok_or("landmark --output is required with --input")?;
                let report = compile_glb(
                    &input,
                    &output,
                    &LandmarkCompileOptions {
                        expected_height,
                        height_tolerance_ratio: tolerance_ratio,
                        max_extent_metres: max_extent,
                    },
                )?;
                println!(
                    "Compiled {} -> {} ({} tris, {} bytes)",
                    input.display(),
                    output.display(),
                    report.triangle_count,
                    report.byte_length
                );
            }
        }
        Command::Bundle {
            map_dir,
            landmarks_json,
            models_dir,
            images_dir,
            city_id,
            name,
            country,
            output,
            report,
        } => {
            let mut sections = sections_from_map_dir(&map_dir)?;
            let metadata_raw = fs::read(&landmarks_json)
                .map_err(|e| format!("read {}: {e}", landmarks_json.display()))?;
            let metadata_value: serde_json::Value = serde_json::from_slice(&metadata_raw)
                .map_err(|e| format!("parse {}: {e}", landmarks_json.display()))?;
            let landmarks_array = metadata_value
                .as_array()
                .or_else(|| metadata_value.get("landmarks").and_then(|v| v.as_array()))
                .ok_or("landmarks-json must be an array or {landmarks: [...]}")?;

            let mut referenced_models = BTreeSet::new();
            for lm in landmarks_array {
                if let Some(model) = lm.get("model") {
                    let section = model
                        .get("section")
                        .and_then(|s| s.as_str())
                        .ok_or("landmark model.section must be a string")?;
                    mapforge::atp1::assert_safe_section_path(section)?;
                    let rel_in_models = section.strip_prefix("landmarks/").unwrap_or(section);
                    let path = models_dir.join(rel_in_models);
                    let bytes = fs::read(&path).map_err(|e| {
                        format!(
                            "missing landmark model {} (section {section}): {e}",
                            path.display()
                        )
                    })?;
                    validate_lmr1(&bytes)?;
                    let key = path.canonicalize().map_err(|e| e.to_string())?;
                    referenced_models.insert(key);
                    sections.push(Atp1InputSection {
                        path: section.to_owned(),
                        bytes,
                        content_type: Some("application/octet-stream".into()),
                    });
                }
                if let Some(image) = lm.get("image").filter(|v| !v.is_null()) {
                    let section = image
                        .get("section")
                        .and_then(|s| s.as_str())
                        .ok_or("landmark image.section must be a string")?;
                    mapforge::atp1::assert_safe_section_path(section)?;
                    let image_root =
                        images_dir.clone().unwrap_or_else(|| PathBuf::from("content/images"));
                    let rel_in_images = section.strip_prefix("images/").unwrap_or(section);
                    let path = image_root.join(rel_in_images);
                    let bytes = fs::read(&path).map_err(|e| {
                        format!(
                            "missing landmark image {} (section {section}): {e}",
                            path.display()
                        )
                    })?;
                    if bytes.len() < 16 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
                        return Err(format!(
                            "landmark image {} is not a valid WebP payload",
                            path.display()
                        ));
                    }
                    sections.push(Atp1InputSection {
                        path: section.to_owned(),
                        bytes,
                        content_type: Some("image/webp".into()),
                    });
                }
            }

            let mut all_lmr = Vec::new();
            collect_lmr_files(&models_dir, &mut all_lmr)?;
            for path in all_lmr {
                let canonical = path.canonicalize().map_err(|e| e.to_string())?;
                if !referenced_models.contains(&canonical) {
                    return Err(format!(
                        "unreferenced LMR1 model in production models dir: {}",
                        path.display()
                    ));
                }
            }

            let canonical_landmarks = serde_json::to_vec_pretty(&serde_json::json!({
                "landmarks": landmarks_array,
            }))
            .map_err(|e| e.to_string())?;
            sections.push(Atp1InputSection {
                path: "content/landmarks.json".into(),
                bytes: canonical_landmarks,
                content_type: Some("application/json".into()),
            });

            let mut manifest = serde_json::json!({
                "bundleVersion": 1,
                "cityId": city_id,
                "mapId": city_id,
                "name": name,
                "mapManifestPath": "map/manifest.json",
                "attributionPath": "attribution.json",
                "landmarksPath": "content/landmarks.json",
            });
            if let Some(cc) = country {
                manifest["countryCode"] = serde_json::json!(cc);
            }
            let stats = write_atp1(&output, &manifest, sections)?;
            println!(
                "ATP1 {}: {} sections, {:.2} MB uncompressed, {:.2} MB gzip -> {}",
                stats.city_id,
                stats.section_count,
                stats.uncompressed_bytes as f64 / (1024.0 * 1024.0),
                stats.gzip_bytes as f64 / (1024.0 * 1024.0),
                output.display()
            );
            if let Some(report_path) = report {
                ensure_parent(&report_path)?;
                fs::write(
                    &report_path,
                    format!("{}\n", serde_json::to_string_pretty(&stats).unwrap()),
                )
                .map_err(|e| format!("write report {}: {e}", report_path.display()))?;
            }
        }
    }
    Ok(())
}
