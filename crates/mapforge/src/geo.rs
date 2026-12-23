use serde::Serialize;

const EARTH_RADIUS: f64 = 6_371_008.8;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Bounds {
    pub west: f64,
    pub south: f64,
    pub east: f64,
    pub north: f64,
}

impl Bounds {
    pub fn validate(self) -> Result<Self, String> {
        if !self.west.is_finite()
            || !self.south.is_finite()
            || !self.east.is_finite()
            || !self.north.is_finite()
            || self.west >= self.east
            || self.south >= self.north
            || self.west < -180.0
            || self.east > 180.0
            || self.south < -85.0
            || self.north > 85.0
            || self.east - self.west > 2.0
            || self.north - self.south > 2.0
        {
            return Err(
                "invalid bounds: expected west < east, south < north, and at most 2 degrees".into(),
            );
        }
        Ok(self)
    }

    pub fn center(self) -> (f64, f64) {
        ((self.west + self.east) * 0.5, (self.south + self.north) * 0.5)
    }

    pub fn expanded(self, metres: f64) -> Self {
        let (_, clat) = self.center();
        let dlon = metres / (111_320.0 * clat.to_radians().cos().max(0.01));
        let dlat = metres / 110_574.0;
        Self {
            west: self.west - dlon,
            south: self.south - dlat,
            east: self.east + dlon,
            north: self.north + dlat,
        }
    }

    pub fn contains(self, lon: f64, lat: f64) -> bool {
        lon >= self.west && lon <= self.east && lat >= self.south && lat <= self.north
    }
}

#[derive(Debug, Clone, Copy)]
pub struct Projection {
    pub center_lon: f64,
    pub center_lat: f64,
}

impl Projection {
    pub fn for_bounds(bounds: Bounds) -> Self {
        let (center_lon, center_lat) = bounds.center();
        Self { center_lon, center_lat }
    }

    pub fn to_local(self, lon: f64, lat: f64) -> Point {
        let radius = EARTH_RADIUS;
        let x = (lon - self.center_lon).to_radians() * radius * self.center_lat.to_radians().cos();
        let z = -(lat - self.center_lat).to_radians() * radius;
        Point { x, z }
    }

    pub fn to_wgs84(self, x: f64, z: f64) -> (f64, f64) {
        let lat = self.center_lat - (z / EARTH_RADIUS).to_degrees();
        let lon = self.center_lon
            + (x / (EARTH_RADIUS * self.center_lat.to_radians().cos())).to_degrees();
        (lon, lat)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Point {
    pub x: f64,
    pub z: f64,
}

impl Point {
    pub fn distance(self, other: Self) -> f64 {
        (self.x - other.x).hypot(self.z - other.z)
    }

    pub fn cross(self, a: Self, b: Self) -> f64 {
        (a.x - self.x) * (b.z - self.z) - (a.z - self.z) * (b.x - self.x)
    }
}

pub fn signed_area(points: &[Point]) -> f64 {
    if points.len() < 3 {
        return 0.0;
    }
    points
        .iter()
        .zip(points.iter().cycle().skip(1))
        .take(points.len())
        .map(|(a, b)| a.x * b.z - b.x * a.z)
        .sum::<f64>()
        * 0.5
}

pub fn point_in_ring(point: Point, ring: &[Point]) -> bool {
    if ring.len() < 3 {
        return false;
    }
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

#[derive(Debug, Clone)]
pub struct Polygon {
    pub outer: Vec<Point>,
    pub holes: Vec<Vec<Point>>,
}

impl Polygon {
    pub fn area(&self) -> f64 {
        signed_area(&self.outer).abs()
            - self.holes.iter().map(|hole| signed_area(hole).abs()).sum::<f64>()
    }

    pub fn contains(&self, point: Point) -> bool {
        point_in_ring(point, &self.outer)
            && !self.holes.iter().any(|hole| point_in_ring(point, hole))
    }

    pub fn centroid(&self) -> Point {
        let count = self.outer.len().max(1) as f64;
        let sum = self
            .outer
            .iter()
            .fold(Point::default(), |acc, point| Point { x: acc.x + point.x, z: acc.z + point.z });
        Point { x: sum.x / count, z: sum.z / count }
    }
}

#[derive(Debug, Clone)]
pub struct OrientedBox {
    pub origin: Point,
    pub nx: usize,
    pub nz: usize,
    pub cos: f64,
    pub sin: f64,
}

impl OrientedBox {
    pub fn local_of(&self, point: Point) -> (f64, f64) {
        let dx = point.x - self.origin.x;
        let dz = point.z - self.origin.z;
        (dx * self.cos - dz * self.sin, dx * self.sin + dz * self.cos)
    }

    pub fn world_of(&self, u: f64, v: f64) -> Point {
        let a = u - self.nx as f64 * 0.5;
        let b = v - self.nz as f64 * 0.5;
        Point {
            x: self.origin.x + a * self.cos + b * self.sin,
            z: self.origin.z - a * self.sin + b * self.cos,
        }
    }
}

pub fn oriented_box(outer: &[Point]) -> Option<OrientedBox> {
    if outer.len() < 3 {
        return None;
    }
    let mut candidates = Vec::new();
    for (a, b) in outer.iter().zip(outer.iter().cycle().skip(1)).take(outer.len()) {
        let length = a.distance(*b);
        if length >= 1.0 {
            candidates.push(((b.z - a.z).atan2(b.x - a.x)).rem_euclid(std::f64::consts::FRAC_PI_2));
        }
    }
    candidates.sort_by(|a, b| a.total_cmp(b));
    candidates.dedup_by(|a, b| (*a - *b).abs() < 1e-4);
    if candidates.is_empty() {
        candidates.push(0.0);
    }

    let mut best: Option<(f64, OrientedBox)> = None;
    for angle in candidates {
        let cos = angle.cos();
        let sin = angle.sin();
        let mut min_u = f64::INFINITY;
        let mut max_u = f64::NEG_INFINITY;
        let mut min_v = f64::INFINITY;
        let mut max_v = f64::NEG_INFINITY;
        for point in outer {
            let u = point.x * cos - point.z * sin;
            let v = point.x * sin + point.z * cos;
            min_u = min_u.min(u);
            max_u = max_u.max(u);
            min_v = min_v.min(v);
            max_v = max_v.max(v);
        }
        let width = (max_u - min_u).max(1.0);
        let depth = (max_v - min_v).max(1.0);
        let area = width * depth;
        let u_mid = (min_u + max_u) * 0.5;
        let v_mid = (min_v + max_v) * 0.5;
        let origin = Point { x: u_mid * cos + v_mid * sin, z: -u_mid * sin + v_mid * cos };
        let nx = width.ceil().max(1.0) as usize;
        let nz = depth.ceil().max(1.0) as usize;
        if best.as_ref().is_none_or(|(current, _)| area < *current) {
            best = Some((area, OrientedBox { origin, nx, nz, cos, sin }));
        }
    }
    best.map(|(_, obb)| obb)
}

#[derive(Debug, Clone, Copy)]
pub struct SegmentDistance {
    pub distance: f64,
    pub t: f64,
}

pub fn point_segment_distance(point: Point, a: Point, b: Point) -> SegmentDistance {
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    let length_squared = dx * dx + dz * dz;
    let t = if length_squared <= 1e-12 {
        0.0
    } else {
        (((point.x - a.x) * dx + (point.z - a.z) * dz) / length_squared).clamp(0.0, 1.0)
    };
    let projected = Point { x: a.x + dx * t, z: a.z + dz * t };
    SegmentDistance { distance: point.distance(projected), t }
}

#[derive(Debug, Serialize)]
pub struct BoundsReport {
    pub west: f64,
    pub south: f64,
    pub east: f64,
    pub north: f64,
}
