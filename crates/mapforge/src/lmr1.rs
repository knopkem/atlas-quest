use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use sha2::{Digest, Sha256};

pub const LMR1_MAGIC: &[u8; 4] = b"LMR1";
pub const LMR1_VERSION: u32 = 1;
pub const LMR1_HEADER_BYTES: usize = 48;
pub const LMR1_VERTEX_BYTES: usize = 20;
pub const LMR1_KIND_LANDMARK: u8 = 120;

#[derive(Debug, Clone)]
pub struct LandmarkCompileOptions {
    pub expected_height: Option<f32>,
    pub height_tolerance_ratio: f32,
    pub max_extent_metres: f32,
}

impl Default for LandmarkCompileOptions {
    fn default() -> Self {
        Self { expected_height: None, height_tolerance_ratio: 0.2, max_extent_metres: 600.0 }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LandmarkCompileReport {
    pub source_glb: String,
    pub source_sha256: String,
    pub output_lmr: String,
    pub vertex_count: usize,
    pub triangle_count: usize,
    pub material_count: usize,
    pub byte_length: usize,
    pub bounds_min: [f32; 3],
    pub bounds_max: [f32; 3],
    pub height_metres: f32,
}

#[derive(Debug, Deserialize)]
struct GltfRoot {
    #[serde(default)]
    scene: usize,
    #[serde(default)]
    scenes: Vec<GltfScene>,
    #[serde(default)]
    nodes: Vec<GltfNode>,
    #[serde(default)]
    meshes: Vec<GltfMesh>,
    #[serde(default)]
    materials: Vec<GltfMaterial>,
    #[serde(default)]
    accessors: Vec<GltfAccessor>,
    #[serde(default, rename = "bufferViews")]
    buffer_views: Vec<GltfBufferView>,
}

#[derive(Debug, Deserialize)]
struct GltfScene {
    #[serde(default)]
    nodes: Vec<usize>,
}

#[derive(Debug, Deserialize)]
struct GltfNode {
    #[serde(default)]
    matrix: Option<Vec<f32>>,
    #[serde(default)]
    translation: Option<[f32; 3]>,
    #[serde(default)]
    rotation: Option<[f32; 4]>,
    #[serde(default)]
    scale: Option<[f32; 3]>,
    #[serde(default)]
    children: Vec<usize>,
    #[serde(default)]
    mesh: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct GltfMesh {
    primitives: Vec<GltfPrimitive>,
}

#[derive(Debug, Deserialize)]
struct GltfPrimitive {
    attributes: HashMap<String, usize>,
    #[serde(default)]
    indices: Option<usize>,
    #[serde(default)]
    material: Option<usize>,
    #[serde(default)]
    mode: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct GltfMaterial {
    #[serde(default, rename = "pbrMetallicRoughness")]
    pbr: Option<GltfPbr>,
}

#[derive(Debug, Deserialize)]
struct GltfPbr {
    #[serde(default, rename = "baseColorFactor")]
    base_color_factor: Option<[f32; 4]>,
}

#[derive(Debug, Deserialize)]
struct GltfAccessor {
    #[serde(default, rename = "bufferView")]
    buffer_view: Option<usize>,
    #[serde(default, rename = "byteOffset")]
    byte_offset: Option<usize>,
    #[serde(rename = "componentType")]
    component_type: u32,
    count: usize,
    #[serde(rename = "type")]
    kind: String,
}

#[derive(Debug, Deserialize)]
struct GltfBufferView {
    #[serde(default)]
    buffer: usize,
    #[serde(default, rename = "byteOffset")]
    byte_offset: Option<usize>,
    #[serde(rename = "byteLength")]
    byte_length: usize,
    #[serde(default, rename = "byteStride")]
    byte_stride: Option<usize>,
}

type Mat4 = [f32; 16];

fn identity4() -> Mat4 {
    [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]
}

fn mul4(a: &Mat4, b: &Mat4) -> Mat4 {
    let mut out = [0.0f32; 16];
    for c in 0..4 {
        for r in 0..4 {
            out[c * 4 + r] = (0..4).map(|k| a[k * 4 + r] * b[c * 4 + k]).sum();
        }
    }
    out
}

fn node_matrix(node: &GltfNode) -> Result<Mat4, String> {
    if let Some(m) = &node.matrix {
        if m.len() != 16 || !m.iter().all(|v| v.is_finite()) {
            return Err("GLB node matrix must have 16 finite floats".into());
        }
        let mut out = [0.0f32; 16];
        out.copy_from_slice(m);
        return Ok(out);
    }
    let t = node.translation.unwrap_or([0.0, 0.0, 0.0]);
    let s = node.scale.unwrap_or([1.0, 1.0, 1.0]);
    let q = node.rotation.unwrap_or([0.0, 0.0, 0.0, 1.0]);
    if !t.iter().chain(s.iter()).chain(q.iter()).all(|v| v.is_finite()) {
        return Err("GLB node TRS contains non-finite values".into());
    }
    let (x, y, z, w) = (q[0], q[1], q[2], q[3]);
    let rot = [
        1.0 - 2.0 * (y * y + z * z),
        2.0 * (x * y + z * w),
        2.0 * (x * z - y * w),
        0.0,
        2.0 * (x * y - z * w),
        1.0 - 2.0 * (x * x + z * z),
        2.0 * (y * z + x * w),
        0.0,
        2.0 * (x * z + y * w),
        2.0 * (y * z - x * w),
        1.0 - 2.0 * (x * x + y * y),
        0.0,
        0.0,
        0.0,
        0.0,
        1.0,
    ];
    let mut out = rot;
    for c in 0..3 {
        for r in 0..3 {
            out[c * 4 + r] *= s[c];
        }
    }
    out[12] = t[0];
    out[13] = t[1];
    out[14] = t[2];
    Ok(out)
}

fn transform_point(m: &Mat4, p: [f32; 3]) -> [f32; 3] {
    [
        m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    ]
}

/// Upper-left 3x3 inverse-transpose for non-uniform node scales.
fn transform_normal(m: &Mat4, n: [f32; 3]) -> [f32; 3] {
    let a = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
    let det = a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
        - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
        + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
    let r = if det.abs() < 1e-12 {
        [
            n[0] * a[0][0] + n[1] * a[1][0] + n[2] * a[2][0],
            n[0] * a[0][1] + n[1] * a[1][1] + n[2] * a[2][1],
            n[0] * a[0][2] + n[1] * a[1][2] + n[2] * a[2][2],
        ]
    } else {
        // inverse-transpose entries are cofactors / det (which equals M * inv(det) for row vector)
        let inv_t = [
            [
                (a[1][1] * a[2][2] - a[1][2] * a[2][1]) / det,
                (a[1][2] * a[2][0] - a[1][0] * a[2][2]) / det,
                (a[1][0] * a[2][1] - a[1][1] * a[2][0]) / det,
            ],
            [
                (a[0][2] * a[2][1] - a[0][1] * a[2][2]) / det,
                (a[0][0] * a[2][2] - a[0][2] * a[2][0]) / det,
                (a[0][1] * a[2][0] - a[0][0] * a[2][1]) / det,
            ],
            [
                (a[0][1] * a[1][2] - a[0][2] * a[1][1]) / det,
                (a[0][2] * a[1][0] - a[0][0] * a[1][2]) / det,
                (a[0][0] * a[1][1] - a[0][1] * a[1][0]) / det,
            ],
        ];
        // inv(M) = above; for M^T applied to column vector: out_i = sum_j inv[j][i] * n_j
        [
            inv_t[0][0] * n[0] + inv_t[1][0] * n[1] + inv_t[2][0] * n[2],
            inv_t[0][1] * n[0] + inv_t[1][1] * n[1] + inv_t[2][1] * n[2],
            inv_t[0][2] * n[0] + inv_t[1][2] * n[1] + inv_t[2][2] * n[2],
        ]
    };
    let len = (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt();
    if len > 1e-9 { [r[0] / len, r[1] / len, r[2] / len] } else { [0.0, 1.0, 0.0] }
}

fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

fn linear_to_srgb_byte(value: f32) -> u8 {
    let v = value.clamp(0.0, 1.0);
    let srgb = if v <= 0.003_130_8 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 };
    (srgb * 255.0).round().clamp(0.0, 255.0) as u8
}

struct GlbData {
    root: GltfRoot,
    bin: Vec<u8>,
}

fn parse_glb(bytes: &[u8]) -> Result<GlbData, String> {
    if bytes.len() < 20 {
        return Err("GLB file too short".into());
    }
    let u32_at =
        |at: usize| u32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]);
    if &bytes[0..4] != b"glTF" {
        return Err("expected glTF binary magic".into());
    }
    if u32_at(4) != 2 {
        return Err("only glTF binary version 2 is supported".into());
    }
    if u32_at(8) as usize != bytes.len() {
        return Err("GLB header total length does not match file size".into());
    }
    let json_len = u32_at(12) as usize;
    let json_type = u32_at(16);
    if json_type != 0x4E4F_534A || 20 + json_len > bytes.len() {
        return Err("GLB JSON chunk malformed".into());
    }
    let root: GltfRoot = serde_json::from_slice(&bytes[20..20 + json_len])
        .map_err(|e| format!("GLB JSON parse failed: {e}"))?;
    let mut cursor = 20 + json_len;
    let mut bin = Vec::new();
    while cursor + 8 <= bytes.len() {
        let len = u32_at(cursor) as usize;
        let kind = u32_at(cursor + 4);
        cursor += 8;
        if cursor + len > bytes.len() {
            return Err("GLB trailing chunk extends past file end".into());
        }
        if kind == 0x004E_4942 {
            bin = bytes[cursor..cursor + len].to_vec();
        }
        cursor += len;
    }
    Ok(GlbData { root, bin })
}

fn accessor_bytes<'a>(
    root: &GltfRoot,
    bin: &'a [u8],
    index: usize,
) -> Result<(&'a [u8], usize, usize), String> {
    let acc =
        root.accessors.get(index).ok_or_else(|| format!("GLB accessor {index} out of range"))?;
    if acc.count == 0 {
        return Err(format!("GLB accessor {index} is empty"));
    }
    let bv_index = acc.buffer_view.ok_or("GLB sparse or missing bufferView unsupported")?;
    let bv = root.buffer_views.get(bv_index).ok_or("GLB bufferView out of range")?;
    if bv.buffer != 0 {
        return Err("only buffer 0 (GLB BIN chunk) supported".into());
    }
    let comp_size = match acc.component_type {
        5121 => 1,
        5123 => 2,
        5125 | 5126 => 4,
        other => return Err(format!("unsupported accessor componentType {other}")),
    };
    let comps = match acc.kind.as_str() {
        "SCALAR" => 1,
        "VEC2" => 2,
        "VEC3" => 3,
        "VEC4" => 4,
        other => return Err(format!("unsupported accessor type {other}")),
    };
    let elem_size = comp_size * comps;
    let stride = bv.byte_stride.unwrap_or(elem_size);
    if stride < elem_size {
        return Err("GLB byteStride smaller than element size".into());
    }
    let start = bv.byte_offset.unwrap_or(0) + acc.byte_offset.unwrap_or(0);
    let end = start + (acc.count - 1) * stride + elem_size;
    let bv_end = bv.byte_offset.unwrap_or(0) + bv.byte_length;
    if end > bv_end || end > bin.len() {
        return Err(format!("GLB accessor {index} reads past bufferView bounds"));
    }
    Ok((&bin[start..start + (acc.count - 1) * stride + elem_size], stride, acc.count))
}

fn read_positions(root: &GltfRoot, bin: &[u8], index: usize) -> Result<Vec<[f32; 3]>, String> {
    let acc = root.accessors.get(index).ok_or("POSITION accessor missing")?;
    if acc.component_type != 5126 || acc.kind != "VEC3" {
        return Err("POSITION must be float32 VEC3".into());
    }
    let (bytes, stride, count) = accessor_bytes(root, bin, index)?;
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let o = i * stride;
        let v = [
            f32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]),
            f32::from_le_bytes([bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]]),
            f32::from_le_bytes([bytes[o + 8], bytes[o + 9], bytes[o + 10], bytes[o + 11]]),
        ];
        if !v.iter().all(|x| x.is_finite()) {
            return Err("POSITION contains non-finite coordinate".into());
        }
        out.push(v);
    }
    Ok(out)
}

fn read_normals(root: &GltfRoot, bin: &[u8], index: usize) -> Result<Vec<[f32; 3]>, String> {
    let acc = root.accessors.get(index).ok_or("NORMAL accessor missing")?;
    if acc.component_type != 5126 || acc.kind != "VEC3" {
        return Err("NORMAL must be float32 VEC3".into());
    }
    let (bytes, stride, count) = accessor_bytes(root, bin, index)?;
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let o = i * stride;
        let v = [
            f32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]),
            f32::from_le_bytes([bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]]),
            f32::from_le_bytes([bytes[o + 8], bytes[o + 9], bytes[o + 10], bytes[o + 11]]),
        ];
        let len = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        if len < 1e-6 {
            out.push([0.0, 1.0, 0.0]);
        } else {
            out.push([v[0] / len, v[1] / len, v[2] / len]);
        }
    }
    Ok(out)
}

fn read_indices(root: &GltfRoot, bin: &[u8], index: usize) -> Result<Vec<u32>, String> {
    let acc = root.accessors.get(index).ok_or("index accessor missing")?;
    if acc.kind != "SCALAR" {
        return Err("index accessor must be SCALAR".into());
    }
    let (bytes, stride, count) = accessor_bytes(root, bin, index)?;
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let o = i * stride;
        let value = match acc.component_type {
            5121 => u32::from(bytes[o]),
            5123 => u16::from_le_bytes([bytes[o], bytes[o + 1]]) as u32,
            5125 => u32::from_le_bytes([bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]]),
            other => return Err(format!("unsupported index componentType {other}")),
        };
        out.push(value);
    }
    Ok(out)
}

fn read_colors(root: &GltfRoot, bin: &[u8], index: usize) -> Result<Vec<[u8; 3]>, String> {
    let acc = root.accessors.get(index).ok_or("COLOR_0 accessor missing")?;
    if acc.kind != "VEC3" && acc.kind != "VEC4" {
        return Err("COLOR_0 must be VEC3 or VEC4".into());
    }
    let (bytes, stride, count) = accessor_bytes(root, bin, index)?;
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let o = i * stride;
        let rgb = match acc.component_type {
            5126 => [
                linear_to_srgb_byte(f32::from_le_bytes([
                    bytes[o],
                    bytes[o + 1],
                    bytes[o + 2],
                    bytes[o + 3],
                ])),
                linear_to_srgb_byte(f32::from_le_bytes([
                    bytes[o + 4],
                    bytes[o + 5],
                    bytes[o + 6],
                    bytes[o + 7],
                ])),
                linear_to_srgb_byte(f32::from_le_bytes([
                    bytes[o + 8],
                    bytes[o + 9],
                    bytes[o + 10],
                    bytes[o + 11],
                ])),
            ],
            5121 => [bytes[o], bytes[o + 1], bytes[o + 2]],
            5123 => [
                (u16::from_le_bytes([bytes[o], bytes[o + 1]]) as f32 / 257.0).round() as u8,
                (u16::from_le_bytes([bytes[o + 2], bytes[o + 3]]) as f32 / 257.0).round() as u8,
                (u16::from_le_bytes([bytes[o + 4], bytes[o + 5]]) as f32 / 257.0).round() as u8,
            ],
            other => return Err(format!("unsupported COLOR_0 componentType {other}")),
        };
        out.push(rgb);
    }
    Ok(out)
}

fn collect_nodes(
    root: &GltfRoot,
    nodes: &[usize],
    parent: &Mat4,
    world: &mut Vec<(usize, Mat4)>,
    depth: usize,
) -> Result<(), String> {
    if depth > 64 {
        return Err("GLB node hierarchy exceeds depth 64".into());
    }
    for &idx in nodes {
        let node =
            root.nodes.get(idx).ok_or_else(|| format!("GLB node index {idx} out of range"))?;
        let local = node_matrix(node)?;
        let combined = mul4(parent, &local);
        world.push((idx, combined));
        collect_nodes(root, &node.children, &combined, world, depth + 1)?;
    }
    Ok(())
}

pub fn compile_glb(
    input: &Path,
    output: &Path,
    options: &LandmarkCompileOptions,
) -> Result<LandmarkCompileReport, String> {
    let source = fs::read(input).map_err(|e| format!("read {}: {e}", input.display()))?;
    if source.len() > 32 * 1024 * 1024 {
        return Err("source GLB exceeds 32 MB build-time safety cap".into());
    }
    let glb = parse_glb(&source)?;
    let root = &glb.root;
    let mut node_transforms = Vec::new();
    if let Some(scene) = root.scenes.get(root.scene) {
        collect_nodes(root, &scene.nodes, &identity4(), &mut node_transforms, 0)?;
    } else {
        for i in 0..root.nodes.len() {
            collect_nodes(root, &[i], &identity4(), &mut node_transforms, 0)?;
        }
    }
    if node_transforms.is_empty() {
        return Err("GLB contains no scene nodes".into());
    }

    let mut positions: Vec<[f32; 3]> = Vec::new();
    let mut normals: Vec<[f32; 3]> = Vec::new();
    let mut indices: Vec<u32> = Vec::new();
    let mut material_keys: Vec<[u8; 4]> = Vec::new();

    for (node_idx, transform) in &node_transforms {
        let node = &root.nodes[*node_idx];
        let Some(mesh_idx) = node.mesh else { continue };
        let mesh =
            root.meshes.get(mesh_idx).ok_or_else(|| format!("GLB mesh {mesh_idx} out of range"))?;
        for prim in &mesh.primitives {
            if prim.mode.unwrap_or(4) != 4 {
                return Err("only TRIANGLES (mode 4) primitives are supported".into());
            }
            let pos_idx =
                prim.attributes.get("POSITION").copied().ok_or("primitive missing POSITION")?;
            let local_pos = read_positions(root, &glb.bin, pos_idx)?;
            let local_norm = match prim.attributes.get("NORMAL") {
                Some(&ni) => Some(read_normals(root, &glb.bin, ni)?),
                None => None,
            };
            let local_col = match prim.attributes.get("COLOR_0") {
                Some(&ci) => Some(read_colors(root, &glb.bin, ci)?),
                None => None,
            };
            if local_norm.as_ref().is_some_and(|n| n.len() != local_pos.len())
                || local_col.as_ref().is_some_and(|c| c.len() != local_pos.len())
            {
                return Err("GLB primitive attribute counts differ".into());
            }

            let default_rgb: [u8; 3] = {
                let factor = prim
                    .material
                    .and_then(|mi| root.materials.get(mi))
                    .and_then(|m| m.pbr.as_ref())
                    .and_then(|p| p.base_color_factor)
                    .unwrap_or([1.0, 1.0, 1.0, 1.0]);
                [
                    linear_to_srgb_byte(factor[0]),
                    linear_to_srgb_byte(factor[1]),
                    linear_to_srgb_byte(factor[2]),
                ]
            };

            let raw_indices = match prim.indices {
                Some(ii) => read_indices(root, &glb.bin, ii)?,
                None => (0..local_pos.len() as u32).collect(),
            };
            if raw_indices.len() % 3 != 0 {
                return Err("triangle index count is not a multiple of 3".into());
            }
            let base_vertex = positions.len();
            if local_pos.is_empty() {
                return Err("primitive has zero vertices".into());
            }
            for (i, p) in local_pos.iter().enumerate() {
                positions.push(transform_point(transform, *p));
                let n = local_norm
                    .as_ref()
                    .map(|normals_arr| transform_normal(transform, normals_arr[i]))
                    .unwrap_or([0.0, 1.0, 0.0]);
                normals.push(n);
                material_keys.push([
                    local_col.as_ref().map(|c| c[i][0]).unwrap_or(default_rgb[0]),
                    local_col.as_ref().map(|c| c[i][1]).unwrap_or(default_rgb[1]),
                    local_col.as_ref().map(|c| c[i][2]).unwrap_or(default_rgb[2]),
                    LMR1_KIND_LANDMARK,
                ]);
            }
            for chunk in raw_indices.chunks_exact(3) {
                let face_n = if local_norm.is_none() {
                    let p0 = positions[base_vertex + chunk[0] as usize];
                    let p1 = positions[base_vertex + chunk[1] as usize];
                    let p2 = positions[base_vertex + chunk[2] as usize];
                    let n = cross(
                        [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]],
                        [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]],
                    );
                    let len = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
                    if len > 1e-9 { [n[0] / len, n[1] / len, n[2] / len] } else { [0.0, 1.0, 0.0] }
                } else {
                    [0.0, 1.0, 0.0]
                };
                for &vi in chunk {
                    if (vi as usize) >= local_pos.len() {
                        return Err("triangle index out of range".into());
                    }
                    if local_norm.is_none() {
                        normals[base_vertex + vi as usize] = face_n;
                    }
                    indices.push((base_vertex + vi as usize) as u32);
                }
            }
        }
    }

    if positions.is_empty() || indices.is_empty() {
        return Err("GLB contained no triangle geometry".into());
    }
    if positions.len() > 2_000_000 || indices.len() > 6_000_000 {
        return Err("landmark exceeds vertex/triangle budget".into());
    }

    // Build compact material table keyed by exact RGBA; remap vertices to material indices.
    let mut palette_map: BTreeMap<[u8; 4], u16> = BTreeMap::new();
    let mut palette: Vec<[u8; 4]> = Vec::new();
    let mut vertex_mat: Vec<u16> = Vec::with_capacity(material_keys.len());
    for key in &material_keys {
        let next_id = palette.len() as u16;
        let id = *palette_map.entry(*key).or_insert_with(|| {
            palette.push(*key);
            next_id
        });
        vertex_mat.push(id);
    }
    if palette.len() > 256 {
        return Err(format!(
            "landmark uses {} distinct materials, exceeding the 256 palette limit",
            palette.len()
        ));
    }

    let mut min = [f32::INFINITY; 3];
    let mut max = [f32::NEG_INFINITY; 3];
    for p in &positions {
        for a in 0..3 {
            min[a] = min[a].min(p[a]);
            max[a] = max[a].max(p[a]);
        }
    }
    let extent = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    let height = extent[1];
    for e in extent {
        if e <= 0.5 || e > options.max_extent_metres {
            return Err(format!(
                "landmark extent {:?} outside (0.5, {}] metre scale budget",
                extent, options.max_extent_metres
            ));
        }
    }
    if height < 2.0 {
        return Err(format!("landmark height {height:.2} m is implausibly small"));
    }
    if let Some(expected) = options.expected_height {
        let tolerance = expected * options.height_tolerance_ratio;
        if (height - expected).abs() > tolerance {
            return Err(format!(
                "landmark height {height:.1} m differs from expected {expected:.1} m by more than {:.0}%",
                options.height_tolerance_ratio * 100.0
            ));
        }
    }

    // Deduplicate identical (position, quantized normal, material) vertices in deterministic
    // first-occurrence order. ModelBuilder emits unindexed per-triangle corners, so deduplication
    // cuts vertex payload and GPU upload size substantially without changing geometry or format.
    let mut seen: HashMap<([u32; 3], [u8; 3], u16), u32> = HashMap::new();
    let mut remap: Vec<u32> = Vec::with_capacity(positions.len());
    let mut out_positions: Vec<[f32; 3]> = Vec::new();
    let mut out_norm_bytes: Vec<[u8; 3]> = Vec::new();
    let mut out_mat: Vec<u16> = Vec::new();
    for i in 0..positions.len() {
        let n = normals[i];
        let nb = [
            (n[0].clamp(-1.0, 1.0) * 127.0).round() as i8 as u8,
            (n[1].clamp(-1.0, 1.0) * 127.0).round() as i8 as u8,
            (n[2].clamp(-1.0, 1.0) * 127.0).round() as i8 as u8,
        ];
        let key = (
            [positions[i][0].to_bits(), positions[i][1].to_bits(), positions[i][2].to_bits()],
            nb,
            vertex_mat[i],
        );
        let next_id = out_positions.len() as u32;
        let mapped = *seen.entry(key).or_insert_with(|| {
            out_positions.push(positions[i]);
            out_norm_bytes.push(nb);
            out_mat.push(vertex_mat[i]);
            next_id
        });
        remap.push(mapped);
    }
    let out_indices: Vec<u32> = indices.iter().map(|&idx| remap[idx as usize]).collect();

    let mut out = Vec::with_capacity(
        LMR1_HEADER_BYTES
            + palette.len() * 4
            + out_positions.len() * LMR1_VERTEX_BYTES
            + out_indices.len() * 4,
    );
    out.extend_from_slice(LMR1_MAGIC);
    out.extend_from_slice(&LMR1_VERSION.to_le_bytes());
    out.extend_from_slice(&(out_positions.len() as u32).to_le_bytes());
    out.extend_from_slice(&(out_indices.len() as u32).to_le_bytes());
    out.extend_from_slice(&(palette.len() as u32).to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    for v in min.iter().chain(max.iter()) {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for mat in &palette {
        out.extend_from_slice(mat);
    }
    for i in 0..out_positions.len() {
        for v in out_positions[i] {
            out.extend_from_slice(&v.to_le_bytes());
        }
        let nb = out_norm_bytes[i];
        out.push(nb[0]);
        out.push(nb[1]);
        out.push(nb[2]);
        out.push(0);
        out.extend_from_slice(&out_mat[i].to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
    }
    for idx in &out_indices {
        out.extend_from_slice(&idx.to_le_bytes());
    }

    validate_lmr1(&out)?;

    if let Some(parent) = output.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create {}: {e}", parent.display()))?;
    }
    fs::write(output, &out).map_err(|e| format!("write {}: {e}", output.display()))?;
    Ok(LandmarkCompileReport {
        source_glb: input.to_string_lossy().into_owned(),
        source_sha256: format!("{:x}", Sha256::digest(&source)),
        output_lmr: output.to_string_lossy().into_owned(),
        vertex_count: out_positions.len(),
        triangle_count: indices.len() / 3,
        material_count: palette.len(),
        byte_length: out.len(),
        bounds_min: min,
        bounds_max: max,
        height_metres: height,
    })
}

/// Validates an encoded LMR1 payload's length, bounds and index/material safety.
pub fn validate_lmr1(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() < LMR1_HEADER_BYTES || &bytes[0..4] != LMR1_MAGIC {
        return Err("invalid LMR1 header".into());
    }
    let u32_at =
        |at: usize| u32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]]);
    if u32_at(4) != LMR1_VERSION {
        return Err("unsupported LMR1 version".into());
    }
    let vc = u32_at(8) as usize;
    let ic = u32_at(12) as usize;
    let mc = u32_at(16) as usize;
    if vc == 0 || ic == 0 || ic % 3 != 0 || mc == 0 || mc > 256 {
        return Err("invalid LMR1 counts".into());
    }
    let expected = LMR1_HEADER_BYTES + mc * 4 + vc * LMR1_VERTEX_BYTES + ic * 4;
    if bytes.len() != expected {
        return Err("LMR1 length mismatch".into());
    }
    let cursor = LMR1_HEADER_BYTES + mc * 4;
    let mut min = [f32::INFINITY; 3];
    let mut max = [f32::NEG_INFINITY; 3];
    for v in 0..vc {
        let o = cursor + v * LMR1_VERTEX_BYTES;
        let mat = u16::from_le_bytes([bytes[o + 16], bytes[o + 17]]) as usize;
        if mat >= mc {
            return Err("LMR1 material index out of range".into());
        }
        for a in 0..3 {
            let b = o + a * 4;
            let f = f32::from_le_bytes([bytes[b], bytes[b + 1], bytes[b + 2], bytes[b + 3]]);
            if !f.is_finite() {
                return Err("LMR1 non-finite vertex".into());
            }
            min[a] = min[a].min(f);
            max[a] = max[a].max(f);
        }
    }
    let mut io = cursor + vc * LMR1_VERTEX_BYTES;
    for _ in 0..ic {
        let idx =
            u32::from_le_bytes([bytes[io], bytes[io + 1], bytes[io + 2], bytes[io + 3]]) as usize;
        if idx >= vc {
            return Err("LMR1 index out of range".into());
        }
        io += 4;
    }
    Ok(())
}

pub fn compile_glb_batch(
    inputs: Vec<(PathBuf, PathBuf, LandmarkCompileOptions)>,
) -> Result<Vec<LandmarkCompileReport>, String> {
    let mut out = Vec::new();
    for (input, output, opts) in inputs {
        out.push(compile_glb(&input, &output, &opts)?);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn minimal_triangle_glb() -> Vec<u8> {
        // Two separate triangles so material and index paths are both exercised.
        let positions: Vec<f32> = vec![
            0.0, 0.0, 0.0, 4.0, 0.0, 0.0, 0.0, 10.0, 0.0, 0.0, 0.0, -2.0, 4.0, 0.0, -2.0, 0.0,
            10.0, -2.0,
        ];
        let mut bin: Vec<u8> = Vec::new();
        for f in &positions {
            bin.extend_from_slice(&f.to_le_bytes());
        }
        while bin.len() % 4 != 0 {
            bin.push(0);
        }
        let indices: Vec<u16> = vec![0, 1, 2, 3, 4, 5];
        let idx_offset = bin.len();
        for i in indices {
            bin.extend_from_slice(&i.to_le_bytes());
        }
        while bin.len() % 4 != 0 {
            bin.push(0);
        }
        let json = serde_json::json!({
            "asset": {"version": "2.0"},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0}],
            "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "indices": 1, "material": 0}]}],
            "materials": [{"pbrMetallicRoughness": {"baseColorFactor": [0.8, 0.7, 0.6, 1.0]}}],
            "accessors": [
                {"bufferView": 0, "componentType": 5126, "count": 6, "type": "VEC3"},
                {"bufferView": 1, "componentType": 5123, "count": 6, "type": "SCALAR"}
            ],
            "bufferViews": [
                {"buffer": 0, "byteOffset": 0, "byteLength": idx_offset},
                {"buffer": 0, "byteOffset": idx_offset, "byteLength": bin.len() - idx_offset}
            ]
        });
        let mut json_bytes = serde_json::to_vec(&json).unwrap();
        while json_bytes.len() % 4 != 0 {
            json_bytes.push(b' ');
        }
        let total = 12 + 8 + json_bytes.len() + 8 + bin.len();
        let mut out = Vec::new();
        out.extend_from_slice(b"glTF");
        out.extend_from_slice(&2u32.to_le_bytes());
        out.extend_from_slice(&(total as u32).to_le_bytes());
        out.extend_from_slice(&(json_bytes.len() as u32).to_le_bytes());
        out.extend_from_slice(&0x4E4F_534Au32.to_le_bytes());
        out.extend_from_slice(&json_bytes);
        out.extend_from_slice(&(bin.len() as u32).to_le_bytes());
        out.extend_from_slice(&0x004E_4942u32.to_le_bytes());
        out.extend_from_slice(&bin);
        out
    }

    #[test]
    fn compiles_minimal_glb_into_valid_lmr1() {
        let dir = tempfile::tempdir().unwrap();
        let glb_path = dir.path().join("sample.glb");
        let lmr_path = dir.path().join("sample.lmr");
        fs::write(&glb_path, minimal_triangle_glb()).unwrap();
        let report = compile_glb(
            &glb_path,
            &lmr_path,
            &LandmarkCompileOptions { expected_height: Some(10.0), ..Default::default() },
        )
        .unwrap();
        assert_eq!(report.triangle_count, 2);
        assert!(report.height_metres > 9.9 && report.height_metres < 10.1);
        let lmr = fs::read(lmr_path).unwrap();
        assert_eq!(&lmr[0..4], b"LMR1");
        assert!(validate_lmr1(&lmr).is_ok());
    }

    #[test]
    fn rejects_wrong_scale_and_truncated_glb() {
        let dir = tempfile::tempdir().unwrap();
        let glb_path = dir.path().join("sample.glb");
        let lmr_path = dir.path().join("sample.lmr");
        let glb = minimal_triangle_glb();
        fs::write(&glb_path, &glb[..glb.len() - 3]).unwrap();
        assert!(compile_glb(&glb_path, &lmr_path, &LandmarkCompileOptions::default()).is_err());
        fs::write(&glb_path, glb).unwrap();
        assert!(
            compile_glb(
                &glb_path,
                &lmr_path,
                &LandmarkCompileOptions {
                    expected_height: Some(100.0),
                    height_tolerance_ratio: 0.05,
                    ..Default::default()
                }
            )
            .is_err()
        );
    }
}
