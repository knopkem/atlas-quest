use crate::osm::Tags;

pub mod ground {
    pub const GRASS: u8 = 0;
    pub const ASPHALT: u8 = 1;
    pub const PAVEMENT: u8 = 2;
    pub const PLAZA: u8 = 3;
    pub const COURTYARD: u8 = 4;
    pub const MARKING: u8 = 5;
    pub const WATER: u8 = 6;
    pub const PARKING: u8 = 7;
    pub const FOREST: u8 = 8;
    pub const DIRT: u8 = 9;
    pub const RAIL: u8 = 11;
    pub const COBBLE: u8 = 12;
    pub const SCRUB: u8 = 13;
    pub const GARDEN: u8 = 14;
}

pub mod style {
    pub const MASONRY: u8 = 0;
    pub const MODERN_BLOCK: u8 = 1;
    pub const OFFICE: u8 = 2;
    pub const HOUSE: u8 = 3;
    pub const HALL: u8 = 4;
    pub const CHURCH: u8 = 5;
    pub const RETAIL: u8 = 6;
    pub const CIVIC: u8 = 7;
    pub const GLASS: u8 = 10;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RoofShape {
    Flat,
    Gabled,
    Hipped,
    Pyramidal,
    Skillion,
}

#[derive(Debug, Clone)]
pub struct BuildingSpec {
    pub style: u8,
    pub color: [u8; 3],
    pub roof_color: [u8; 3],
    pub wall_height: f64,
    pub roof_height: f64,
    pub roof_shape: RoofShape,
    pub inferred_height: bool,
}

pub fn parse_length(text: &str) -> Option<f64> {
    let normalized = text.trim().replace(',', ".");
    let token = normalized.split_whitespace().next()?;
    let numeric: String = token
        .chars()
        .take_while(|character| {
            character.is_ascii_digit() || *character == '.' || *character == '-'
        })
        .collect();
    let value: f64 = numeric.parse().ok()?;
    if !value.is_finite() || value < 0.0 {
        return None;
    }
    if normalized.contains("ft") || normalized.contains('\'') {
        Some(value * 0.3048)
    } else {
        Some(value)
    }
}

fn first_tag<'a>(tags: &'a Tags, keys: &[&str]) -> Option<&'a str> {
    keys.iter().find_map(|key| tags.get(*key).map(String::as_str))
}

pub fn parse_color(text: &str) -> Option<[u8; 3]> {
    let lower = text.trim().to_ascii_lowercase();
    let named = match lower.as_str() {
        "white" => Some([226, 224, 214]),
        "offwhite" | "off-white" | "ivory" | "cream" => Some([222, 211, 184]),
        "grey" | "gray" | "lightgrey" | "light-gray" | "silver" => Some([166, 163, 154]),
        "darkgrey" | "darkgray" | "dark-grey" => Some([92, 90, 87]),
        "black" => Some([40, 39, 42]),
        "red" | "darkred" | "brick" | "terracotta" => Some([164, 72, 52]),
        "brown" | "darkbrown" => Some([116, 80, 54]),
        "beige" | "tan" | "sand" => Some([196, 176, 136]),
        "yellow" | "lightyellow" => Some([216, 190, 108]),
        "orange" => Some([202, 118, 58]),
        "blue" | "lightblue" => Some([106, 134, 162]),
        "green" | "darkgreen" => Some([102, 128, 92]),
        _ => None,
    };
    if named.is_some() {
        return named;
    }
    let hex = lower.strip_prefix('#').unwrap_or(&lower);
    if hex.len() == 6 && hex.chars().all(|character| character.is_ascii_hexdigit()) {
        let r = u8::from_str_radix(&hex[0..2], 16).ok()?;
        let g = u8::from_str_radix(&hex[2..4], 16).ok()?;
        let b = u8::from_str_radix(&hex[4..6], 16).ok()?;
        Some([r, g, b])
    } else {
        None
    }
}

pub fn stable_seed(text: &str) -> u32 {
    let mut hash: u32 = 2_166_136_261;
    for byte in text.as_bytes() {
        hash ^= u32::from(*byte);
        hash = hash.wrapping_mul(16_777_619);
    }
    hash
}

pub fn hash_random(seed: u32, salt: u32) -> f64 {
    let mut value = seed.wrapping_add(salt.wrapping_mul(0x9e37_79b9));
    value = (value ^ (value >> 16)).wrapping_mul(0x85eb_ca6b);
    value = (value ^ (value >> 13)).wrapping_mul(0xc2b2_ae35);
    value ^= value >> 16;
    f64::from(value & 0x00ff_ffff) / 16_777_216.0
}

pub fn building_style(tags: &Tags) -> u8 {
    let material = first_tag(tags, &["facade:material", "building:material"])
        .unwrap_or_default()
        .to_ascii_lowercase();
    if material.contains("glass") {
        return style::GLASS;
    }
    let building = tags.get("building").map(String::as_str).unwrap_or("yes");
    match building {
        "garage" | "garages" | "shed" | "industrial" | "warehouse" | "storage_tank" | "silo" => {
            style::HALL
        }
        "church" | "cathedral" | "chapel" | "mosque" | "synagogue" | "temple" => style::CHURCH,
        "office" | "commercial" => {
            if tags
                .get("building:levels")
                .and_then(|v| parse_length(v))
                .is_some_and(|levels| levels >= 8.0)
            {
                style::OFFICE
            } else {
                style::RETAIL
            }
        }
        "retail" | "supermarket" | "mall" | "kiosk" => style::RETAIL,
        "house" | "detached" | "residential" => {
            if building == "residential" {
                style::MASONRY
            } else {
                style::HOUSE
            }
        }
        "civic" | "public" | "townhall" | "train_station" | "hospital" | "school"
        | "university" => style::CIVIC,
        "apartments" | "dormitory" => style::MASONRY,
        _ => {
            let levels =
                tags.get("building:levels").and_then(|value| parse_length(value)).unwrap_or(4.0);
            if levels >= 7.0 { style::MODERN_BLOCK } else { style::MASONRY }
        }
    }
}

fn default_wall_color(style: u8, seed: u32) -> [u8; 3] {
    const MASONRY: &[[u8; 3]] = &[
        [202, 186, 152],
        [190, 174, 145],
        [184, 156, 124],
        [210, 199, 174],
        [164, 160, 148],
        [174, 102, 76],
        [188, 188, 168],
        [176, 168, 153],
        [196, 156, 124],
        [152, 156, 158],
        [196, 182, 160],
        [142, 86, 64],
    ];
    const MODERN: &[[u8; 3]] = &[
        [178, 176, 166],
        [152, 155, 155],
        [194, 190, 178],
        [164, 157, 145],
        [118, 132, 146],
        [174, 164, 146],
    ];
    match style {
        style::HOUSE => [214, 203, 175],
        style::HALL => [152, 154, 150],
        style::CHURCH => [205, 197, 174],
        style::CIVIC => [198, 190, 166],
        style::GLASS => [122, 145, 150],
        style::OFFICE | style::MODERN_BLOCK => MODERN[(seed % MODERN.len() as u32) as usize],
        _ => MASONRY[(seed % MASONRY.len() as u32) as usize],
    }
}

fn default_roof_color(style: u8, seed: u32) -> [u8; 3] {
    const ROOFS: &[[u8; 3]] =
        &[[164, 92, 64], [138, 74, 60], [96, 100, 106], [124, 132, 112], [176, 132, 104]];
    if matches!(style, style::HALL | style::OFFICE | style::GLASS) {
        [118, 120, 122]
    } else {
        ROOFS[(seed % ROOFS.len() as u32) as usize]
    }
}

pub fn building_spec(tags: &Tags, identity: &str) -> BuildingSpec {
    let seed = stable_seed(identity);
    let style = building_style(tags);
    let explicit_height = first_tag(tags, &["height", "building:height"]).and_then(parse_length);
    let levels = first_tag(tags, &["building:levels"])
        .and_then(parse_length)
        .or_else(|| first_tag(tags, &["building:levels:max"]).and_then(parse_length));
    let default_height = match style {
        style::HOUSE => 8.0,
        style::HALL => 9.0,
        style::CHURCH => 18.0,
        style::OFFICE | style::GLASS => 26.0,
        style::MODERN_BLOCK => 22.0,
        _ => 16.0,
    };
    let inferred_height = explicit_height.is_none();
    let wall_height = if let Some(height) = explicit_height {
        height.clamp(2.5, 240.0)
    } else if let Some(levels) = levels {
        (levels * 3.05 + 1.4).clamp(3.0, 240.0)
    } else {
        (default_height * (0.85 + hash_random(seed, 3) * 0.3)).clamp(3.0, 240.0)
    };
    let explicit_roof_height = tags.get("roof:height").and_then(|value| parse_length(value));
    let roof_shape = tags
        .get("roof:shape")
        .map(|value| match value.as_str() {
            "gabled" | "gambrel" => RoofShape::Gabled,
            "hipped" | "mansard" => RoofShape::Hipped,
            "pyramidal" | "onion" | "dome" => RoofShape::Pyramidal,
            "skillion" => RoofShape::Skillion,
            "flat" => RoofShape::Flat,
            _ => RoofShape::Flat,
        })
        .unwrap_or_else(|| {
            if style == style::HOUSE || (style == style::MASONRY && hash_random(seed, 7) > 0.4) {
                RoofShape::Gabled
            } else {
                RoofShape::Flat
            }
        });
    let roof_height = explicit_roof_height.unwrap_or_else(|| match roof_shape {
        RoofShape::Flat => 0.0,
        _ => (wall_height * 0.22).clamp(1.8, 14.0),
    });
    let wall_color = first_tag(tags, &["building:colour", "building:color"])
        .and_then(parse_color)
        .unwrap_or_else(|| default_wall_color(style, seed));
    let roof_color = tags
        .get("roof:colour")
        .or_else(|| tags.get("roof:color"))
        .and_then(|value| parse_color(value))
        .unwrap_or_else(|| default_roof_color(style, seed));
    BuildingSpec {
        style,
        color: wall_color,
        roof_color,
        wall_height,
        roof_height,
        roof_shape,
        inferred_height,
    }
}

pub fn ground_kind_for_tags(tags: &Tags) -> Option<u8> {
    if let Some(highway) = tags.get("highway").map(String::as_str) {
        return match highway {
            "footway" | "path" | "steps" | "cycleway" => Some(ground::PAVEMENT),
            "pedestrian" => Some(ground::PLAZA),
            _ => Some(ground::ASPHALT),
        };
    }
    if tags.get("railway").is_some_and(|value| value == "rail") {
        return Some(ground::RAIL);
    }
    if let Some(natural) = tags.get("natural").map(String::as_str) {
        return match natural {
            "water" | "waterway" | "bay" | "pond" | "lake" => Some(ground::WATER),
            "wood" => Some(ground::FOREST),
            "scrub" | "heath" => Some(ground::SCRUB),
            "sand" | "beach" | "shingle" | "bare_rock" => Some(ground::DIRT),
            "grassland" => Some(ground::GRASS),
            _ => None,
        };
    }
    if let Some(landuse) = tags.get("landuse").map(String::as_str) {
        return match landuse {
            "forest" => Some(ground::FOREST),
            "meadow" | "grass" | "recreation_ground" | "village_green" => Some(ground::GRASS),
            "farmland" | "farmyard" => Some(ground::DIRT),
            "railway" => Some(ground::RAIL),
            _ => None,
        };
    }
    if let Some(leisure) = tags.get("leisure").map(String::as_str) {
        return match leisure {
            "park" | "garden" => Some(ground::GARDEN),
            "pitch" | "golf_course" => Some(ground::GRASS),
            "swimming_pool" => Some(ground::WATER),
            "plaza" => Some(ground::PLAZA),
            _ => None,
        };
    }
    if tags.get("amenity").is_some_and(|value| value == "parking") {
        return Some(ground::PARKING);
    }
    if tags.get("place").is_some_and(|value| value == "square") {
        return Some(ground::PLAZA);
    }
    None
}

pub fn road_width(tags: &Tags) -> f64 {
    if let Some(width) = tags.get("width").and_then(|value| parse_length(value)) {
        return width.clamp(1.5, 60.0);
    }
    match tags.get("highway").map(String::as_str).unwrap_or("") {
        "motorway" | "trunk" => 22.0,
        "primary" => 14.0,
        "secondary" => 11.0,
        "tertiary" => 9.0,
        "residential" | "unclassified" => 7.0,
        "service" => 4.5,
        "living_street" => 5.5,
        "pedestrian" => 8.0,
        "footway" | "cycleway" => 2.5,
        "path" | "steps" => 1.8,
        _ => 5.0,
    }
}
