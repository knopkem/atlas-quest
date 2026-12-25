#!/usr/bin/env node
/** Authors the ten new Germany-pack satellite models without reauthoring Berlin or Leipzig. */
import { authorGroup } from './model-lib.mjs';
import { EXPANSION_CITY_SPECS } from './expansion-model-registry.mjs';

const entries = Object.entries(EXPANSION_CITY_SPECS).filter(([, entry]) => entry.group === 'germany');
const specs = [];
for (const [cityId, entry] of entries) {
  const module = await import(`./models/${entry.slug}.mjs`);
  specs.push(...module.default);
}
if (specs.length !== 10) throw new Error(`Expected 10 Germany expansion specs, found ${specs.length}`);
authorGroup({
  specs,
  legacy: false,
  specVersion: 'atlas-germany-expansion-v1.0.0',
  generator: 'tools/models/*.mjs (Germany tour-pack satellite expansion)',
  cleanCityIds: entries.map(([cityId]) => cityId),
});
