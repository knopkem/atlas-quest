/** Shared registry for the two curated expansion model groups. */
export const EXPANSION_CITY_SPECS = {
  'rome-historic-centre': {
    slug: 'rome',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'athens-historic-centre': {
    slug: 'athens',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'lisbon-tagus-centre': {
    slug: 'lisbon',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'budapest-danube-centre': {
    slug: 'budapest',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'warsaw-old-town': {
    slug: 'warsaw',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'stockholm-gamla-stan': {
    slug: 'stockholm',
    group: 'europe',
    specVersion: 'atlas-europe-expansion-v1.0.0',
  },
  'munich-centre': {
    slug: 'munich',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'cologne-centre': {
    slug: 'cologne',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'hamburg-hafencity': {
    slug: 'hamburg',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'schwangau-castles': {
    slug: 'schwangau',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'dresden-altstadt': {
    slug: 'dresden-lite',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'heidelberg-old-town': {
    slug: 'heidelberg-lite',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'potsdam-sanssouci': {
    slug: 'potsdam',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
  'aachen-centre': {
    slug: 'aachen',
    group: 'germany',
    specVersion: 'atlas-germany-expansion-v1.0.0',
  },
};

export const EXPANSION_CITY_MODULES = Object.fromEntries(
  Object.entries(EXPANSION_CITY_SPECS).map(([cityId, entry]) => [cityId, entry.slug]),
);
