#!/usr/bin/env node
/**
 * Authors curated low-poly landmark models for Berlin, Leipzig and Prague as metre-unit Y-up GLBs,
 * compiles them to LMR1 via `mapforge landmark --batch`, and records provenance and bounds.
 */
import { authorGroup } from './model-lib.mjs';
import berlin from './models/berlin.mjs';
import leipzig from './models/leipzig.mjs';
import prague from './models/prague.mjs';

const SPEC_VERSION = 'atlas-landmarks-v1.0.0';

authorGroup({
  specs: [...prague, ...leipzig, ...berlin],
  legacy: true,
  specVersion: SPEC_VERSION,
  generator: 'tools/models/*.mjs (Atlas Quest curated architectural primitives)',
  cleanCityIds: ['prague-old-town', 'leipzig-center', 'berlin-mitte'],
});
