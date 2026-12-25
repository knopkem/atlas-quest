#!/usr/bin/env node
import { generateExpansionGroup } from './generate-expansion-lib.mjs';
import { readJson, repoRoot } from './content-lib.mjs';
import { join } from 'node:path';

const expectedIds = readJson(join(repoRoot, 'content', 'wiki-queries-germany-expansion.json')).queries.map(
  (q) => q.id,
);
generateExpansionGroup({ queryFile: 'wiki-queries-germany-expansion.json', expectedIds, expectedCount: 10 });
