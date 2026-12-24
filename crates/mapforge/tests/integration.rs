use std::fs;
use std::io::Write;

use mapforge::geo::{Bounds, Projection, point_in_ring};
use mapforge::{BakeOptions, bake};
use osmpbfreader::fileformat::{Blob, BlobHeader};
use osmpbfreader::osmformat::{Node, PrimitiveBlock, PrimitiveGroup, StringTable, Way};
use proptest::prelude::*;
use protobuf::{Message, MessageField};
use serde_json::Value;

const BOUNDS: Bounds = Bounds { west: -0.002, south: 50.9998, east: 0.002, north: 51.0002 };

fn write_fixture_xml() -> String {
    r##"<osm version="0.6">
      <node id="1" lat="51.0000" lon="0.0000"/>
      <node id="2" lat="51.0001" lon="0.0000"/>
      <node id="3" lat="51.0001" lon="0.0001"/>
      <node id="4" lat="51.0000" lon="0.0001"/>
      <node id="10" lat="50.99985" lon="-0.0015"/>
      <node id="11" lat="50.99985" lon="0.0015"/>
      <node id="12" lat="50.99988" lon="0" natural="tree" height="12"/>
      <way id="20"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="1"/><tag k="building" v="apartments"/><tag k="building:levels" v="5"/><tag k="building:colour" v="#c4b08a"/><tag k="roof:shape" v="gabled"/></way>
      <way id="30"><nd ref="10"/><nd ref="11"/><tag k="highway" v="residential"/><tag k="width" v="8"/></way>
    </osm>"##.into()
}

fn bake_once(directory: &std::path::Path, input: &std::path::Path, id: &str) -> std::path::PathBuf {
    let output = directory.join(id);
    bake(&BakeOptions {
        input: input.to_path_buf(),
        output: output.clone(),
        id: id.into(),
        name: "Fixture City".into(),
        bounds: BOUNDS,
        resolution: 1.0,
        seed: 17,
        infer_props: true,
        generated_at: Some("2026-01-01T00:00:00Z".into()),
    })
    .unwrap();
    output
}

fn snapshot_pack(root: &std::path::Path) -> Vec<(String, Vec<u8>)> {
    let mut result = Vec::new();
    for entry in walkdir(root) {
        let relative = entry.strip_prefix(root).unwrap().to_string_lossy().into_owned();
        result.push((relative, fs::read(&entry).unwrap()));
    }
    result.sort_by(|a, b| a.0.cmp(&b.0));
    result
}

fn walkdir(root: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut result = Vec::new();
    for entry in fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            result.extend(walkdir(&path));
        } else {
            result.push(path);
        }
    }
    result
}

#[test]
fn xml_bake_is_deterministic_and_has_expected_binary_records() {
    let directory = tempfile::tempdir().unwrap();
    let input = directory.path().join("fixture.osm");
    fs::write(&input, write_fixture_xml()).unwrap();
    let first = bake_once(directory.path(), &input, "fixture-city");
    let second_root = tempfile::tempdir().unwrap();
    let second = bake_once(second_root.path(), &input, "fixture-city");

    let a = snapshot_pack(&first);
    let b = snapshot_pack(&second);
    assert_eq!(a, b, "content files and metadata must be deterministic with fixed generated_at");

    let manifest: Value =
        serde_json::from_str(&fs::read_to_string(first.join("manifest.json")).unwrap()).unwrap();
    assert_eq!(manifest["formatVersion"], 1);
    assert_eq!(manifest["buildings"]["totalCount"], 1);
    let building_chunk = manifest["buildings"]["chunks"][0]["path"].as_str().unwrap();
    let bytes = fs::read(first.join(building_chunk)).unwrap();
    assert_eq!(&bytes[0..4], b"BLD1");
    assert!(bytes.len() > 48);
    let nx = u16::from_le_bytes([bytes[28], bytes[29]]) as usize;
    let nz = u16::from_le_bytes([bytes[30], bytes[31]]) as usize;
    assert_eq!(bytes[43] & 1, 1, "generic buildings need directional roof payloads");
    assert_eq!(bytes.len(), 81 + nx * nz * 6, "flagged payload length must include roof data");
    let edge_start = 48 + nx * nz;
    assert!(
        bytes[edge_start..edge_start + nx * nz * 4].iter().any(|value| *value > 0),
        "gabled fixture must have raised roof edges"
    );

    let terrain_chunk = manifest["terrain"]["chunks"][0]["path"].as_str().unwrap();
    let terrain = fs::read(first.join(terrain_chunk)).unwrap();
    assert_eq!(&terrain[0..4], b"TRN1");
    let road_pixels = terrain[12..].chunks_exact(1).filter(|byte| byte[0] == 1).count();
    assert!(road_pixels > 10, "expected asphalt cells from road way");
}

fn encode_blob(header_type: &str, payload: Vec<u8>) -> Vec<u8> {
    let mut blob = Blob::new();
    blob.raw = Some(payload);
    let blob_bytes = blob.write_to_bytes().unwrap();
    let mut header = BlobHeader::new();
    header.type_ = Some(header_type.into());
    header.datasize = Some(blob_bytes.len() as i32);
    let header_bytes = header.write_to_bytes().unwrap();
    let mut output = Vec::new();
    output.extend_from_slice(&(header_bytes.len() as u32).to_be_bytes());
    output.extend_from_slice(&header_bytes);
    output.extend_from_slice(&blob_bytes);
    output
}

#[test]
fn pbf_reader_decodes_dense_like_primitive_nodes_and_delta_ways() {
    let directory = tempfile::tempdir().unwrap();
    let input = directory.path().join("fixture.osm.pbf");
    let mut strings = StringTable::new();
    strings.s = vec![b"".to_vec(), b"building".to_vec(), b"yes".to_vec()];
    let mut group = PrimitiveGroup::new();
    for (id, lon, lat) in
        [(1, 0.0, 51.0), (2, 0.0001, 51.0), (3, 0.0001, 51.0001), (4, 0.0, 51.0001)]
    {
        let mut node = Node::new();
        node.id = Some(id);
        node.lat = Some((lat * 10_000_000.0) as i64);
        node.lon = Some((lon * 10_000_000.0) as i64);
        group.nodes.push(node);
    }
    let mut way = Way::new();
    way.id = Some(50);
    way.keys = vec![1];
    way.vals = vec![2];
    way.refs = vec![1, 1, 1, 1, -3];
    group.ways.push(way);
    let mut block = PrimitiveBlock::new();
    block.stringtable = MessageField::some(strings);
    block.primitivegroup.push(group);

    let mut bytes = encode_blob("OSMHeader", Vec::new());
    bytes.extend_from_slice(&encode_blob("OSMData", block.write_to_bytes().unwrap()));
    let mut file = fs::File::create(&input).unwrap();
    file.write_all(&bytes).unwrap();
    let summary = bake(&BakeOptions {
        input,
        output: directory.path().join("pbf-map"),
        id: "pbf-map".into(),
        name: "PBF Map".into(),
        bounds: BOUNDS,
        resolution: 1.0,
        seed: 1,
        infer_props: false,
        generated_at: Some("2026-01-01T00:00:00Z".into()),
    })
    .unwrap();
    assert_eq!(summary.buildings, 1, "PBF fixture should yield one square building");
}

proptest! {
    #[test]
    fn projection_round_trip_and_point_membership_are_consistent(lon in -0.001f64..0.001, lat in 50.999f64..51.001) {
        let projection = Projection::for_bounds(BOUNDS);
        let point = projection.to_local(lon, lat);
        let (back_lon, back_lat) = projection.to_wgs84(point.x, point.z);
        prop_assert!((back_lon - lon).abs() < 1e-12);
        prop_assert!((back_lat - lat).abs() < 1e-12);
        let ring = [mapforge::geo::Point { x: -50.0, z: -50.0 }, mapforge::geo::Point { x: 50.0, z: -50.0 }, mapforge::geo::Point { x: 50.0, z: 50.0 }, mapforge::geo::Point { x: -50.0, z: 50.0 }];
        prop_assert_eq!(point_in_ring(mapforge::geo::Point { x: point.x.clamp(-40.0, 40.0), z: point.z.clamp(-40.0, 40.0) }, &ring), true);
    }
}
