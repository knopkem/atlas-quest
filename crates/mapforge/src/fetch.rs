use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use reqwest::blocking::Client;
use sha2::{Digest, Sha256};

use crate::geo::Bounds;

pub fn fetch_overpass(
    endpoint: &str,
    bounds: Bounds,
    output: &Path,
    cache_dir: &Path,
    max_bytes: usize,
    force: bool,
) -> Result<PathBuf, String> {
    bounds.validate()?;
    let (south, west, north, east) = (bounds.south, bounds.west, bounds.north, bounds.east);
    let query = format!(
        "[out:xml][timeout:180];(nwr({south:.7},{west:.7},{north:.7},{east:.7}););(._;>;);out body qt;"
    );
    fs::create_dir_all(cache_dir)
        .map_err(|error| format!("cannot create cache directory: {error}"))?;
    let key = format!("{:x}", Sha256::digest(query.as_bytes()));
    let cached = cache_dir.join(format!("{key}.osm"));
    if !force && cached.exists() && cached.metadata().map(|meta| meta.len()).unwrap_or(0) > 0 {
        fs::copy(&cached, output)
            .map_err(|error| format!("cannot copy cached OSM data: {error}"))?;
        return Ok(output.to_path_buf());
    }

    let client = Client::builder()
        .timeout(Duration::from_secs(240))
        .connect_timeout(Duration::from_secs(20))
        .user_agent("atlas-duel-mapforge/0.1")
        .build()
        .map_err(|error| format!("cannot create HTTP client: {error}"))?;
    let mut last_error = String::new();
    for attempt in 0..3u32 {
        let result = (|| -> Result<Vec<u8>, String> {
            let response = client
                .post(endpoint)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .body(format!("data={}", url_encode(&query)))
                .send()
                .map_err(|error| format!("Overpass request failed: {error}"))?;
            if !response.status().is_success() {
                return Err(format!("Overpass returned HTTP {}", response.status()));
            }
            if response.content_length().is_some_and(|length| length > max_bytes as u64) {
                return Err("Overpass response exceeds configured size limit".into());
            }
            let mut reader = response.take(max_bytes as u64 + 1);
            let mut bytes = Vec::new();
            reader
                .read_to_end(&mut bytes)
                .map_err(|error| format!("failed reading Overpass response: {error}"))?;
            if bytes.len() > max_bytes {
                return Err("Overpass response exceeds configured size limit".into());
            }
            if !bytes.windows(5).any(|window| window == b"<node") {
                return Err("Overpass response did not contain OSM nodes".into());
            }
            Ok(bytes)
        })();
        match result {
            Ok(bytes) => {
                let temporary = output.with_extension("osm.partial");
                let mut file = fs::File::create(&temporary)
                    .map_err(|error| format!("cannot write download: {error}"))?;
                file.write_all(&bytes)
                    .map_err(|error| format!("cannot write download: {error}"))?;
                file.sync_all().map_err(|error| format!("cannot flush download: {error}"))?;
                fs::rename(&temporary, output)
                    .map_err(|error| format!("cannot publish download: {error}"))?;
                fs::write(&cached, &bytes)
                    .map_err(|error| format!("cannot write cache: {error}"))?;
                return Ok(output.to_path_buf());
            }
            Err(error) => {
                last_error = error;
                thread::sleep(Duration::from_millis(1_000 * u64::from(1u32 << attempt)));
            }
        }
    }
    Err(format!("Overpass download failed after 3 attempts: {last_error}"))
}

fn url_encode(value: &str) -> String {
    let mut output = String::new();
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            output.push(char::from(byte));
        } else {
            output.push_str(&format!("%{byte:02X}"));
        }
    }
    output
}
