use crate::Tuning;
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
use thiserror::Error;

pub type Cell = usize;
pub const SIZE: usize = 127;
pub const ZONES: usize = 5;
pub const CENTER: Cell = 63;
pub const DIRECTIONS: [(i8, i8); 6] = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)];

const fn full_radius() -> u8 {
    6
}
fn is_full(radius: &u8) -> bool {
    *radius == full_radius()
}

// IDs are dense in column order. Radius six retains the original draw addresses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Geometry {
    radius: u8,
    axial: &'static [(i8, i8)],
}

static BOARDS: LazyLock<[Vec<(i8, i8)>; 6]> = LazyLock::new(|| {
    std::array::from_fn(|i| {
        let n = (i + 1) as i8;
        (-n..=n)
            .flat_map(|q| (-n..=n).filter_map(move |r| ((q + r).abs() <= n).then_some((q, r))))
            .collect()
    })
});

impl Geometry {
    pub fn new(radius: u8) -> Option<Self> {
        let axial = BOARDS.get(usize::from(radius.checked_sub(1)?))?;
        Some(Self { radius, axial })
    }
    pub fn radius(self) -> u8 {
        self.radius
    }
    pub fn size(self) -> usize {
        self.axial.len()
    }
    pub fn center(self) -> Cell {
        self.size() / 2
    }
    pub fn coord(self, id: Cell) -> Option<(i8, i8)> {
        self.axial.get(id).copied()
    }
    pub fn cell(self, name: &str) -> Option<Cell> {
        let (&first, rest) = name.as_bytes().split_first()?;
        let q = first.to_ascii_uppercase().checked_sub(b'A')?;
        let r = std::str::from_utf8(rest).ok()?.parse::<u8>().ok()?;
        if q > 2 * self.radius
            || !(1..=2 * self.radius + 1).contains(&r)
            || !matches!(rest.first(), Some(b'1'..=b'9'))
        {
            return None;
        }
        self.axial
            .binary_search(&(q as i8 - self.radius as i8, r as i8 - self.radius as i8 - 1))
            .ok()
    }
    pub fn label(self, id: Cell) -> String {
        self.coord(id)
            .map(|(q, r)| {
                format!(
                    "{}{}",
                    char::from(b'A' + (q + self.radius as i8) as u8),
                    r + self.radius as i8 + 1
                )
            })
            .unwrap_or_default()
    }
    pub fn distance(self, a: Cell, b: Cell) -> u8 {
        let (Some((q, r)), Some((x, y))) = (self.coord(a), self.coord(b)) else {
            return u8::MAX;
        };
        q.abs_diff(x)
            .max(r.abs_diff(y))
            .max((q + r).abs_diff(x + y))
    }
    pub fn direction(self, from: Cell, to: Cell) -> Option<u8> {
        let (q, r) = self.coord(from)?;
        let (x, y) = self.coord(to)?;
        DIRECTIONS
            .iter()
            .position(|&delta| delta == (x - q, y - r))
            .map(|d| d as u8)
    }
}

// Existing callers of the free functions use the original Valley layout.
pub fn coord(id: Cell) -> Option<(i8, i8)> {
    Geometry::new(full_radius())?.coord(id)
}
pub fn cell(name: &str) -> Option<Cell> {
    Geometry::new(full_radius())?.cell(name)
}
pub fn label(id: Cell) -> String {
    Geometry::new(full_radius())
        .map(|g| g.label(id))
        .unwrap_or_default()
}
pub fn distance(a: Cell, b: Cell) -> u8 {
    Geometry::new(full_radius()).map_or(u8::MAX, |g| g.distance(a, b))
}
pub fn direction(a: Cell, b: Cell) -> Option<u8> {
    Geometry::new(full_radius())?.direction(a, b)
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Terrain {
    pub name: String,
    pub sensitivity: u8,
    pub access: u8,
    pub value: u8,
    pub traversable: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RawPack {
    pub schema: u8,
    #[serde(default = "full_radius", skip_serializing_if = "is_full")]
    pub radius: u8,
    pub name: String,
    pub severity: u8,
    pub disruption: u8,
    pub terrain: Vec<Terrain>,
    pub map: Vec<String>,
    pub settlements: [String; ZONES],
    pub links: Vec<[String; 2]>,
    pub opening: String,
    pub wind: [[u8; 2]; 13],
    pub clues: [[u8; 3]; 3],
    #[serde(default)]
    pub tuning: Tuning,
}
#[derive(Clone, Debug)]
pub struct Tile {
    pub terrain: usize,
    pub zone: usize,
    pub near: Vec<Cell>,
    pub links: Vec<Cell>,
}
#[derive(Debug)]
pub struct Pack {
    pub(crate) geometry: Geometry,
    pub(crate) data: RawPack,
    pub(crate) tiles: Vec<Tile>,
    pub(crate) settlements: [Cell; ZONES],
    pub(crate) opening: Cell,
    pub(crate) connected: [[bool; ZONES]; ZONES],
    digest: String,
    pub(crate) legacy: Option<String>,
}
impl Pack {
    pub fn geometry(&self) -> Geometry {
        self.geometry
    }
    pub fn settlements(&self) -> &[Cell; ZONES] {
        &self.settlements
    }
    pub fn connected_zones(&self, home: usize, zone: usize) -> bool {
        self.connected
            .get(home)
            .and_then(|row| row.get(zone))
            .copied()
            .unwrap_or(false)
    }

    pub fn digest(&self) -> &str {
        &self.digest
    }
    pub fn cells(&self) -> &[Tile] {
        &self.tiles
    }
    pub fn rules(&self) -> &RawPack {
        &self.data
    }
    pub fn terrain(&self, id: Cell) -> Option<&Terrain> {
        self.data.terrain.get(self.tiles.get(id)?.terrain)
    }
}
#[derive(Debug, Error)]
pub enum PackError {
    #[error("invalid pack field {0}")]
    Field(&'static str),
    #[error("invalid coordinate {0}")]
    Coordinate(String),
    #[error("cannot encode pack")]
    Encoding(#[from] serde_json::Error),
}

pub fn validate(mut raw: RawPack) -> Result<Pack, PackError> {
    use PackError::Field;
    if !raw.tuning.valid() {
        return Err(Field("tuning"));
    }
    if raw.schema != 1 {
        return Err(Field("schema"));
    }
    if raw.name.trim().is_empty() {
        return Err(Field("name"));
    }
    if raw.severity > 3 || raw.disruption > 3 {
        return Err(Field("severity/disruption"));
    }
    if raw.terrain.is_empty()
        || raw.terrain.len() > 10
        || raw
            .terrain
            .iter()
            .any(|t| t.name.is_empty() || t.sensitivity.max(t.access).max(t.value) > 3)
    {
        return Err(Field("terrain"));
    }
    if raw.wind.iter().any(|&[d, s]| d > 5 || s > 3)
        || raw.wind.windows(2).any(|w| {
            !matches!(w[0][0].abs_diff(w[1][0]), 0 | 1 | 5) || w[0][1].abs_diff(w[1][1]) > 1
        })
    {
        return Err(Field("wind"));
    }
    if raw
        .clues
        .iter()
        .any(|row| row.iter().copied().map(u16::from).sum::<u16>() != 100)
        || (0..3).any(|i| raw.clues.iter().all(|row| row[i] == 0))
    {
        return Err(Field("clues"));
    }
    let geometry = Geometry::new(raw.radius).ok_or(Field("radius"))?;
    let size = geometry.size();
    let radius = usize::from(raw.radius);
    let diameter = 2 * radius + 1;
    let parse = |s: &str| {
        geometry
            .cell(s)
            .ok_or_else(|| PackError::Coordinate(s.to_owned()))
    };
    let opening = parse(&raw.opening)?;
    let mut settlements = [0; ZONES];
    for (i, s) in raw.settlements.iter().enumerate() {
        let id = parse(s)?;
        if settlements[..i].contains(&id) {
            return Err(Field("settlements"));
        }
        settlements[i] = id;
    }
    if raw.map.len() != diameter
        || raw
            .map
            .iter()
            .enumerate()
            .any(|(i, row)| row.len() != diameter - i.abs_diff(radius))
    {
        return Err(Field("map"));
    }
    let mut tiles = Vec::with_capacity(size);
    for (id, code) in raw.map.iter().flat_map(|s| s.bytes()).enumerate() {
        let terrain = usize::from(code.checked_sub(b'0').ok_or(Field("map"))?);
        if terrain >= raw.terrain.len() {
            return Err(Field("map.terrain"));
        }
        let zone = (0..ZONES)
            .min_by_key(|&z| geometry.distance(id, settlements[z]))
            .ok_or(Field("settlements"))?;
        let near = (0..size)
            .filter(|&b| geometry.distance(id, b) == 1)
            .collect();
        tiles.push(Tile {
            terrain,
            zone,
            near,
            links: vec![],
        });
    }
    if settlements
        .iter()
        .chain([&geometry.center()])
        .any(|&id| !raw.terrain[tiles[id].terrain].traversable)
    {
        return Err(Field("settlements/post"));
    }
    for pair in &mut raw.links {
        pair.sort();
    }
    raw.links.sort();
    if raw.links.len() > 32 {
        return Err(Field("links"));
    }
    for [a, b] in &raw.links {
        let (a, b) = (parse(a)?, parse(b)?);
        if geometry.distance(a, b) < 2 || tiles[a].links.contains(&b) {
            return Err(Field("links"));
        }
        tiles[a].links.push(b);
        tiles[b].links.push(a);
    }
    let mut connected = [[false; ZONES]; ZONES];
    for t in &mut tiles {
        t.links.sort_unstable();
    }
    for t in &tiles {
        connected[t.zone][t.zone] = true;
        for &b in t.near.iter().chain(&t.links) {
            connected[t.zone][tiles[b].zone] = true;
        }
    }
    if (0..ZONES).any(|z| {
        !tiles
            .iter()
            .any(|t| t.zone == z && raw.terrain[t.terrain].access > 0)
    }) {
        return Err(Field("terrain.access"));
    }
    let digest = crate::codec::digest(&raw)?;
    let legacy = crate::codec::old_pack(&raw)?;
    Ok(Pack {
        geometry,
        data: raw,
        tiles,
        settlements,
        opening,
        connected,
        digest,
        legacy,
    })
}
