import type { QuizLandmark } from './types';

const COUNTRY_LABELS: Record<string, string> = {
  AT: 'Austria',
  CZ: 'Czechia',
  DE: 'Germany',
  DK: 'Denmark',
  ES: 'Spain',
  FR: 'France',
  GB: 'United Kingdom',
  IT: 'Italy',
  NL: 'Netherlands',
  SE: 'Sweden',
  PL: 'Poland',
  GR: 'Greece',
  HU: 'Hungary',
  PT: 'Portugal',
  VA: 'Vatican City',
};

/** Distinctive multi-word architectural feature phrases (also used for phrase-list fallback hints). */
const FEATURE_PHRASES = [
  'rose window',
  'rose windows',
  'flying buttresses',
  'buttress piers',
  'pointed gables',
  'triangular pediment',
  'pediment',
  'stepped plinth',
  'bronze statue',
  'plinth',
  'pedestal',
  'column',
  'doric columns',
  'ionic columns',
  'corinthian',
  'columns',
  'colonnade',
  'peristyle',
  'quadriga',
  'four horses',
  'clock dials',
  'clock faces',
  'clock face',
  'astronomical clock',
  'copper dome',
  'onion dome',
  'corner cupolas',
  'corner towers',
  'twin towers',
  'twin spires',
  'bell towers',
  'bell tower',
  'dragon tail',
  'dragon-tail',
  'spiral staircase',
  'helical stair',
  'external staircase',
  'corkscrew',
  'stepped gables',
  'stepped gable',
  'stepped gable',
  'patterned',
  'tile roof',
  'tiled roof',
  'slate roof',
  'red tile',
  'conical roofs',
  'conical-roofed',
  'pointed spire',
  'octagonal towers',
  'octagonal',
  'octagonal lantern',
  'glass dome',
  'glass pyramid',
  'train sheds',
  'platform sheds',
  'glass capsules',
  'observation wheel',
  'cantilevered',
  'external escalator',
  'colour-coded pipes',
  'pipes and escalators',
  'service pipes',
  'chimneys',
  'trencadis',
  'parabolic',
  'parapet',
  'crenellated',
  'battlement',
  'crenellations',
  'lancet windows',
  'stained glass',
  'stained-glass',
  'vaulted',
  'five aisles',
  'nave',
  'aisles',
  'transept',
  'chevet',
  'apse',
  'frieze',
  'balustrade',
  'parapets',
  'lion',
  'statue',
  'sculpture',
  'relief',
  'inscription',
  'mosaic',
  'facade',
  'loggia',
  'arcade',
  'arches',
  'arched',
  'pointed arch',
  'horseshoe',
  'gable',
  'bell',
  'louvre',
  'lamp',
  'wheel',
  'tower',
  'spire',
  'dome',
  'cupola',
  'roof',
];

const CITY_WORDS = [
  'berlin',
  'vienna',
  'wien',
  'paris',
  'amsterdam',
  'barcelona',
  'copenhagen',
  'kobenhavn',
  'prague',
  'praha',
  'london',
  'westminster',
  'leipzig',
  'rome',
  'roma',
  'milan',
  'venice',
  'madrid',
  'munich',
  'munchen',
  'hamburg',
  'brussels',
  'bruxelles',
  'zurich',
  'budapest',
  'warsaw',
  'krakow',
  'athens',
  'lisbon',
  'dublin',
  'oslo',
  'stockholm',
  'helsinki',
  'rotterdam',
  'bruges',
  'antwerp',
  'dresden',
  'cologne',
  'frankfurt',
  'aachen',
  'heidelberg',
  'potsdam',
  'schwangau',
];

const NATIONALITY_AND_COUNTRY_WORDS = [
  'austria',
  'austrian',
  'belgium',
  'belgian',
  'czechia',
  'czech',
  'germany',
  'german',
  'denmark',
  'danish',
  'spain',
  'spanish',
  'france',
  'french',
  'britain',
  'british',
  'english',
  'england',
  'scotland',
  'scottish',
  'italy',
  'italian',
  'netherlands',
  'dutch',
  'holland',
  'norway',
  'norwegian',
  'poland',
  'polish',
  'portugal',
  'portuguese',
  'sweden',
  'swedish',
  'hungary',
  'hungarian',
  'greece',
  'greek',
  'switzerland',
  'swiss',
  'ireland',
  'irish',
  'finland',
  'finnish',
  'bohemia',
  'bohemian',
  'bavaria',
  'bavarian',
  'moravia',
  'moravian',
  'vatican',
];

const GENERIC_NAME_TOKENS = new Set([
  'cathedral',
  'church',
  'palace',
  'tower',
  'gate',
  'museum',
  'opera',
  'theatre',
  'theater',
  'monument',
  'column',
  'square',
  'bridge',
  'hall',
  'chapel',
  'old',
  'royal',
  'national',
  'saint',
  'santa',
  'maria',
  'marie',
  'place',
  'platz',
  'plaza',
  'centre',
  'center',
  'little',
  'great',
  'clock',
  'building',
  'house',
]);

const STOP_TOKENS = new Set([
  'the',
  'and',
  'und',
  'der',
  'die',
  'das',
  'von',
  'van',
  'des',
  'del',
  'les',
  'for',
  'with',
  'before',
  'after',
  'our',
  'lady',
  'san',
]);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øØ]/g, 'o')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .replace(/ß/g, 'ss')
    .replace(/[łŁ]/g, 'l')
    .replace(/[đĐðÐ]/g, 'd')
    .toLowerCase();
}

function countryLabel(code: string): string {
  return COUNTRY_LABELS[code.toUpperCase()] ?? code;
}

function leakRegex(term: string): RegExp | null {
  const norm = normalizeText(term)
    .replace(/[^a-z0-9 -]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  if (!norm) return null;
  const pattern = norm
    .split(' ')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return new RegExp(`(?<![a-z0-9])${pattern}(?![a-z0-9])`, 'i');
}

function splitSentences(text: string): string[] {
  const protectedText = text
    .replace(/\b(St|Dr|No|Nr|Mt|vs|approx)\./g, '$1§DOT§')
    .replace(/(\d)\.(?=\s*[A-ZÄÖÜÀ-Þa-zäöü])/g, '$1§NUMDOT§');
  return protectedText
    .split(/(?<=[.!?])\s+/)
    .map((s) =>
      s
        .replace(/§DOT§/g, '.')
        .replace(/§NUMDOT§/g, '.')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((s) => s.length >= 24);
}

interface CleanSegment {
  text: string;
  isFullSentence: boolean;
  featureScore: number;
  fromFact: boolean;
}

function prepareSegments(
  rawText: string,
  fromFact: boolean,
  lm: QuizLandmark,
  leakRes: RegExp[],
): CleanSegment[] {
  const nameRes = [lm.name, lm.localName, ...lm.aliases]
    .filter((t) => t && t.trim().length >= 4)
    .map((t) => leakRegex(t))
    .filter((r): r is RegExp => r !== null);
  const distinctiveTokens = new Set<string>();
  for (const source of [lm.name, lm.localName]) {
    for (const rawToken of source.split(/[^A-Za-zÀ-ÿØøÆæŒœ]+/)) {
      const tok = normalizeText(rawToken);
      if (tok === 'columbus') continue; // historical person name in facts; full 'Columbus Monument' still filtered
      if (tok.length >= 3 && !GENERIC_NAME_TOKENS.has(tok) && !STOP_TOKENS.has(tok)) {
        distinctiveTokens.add(tok);
      }
    }
  }
  const tokenRegexes = [...distinctiveTokens].map((t) => leakRegex(t)!).filter(Boolean);

  const clean = (candidate: string, isFull: boolean): CleanSegment | null => {
    const text = candidate
      .replace(/^[,;:–—\s]+/, '')
      .replace(/^(and|but)\s+/i, '')
      .replace(/^including\s+/i, '')
      .replace(/\s+/g, ' ')
      .replace(/[,\s]+$/, '')
      .trim();
    if (text.length < (isFull ? 24 : 18) || text.length > 250) return null;
    // Reject fragments ending in dangling prepositions or conjunctions.
    if (
      /\b(in|on|at|of|for|to|by|with|above|below|under|over|around|from|into|through|between|and|or|medieval|gothic|baroque|renaissance|ornate|tall|small|large|historic|royal|modern|famous)$/i.test(
        text,
      )
    ) {
      return null;
    }
    // Reject clauses starting with prepositions or relative/subordinate words (unless full sentence).
    if (
      !isFull &&
      /^(on|in|at|by|from|with|of|for|to|and|but|or|so|because|while|whereas|if|when|whose|as)\b/i.test(text)
    ) {
      return null;
    }
    const norm = normalizeText(text);
    if (nameRes.some((r) => r.test(norm))) return null;
    if (leakRes.some((r) => r.test(norm))) return null;
    if (tokenRegexes.some((r) => r.test(norm))) return null;
    if (
      /\b(in\s+(catalan|german|french|danish|dutch|czech|english|spanish|italian)|also known|nicknamed)\b/i.test(
        text,
      )
    ) {
      return null;
    }
    return { text, isFullSentence: isFull, featureScore: featureScoreOf(text), fromFact };
  };

  const out: CleanSegment[] = [];
  for (const sentence of splitSentences(rawText)) {
    const full = clean(sentence, true);
    if (full) out.push(full);
    // Clean noun/clause chunks after commas or conjunctions as fallback segments.
    const clauses = sentence.split(/\s*(?:,|;|—|–|\bwhile\b|\bwhereas\b|\bwhich\b)\s*/);
    for (const c of clauses) {
      const seg = clean(c, false);
      if (seg) out.push(seg);
    }
  }
  return out;
}

function featureScoreOf(text: string): number {
  const n = normalizeText(text);
  const set = new Set<string>();
  for (const phrase of FEATURE_PHRASES) {
    const np = normalizeText(phrase);
    if (n.includes(np)) {
      if (np === 'louvre' || np === 'lamp') continue;
      set.add(np);
    }
  }
  return set.size;
}

function interiorCapitalizedCount(text: string): number {
  const words = text.split(/\s+/).slice(1);
  let count = 0;
  for (const w of words) if (/^[A-Z][a-zà-ÿ]{2,}/.test(w)) count++;
  return count;
}

function cleanQuote(text: string): string {
  const trimmed = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,:;]+$/, '');
  const capped = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const withPeriod =
    capped.endsWith('.') || capped.endsWith('!') || capped.endsWith('?') ? capped : `${capped}.`;
  if (withPeriod.length <= 215) return withPeriod;
  const cut = withPeriod.slice(0, 210);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace)}…`;
}

function overlaps(a: string, b: string): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  return na.length > 15 && nb.length > 15 && (na.includes(nb) || nb.includes(na));
}

function featurePhraseClue(lm: QuizLandmark, excludeText = ''): string | null {
  const excludeNorm = normalizeText(excludeText);
  const combined = normalizeText(`${lm.summary} ${lm.fact}`);
  const found: string[] = [];
  const seenNorm = new Set<string>();
  for (const phrase of FEATURE_PHRASES) {
    if (phrase === 'louvre' || phrase === 'lamp') continue;
    const np = normalizeText(phrase);
    if (seenNorm.has(np)) continue;
    // Avoid substring duplicates like 'tower' inside 'bell tower' when phrase already listed.
    const regex = new RegExp(`(^|[^a-z])${np.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i');
    if (regex.test(combined)) {
      if (excludeNorm.includes(np)) continue;
      const already = found.some((f) => normalizeText(f).includes(np) && np.length >= 4);
      if (!already) {
        found.push(phrase);
        seenNorm.add(np);
      }
    }
    if (found.length >= 5) break;
  }
  if (found.length < 2) return null;
  const list = found.slice(0, 4);
  const formatted =
    list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  return `Distinctive features from its description: ${formatted}.`;
}

/**
 * Deterministic hints derived from the landmark's verified `summary` and memorable `fact`.
 * Neither hint contains the landmark name, local name, aliases, distinctive name tokens, city,
 * country or nationality adjectives. H1 is a mild descriptive detail; H2 is a distinct, more specific
 * description clue (never a camera zoom-out and never a category/country label).
 */
export function buildDescriptionHints(lm: QuizLandmark): { detail: string; specific: string } {
  const locationTerms = [
    lm.cityName,
    lm.cityId.replace(/-/g, ' '),
    countryLabel(lm.countryCode),
    ...CITY_WORDS,
    ...NATIONALITY_AND_COUNTRY_WORDS,
  ].filter((t): t is string => typeof t === 'string' && t.trim().length >= 3);
  const leakRes = locationTerms.map((t) => leakRegex(t)).filter((r): r is RegExp => r !== null);

  const summarySegs = prepareSegments(lm.summary ?? '', false, lm, leakRes);
  const factSegs = prepareSegments(lm.fact ?? '', true, lm, leakRes);
  const allSegs = [...summarySegs, ...factSegs];

  // H1: prefer full sentence with mild proper-noun/number load and visual features.
  const mildCandidates = allSegs
    .filter((s) => s.featureScore >= 1)
    .sort((a, b) => {
      const score = (s: CleanSegment): number =>
        interiorCapitalizedCount(s.text) * 2.5 +
        (s.text.match(/\d+/g) ?? []).length * 0.6 +
        (s.isFullSentence ? 0 : 6) +
        (s.text.length < 45 ? 2 : 0) +
        s.text.length / 200 -
        Math.min(4, s.featureScore) * 0.6;
      return score(a) - score(b) || a.text.localeCompare(b.text);
    });

  const chosenMild =
    mildCandidates[0] ??
    [...allSegs].sort((a, b) => (a.isFullSentence ? -1 : 1) - (b.isFullSentence ? -1 : 1))[0] ??
    null;

  // H2: specific clue — prefer memorable fact sentences, then remaining full summary sentences, distinct from H1.
  const specificCandidates = allSegs
    .filter((s) => !chosenMild || (!overlaps(s.text, chosenMild.text) && s.text !== chosenMild.text))
    .sort((a, b) => {
      const score = (s: CleanSegment): number =>
        (s.fromFact ? 0 : 4) +
        (s.isFullSentence ? 0 : 2.5) -
        Math.min(4, s.featureScore) * 1.4 -
        Math.min(3, (s.text.match(/\d+/g) ?? []).length) * 1.2 +
        interiorCapitalizedCount(s.text) * 0.4;
      return score(a) - score(b) || a.text.localeCompare(b.text);
    });

  const detailText = chosenMild ? `From the description: “${cleanQuote(chosenMild.text)}”` : null;

  const specificText = specificCandidates[0]
    ? `Closer look: “${cleanQuote(specificCandidates[0].text)}”`
    : featurePhraseClue(lm, chosenMild?.text ?? '');

  const fallback = featurePhraseClue(lm, chosenMild?.text ?? '') ?? featurePhraseClue(lm, '');
  const finalDetail =
    detailText ?? fallback ?? 'Look closely at the roofline, tower silhouettes and surrounding streets.';
  let finalSpecific = specificText ?? '';
  if (!finalSpecific || finalSpecific === finalDetail) {
    finalSpecific =
      featurePhraseClue(lm, chosenMild?.text ?? '') ??
      'Compare the roof pitches, tower proportions and facade ornament.';
  }
  return { detail: finalDetail, specific: finalSpecific };
}
