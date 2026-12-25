use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use flate2::Compression;
use flate2::write::GzEncoder;
use serde::Serialize;
use sha2::{Digest, Sha256};

const MAGIC: &[u8; 4] = b"ATP1";
const VERSION: u32 = 1;
const HEADER_BYTES: usize = 16;

pub struct Atp1InputSection {
    pub path: String,
    pub bytes: Vec<u8>,
    pub content_type: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SectionIndexEntry {
    path: String,
    offset: u32,
    #[serde(rename = "byteLength")]
    byte_length: u32,
    sha256: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    content_type: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CityBundleStats {
    pub city_id: String,
    pub uncompressed_bytes: usize,
    pub gzip_bytes: usize,
    pub blob_bytes: usize,
    pub section_count: usize,
    pub sha256: String,
}

fn digest_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

pub fn assert_safe_section_path(path: &str) -> Result<(), String> {
    if path.is_empty()
        || path.len() > 240
        || path.starts_with('/')
        || path.contains('\\')
        || path.contains('\0')
        || path
            .split('/')
            .any(|part| part.is_empty() || part == "." || part == ".." || part.trim() != part)
    {
        return Err(format!("unsafe ATP1 section path {path:?}"));
    }
    Ok(())
}

/// Deterministically encodes an ATP1 container: path-sorted sections packed contiguously.
pub fn encode_atp1(
    manifest: &serde_json::Value,
    sections: Vec<Atp1InputSection>,
) -> Result<Vec<u8>, String> {
    let mut sorted = sections;
    sorted.sort_by(|a, b| a.path.cmp(&b.path));
    let mut seen = BTreeSet::new();
    let mut index = Vec::with_capacity(sorted.len());
    let mut offset: u64 = 0;
    let mut blob = Vec::new();
    for item in &sorted {
        assert_safe_section_path(&item.path)?;
        if !seen.insert(item.path.clone()) {
            return Err(format!("duplicate ATP1 section path {}", item.path));
        }
        let byte_length: u32 = item
            .bytes
            .len()
            .try_into()
            .map_err(|_| format!("section {} exceeds u32 size", item.path))?;
        index.push(SectionIndexEntry {
            path: item.path.clone(),
            offset: offset as u32,
            byte_length,
            sha256: digest_hex(&item.bytes),
            content_type: item.content_type.clone(),
        });
        offset += u64::from(byte_length);
        if offset > u64::from(u32::MAX) {
            return Err("ATP1 blob exceeds 4 GB u32 limit".into());
        }
        blob.extend_from_slice(&item.bytes);
    }

    let mut full_manifest = manifest.clone();
    if let Some(obj) = full_manifest.as_object_mut() {
        obj.insert("blobByteLength".into(), serde_json::json!(offset));
    }
    let manifest_bytes =
        serde_json::to_vec(&full_manifest).map_err(|e| format!("manifest encode: {e}"))?;
    let index_bytes = serde_json::to_vec(&index).map_err(|e| format!("index encode: {e}"))?;
    let total = HEADER_BYTES + manifest_bytes.len() + index_bytes.len() + blob.len();
    let mut out = Vec::with_capacity(total);
    out.extend_from_slice(MAGIC);
    out.extend_from_slice(&VERSION.to_le_bytes());
    out.extend_from_slice(&(manifest_bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(&(index_bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(&manifest_bytes);
    out.extend_from_slice(&index_bytes);
    out.extend_from_slice(&blob);
    Ok(out)
}

pub fn write_atp1(
    output: &Path,
    manifest: &serde_json::Value,
    sections: Vec<Atp1InputSection>,
) -> Result<CityBundleStats, String> {
    let bytes = encode_atp1(manifest, sections)?;
    if bytes.len() > 200 * 1024 * 1024 {
        return Err(format!(
            "city bundle {} is {:.1} MB, exceeding itch's 200 MB per-file limit",
            output.display(),
            bytes.len() as f64 / (1024.0 * 1024.0)
        ));
    }
    let mut gz = GzEncoder::new(Vec::new(), Compression::new(6));
    std::io::Write::write_all(&mut gz, &bytes).map_err(|e| e.to_string())?;
    let gz_bytes = gz.finish().map_err(|e| e.to_string())?.len();
    let sha256 = digest_hex(&bytes);
    let city_id = manifest.get("cityId").and_then(|v| v.as_str()).unwrap_or("unknown").to_owned();
    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create {}: {e}", parent.display()))?;
    }
    fs::write(output, &bytes).map_err(|e| format!("write {}: {e}", output.display()))?;
    Ok(CityBundleStats {
        city_id,
        uncompressed_bytes: bytes.len(),
        gzip_bytes: gz_bytes,
        blob_bytes: 0,
        section_count: index_section_count(&bytes),
        sha256,
    })
}

fn index_section_count(bytes: &[u8]) -> usize {
    if bytes.len() < HEADER_BYTES {
        return 0;
    }
    let read_u32 = |at: usize| {
        u32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]) as usize
    };
    let m_len = read_u32(8);
    let i_len = read_u32(12);
    serde_json::from_slice::<serde_json::Value>(
        &bytes[HEADER_BYTES + m_len..HEADER_BYTES + m_len + i_len],
    )
    .ok()
    .and_then(|v| v.as_array().map(|a| a.len()))
    .unwrap_or(0)
}

/// Loads an existing unbundled map pack directory into ATP1 sections, verifying every chunk digest.
pub fn sections_from_map_dir(map_dir: &Path) -> Result<Vec<Atp1InputSection>, String> {
    let manifest_path = map_dir.join("manifest.json");
    let manifest_raw =
        fs::read(&manifest_path).map_err(|e| format!("read {}: {e}", manifest_path.display()))?;
    let manifest: serde_json::Value =
        serde_json::from_slice(&manifest_raw).map_err(|e| format!("parse map manifest: {e}"))?;
    let mut sections = vec![Atp1InputSection {
        path: "map/manifest.json".into(),
        bytes: manifest_raw,
        content_type: Some("application/json".into()),
    }];

    let attribution_path = map_dir.join("attribution.json");
    sections.push(Atp1InputSection {
        path: "attribution.json".into(),
        bytes: fs::read(&attribution_path)
            .map_err(|e| format!("read {}: {e}", attribution_path.display()))?,
        content_type: Some("application/json".into()),
    });

    let mut chunk_paths: Vec<&serde_json::Value> = Vec::new();
    for group in ["terrain", "buildings", "props"] {
        let chunks = manifest
            .get(group)
            .and_then(|g| g.get("chunks"))
            .and_then(|c| c.as_array())
            .ok_or_else(|| format!("map manifest missing {group}.chunks"))?;
        for c in chunks {
            chunk_paths.push(c);
        }
    }
    for chunk in chunk_paths {
        let rel = chunk.get("path").and_then(|p| p.as_str()).ok_or("chunk entry missing path")?;
        assert_safe_section_path(rel)?;
        let expected_len =
            chunk.get("byteLength").and_then(|v| v.as_u64()).ok_or("chunk missing byteLength")?
                as usize;
        let expected_sha =
            chunk.get("sha256").and_then(|v| v.as_str()).ok_or("chunk missing sha256")?;
        let bytes = fs::read(map_dir.join(rel)).map_err(|e| format!("read chunk {rel}: {e}"))?;
        if bytes.len() != expected_len {
            return Err(format!("chunk {rel} byteLength mismatch"));
        }
        if digest_hex(&bytes) != expected_sha {
            return Err(format!("chunk {rel} SHA-256 mismatch"));
        }
        sections.push(Atp1InputSection {
            path: format!("map/{rel}"),
            bytes,
            content_type: Some("application/octet-stream".into()),
        });
    }
    Ok(sections)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atp1_is_deterministic_and_rejects_bad_paths() {
        let manifest = serde_json::json!({"cityId": "demo", "bundleVersion": 1});
        let a = encode_atp1(
            &manifest,
            vec![
                Atp1InputSection {
                    path: "b.json".into(),
                    bytes: b"{\"b\":1}".to_vec(),
                    content_type: None,
                },
                Atp1InputSection { path: "a.bin".into(), bytes: vec![1, 2, 3], content_type: None },
            ],
        )
        .unwrap();
        let b = encode_atp1(
            &manifest,
            vec![
                Atp1InputSection { path: "a.bin".into(), bytes: vec![1, 2, 3], content_type: None },
                Atp1InputSection {
                    path: "b.json".into(),
                    bytes: b"{\"b\":1}".to_vec(),
                    content_type: None,
                },
            ],
        )
        .unwrap();
        assert_eq!(a, b);
        assert_eq!(&a[0..4], b"ATP1");
        assert!(
            encode_atp1(
                &manifest,
                vec![Atp1InputSection { path: "../x".into(), bytes: vec![], content_type: None }]
            )
            .is_err()
        );
    }
}
