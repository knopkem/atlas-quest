#!/usr/bin/env node
/** Computes local expansion placements from cached OSM footprints and baked terrain. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, repoRoot, writeJson } from './content-lib.mjs';

const queries = [
  ...readJson(join(repoRoot, 'content', 'wiki-queries-europe-expansion.json')).queries,
  ...readJson(join(repoRoot, 'content', 'wiki-queries-germany-expansion.json')).queries,
];
const cities = readJson(join(repoRoot, 'content', 'cities.source.json')).cities;
const bakes = readJson(join(repoRoot, 'content', 'city-bake-sources.json')).bakes;
const cityById = new Map(cities.map((city) => [city.id, city]));

const groupCityByQuery = {
  colosseum: 'rome-historic-centre',
  'roman-forum': 'rome-historic-centre',
  'pantheon-rome': 'rome-historic-centre',
  'trevi-fountain': 'rome-historic-centre',
  'spanish-steps': 'rome-historic-centre',
  'st-peters-basilica': 'rome-historic-centre',
  parthenon: 'athens-historic-centre',
  erechtheion: 'athens-historic-centre',
  'propylaea-athens': 'athens-historic-centre',
  'temple-of-athena-nike': 'athens-historic-centre',
  'temple-of-olympian-zeus': 'athens-historic-centre',
  'panathenaic-stadium': 'athens-historic-centre',
  'belem-tower': 'lisbon-tagus-centre',
  'jeronimos-monastery': 'lisbon-tagus-centre',
  'monument-to-the-discoveries': 'lisbon-tagus-centre',
  'sao-jorge-castle': 'lisbon-tagus-centre',
  'lisbon-cathedral': 'lisbon-tagus-centre',
  'praca-do-comercio': 'lisbon-tagus-centre',
  'hungarian-parliament': 'budapest-danube-centre',
  'buda-castle': 'budapest-danube-centre',
  'fishermans-bastion': 'budapest-danube-centre',
  'matthias-church-budapest': 'budapest-danube-centre',
  'szechenyi-chain-bridge': 'budapest-danube-centre',
  'st-stephens-basilica-budapest': 'budapest-danube-centre',
  'royal-castle-warsaw': 'warsaw-old-town',
  'old-town-market-place-warsaw': 'warsaw-old-town',
  'warsaw-barbican': 'warsaw-old-town',
  'st-johns-archcathedral-warsaw': 'warsaw-old-town',
  'sigismunds-column': 'warsaw-old-town',
  'palace-of-culture-and-science': 'warsaw-old-town',
  'royal-palace-stockholm': 'stockholm-gamla-stan',
  'stockholm-cathedral': 'stockholm-gamla-stan',
  'stockholm-city-hall': 'stockholm-gamla-stan',
  'swedish-parliament-house': 'stockholm-gamla-stan',
  'vasa-museum': 'stockholm-gamla-stan',
  'riddarholmen-church': 'stockholm-gamla-stan',
  'frauenkirche-munich': 'munich-centre',
  'new-town-hall-munich': 'munich-centre',
  'cologne-cathedral': 'cologne-centre',
  'elbe-philharmonie': 'hamburg-hafencity',
  'neuschwanstein-castle': 'schwangau-castles',
  'frauenkirche-dresden': 'dresden-altstadt',
  'zwinger-dresden': 'dresden-altstadt',
  'heidelberg-castle': 'heidelberg-old-town',
  'sanssouci-palace': 'potsdam-sanssouci',
  'aachen-cathedral': 'aachen-centre',
};

function groundHeight(city, x, z) {
  const mapDir = join(repoRoot, city.mapDir);
  const m = readJson(join(mapDir, 'manifest.json'));
  const cs = m.terrain.cellSize;
  const cc = m.terrain.chunkCells;
  const gx = Math.floor((x - m.world.minX) / cs);
  const gz = Math.floor((z - m.world.minZ) / cs);
  const cx = Math.floor(gx / cc);
  const cz = Math.floor(gz / cc);
  const ref = m.terrain.chunks.find((c) => c.x === cx && c.z === cz);
  if (!ref) return 0;
  const bytes = readFileSync(join(mapDir, ref.path));
  const w = Math.min(cc, m.terrain.width - cx * cc);
  const h = Math.min(cc, m.terrain.height - cz * cc);
  const lx = gx - cx * cc;
  const lz = gz - cz * cc;
  if (lx < 0 || lz < 0 || lx >= w || lz >= h) return 0;
  return bytes.readInt16LE(12 + (lz * w + lx) * 2) / 4;
}

function toLocal(manifest, lon, lat) {
  const proj = manifest.projection;
  const R = proj.equatorialRadiusMetres;
  return [
    (lon - proj.centerLon) * (Math.PI / 180) * R * Math.cos((proj.centerLat * Math.PI) / 180),
    -(lat - proj.centerLat) * (Math.PI / 180) * R,
  ];
}

function toWgs(manifest, x, z) {
  const proj = manifest.projection;
  const R = proj.equatorialRadiusMetres;
  return {
    lon: proj.centerLon + (x / (R * Math.cos((proj.centerLat * Math.PI) / 180))) * (180 / Math.PI),
    lat: proj.centerLat - (z / R) * (180 / Math.PI),
  };
}

function tagsOf(body) {
  const tags = {};
  for (const match of body.matchAll(/<tag\s+k="([^"]*)"\s+v="([^"]*)"/g)) tags[match[1]] = match[2];
  return tags;
}

const xmlCache = new Map();
function osmData(cityId) {
  if (xmlCache.has(cityId)) return xmlCache.get(cityId);
  const bake = bakes.find((b) => b.id === cityId);
  const xml = readFileSync(join(repoRoot, bake.osmInput), 'utf8');
  const nodes = new Map();
  for (const m of xml.matchAll(/<node\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/node>)/g)) {
    const attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    nodes.set(attrs.id, [Number(attrs.lon), Number(attrs.lat)]);
  }
  const ways = [];
  for (const m of xml.matchAll(/<way\s+([^>]*)>([\s\S]*?)<\/way>/g)) {
    const tags = tagsOf(m[2]);
    const refs = [...m[2].matchAll(/<nd\s+ref="([^"]+)"/g)].map((r) => r[1]);
    const pts = refs.map((r) => nodes.get(r)).filter(Boolean);
    if (pts.length >= 3) ways.push({ tags, pts });
  }
  const data = { nodes, ways };
  xmlCache.set(cityId, data);
  return data;
}

function areaDeg2(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area) / 2;
}

const cityFlag = process.argv.indexOf('--city');
const onlyCities =
  cityFlag >= 0 && process.argv[cityFlag + 1]
    ? new Set(process.argv[cityFlag + 1].split(',').map((id) => id.trim()))
    : null;
const placementsPath = join(repoRoot, 'content', 'expansion-placements.json');
const placements = (() => {
  try {
    return readJson(placementsPath);
  } catch {
    return {};
  }
})();
const selectedQueries = onlyCities ? queries.filter((q) => onlyCities.has(groupCityByQuery[q.id])) : queries;
for (const q of selectedQueries) {
  const cityId = groupCityByQuery[q.id];
  if (!cityId) throw new Error(`No city mapping for ${q.id}`);
  const city = cityById.get(cityId);
  const manifest = readJson(join(repoRoot, city.mapDir, 'manifest.json'));
  const data = osmData(cityId);
  const [qx, qz] = toLocal(manifest, q.wgs84.lon, q.wgs84.lat);
  const tagged = data.ways.filter((w) => w.tags.wikidata === q.qid);
  let chosen = tagged.sort((a, b) => areaDeg2(b.pts) - areaDeg2(a.pts))[0];
  if (!chosen) {
    // A named way within 220 m is a useful secondary OSM hint when QID is on a relation or building:part.
    const candidates = data.ways.filter((w) => {
      if (!w.tags.name) return false;
      const cx = w.pts.reduce((s, p) => s + toLocal(manifest, p[0], p[1])[0], 0) / w.pts.length;
      const cz = w.pts.reduce((s, p) => s + toLocal(manifest, p[0], p[1])[1], 0) / w.pts.length;
      return Math.hypot(cx - qx, cz - qz) < 220;
    });
    // Do not silently bind a differently named monument: prefer Wikidata/query position.
    void candidates;
  }
  let x = qx;
  let z = qz;
  let yaw = 0;
  let footprintHint = [40, 40];
  let wgs84Footprint = q.wgs84;
  let matchType = 'wikidata-p625';
  if (chosen) {
    const local = chosen.pts.map((p) => toLocal(manifest, p[0], p[1]));
    const cx = local.reduce((s, p) => s + p[0], 0) / local.length;
    const cz = local.reduce((s, p) => s + p[1], 0) / local.length;
    x = cx;
    z = cz;
    const xs = local.map((p) => p[0] - cx);
    const zs = local.map((p) => p[1] - cz);
    const xx = xs.reduce((s, v) => s + v * v, 0);
    const zz = zs.reduce((s, v) => s + v * v, 0);
    const xz = xs.reduce((s, v, i) => s + v * zs[i], 0);
    const theta = 0.5 * Math.atan2(2 * xz, xx - zz);
    yaw = -theta;
    const width = Math.sqrt(Math.max(...xs.map((v, i) => v * v + zs[i] * zs[i]))) * 2 || 40;
    footprintHint = [
      Math.min(500, Math.round(width)),
      Math.min(500, Math.max(20, Math.round(Math.sqrt(Math.min(zz, xx))))),
    ];
    wgs84Footprint = toWgs(manifest, x, z);
    matchType = 'osm-wikidata-way';
  }
  // Normalize long-axis yaw to a stable range.
  while (yaw > Math.PI / 2) yaw -= Math.PI;
  while (yaw < -Math.PI / 2) yaw += Math.PI;
  yaw = Number(yaw.toFixed(4));
  const groundY = groundHeight(city, x, z);
  placements[q.id] = {
    cityId,
    position: { x: Number(x.toFixed(2)), y: Number(groundY.toFixed(2)), z: Number(z.toFixed(2)) },
    groundY: Number(groundY.toFixed(2)),
    yaw,
    camYaw: Number((yaw + 0.75).toFixed(4)),
    footprintHint,
    wgs84Footprint: {
      lon: Number(wgs84Footprint.lon.toFixed(6)),
      lat: Number(wgs84Footprint.lat.toFixed(6)),
    },
    matchType,
  };
  console.log(
    q.id,
    cityId,
    `x=${x.toFixed(1)} z=${z.toFixed(1)} y=${groundY.toFixed(1)} yaw=${yaw}`,
    matchType,
  );
}

writeJson(placementsPath, placements);
