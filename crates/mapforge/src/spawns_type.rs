use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Spawn {
    pub x: f64,
    pub z: f64,
    pub heading: f64,
}
