import { assertSafeSectionPath } from './atp1';

export const CONTENT_SCHEMA_VERSION = 1 as const;
export const CONTENT_PROFILES = ['vertical-slice', 'release'] as const;
export type ContentProfile = (typeof CONTENT_PROFILES)[number];

export const LANDMARK_STATUSES = [
  'candidate',
  'needs-model',
  'exploration-only',
  'quiz-ready',
  'disabled',
] as const;
export type LandmarkStatus = (typeof LANDMARK_STATUSES)[number];

export const CONTINENT_IDS = [
  'europe',
  'asia',
  'africa',
  'north-america',
  'south-america',
  'oceania',
  'antarctica',
] as const;
export type ContinentId = (typeof CONTINENT_IDS)[number];

export const TOUR_PACK_KINDS = ['continent', 'country'] as const;
export type TourPackKind = (typeof TOUR_PACK_KINDS)[number];

export interface Vec3Record {
  x: number;
  y: number;
  z: number;
}

export interface ModelBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface LandmarkModelRef {
  /** Logical section inside the city ATP1 bundle, ending in .lmr. */
  section: string;
  bounds: ModelBounds;
  sourceRevision: string;
  validated: boolean;
  /** Optional source GLB hash for reproducibility. */
  sourceSha256?: string;
  /** Placement yaw around Y in radians (0 aligns local +x with world east). */
  yaw?: number;
}

export interface QuizCameraPreset {
  target: [number, number, number];
  yaw: number;
  zoomIndex: number;
  orbitSeconds: number;
  minZoomIndex: number;
  maxZoomIndex: number;
  validated?: boolean;
}

export interface ExplorerCameraPreset {
  target: [number, number, number];
  yaw: number;
  zoomIndex: number;
}

export interface SourceRecord {
  type: 'wikipedia' | 'wikidata' | 'osm' | 'commons' | 'model-reference' | 'other';
  url: string;
  title?: string;
  language?: string;
  revision?: string;
  accessedAt: string;
  license: string;
}

export interface LandmarkImage {
  section: string;
  alt: string;
  author: string;
  sourceUrl: string;
  license: string;
}

export interface LandmarkContent {
  schemaVersion: typeof CONTENT_SCHEMA_VERSION;
  id: string;
  cityId: string;
  name: string;
  localName: string;
  aliases: string[];
  countryCode: string;
  category: string;
  status: LandmarkStatus;
  difficulty: number;
  importance: number;
  position: Vec3Record;
  wgs84: { lon: number; lat: number };
  labelAnchor: Vec3Record;
  model?: LandmarkModelRef;
  quizCamera?: QuizCameraPreset;
  explorerCamera: ExplorerCameraPreset;
  /** Radius in metres used to suppress overlapping generic OSM building envelopes and frame hints. */
  footprintRadius?: number;
  /** Extra metres added around model bounds when suppressing nearby generic OSM envelopes. */
  suppressionRadius?: number;
  summary: string;
  fact: string;
  sources: SourceRecord[];
  image?: LandmarkImage;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface CityContent {
  id: string;
  /** Short city name used in city-recognition answers (e.g. "Prague"). */
  name: string;
  countryCode: string;
  continentId: ContinentId;
  /** Extra ISO country codes (for cross-border landmarks); defaults to []. */
  additionalCountryCodes?: string[];
  /** Relative static bundle URL, e.g. "cities/prague-old-town.pack". */
  bundlePath: string;
  mapManifestId: string;
  center: { lon: number; lat: number };
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  previewPath?: string;
  sha256?: string;
  byteLength?: number;
}

export interface TourPackContent {
  id: string;
  name: string;
  kind: TourPackKind;
  continentId: ContinentId;
  countryCode?: string;
  cityIds?: string[];
  excludedCityIds?: string[];
}

export interface RootContentIndex {
  formatVersion: 1;
  contentVersion: string;
  cities: CityContent[];
  landmarks: LandmarkContent[];
  tourPacks: TourPackContent[];
}

export function isContinentId(value: unknown): value is ContinentId {
  return typeof value === 'string' && (CONTINENT_IDS as readonly string[]).includes(value);
}

export function isLandmarkStatus(value: unknown): value is LandmarkStatus {
  return typeof value === 'string' && (LANDMARK_STATUSES as readonly string[]).includes(value);
}

export function normalizeLandmarkText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isKebabId(value: string): boolean {
  return /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseVec3Tuple(value: unknown, label: string): [number, number, number] {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(isFiniteNumber))
    throw new Error(`${label} must be three finite numbers`);
  return [value[0]!, value[1]!, value[2]!];
}

function parseVec3Record(value: unknown, label: string): Vec3Record {
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y) || !isFiniteNumber(value.z))
    throw new Error(`${label} must have finite x, y, z`);
  return { x: value.x, y: value.y, z: value.z };
}

export function parseCityContent(value: unknown): CityContent {
  if (!isRecord(value)) throw new Error('City entry must be an object');
  const requiredStrings = ['id', 'name', 'countryCode', 'bundlePath', 'mapManifestId'] as const;
  for (const key of requiredStrings) {
    if (typeof value[key] !== 'string' || !value[key])
      throw new Error(`City.${key} must be a non-empty string`);
  }
  if (typeof value.id !== 'string') throw new Error('City.id must be a string');
  const cityIdLabel = value.id;
  if (!isKebabId(value.id)) throw new Error(`City id "${cityIdLabel}" must be lowercase kebab-case`);
  if (!isContinentId(value.continentId))
    throw new Error(`City ${cityIdLabel}: invalid or missing continentId`);
  const primaryCountry = (value.countryCode as string).toUpperCase();
  const additionalCountryCodes: string[] = [];
  if (value.additionalCountryCodes !== undefined) {
    if (!Array.isArray(value.additionalCountryCodes))
      throw new Error(`City ${cityIdLabel}: additionalCountryCodes must be an array`);
    for (const code of value.additionalCountryCodes) {
      if (typeof code !== 'string' || !/^[A-Za-z]{2}$/.test(code))
        throw new Error(`City ${cityIdLabel}: invalid additionalCountryCode`);
      const upper = code.toUpperCase();
      if (upper === primaryCountry)
        throw new Error(`City ${cityIdLabel}: additionalCountryCode matches primary countryCode`);
      if (additionalCountryCodes.includes(upper))
        throw new Error(`City ${cityIdLabel}: duplicate additionalCountryCode ${upper}`);
      additionalCountryCodes.push(upper);
    }
  }
  const center = value.center;
  if (!isRecord(center) || !isFiniteNumber(center.lon) || !isFiniteNumber(center.lat))
    throw new Error(`City ${cityIdLabel}: invalid center`);
  const wb = value.worldBounds;
  if (
    !isRecord(wb) ||
    !isFiniteNumber(wb.minX) ||
    !isFiniteNumber(wb.maxX) ||
    !isFiniteNumber(wb.minZ) ||
    !isFiniteNumber(wb.maxZ) ||
    wb.minX >= wb.maxX ||
    wb.minZ >= wb.maxZ
  )
    throw new Error(`City ${cityIdLabel}: invalid worldBounds`);
  const city: CityContent = {
    id: cityIdLabel,
    name: value.name as string,
    countryCode: primaryCountry,
    continentId: value.continentId,
    additionalCountryCodes,
    bundlePath: value.bundlePath as string,
    mapManifestId: value.mapManifestId as string,
    center: { lon: center.lon, lat: center.lat },
    worldBounds: { minX: wb.minX, maxX: wb.maxX, minZ: wb.minZ, maxZ: wb.maxZ },
  };
  if (value.previewPath !== undefined) {
    if (typeof value.previewPath !== 'string') throw new Error(`City ${value.id}: invalid previewPath`);
    city.previewPath = value.previewPath;
  }
  if (value.sha256 !== undefined) {
    if (typeof value.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(value.sha256))
      throw new Error(`City ${value.id}: invalid sha256`);
    city.sha256 = value.sha256;
  }
  if (value.byteLength !== undefined) {
    if (!isFiniteNumber(value.byteLength) || value.byteLength <= 0)
      throw new Error(`City ${value.id}: invalid byteLength`);
    city.byteLength = value.byteLength;
  }
  return city;
}

export function parseLandmarkContent(value: unknown): LandmarkContent {
  if (!isRecord(value)) throw new Error('Landmark entry must be an object');
  const id = typeof value.id === 'string' ? value.id : '<unknown>';
  const strings = ['cityId', 'name', 'localName', 'countryCode', 'category', 'summary', 'fact'] as const;
  for (const key of strings) {
    if (typeof value[key] !== 'string' || !value[key].trim())
      throw new Error(`${id}: ${key} must be a non-empty string`);
  }
  if (value.schemaVersion !== CONTENT_SCHEMA_VERSION)
    throw new Error(`${id}: unsupported schemaVersion ${String(value.schemaVersion)}`);
  if (!isKebabId(value.id as string)) throw new Error(`${id}: id must be lowercase kebab-case`);
  if (!isLandmarkStatus(value.status)) throw new Error(`${id}: invalid status ${String(value.status)}`);
  if (!Array.isArray(value.aliases) || !value.aliases.every((a) => typeof a === 'string' && a.trim()))
    throw new Error(`${id}: aliases must be an array of non-empty strings`);
  if (
    !isFiniteNumber(value.difficulty) ||
    !Number.isInteger(value.difficulty) ||
    value.difficulty < 1 ||
    value.difficulty > 5
  )
    throw new Error(`${id}: difficulty must be an integer 1..5`);
  if (!isFiniteNumber(value.importance) || value.importance < 0 || value.importance > 100)
    throw new Error(`${id}: importance must be between 0 and 100`);
  if (!isRecord(value.wgs84) || !isFiniteNumber(value.wgs84.lon) || !isFiniteNumber(value.wgs84.lat))
    throw new Error(`${id}: invalid wgs84`);

  const ec = value.explorerCamera;
  if (!isRecord(ec) || !isFiniteNumber(ec.yaw) || !isFiniteNumber(ec.zoomIndex))
    throw new Error(`${id}: invalid explorerCamera`);

  const landmark: LandmarkContent = {
    schemaVersion: CONTENT_SCHEMA_VERSION,
    id: value.id as string,
    cityId: value.cityId as string,
    name: value.name as string,
    localName: value.localName as string,
    aliases: (value.aliases as string[]).map((a) => a.trim()),
    countryCode: (value.countryCode as string).toUpperCase(),
    category: value.category as string,
    status: value.status,
    difficulty: value.difficulty,
    importance: value.importance,
    position: parseVec3Record(value.position, `${id}.position`),
    wgs84: { lon: value.wgs84.lon, lat: value.wgs84.lat },
    labelAnchor: parseVec3Record(value.labelAnchor, `${id}.labelAnchor`),
    explorerCamera: {
      target: parseVec3Tuple(ec.target, `${id}.explorerCamera.target`),
      yaw: ec.yaw,
      zoomIndex: ec.zoomIndex,
    },
    summary: (value.summary as string).trim(),
    fact: (value.fact as string).trim(),
    sources: [],
  };

  if (value.footprintRadius !== undefined) {
    if (!isFiniteNumber(value.footprintRadius) || value.footprintRadius <= 0 || value.footprintRadius > 250)
      throw new Error(`${id}: invalid footprintRadius`);
    landmark.footprintRadius = value.footprintRadius;
  }
  if (value.suppressionRadius !== undefined) {
    if (
      !isFiniteNumber(value.suppressionRadius) ||
      value.suppressionRadius < 0 ||
      value.suppressionRadius > 200
    )
      throw new Error(`${id}: invalid suppressionRadius`);
    landmark.suppressionRadius = value.suppressionRadius;
  }

  if (value.model !== undefined) {
    const m = value.model;
    if (!isRecord(m) || typeof m.section !== 'string' || !m.section.endsWith('.lmr'))
      throw new Error(`${id}: model.section must end with .lmr`);
    if (!isRecord(m.bounds)) throw new Error(`${id}: model.bounds is required`);
    const min = parseVec3Tuple(m.bounds.min, `${id}.model.bounds.min`);
    const max = parseVec3Tuple(m.bounds.max, `${id}.model.bounds.max`);
    if (typeof m.sourceRevision !== 'string' || !m.sourceRevision)
      throw new Error(`${id}: model.sourceRevision is required`);
    if (typeof m.validated !== 'boolean') throw new Error(`${id}: model.validated must be boolean`);
    landmark.model = {
      section: m.section,
      bounds: { min, max },
      sourceRevision: m.sourceRevision,
      validated: m.validated,
    };
    if (m.sourceSha256 !== undefined) {
      if (typeof m.sourceSha256 !== 'string') throw new Error(`${id}: model.sourceSha256 invalid`);
      landmark.model.sourceSha256 = m.sourceSha256;
    }
    if (m.yaw !== undefined) {
      if (!isFiniteNumber(m.yaw)) throw new Error(`${id}: model.yaw invalid`);
      landmark.model.yaw = m.yaw;
    }
  }

  if (value.quizCamera !== undefined) {
    const q = value.quizCamera;
    if (
      !isRecord(q) ||
      !isFiniteNumber(q.yaw) ||
      !isFiniteNumber(q.zoomIndex) ||
      !isFiniteNumber(q.orbitSeconds) ||
      !isFiniteNumber(q.minZoomIndex) ||
      !isFiniteNumber(q.maxZoomIndex)
    )
      throw new Error(`${id}: invalid quizCamera numbers`);
    landmark.quizCamera = {
      target: parseVec3Tuple(q.target, `${id}.quizCamera.target`),
      yaw: q.yaw,
      zoomIndex: q.zoomIndex,
      orbitSeconds: q.orbitSeconds,
      minZoomIndex: q.minZoomIndex,
      maxZoomIndex: q.maxZoomIndex,
    };
    if (q.validated !== undefined) {
      if (typeof q.validated !== 'boolean') throw new Error(`${id}: quizCamera.validated invalid`);
      landmark.quizCamera.validated = q.validated;
    }
  }

  if (!Array.isArray(value.sources)) throw new Error(`${id}: sources must be an array`);
  for (const s of value.sources) {
    if (!isRecord(s)) throw new Error(`${id}: source entry must be an object`);
    const types = ['wikipedia', 'wikidata', 'osm', 'commons', 'model-reference', 'other'];
    if (typeof s.type !== 'string' || !types.includes(s.type)) throw new Error(`${id}: invalid source type`);
    if (typeof s.url !== 'string' || !s.url) throw new Error(`${id}: source.url required`);
    if (typeof s.accessedAt !== 'string' || !s.accessedAt)
      throw new Error(`${id}: source.accessedAt required`);
    if (typeof s.license !== 'string' || !s.license) throw new Error(`${id}: source.license required`);
    const source: SourceRecord = {
      type: s.type as SourceRecord['type'],
      url: s.url,
      accessedAt: s.accessedAt,
      license: s.license,
    };
    for (const opt of ['title', 'language', 'revision'] as const) {
      if (s[opt] !== undefined) {
        if (typeof s[opt] !== 'string') throw new Error(`${id}: source.${opt} must be string`);
        source[opt] = s[opt];
      }
    }
    landmark.sources.push(source);
  }

  if (value.image !== undefined) {
    const img = value.image;
    if (!isRecord(img)) throw new Error(`${id}: image must be an object`);
    for (const k of ['section', 'alt', 'author', 'sourceUrl', 'license'] as const) {
      if (typeof img[k] !== 'string' || !img[k].trim()) throw new Error(`${id}: image.${k} required`);
    }
    landmark.image = {
      section: img.section as string,
      alt: img.alt as string,
      author: img.author as string,
      sourceUrl: img.sourceUrl as string,
      license: img.license as string,
    };
  }
  for (const opt of ['reviewedBy', 'reviewedAt'] as const) {
    if (value[opt] !== undefined) {
      if (typeof value[opt] !== 'string') throw new Error(`${id}: ${opt} must be string`);
      landmark[opt] = value[opt];
    }
  }
  return landmark;
}

export function parseTourPackContent(value: unknown): TourPackContent {
  if (!isRecord(value)) throw new Error('Tour pack entry must be an object');
  if (typeof value.id !== 'string' || !isKebabId(value.id))
    throw new Error('Tour pack id must be lowercase kebab-case');
  if (typeof value.name !== 'string' || !value.name.trim())
    throw new Error(`Tour pack ${value.id}: name must be a non-empty string`);
  if (typeof value.kind !== 'string' || !(TOUR_PACK_KINDS as readonly string[]).includes(value.kind))
    throw new Error(`Tour pack ${value.id}: invalid kind ${String(value.kind)}`);
  if (!isContinentId(value.continentId))
    throw new Error(`Tour pack ${value.id}: invalid or missing continentId`);

  const pack: TourPackContent = {
    id: value.id,
    name: value.name.trim(),
    kind: value.kind as TourPackKind,
    continentId: value.continentId,
  };

  if (value.countryCode !== undefined) {
    if (typeof value.countryCode !== 'string' || !/^[A-Za-z]{2}$/.test(value.countryCode))
      throw new Error(`Tour pack ${value.id}: invalid countryCode`);
    pack.countryCode = value.countryCode.toUpperCase();
  }
  if (pack.kind === 'country' && !pack.countryCode)
    throw new Error(`Tour pack ${value.id}: country packs require countryCode`);

  for (const key of ['cityIds', 'excludedCityIds'] as const) {
    const list = value[key];
    if (list === undefined) continue;
    if (!Array.isArray(list) || !list.every((id) => typeof id === 'string' && id.length > 0))
      throw new Error(`Tour pack ${value.id}: ${key} must be an array of city ids`);
    pack[key] = list.map((id) => String(id));
  }
  if (pack.kind === 'country' && (!pack.cityIds || pack.cityIds.length === 0))
    throw new Error(`Tour pack ${value.id}: country packs require a non-empty cityIds array`);

  return pack;
}

export function parseContentIndex(value: unknown): RootContentIndex {
  if (!isRecord(value)) throw new Error('Content index must be an object');
  if (value.formatVersion !== 1) throw new Error('Content index formatVersion must be 1');
  if (typeof value.contentVersion !== 'string' || !value.contentVersion)
    throw new Error('Content index contentVersion is required');
  if (!Array.isArray(value.cities) || !Array.isArray(value.landmarks))
    throw new Error('Content index requires cities and landmarks arrays');
  if (!Array.isArray(value.tourPacks)) throw new Error('Content index requires a tourPacks array');
  return {
    formatVersion: 1,
    contentVersion: value.contentVersion,
    cities: value.cities.map(parseCityContent),
    landmarks: value.landmarks.map(parseLandmarkContent),
    tourPacks: value.tourPacks.map(parseTourPackContent),
  };
}

function isSafeRelativeUrl(url: string, extension?: string): boolean {
  if (url.startsWith('/') || url.startsWith('http:') || url.startsWith('https:') || url.includes('\\'))
    return false;
  const parts = url.split('/');
  if (parts.some((p) => p === '..' || p === '')) return false;
  return extension ? url.endsWith(extension) : true;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export interface ContentValidationOptions {
  profile?: ContentProfile;
  /** Minimum quiz-ready landmarks per city for the release profile (default 6). */
  minQuizReadyPerCity?: number;
  /** Known ATP1 model sections keyed by cityId (optional asset-existence gate). */
  availableModelSections?: Readonly<Record<string, ReadonlySet<string>>>;
  /** Known image sections keyed by cityId (optional). */
  availableImageSections?: Readonly<Record<string, ReadonlySet<string>>>;
}

export interface ContentValidationResult {
  errors: string[];
  warnings: string[];
  quizReadyByCity: Record<string, number>;
  quizReadyByPack: Record<string, number>;
}

export function validateContentIndex(
  index: RootContentIndex,
  options: ContentValidationOptions = {},
): ContentValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const profile = options.profile ?? 'vertical-slice';
  const minPerCity = options.minQuizReadyPerCity ?? (profile === 'release' ? 6 : 0);

  if (index.formatVersion !== 1) errors.push('Root content index formatVersion must be 1');
  if (!index.contentVersion) errors.push('Missing contentVersion');

  const cityById = new Map<string, CityContent>();
  for (const city of index.cities) {
    if (!isKebabId(city.id)) errors.push(`City ${city.id}: invalid kebab-case id`);
    if (cityById.has(city.id)) errors.push(`Duplicate city id "${city.id}"`);
    cityById.set(city.id, city);
    if (!isSafeRelativeUrl(city.bundlePath, '.pack'))
      errors.push(`City ${city.id}: bundlePath must be a relative .pack path without parent traversal`);
    if (!/^[A-Z]{2}$/.test(city.countryCode)) errors.push(`City ${city.id}: invalid countryCode`);
    if (!isContinentId(city.continentId)) errors.push(`City ${city.id}: invalid continentId`);
    if (city.additionalCountryCodes !== undefined) {
      if (!Array.isArray(city.additionalCountryCodes)) {
        errors.push(`City ${city.id}: additionalCountryCodes must be an array`);
      } else {
        const seenAdditional = new Set<string>();
        for (const code of city.additionalCountryCodes) {
          if (!/^[A-Z]{2}$/.test(code)) errors.push(`City ${city.id}: invalid additionalCountryCode`);
          if (code === city.countryCode)
            errors.push(`City ${city.id}: additionalCountryCode matches primary countryCode`);
          if (seenAdditional.has(code))
            errors.push(`City ${city.id}: duplicate additionalCountryCode ${code}`);
          seenAdditional.add(code);
        }
      }
    }
    if (
      !Number.isFinite(city.worldBounds.minX) ||
      city.worldBounds.minX >= city.worldBounds.maxX ||
      city.worldBounds.minZ >= city.worldBounds.maxZ
    )
      errors.push(`City ${city.id}: invalid worldBounds`);
    if (!city.previewPath?.trim()) warnings.push(`City ${city.id}: no preview image configured`);
  }

  const seenIds = new Set<string>();
  // normalized name/alias -> owning landmark id (enabled content only)
  const textOwners = new Map<string, string>();
  const quizReadyByCity: Record<string, number> = {};
  for (const city of index.cities) quizReadyByCity[city.id] = 0;

  for (const lm of index.landmarks) {
    if (seenIds.has(lm.id)) errors.push(`Duplicate landmark id "${lm.id}"`);
    seenIds.add(lm.id);
    if (!isKebabId(lm.id)) errors.push(`Landmark "${lm.id}" id must be lowercase kebab-case`);
    const city = cityById.get(lm.cityId);
    if (!city) errors.push(`Landmark ${lm.id}: missing city reference "${lm.cityId}"`);
    if (!isLandmarkStatus(lm.status)) errors.push(`Landmark ${lm.id}: invalid status "${String(lm.status)}"`);
    if (!/^[A-Z]{2}$/.test(lm.countryCode)) errors.push(`Landmark ${lm.id}: invalid countryCode`);
    if (
      city &&
      city.countryCode !== lm.countryCode &&
      !(city.additionalCountryCodes ?? []).includes(lm.countryCode)
    )
      errors.push(
        `Landmark ${lm.id}: countryCode ${lm.countryCode} is neither city ${city.countryCode} nor an additionalCountryCode`,
      );

    const numbers: Array<[string, number]> = [
      ['position.x', lm.position.x],
      ['position.y', lm.position.y],
      ['position.z', lm.position.z],
      ['labelAnchor.x', lm.labelAnchor.x],
      ['labelAnchor.y', lm.labelAnchor.y],
      ['labelAnchor.z', lm.labelAnchor.z],
      ['wgs84.lon', lm.wgs84.lon],
      ['wgs84.lat', lm.wgs84.lat],
      ['explorerCamera.yaw', lm.explorerCamera.yaw],
      ['explorerCamera.zoomIndex', lm.explorerCamera.zoomIndex],
    ];
    for (const [label, num] of numbers)
      if (!Number.isFinite(num)) errors.push(`Landmark ${lm.id}: non-finite ${label}`);

    if (city && Number.isFinite(lm.position.x) && Number.isFinite(lm.position.z)) {
      const wb = city.worldBounds;
      if (
        lm.position.x < wb.minX ||
        lm.position.x > wb.maxX ||
        lm.position.z < wb.minZ ||
        lm.position.z > wb.maxZ
      )
        errors.push(`Landmark ${lm.id}: position outside city bounds`);
    }
    if (Math.abs(lm.wgs84.lon) > 180 || Math.abs(lm.wgs84.lat) > 90)
      errors.push(`Landmark ${lm.id}: wgs84 coordinates out of range`);

    for (const label of [lm.name, lm.localName, ...lm.aliases]) {
      const norm = normalizeLandmarkText(label);
      if (!norm) continue;
      if (lm.status !== 'disabled') {
        const owner = textOwners.get(norm);
        if (owner && owner !== lm.id)
          errors.push(`Landmark ${lm.id}: name/alias "${label}" ambiguously shared with ${owner}`);
        else textOwners.set(norm, lm.id);
      }
    }

    if (lm.model) {
      if (!isSafeRelativeUrl(lm.model.section, '.lmr'))
        errors.push(`Landmark ${lm.id}: unsafe model section path "${lm.model.section}"`);
      const { min, max } = lm.model.bounds;
      for (let axis = 0; axis < 3; axis++) {
        if (!Number.isFinite(min[axis]) || !Number.isFinite(max[axis]) || min[axis]! >= max[axis]!)
          errors.push(`Landmark ${lm.id}: invalid model bounds on axis ${axis}`);
      }
      if (!lm.model.sourceRevision) errors.push(`Landmark ${lm.id}: model sourceRevision missing`);
      const known = options.availableModelSections?.[lm.cityId];
      if (known && lm.status !== 'disabled' && !known.has(lm.model.section))
        errors.push(`Landmark ${lm.id}: model section "${lm.model.section}" not found in city bundle`);
    }

    if (lm.quizCamera) {
      const q = lm.quizCamera;
      const qcNumbers = [...q.target, q.yaw, q.zoomIndex, q.orbitSeconds, q.minZoomIndex, q.maxZoomIndex];
      if (!qcNumbers.every(Number.isFinite)) errors.push(`Landmark ${lm.id}: non-finite quizCamera field`);
      if (q.minZoomIndex > q.maxZoomIndex)
        errors.push(`Landmark ${lm.id}: quizCamera minZoomIndex exceeds maxZoomIndex`);
      if (q.zoomIndex < q.minZoomIndex || q.zoomIndex > q.maxZoomIndex)
        errors.push(`Landmark ${lm.id}: quizCamera zoomIndex outside min/max limits`);
      if (q.orbitSeconds <= 0 || q.orbitSeconds > 300)
        errors.push(`Landmark ${lm.id}: invalid quizCamera orbitSeconds`);
      if (city && Number.isFinite(q.target[0]) && Number.isFinite(q.target[2])) {
        const wb = city.worldBounds;
        if (
          q.target[0] < wb.minX - 50 ||
          q.target[0] > wb.maxX + 50 ||
          q.target[2] < wb.minZ - 50 ||
          q.target[2] > wb.maxZ + 50
        )
          errors.push(`Landmark ${lm.id}: quizCamera target outside city bounds`);
        const horizontalOffset = Math.hypot(q.target[0] - lm.position.x, q.target[2] - lm.position.z);
        if (horizontalOffset > 120)
          errors.push(`Landmark ${lm.id}: quizCamera target too far from landmark position`);
      }
    }

    if (lm.image) {
      assertSafeImageSection(errors, lm.id, lm.image.section);
      if (!lm.image.alt || lm.image.alt.trim().length < 8)
        errors.push(`Landmark ${lm.id}: image.alt is missing or too generic`);
      if (!lm.image.author.trim()) errors.push(`Landmark ${lm.id}: image author missing`);
      if (!lm.image.license.trim()) errors.push(`Landmark ${lm.id}: image licence missing`);
      if (!isHttpUrl(lm.image.sourceUrl))
        errors.push(`Landmark ${lm.id}: image sourceUrl must be an http(s) URL`);
      const known = options.availableImageSections?.[lm.cityId];
      if (known && !known.has(lm.image.section))
        errors.push(`Landmark ${lm.id}: image section "${lm.image.section}" missing from bundle`);
    }

    for (const source of lm.sources) {
      if (!isHttpUrl(source.url)) errors.push(`Landmark ${lm.id}: source URL must be http(s): ${source.url}`);
      if (!source.license?.trim()) errors.push(`Landmark ${lm.id}: source licence missing`);
      if (!source.accessedAt || Number.isNaN(Date.parse(source.accessedAt)))
        errors.push(`Landmark ${lm.id}: source accessedAt must be a valid date`);
    }

    if (lm.status === 'quiz-ready') {
      quizReadyByCity[lm.cityId] = (quizReadyByCity[lm.cityId] ?? 0) + 1;
      if (!lm.model || !lm.model.validated)
        errors.push(`Landmark ${lm.id}: quiz-ready without a validated explicit model`);
      else {
        const sx = lm.model.bounds.max[0] - lm.model.bounds.min[0];
        const sy = lm.model.bounds.max[1] - lm.model.bounds.min[1];
        const sz = lm.model.bounds.max[2] - lm.model.bounds.min[2];
        if (Math.max(sx, sy, sz) < 4 || Math.max(sx, sy, sz) > 600)
          errors.push(
            `Landmark ${lm.id}: model scale looks unrealistic (${sx.toFixed(1)}×${sy.toFixed(1)}×${sz.toFixed(1)} m)`,
          );
      }
      if (!lm.quizCamera) errors.push(`Landmark ${lm.id}: quiz-ready without quizCamera`);
      else if (lm.quizCamera.validated === false)
        errors.push(`Landmark ${lm.id}: quizCamera is marked invalid`);
      if (lm.summary.length < 40 || wordCount(lm.summary) < 15)
        errors.push(`Landmark ${lm.id}: quiz-ready summary is missing or too short to be verified`);
      const words = wordCount(lm.summary);
      if (words < 40 || words > 90)
        warnings.push(`Landmark ${lm.id}: summary is ${words} words (target 40–90)`);
      if (lm.fact.length < 20) errors.push(`Landmark ${lm.id}: memorable fact missing or too short`);
      if (lm.sources.length === 0) errors.push(`Landmark ${lm.id}: quiz-ready requires source records`);
      if (!lm.reviewedAt)
        errors.push(`Landmark ${lm.id}: quiz-ready requires reviewedAt human-review record`);
      if (!city) errors.push(`Landmark ${lm.id}: quiz-ready has unknown city`);
    }
  }

  const quizReady = index.landmarks.filter((lm) => lm.status === 'quiz-ready');
  for (const lm of quizReady) {
    const ambiguousDistractors = quizReady.filter(
      (other) =>
        other.id !== lm.id &&
        (normalizeLandmarkText(other.name) === normalizeLandmarkText(lm.name) ||
          lm.aliases.some((a) => normalizeLandmarkText(a) === normalizeLandmarkText(other.name))),
    );
    if (quizReady.length < 5)
      errors.push('Fewer than five quiz-ready landmarks exist to form unambiguous default choices');
    if (ambiguousDistractors.length === quizReady.length - 1 && quizReady.length > 1)
      errors.push(`Landmark ${lm.id}: no unambiguous distractors available`);
  }

  const packs = Array.isArray(index.tourPacks) ? index.tourPacks : [];
  if (!Array.isArray(index.tourPacks)) errors.push('Root content index requires a tourPacks array');
  const quizReadyByPack: Record<string, number> = {};
  const seenPackIds = new Set<string>();
  const countryPackCityIds = new Set<string>();

  for (const pack of packs) {
    if (!isKebabId(pack.id)) errors.push(`Tour pack "${pack.id}" id must be lowercase kebab-case`);
    if (seenPackIds.has(pack.id)) errors.push(`Duplicate tour pack id "${pack.id}"`);
    seenPackIds.add(pack.id);
    if (typeof pack.name !== 'string' || !pack.name.trim())
      errors.push(`Tour pack ${pack.id}: name must be a non-empty string`);
    if (pack.kind !== 'continent' && pack.kind !== 'country')
      errors.push(`Tour pack ${pack.id}: invalid kind "${String(pack.kind)}"`);
    if (!isContinentId(pack.continentId))
      errors.push(`Tour pack ${pack.id}: invalid continentId "${String(pack.continentId)}"`);
    if (pack.countryCode !== undefined && !/^[A-Z]{2}$/.test(pack.countryCode))
      errors.push(`Tour pack ${pack.id}: invalid countryCode`);
    if (pack.kind === 'country' && !pack.countryCode)
      errors.push(`Tour pack ${pack.id}: country packs require countryCode`);

    const cityIds = Array.isArray(pack.cityIds) ? pack.cityIds : [];
    const excludedCityIds = Array.isArray(pack.excludedCityIds) ? pack.excludedCityIds : [];
    if (pack.cityIds !== undefined && !Array.isArray(pack.cityIds))
      errors.push(`Tour pack ${pack.id}: cityIds must be an array`);
    if (pack.excludedCityIds !== undefined && !Array.isArray(pack.excludedCityIds))
      errors.push(`Tour pack ${pack.id}: excludedCityIds must be an array`);
    if (pack.kind === 'country' && cityIds.length === 0)
      errors.push(`Tour pack ${pack.id}: country packs require a non-empty cityIds array`);

    for (const [label, list] of [
      ['cityIds', cityIds],
      ['excludedCityIds', excludedCityIds],
    ] as const) {
      const seen = new Set<string>();
      for (const id of list) {
        if (seen.has(id)) errors.push(`Tour pack ${pack.id}: duplicate ${label} entry "${id}"`);
        seen.add(id);
        if (!cityById.has(id)) errors.push(`Tour pack ${pack.id}: unknown city id "${id}" in ${label}`);
      }
    }
    const excludedSet = new Set(excludedCityIds);
    for (const id of cityIds)
      if (excludedSet.has(id))
        errors.push(`Tour pack ${pack.id}: city "${id}" is in both cityIds and excludedCityIds`);

    if (pack.kind === 'country') {
      for (const id of cityIds) countryPackCityIds.add(id);
    }

    const packLandmarks = landmarksForTourPack(index, pack);
    quizReadyByPack[pack.id] = packLandmarks.length;
    if (packLandmarks.length === 0)
      errors.push(`Tour pack ${pack.id} has no quiz-ready landmarks (pack must not be empty)`);
    if (pack.kind === 'country' && packLandmarks.length < 6)
      errors.push(
        `Tour pack ${pack.id} has ${packLandmarks.length} quiz-ready landmarks; country packs require at least 6`,
      );
    if (pack.kind === 'country') {
      for (const id of new Set(cityIds)) {
        const cityCount = packLandmarks.filter((lm) => lm.cityId === id).length;
        if (cityCount < 1)
          errors.push(`Tour pack ${pack.id}: city ${id} has fewer than 1 quiz-ready landmark in the pack`);
      }
    }
  }

  for (const city of index.cities) {
    // Membership in a country pack replaces the per-city minimum; continent packs never waive it.
    if (countryPackCityIds.has(city.id)) continue;
    const count = quizReadyByCity[city.id] ?? 0;
    if (count < minPerCity)
      errors.push(
        `City ${city.id} has ${count} quiz-ready landmarks; profile "${profile}" requires at least ${minPerCity}`,
      );
  }

  return { errors, warnings, quizReadyByCity, quizReadyByPack };
}

function assertSafeImageSection(errors: string[], id: string, section: string): void {
  try {
    assertSafeSectionPath(section);
  } catch {
    errors.push(`Landmark ${id}: unsafe image section path`);
  }
}

export function landmarksForTourPack(index: RootContentIndex, pack: TourPackContent): LandmarkContent[] {
  const cityById = new Map(index.cities.map((city) => [city.id, city]));
  const excluded = new Set(pack.excludedCityIds ?? []);
  const included = new Set(pack.cityIds ?? []);
  return index.landmarks.filter((lm) => {
    if (lm.status !== 'quiz-ready') return false;
    const city = cityById.get(lm.cityId);
    if (!city || excluded.has(city.id)) return false;
    if (pack.kind === 'continent') return city.continentId === pack.continentId;
    if (pack.kind === 'country') return included.has(city.id) && lm.countryCode === pack.countryCode;
    return false;
  });
}

export function quizReadyPool(index: RootContentIndex, cityId?: string): LandmarkContent[] {
  return index.landmarks.filter((lm) => lm.status === 'quiz-ready' && (!cityId || lm.cityId === cityId));
}

/** Converts full records into the lightweight question-pool shape consumed by `@atlas/quiz`. */
export function toQuizLandmark(lm: LandmarkContent, cityName: string, continentId = 'europe') {
  return {
    id: lm.id,
    cityId: lm.cityId,
    cityName,
    continentId,
    countryCode: lm.countryCode,
    name: lm.name,
    localName: lm.localName,
    aliases: [...lm.aliases],
    category: lm.category,
    status: lm.status,
    difficulty: lm.difficulty,
    importance: lm.importance,
    position: { ...lm.position },
    labelAnchor: { ...lm.labelAnchor },
    quizCamera: {
      target: [...(lm.quizCamera?.target ?? lm.explorerCamera.target)] as [number, number, number],
      yaw: lm.quizCamera?.yaw ?? lm.explorerCamera.yaw,
      zoomIndex: lm.quizCamera?.zoomIndex ?? lm.explorerCamera.zoomIndex,
      orbitSeconds: lm.quizCamera?.orbitSeconds ?? 18,
      minZoomIndex: lm.quizCamera?.minZoomIndex ?? 1,
      maxZoomIndex: lm.quizCamera?.maxZoomIndex ?? 5,
    },
    explorerCamera: {
      target: [...lm.explorerCamera.target] as [number, number, number],
      yaw: lm.explorerCamera.yaw,
      zoomIndex: lm.explorerCamera.zoomIndex,
    },
    summary: lm.summary,
    fact: lm.fact,
  };
}
