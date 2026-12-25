#!/usr/bin/env node
/** Authors the 36 standalone-city expansion models without touching existing model groups. */
import { authorGroup } from './model-lib.mjs';
import { EXPANSION_CITY_SPECS } from './expansion-model-registry.mjs';

const entries = Object.entries(EXPANSION_CITY_SPECS).filter(([, entry]) => entry.group === 'europe');
const specs = [];
for (const [cityId, entry] of entries) {
  const module = await import(`./models/${entry.slug}.mjs`);
  specs.push(...module.default);
}
if (specs.length !== 36) throw new Error(`Expected 36 standalone expansion specs, found ${specs.length}`);
authorGroup({
  specs,
  legacy: false,
  specVersion: 'atlas-europe-expansion-v1.0.0',
  generator: 'tools/models/*.mjs (Europe standalone-city curated expansion)',
  cleanCityIds: entries.map(([cityId]) => cityId),
});
