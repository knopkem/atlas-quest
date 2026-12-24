use std::path::PathBuf;

use clap::{Parser, Subcommand};
use mapforge::fetch::fetch_overpass;
use mapforge::reference::{ReferenceBakeOptions, bake_reference};
use mapforge::{BakeOptions, bake, bounds_from_center, ensure_parent, parse_bbox};
use tracing_subscriber::EnvFilter;

#[derive(Debug, Parser)]
#[command(
    name = "mapforge",
    version,
    about = "Compile OpenStreetMap extracts into Atlas Duel map packs"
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
    }
    Ok(())
}
