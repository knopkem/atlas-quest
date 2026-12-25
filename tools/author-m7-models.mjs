#!/usr/bin/env node
/**
 * Authors release-city explicit landmark models (Vienna, Paris, Amsterdam, Barcelona, Copenhagen, London)
 * as metre-unit Y-up GLB sources, compiles them to LMR1 and merges into compiled-manifest.json.
 */
import { authorGroup } from './model-lib.mjs';
import vienna from './models/vienna.mjs';
import paris from './models/paris.mjs';
import amsterdam from './models/amsterdam.mjs';
import barcelona from './models/barcelona.mjs';
import copenhagen from './models/copenhagen.mjs';
import london from './models/london.mjs';

const SPEC_VERSION = 'atlas-m7-landmarks-v1.0.0';
const specs = [...vienna, ...paris, ...amsterdam, ...barcelona, ...copenhagen, ...london];

authorGroup({
  specs,
  legacy: false,
  specVersion: SPEC_VERSION,
  generator: 'tools/models/*.mjs (M7 release-city curated models)',
  cleanCityIds: [...new Set(specs.map((s) => s.cityId))],
});
