use std::collections::{BTreeMap, HashSet};
use std::fs::File;
use std::io::BufReader;
use std::path::Path;

use osmpbfreader::{OsmObj, OsmPbfReader};
use quick_xml::Reader;
use quick_xml::events::{BytesStart, Event};

use crate::geo::{Bounds, Point, Polygon, Projection};

pub type Tags = BTreeMap<String, String>;

#[derive(Debug, Clone)]
pub struct SourceNode {
    pub id: i64,
    pub lon: f64,
    pub lat: f64,
    pub tags: Tags,
}

#[derive(Debug, Clone)]
pub struct SourceWay {
    pub id: i64,
    pub refs: Vec<i64>,
    pub tags: Tags,
}

#[derive(Debug, Clone)]
pub struct RelationMember {
    pub object_type: char,
    pub id: i64,
    pub role: String,
}

#[derive(Debug, Clone)]
pub struct SourceRelation {
    pub id: i64,
    pub members: Vec<RelationMember>,
    pub tags: Tags,
}

#[derive(Debug, Default, Clone)]
pub struct SourceData {
    pub nodes: BTreeMap<i64, SourceNode>,
    pub ways: BTreeMap<i64, SourceWay>,
    pub relations: BTreeMap<i64, SourceRelation>,
}

impl SourceData {
    pub fn node_point(&self, id: i64, projection: Projection) -> Option<Point> {
        self.nodes.get(&id).map(|node| projection.to_local(node.lon, node.lat))
    }

    pub fn way_points(&self, way: &SourceWay, projection: Projection) -> Vec<Point> {
        way.refs.iter().filter_map(|id| self.node_point(*id, projection)).collect()
    }

    pub fn way_polygons(&self, way: &SourceWay, projection: Projection) -> Vec<Polygon> {
        let mut points = self.way_points(way, projection);
        clean_ring(&mut points);
        if points.len() < 3 {
            return Vec::new();
        }
        vec![Polygon { outer: points, holes: Vec::new() }]
    }

    pub fn relation_polygons(
        &self,
        relation: &SourceRelation,
        projection: Projection,
    ) -> Vec<Polygon> {
        let mut outer_segments: Vec<Vec<Point>> = Vec::new();
        let mut inner_segments: Vec<Vec<Point>> = Vec::new();
        for member in &relation.members {
            if member.object_type != 'w' {
                continue;
            }
            if let Some(way) = self.ways.get(&member.id) {
                let mut points = self.way_points(way, projection);
                clean_open_ring(&mut points);
                if points.len() >= 2 {
                    if member.role == "inner" {
                        inner_segments.push(points);
                    } else {
                        outer_segments.push(points);
                    }
                }
            }
        }
        let outer_rings = stitch_segments(outer_segments);
        let inner_rings = stitch_segments(inner_segments);
        let mut polygons: Vec<Polygon> = outer_rings
            .into_iter()
            .filter(|ring| ring.len() >= 3)
            .map(|outer| Polygon { outer, holes: Vec::new() })
            .collect();
        for hole in inner_rings {
            if let Some(owner) = polygons.iter_mut().find(|polygon| {
                hole.first().is_some_and(|point| point_in_ring_simple(*point, &polygon.outer))
            }) {
                owner.holes.push(hole);
            }
        }
        polygons.sort_by(|a, b| b.area().total_cmp(&a.area()));
        polygons
    }

    pub fn retain_interesting_bbox(&mut self, bbox: Bounds) {
        let expanded = bbox.expanded(150.0);
        self.nodes.retain(|_, node| expanded.contains(node.lon, node.lat));
    }
}

pub fn clean_open_ring(points: &mut Vec<Point>) {
    points.dedup_by(|a, b| a.distance(*b) < 0.01);
    if points.len() >= 2 && points[0].distance(*points.last().unwrap()) < 0.01 {
        points.pop();
    }
    points.dedup_by(|a, b| a.distance(*b) < 0.01);
}

pub fn clean_ring(points: &mut Vec<Point>) {
    clean_open_ring(points);
}

pub fn point_in_ring_simple(point: Point, ring: &[Point]) -> bool {
    let mut inside = false;
    let mut previous = ring.len() - 1;
    for current in 0..ring.len() {
        let a = ring[current];
        let b = ring[previous];
        if (a.z > point.z) != (b.z > point.z)
            && point.x < (b.x - a.x) * (point.z - a.z) / (b.z - a.z) + a.x
        {
            inside = !inside;
        }
        previous = current;
    }
    inside
}

pub fn stitch_segments(mut segments: Vec<Vec<Point>>) -> Vec<Vec<Point>> {
    let mut rings = Vec::new();
    while !segments.is_empty() {
        let mut current = segments.remove(0);
        loop {
            clean_open_ring(&mut current);
            if current.len() < 2 {
                break;
            }
            let first = current[0];
            let last = *current.last().unwrap();
            if first.distance(last) < 0.05 && current.len() >= 4 {
                current.pop();
                break;
            }
            let mut match_index = None;
            let mut mode = 0;
            for (index, segment) in segments.iter().enumerate() {
                let s0 = segment[0];
                let s1 = *segment.last().unwrap();
                if last.distance(s0) < 0.05 {
                    match_index = Some(index);
                    mode = 0;
                    break;
                } else if last.distance(s1) < 0.05 {
                    match_index = Some(index);
                    mode = 1;
                    break;
                } else if first.distance(s1) < 0.05 {
                    match_index = Some(index);
                    mode = 2;
                    break;
                } else if first.distance(s0) < 0.05 {
                    match_index = Some(index);
                    mode = 3;
                    break;
                }
            }
            let Some(index) = match_index else { break };
            let mut next = segments.remove(index);
            match mode {
                0 => current.extend(next.drain(1..)),
                1 => {
                    next.reverse();
                    current.extend(next.drain(1..));
                }
                2 => {
                    next.pop();
                    next.extend(current);
                    current = next;
                }
                _ => {
                    next.reverse();
                    next.pop();
                    next.extend(current);
                    current = next;
                }
            }
        }
        clean_ring(&mut current);
        if current.len() >= 3 {
            rings.push(current);
        }
    }
    rings
}

pub fn load_osm(path: &Path, bbox: Bounds) -> Result<SourceData, String> {
    let extension = path.extension().and_then(|s| s.to_str()).unwrap_or_default().to_lowercase();
    let mut data = if extension == "pbf" || extension == "osm-pbf" {
        load_pbf(path, bbox)?
    } else {
        load_xml(path)?
    };
    let mut relevant_node_ids = HashSet::new();
    for node in data.nodes.values() {
        if bbox.expanded(100.0).contains(node.lon, node.lat) {
            relevant_node_ids.insert(node.id);
        }
    }
    data.ways.retain(|_, way| way.refs.iter().any(|id| relevant_node_ids.contains(id)));
    let way_ids: HashSet<i64> = data.ways.keys().copied().collect();
    data.relations.retain(|_, relation| {
        relation
            .members
            .iter()
            .any(|member| member.object_type == 'w' && way_ids.contains(&member.id))
    });
    data.retain_interesting_bbox(bbox);
    Ok(data)
}

fn load_pbf(path: &Path, bbox: Bounds) -> Result<SourceData, String> {
    let file =
        File::open(path).map_err(|error| format!("cannot open {}: {error}", path.display()))?;
    let mut reader = OsmPbfReader::new(BufReader::new(file));
    let objects = reader
        .get_objs_and_deps(|object| match object {
            OsmObj::Node(node) => bbox.expanded(100.0).contains(node.lon(), node.lat()),
            OsmObj::Way(way) => !way.tags.is_empty(),
            OsmObj::Relation(relation) => {
                relation.tags.get("type").map(|v| v.as_str()) == Some("multipolygon")
            }
        })
        .map_err(|error| format!("failed to read PBF: {error}"))?;

    let mut data = SourceData::default();
    let mut ordered: Vec<OsmObj> = objects.into_values().collect();
    ordered.sort_by_key(OsmObj::id);
    for object in ordered {
        match object {
            OsmObj::Node(node) => {
                data.nodes.insert(
                    node.id.0,
                    SourceNode {
                        id: node.id.0,
                        lon: node.lon(),
                        lat: node.lat(),
                        tags: node
                            .tags
                            .iter()
                            .map(|(k, v)| (k.to_string(), v.to_string()))
                            .collect(),
                    },
                );
            }
            OsmObj::Way(way) => {
                data.ways.insert(
                    way.id.0,
                    SourceWay {
                        id: way.id.0,
                        refs: way.nodes.iter().map(|id| id.0).collect(),
                        tags: way
                            .tags
                            .iter()
                            .map(|(k, v)| (k.to_string(), v.to_string()))
                            .collect(),
                    },
                );
            }
            OsmObj::Relation(relation) => {
                data.relations.insert(
                    relation.id.0,
                    SourceRelation {
                        id: relation.id.0,
                        tags: relation
                            .tags
                            .iter()
                            .map(|(k, v)| (k.to_string(), v.to_string()))
                            .collect(),
                        members: relation
                            .refs
                            .iter()
                            .map(|member| RelationMember {
                                object_type: match member.member {
                                    osmpbfreader::OsmId::Node(_) => 'n',
                                    osmpbfreader::OsmId::Way(_) => 'w',
                                    osmpbfreader::OsmId::Relation(_) => 'r',
                                },
                                id: member.member.inner_id(),
                                role: member.role.to_string(),
                            })
                            .collect(),
                    },
                );
            }
        }
    }
    Ok(data)
}

fn load_xml(path: &Path) -> Result<SourceData, String> {
    let file =
        File::open(path).map_err(|error| format!("cannot open {}: {error}", path.display()))?;
    let mut reader = Reader::from_reader(BufReader::new(file));
    reader.config_mut().trim_text(true);
    let mut buffer = Vec::new();
    let mut data = SourceData::default();
    let mut current_node: Option<SourceNode> = None;
    let mut current_way: Option<SourceWay> = None;
    let mut current_relation: Option<SourceRelation> = None;

    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => handle_xml_start(
                &event,
                &mut current_node,
                &mut current_way,
                &mut current_relation,
            )?,
            Ok(Event::Empty(event)) => handle_xml_empty(
                &event,
                &mut current_node,
                &mut current_way,
                &mut current_relation,
                &mut data,
            )?,
            Ok(Event::End(event)) => {
                let name = event.name();
                match name.as_ref() {
                    b"node" => {
                        if let Some(node) = current_node.take() {
                            data.nodes.insert(node.id, node);
                        }
                    }
                    b"way" => {
                        if let Some(way) = current_way.take() {
                            data.ways.insert(way.id, way);
                        }
                    }
                    b"relation" => {
                        if let Some(relation) = current_relation.take() {
                            data.relations.insert(relation.id, relation);
                        }
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) => break,
            Err(error) => return Err(format!("invalid OSM XML: {error}")),
            _ => {}
        }
        buffer.clear();
    }
    Ok(data)
}

fn attribute(event: &BytesStart<'_>, key: &[u8]) -> Result<Option<String>, String> {
    for item in event.attributes() {
        let attribute = item.map_err(|error| format!("XML attribute error: {error}"))?;
        if attribute.key.as_ref() == key {
            let value =
                attribute.unescape_value().map_err(|error| format!("XML value error: {error}"))?;
            return Ok(Some(value.into_owned()));
        }
    }
    Ok(None)
}

fn required_attribute(event: &BytesStart<'_>, key: &[u8]) -> Result<String, String> {
    attribute(event, key)?
        .ok_or_else(|| format!("missing XML attribute {}", String::from_utf8_lossy(key)))
}

fn handle_xml_start(
    event: &BytesStart<'_>,
    node: &mut Option<SourceNode>,
    way: &mut Option<SourceWay>,
    relation: &mut Option<SourceRelation>,
) -> Result<(), String> {
    match event.name().as_ref() {
        b"node" => {
            let id = required_attribute(event, b"id")?.parse().map_err(|_| "invalid node id")?;
            let lat =
                required_attribute(event, b"lat")?.parse().map_err(|_| "invalid node latitude")?;
            let lon =
                required_attribute(event, b"lon")?.parse().map_err(|_| "invalid node longitude")?;
            *node = Some(SourceNode { id, lat, lon, tags: Tags::new() });
        }
        b"way" => {
            let id = required_attribute(event, b"id")?.parse().map_err(|_| "invalid way id")?;
            *way = Some(SourceWay { id, refs: Vec::new(), tags: Tags::new() });
        }
        b"relation" => {
            let id =
                required_attribute(event, b"id")?.parse().map_err(|_| "invalid relation id")?;
            *relation = Some(SourceRelation { id, members: Vec::new(), tags: Tags::new() });
        }
        _ => {}
    }
    Ok(())
}

fn handle_xml_empty(
    event: &BytesStart<'_>,
    node: &mut Option<SourceNode>,
    way: &mut Option<SourceWay>,
    relation: &mut Option<SourceRelation>,
    data: &mut SourceData,
) -> Result<(), String> {
    match event.name().as_ref() {
        b"node" => {
            let id = required_attribute(event, b"id")?.parse().map_err(|_| "invalid node id")?;
            let lat =
                required_attribute(event, b"lat")?.parse().map_err(|_| "invalid node latitude")?;
            let lon =
                required_attribute(event, b"lon")?.parse().map_err(|_| "invalid node longitude")?;
            data.nodes.insert(id, SourceNode { id, lat, lon, tags: Tags::new() });
        }
        b"tag" => {
            let key = required_attribute(event, b"k")?;
            let value = required_attribute(event, b"v")?;
            if let Some(current) = node {
                current.tags.insert(key, value);
            } else if let Some(current) = way {
                current.tags.insert(key, value);
            } else if let Some(current) = relation {
                current.tags.insert(key, value);
            }
        }
        b"nd" => {
            if let Some(current) = way {
                let reference =
                    required_attribute(event, b"ref")?.parse().map_err(|_| "invalid node ref")?;
                current.refs.push(reference);
            }
        }
        b"member" => {
            if let Some(current) = relation {
                let type_name = required_attribute(event, b"type")?;
                let object_type = match type_name.as_str() {
                    "node" => 'n',
                    "way" => 'w',
                    "relation" => 'r',
                    _ => return Err(format!("unknown relation member type {type_name}")),
                };
                let id =
                    required_attribute(event, b"ref")?.parse().map_err(|_| "invalid member ref")?;
                let role = attribute(event, b"role")?.unwrap_or_default();
                current.members.push(RelationMember { object_type, id, role });
            }
        }
        _ => {}
    }
    Ok(())
}

pub fn deduplicate_relation_ways(data: &SourceData) -> HashSet<i64> {
    let mut result = HashSet::new();
    for relation in data.relations.values() {
        if relation.tags.get("type").map(String::as_str) == Some("multipolygon") {
            for member in &relation.members {
                if member.object_type == 'w' {
                    result.insert(member.id);
                }
            }
        }
    }
    result
}
