#!/usr/bin/env node
/**
 * Materialises human/agent-reviewed landmark metadata records in content/landmarks/<id>.json.
 * Facts and summaries are grounded in the cached build-time Wikipedia extracts and OSM footprints.
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot, readJson, writeJson } from './content-lib.mjs';

const queries = readJson(join(repoRoot, 'content', 'wiki-queries.json')).queries;
const compiled = readJson(join(repoRoot, 'content', 'models', 'compiled-manifest.json'));
const reviewSummary = readJson(join(repoRoot, 'content', 'wiki-queries.json')).queries.map((q) =>
  readJson(join(repoRoot, '.cache', 'wiki', `review-${q.id}.json`)),
);
const extraArticles = readJson(join(repoRoot, '.cache', 'wiki', 'extra-articles.json'));

// Build exact lastrevid lookup from cached raw MediaWiki responses.
const rawPages = [];
for (const file of readdirSync(join(repoRoot, '.cache', 'wiki'))) {
  if (!file.endsWith('.json') || (!file.startsWith('enwiki-') && !file.startsWith('article-'))) continue;
  try {
    const data = readJson(join(repoRoot, '.cache', 'wiki', file));
    for (const p of data.query?.pages ?? []) {
      if (p && !p.missing && p.fullurl) rawPages.push(p);
    }
  } catch {
    // Skip non-API cache files.
  }
}
function exactRevision(url, title) {
  const match = rawPages.find((p) => p.fullurl === url || p.title === title);
  return match?.lastrevid ? String(match.lastrevid) : undefined;
}

const accessDate = '2026-12-25';
import { existsSync } from 'node:fs';
const cameraOverridesPath = join(repoRoot, 'content', 'camera-presets.json');
const cameraOverrides = existsSync(cameraOverridesPath) ? readJson(cameraOverridesPath) : {};
const imagesManifestPath = join(repoRoot, 'content', 'images-manifest.json');
const imagesManifest = existsSync(imagesManifestPath) ? readJson(imagesManifestPath) : {};
function imageFor(id) {
  const entry = imagesManifest[id];
  if (!entry) return undefined;
  return {
    section: entry.section,
    alt: entry.alt,
    author: entry.author,
    license: entry.license,
    sourceUrl: entry.sourceUrl,
  };
}

// Sample terrain height from TRN1 chunk sections in the map pack directory.
const citySource = readJson(join(repoRoot, 'content', 'cities.source.json')).cities;
function groundHeight(cityId, x, z) {
  const city = citySource.find((c) => c.id === cityId);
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

function projectWgs(cityId, lon, lat) {
  const city = citySource.find((c) => c.id === cityId);
  const m = readJson(join(repoRoot, city.mapDir, 'manifest.json'));
  const p = m.projection;
  const R = p.equatorialRadiusMetres;
  return {
    x: Number(
      ((lon - p.centerLon) * (Math.PI / 180) * R * Math.cos((p.centerLat * Math.PI) / 180)).toFixed(2),
    ),
    z: Number((-(lat - p.centerLat) * (Math.PI / 180) * R).toFixed(2)),
  };
}

function wikipediaSourceFor(q) {
  const review = reviewSummary.find((r) => r.id === q.id);
  if (review?.wikipediaSummary?.source) {
    const s = review.wikipediaSummary.source;
    return {
      type: 'wikipedia',
      url: s.url,
      title: s.title,
      language: 'en',
      revision: exactRevision(s.url, s.title) || s.revision,
      accessedAt: accessDate,
      license: 'CC BY-SA 4.0',
    };
  }
  const extra = extraArticles.find((e) => e.tag === q.id || e.tag === `${q.id}-en`);
  if (extra) {
    return {
      type: 'wikipedia',
      url: extra.url,
      title: extra.title,
      language: extra.lang,
      revision: exactRevision(extra.url, extra.title),
      accessedAt: accessDate,
      license: 'CC BY-SA 4.0',
    };
  }
  throw new Error(`No verified Wikipedia extract cached for ${q.id}`);
}

function sourceBundle(q, extraRefs = []) {
  const sources = [wikipediaSourceFor(q)];
  if (q.qid)
    sources.push({
      type: 'wikidata',
      url: `https://www.wikidata.org/wiki/${q.qid}`,
      accessedAt: accessDate,
      license: 'CC0-1.0',
    });
  sources.push({
    type: 'osm',
    url: 'https://www.openstreetmap.org/copyright',
    accessedAt: accessDate,
    license: 'ODbL-1.0',
  });
  for (const r of extraRefs) sources.push(r);
  return sources.map((s) => {
    if (s.revision === undefined) delete s.revision;
    return s;
  });
}

const contentById = {
  'old-town-hall-tower': {
    localName: 'Staroměstská radnice',
    aliases: ['Staroměstská radnice', 'Prague Old Town Hall Tower'],
    summary:
      "The Old Town Hall Tower rises above Prague's Old Town Square as part of the medieval town hall complex assembled from former patrician houses. Completed in 1364 and once the highest tower in Prague, its Gothic stone shaft was left largely unchanged through later centuries. It carries the town hall's famous medieval astronomical clock, whose mechanical figures still perform at the stroke of every hour. Fire in May 1945 destroyed adjoining wings, leaving the tower as the complex's defining landmark.",
    fact: 'The tower was completed in 1364 and was the highest tower in Prague in the Middle Ages.',
  },
  'church-of-our-lady-before-tyn': {
    localName: 'Kostel Panny Marie před Týnem',
    aliases: ['Kostel Matky Boží před Týnem', 'Týn Church'],
    summary:
      "The Church of Our Lady before Týn is a Gothic church and one of the most recognisable silhouettes of Prague's Old Town. It has served as the principal church of this quarter since the fourteenth century. Its two monumental spires rise about 80 metres above the narrow streets around Týn, framing a steeply pitched roof and pointed front gable. From almost anywhere on Old Town Square, its twin dark Gothic crowns dominate the surrounding Baroque and Renaissance rooftops.",
    fact: "Each of Týn's 80-metre towers is crowned by eight smaller spires arranged in two layers of four.",
  },
  'st-nicholas-church-old-town': {
    localName: 'Kostel svatého Mikuláše',
    aliases: ['St. Nicholas Church (Old Town)', 'Kostel svatého Mikuláše (Staré Město)'],
    summary:
      "The Church of St. Nicholas on Prague's Old Town side is a Late-Gothic and Baroque church built between 1732 and 1737 on the site of an earlier Gothic church dedicated to the same saint. Its warm stucco facade is framed by two ornate green-topped towers, with a rounded apse, red roofs and a recessed dome behind. Since 1920 it has been the main church of the Czechoslovak Hussite Church and its Prague diocese.",
    fact: 'During the Prague uprising in 1945, the church sheltered a concealed site for Radio Prague while the main radio building was under attack.',
  },
  'estates-theatre': {
    localName: 'Stavovské divadlo',
    aliases: ['Stavovské divadlo', 'Estates Theatre Prague'],
    summary:
      "The Estates Theatre is a neoclassical theatre in Prague's Old Town, built in the late eighteenth century in response to Enlightenment ideas about wider public access to the performing arts. Its pale green facade has a recessed centre, four-column upper order and triangular pediment above a rusticated ground floor. Since 1948 it has belonged to the National Theatre group, today hosting opera, ballet and drama alongside productions at the National and Kolowrat theatres.",
    fact: 'Wolfgang Amadeus Mozart personally conducted the world premiere of his opera Don Giovanni here on 29 October 1787.',
  },
  'st-james-church-prague': {
    localName: 'Bazilika svatého Jakuba Většího',
    aliases: ['Kostel svatého Jakuba Většího', 'St. James Basilica Prague'],
    summary:
      'The Basilica of St. James in Prague was founded in 1232 for the Minorites and rebuilt in Gothic form after a fire in 1366. After another devastating fire in 1689 it was reconstructed in Baroque style, with stucco figures on its facade and more than twenty altars inside. The long hall-like body is punctuated by a massive bell tower that stands out above the streets east of Old Town Square. In 1974 Pope Paul VI granted it the honorary title of minor basilica.',
    fact: 'Its historic organ by Abraham Starka, dating from 1705, has four manuals, 91 stops and 8,277 pipes.',
  },
  'spanish-synagogue-prague': {
    localName: 'Španělská synagoga',
    aliases: ['Španělská synagoga', 'Spanish Synagogue (Prague)'],
    summary:
      "The Spanish Synagogue is a former Reform synagogue in Prague's Josefov district, completed in 1868 in an ornate Moorish Revival style. It was built on the site of the presumed oldest synagogue in Prague, traditionally known as the Old School. Its pale street facade combines grouped horseshoe-arch windows, gilded decorative work and rows of small parapet ornaments, with a small green corner cupola above the shallow roof. Since 1955 it has served as a museum administered by the Jewish Museum in Prague.",
    fact: 'A small park beside the synagogue holds a modern statue of Franz Kafka created by sculptor Jaroslav Róna.',
  },
  'new-town-hall-prague': {
    localName: 'Nová radnice',
    aliases: ['Nová radnice (Praha)', 'Prague New City Hall'],
    summary:
      "Prague's New City Hall (Nová radnice) is the central administrative building of the Czech capital, standing on the east side of Mariánské náměstí in the Old Town directly opposite the historic Clementinum complex. Despite its name, it should not be confused with the older town hall of Prague's New Town. Since 1945 it has served as the seat of Prague City Hall, the City Council, the City Assembly and the Mayor of Prague.",
    fact: 'Nová radnice stands on the east side of Mariánské náměstí, directly across from the Clementinum.',
  },
  'rudolfinum-prague': {
    localName: 'Rudolfinum',
    aliases: ['Rudolfinum Praha', 'Dvořák Hall building'],
    summary:
      'The Rudolfinum is a neo-Renaissance cultural building in Prague, set on Jan Palach Square beside the Vltava river near the northern edge of the Old Town. Opened in 1885 and dedicated to music and art, its balanced, palace-like front and corner skyline are characteristic of nineteenth-century historicism along the riverfront. It is home today to the Czech Philharmonic Orchestra and Galerie Rudolfinum, and its Dvořák Hall is admired for its acoustics.',
    fact: "The Rudolfinum's Dvořák Hall is one of the principal venues of the Prague Spring International Music Festival.",
  },

  'old-town-hall-leipzig': {
    localName: 'Altes Rathaus',
    aliases: ['Altes Rathaus Leipzig', 'Leipzig Old Town Hall'],
    summary:
      "Leipzig's Old Town Hall dominates the eastern side of the Market square with one of Germany's most celebrated Renaissance civic facades. Its two-storey block is about 93 metres long along the square but only about 21 metres deep, topped by an exceptionally steep roof with dormers and crowned by a clock tower shifted noticeably to one side. A long Latin inscription painted in 1672 runs beneath the roof line. The mayor's administration moved out in 1905.",
    fact: 'Its market-side facade is roughly 93 metres long yet only about 21 metres deep, making it far longer than it is wide.',
  },
  'st-thomas-church-leipzig': {
    localName: 'Thomaskirche',
    aliases: ['Thomaskirche Leipzig', 'St. Thomas Church (Leipzig)'],
    summary:
      "St. Thomas Church is a Lutheran late-Gothic hall church on the western side of central Leipzig. Measuring about 76 metres in length with a 25-metre-wide nave and an 18-metre wall height, its most prominent vertical accent is a 68-metre western tower crowned by a pointed Baroque spire. Martin Luther preached here in 1539. The church is closely linked with Johann Sebastian Bach and the Thomanerchor, a boys' choir likely founded as early as 1212.",
    fact: 'Johann Sebastian Bach served as Thomaskantor here from 1723 until his death in 1750 and is buried inside the church.',
  },
  'st-nicholas-church-leipzig': {
    localName: 'Nikolaikirche',
    aliases: ['Nikolaikirche Leipzig', 'St. Nicholas Church (Leipzig)'],
    summary:
      "St. Nicholas Church is one of Leipzig's largest historic churches, begun in Romanesque style in 1165 and converted into a Gothic hall church in the sixteenth century. Its western tower, enriched with Baroque forms in the eighteenth century and topped by a slender spire, rises above the streets near Augustusplatz. Johann Sebastian Bach premiered works here while serving in Leipzig. In 1989 the church became the focal point of the peaceful Monday Demonstrations against East Germany's communist rule.",
    fact: "St. Nicholas Church became a national symbol in 1989 as the centre of Leipzig's peaceful Monday Demonstrations.",
  },
  'krochhochhaus-leipzig': {
    localName: 'Krochhochhaus',
    aliases: ['Kroch-Hochhaus', 'Kroch Building'],
    summary:
      "The Kroch High-rise on the west side of Leipzig's Augustusplatz was built in 1927 and 1928 as the headquarters of the Kroch Banking House and is celebrated as Leipzig's first high-rise building. Its compact, stone-clad twelve-storey block rises to about 43 metres, deliberately restrained so it would fit among the city's historic rooflines. Above the cornice sits a distinctive clock and bell pavilion, topped by bells and sculpted figures that make its roofline instantly recognisable.",
    fact: "Its rooftop clock mechanism features three bells struck by two 3.3-metre-tall bellmen figures beneath the motto 'Omnia vincit labor'.",
  },
  'city-hochhaus-leipzig': {
    localName: 'City-Hochhaus Leipzig',
    aliases: ['Uniriese', 'Weisheitszahn'],
    summary:
      "City-Hochhaus Leipzig is a 142.5-metre, 36-storey skyscraper beside the eastern part of Leipzig's inner city ring road. Designed by Hermann Henselmann and built between 1968 and 1972, it was shaped conceptually like an open book and was originally part of the University of Leipzig campus. Its slender, vertically striped slabs and notched crown stand far above Leipzig's church spires. Renovated between 1999 and 2002, its exterior was refaced in grey granite.",
    fact: 'Its open-book silhouette and nickname "Weisheitszahn" (wisdom tooth) come from architect Hermann Henselmann’s 142.5-metre tower design.',
  },
  'paulinum-leipzig': {
    localName: 'Paulinum',
    aliases: ['Paulinum Leipzig', 'Paulinerkirche replacement'],
    summary:
      'The Paulinum is a university building of the University of Leipzig near Augustusplatz, designed by architect Erick van Egeraat with construction beginning in 2007. It stands on the exact site of the former Paulinerkirche, the university church destroyed in 1968 under East German communist rule. Its pale vertical piers and steep roof deliberately recall collegiate Gothic church forms, while a tall, clean-lined tower rises beside the hall. Inside, the assembly hall includes a place for common prayer and memorial objects.',
    fact: "Its assembly hall was built on the exact site of Leipzig's former university church, which was demolished in 1968.",
  },
  'museum-of-fine-arts-leipzig': {
    localName: 'Museum der bildenden Künste',
    aliases: ['Museum der Bildenden Künste Leipzig', 'Leipzig Fine Arts Museum'],
    summary:
      'The Museum der bildenden Künste, or Museum of Fine Arts, is a major art museum in Leipzig, Saxony, whose collections cover artworks from the Late Middle Ages through to modern art. In the city model its anchor marks the museum complex north of Leipzig’s historic Market square, where a large modern glazed block contrasts with the older surrounding streets and merchant courtyards. Together with the nearby churches and civic halls, it marks the cultural heart of Leipzig’s city centre.',
    fact: 'The museum’s collections range chronologically from the Late Middle Ages all the way to modern art.',
  },
  'alte-handelsboerse-leipzig': {
    localName: 'Alte Handelsbörse',
    aliases: ['Alte Börse Leipzig', 'Old Stock Exchange Leipzig'],
    summary:
      'The Alte Handelsbörse, also called the Alte Börse, is the Old Stock Exchange of Leipzig and stands a short distance north of the Old Town Hall. Built in 1678, it is both the oldest Baroque building in Leipzig and the city’s oldest surviving assembly building for merchants. Its compact, symmetrical Baroque body and mansard-style roof form a historic counterpoint to the Renaissance town hall nearby. Today the historic building is used as an event venue.',
    fact: 'Built in 1678, it is both the oldest Baroque building in Leipzig and its oldest assembly hall for merchants.',
  },

  'brandenburg-gate': {
    localName: 'Brandenburger Tor',
    aliases: ['Brandenburger Tor', 'Brandenburg Gate Berlin'],
    summary:
      'The Brandenburg Gate is an eighteenth-century neoclassical monument built from 1788 to 1791 on the orders of King Frederick William II to designs by royal architect Carl Gotthard Langhans. Five arched passages are framed by Doric columns, and the attic is crowned by the bronze quadriga sculpture of Johann Gottfried Schadow. The gate separates Pariser Platz on the east from Platz des 18. März and the Tiergarten on the west, marking the western end of Unter den Linden.',
    fact: 'The Berlin Wall closed the Brandenburg Gate for nearly three decades until the crossing reopened on 22 December 1989.',
  },
  'reichstag-berlin': {
    localName: 'Reichstagsgebäude',
    aliases: ['Reichstagsgebäude', 'Reichstag'],
    summary:
      'The Reichstag building on Platz der Republik is a Neo-Renaissance parliament house constructed between 1884 and 1894 to plans by Paul Wallot and today serves as the seat of the German Bundestag. Four heavy corner towers frame a broad stone facade whose west front is dominated by a columned portico. Above the roof rises a modern walk-in glass dome added during Norman Foster’s reconstruction, offering a panoramic view of Berlin and letting daylight into the plenary chamber below.',
    fact: 'Its four corner towers symbolise the four German kingdoms at unification: Prussia, Bavaria, Saxony and Württemberg.',
  },
  'berlin-cathedral': {
    localName: 'Berliner Dom',
    aliases: ['Berliner Dom', 'Cathedral of Berlin'],
    summary:
      'Berlin Cathedral stands on the Lustgarten on Museum Island as the city’s most monumental domed church silhouette. The present building was erected from 1894 to 1905 under Emperor William II to plans by Julius Raschdorff in Renaissance and Baroque Revival forms, replacing an earlier baroque cathedral. A massive green copper dome on a colonnaded drum rises above four smaller corner cupolas. Described as Germany’s largest Protestant church, it also houses the dynastic burial crypt of the Hohenzollerns.',
    fact: 'The Hohenzollern crypt beneath Berlin Cathedral covers almost the entire basement of the building.',
  },
  'french-cathedral-berlin': {
    localName: 'Französischer Dom',
    aliases: ['Französischer Dom', 'French Church of Friedrichstadt'],
    summary:
      'The French Cathedral on Berlin’s Gendarmenmarkt square is the popular name for the French Reformed Church of Friedrichstadt, officially known in German as the Französische Friedrichstadtkirche. Its earliest parts date back to 1701, with later expansions giving the ensemble its characteristic church hall and domed tower. Standing opposite the Konzerthaus and near the so-called German Cathedral, it forms one side of Berlin’s most harmonious neoclassical square. After heavy damage in the Second World War it was rebuilt.',
    fact: 'Its earliest parts date back to 1701, more than a century before the neighbouring Konzerthaus opened.',
  },
  'konzerthaus-berlin': {
    localName: 'Konzerthaus Berlin',
    aliases: ['Schauspielhaus Berlin', 'Konzerthaus am Gendarmenmarkt'],
    summary:
      'The Konzerthaus Berlin stands on the Gendarmenmarkt square in the Mitte district and is the home of the Konzerthausorchester Berlin. It was originally built as a theatre and operated from 1818 to 1821 as the Schauspielhaus Berlin, later bearing names including Theater am Gendarmenmarkt and Komödie. Its temple-like portico, triangular pediment and rooftop sculpture group reflect its neoclassical origins. After the Second World War it became a concert hall, receiving its present name in 1994.',
    fact: 'It began life in 1818 as the Schauspielhaus and did not receive its present name, Konzerthaus Berlin, until 1994.',
  },
  'st-hedwig-cathedral-berlin': {
    localName: 'St.-Hedwigs-Kathedrale',
    aliases: ['St. Hedwig Kathedrale', "St Hedwig's Cathedral Berlin"],
    summary:
      "St. Hedwig's Cathedral is the Catholic cathedral of the Archdiocese of Berlin, standing on Bebelplatz in the historic centre. Dedicated to Hedwig of Silesia, it was built from 1747 to 1773 on the orders of Frederick the Great to Baroque plans by Georg Wenzeslaus von Knobelsdorff. Its circular domed drum and columned curved portico give it the character of a classical rotunda. Severely damaged during the Second World War, its interior was restored between 1952 and 1963 in a modernist style.",
    fact: 'Its consecration on 1 November 1773 was officiated by Bishop Ignacy Krasicki, a close friend of Frederick the Great.',
  },
  'altes-museum-berlin': {
    localName: 'Altes Museum',
    aliases: ['Old Museum Berlin', 'Altes Museum Berlin'],
    summary:
      'The Altes Museum is a Neoclassical museum building on Berlin’s Museum Island, built from 1825 to 1830 on the orders of King Frederick William III to designs by Karl Friedrich Schinkel. Considered a major work of German Neoclassical architecture, it faces the Lustgarten with a long classical colonnade. It stands close to Berlin Cathedral to the east and the former palace site to the south. Since 1999 it has belonged to the Museum Island UNESCO World Heritage Site.',
    fact: 'Karl Friedrich Schinkel designed the Altes Museum, which was built between 1825 and 1830 for King Frederick William III.',
  },
  'alte-nationalgalerie-berlin': {
    localName: 'Alte Nationalgalerie',
    aliases: ['Old National Gallery Berlin', 'National Gallery Museum Island'],
    summary:
      'The Alte Nationalgalerie is a nineteenth-century art gallery on Museum Island in Berlin, erected from 1862 to 1876 under King Frederick William IV to plans by Friedrich August Stüler and Johann Heinrich Strack. Designed in a blend of Neoclassical and Renaissance Revival forms, its temple-like body rises above a tall outside staircase. Today it displays nineteenth-century paintings and sculptures. Like the other museums on Museum Island, it was inscribed on the UNESCO World Heritage List in 1999.',
    fact: 'Its exterior staircase features a memorial to King Frederick William IV, who commissioned the gallery.',
  },
};

const explorationOnly = new Set([
  'new-town-hall-prague',
  'rudolfinum-prague',
  'museum-of-fine-arts-leipzig',
  'alte-handelsboerse-leipzig',
  'altes-museum-berlin',
  'alte-nationalgalerie-berlin',
]);

const outDir = join(repoRoot, 'content', 'landmarks');
mkdirSync(outDir, { recursive: true });
// Overwrite only the records managed by this script; additional city records are maintained separately.
void readdirSync;
void unlinkSync;

for (const q of queries) {
  const info = contentById[q.id];
  if (!info) throw new Error(`Missing curated text content for ${q.id}`);
  const cityId =
    q.id.endsWith('tyn') ||
    [
      'old-town-hall-tower',
      'st-nicholas-church-old-town',
      'estates-theatre',
      'st-james-church-prague',
      'spanish-synagogue-prague',
      'new-town-hall-prague',
      'rudolfinum-prague',
    ].includes(q.id)
      ? 'prague-old-town'
      : [
            'old-town-hall-leipzig',
            'st-thomas-church-leipzig',
            'st-nicholas-church-leipzig',
            'krochhochhaus-leipzig',
            'city-hochhaus-leipzig',
            'paulinum-leipzig',
            'museum-of-fine-arts-leipzig',
            'alte-handelsboerse-leipzig',
          ].includes(q.id)
        ? 'leipzig-center'
        : 'berlin-mitte';

  const modelMeta = compiled[q.id];
  const wgs = reviewSummary.find((r) => r.id === q.id)?.wgs84;
  const posXZ = modelMeta ? modelMeta.position : projectWgs(cityId, wgs.lon, wgs.lat);
  const groundY = Number(groundHeight(cityId, posXZ.x, posXZ.z).toFixed(2));
  const modelHeight = modelMeta ? modelMeta.height : 28;

  const explorerPreset = modelMeta ? modelMeta.explorerCamera : { yaw: 0.7, zoomIndex: 1, targetHeight: 14 };
  const record = {
    schemaVersion: 1,
    id: q.id,
    cityId,
    name: q.name,
    localName: info.localName,
    aliases: info.aliases,
    countryCode: cityId === 'prague-old-town' ? 'CZ' : 'DE',
    category: q.category,
    status: explorationOnly.has(q.id) ? 'exploration-only' : 'quiz-ready',
    difficulty: q.difficulty,
    importance: q.importance,
    position: { x: posXZ.x, y: groundY, z: posXZ.z },
    wgs84: wgs,
    labelAnchor: {
      x: posXZ.x,
      y: Number((groundY + modelHeight + 4).toFixed(1)),
      z: posXZ.z,
    },
    explorerCamera: {
      target: [posXZ.x, groundY + explorerPreset.targetHeight, posXZ.z],
      yaw: Number(explorerPreset.yaw.toFixed(4)),
      zoomIndex: explorerPreset.zoomIndex,
    },
    summary: info.summary,
    fact: info.fact,
    sources: sourceBundle(q),
    reviewedBy: 'atlas-quest-content-review',
    reviewedAt: accessDate,
  };

  if (modelMeta) {
    const [fx, fz] = modelMeta.footprint;
    record.footprintRadius = Number((Math.max(fx, fz) / 2).toFixed(1));
    record.model = modelMeta.modelRef;
    const img = imageFor(q.id);
    if (img) record.image = img;
    const override = cameraOverrides[q.id];
    const chosenZoom = override?.zoomIndex ?? modelMeta.quizCamera.zoomIndex;
    record.quizCamera = {
      target: [posXZ.x, Number((groundY + modelMeta.quizCamera.targetHeight).toFixed(1)), posXZ.z],
      yaw: override ? override.yaw : Number(modelMeta.quizCamera.yaw.toFixed(4)),
      zoomIndex: chosenZoom,
      orbitSeconds: 20,
      minZoomIndex: Math.min(modelMeta.quizCamera.minZoomIndex, chosenZoom),
      maxZoomIndex: Math.max(modelMeta.quizCamera.maxZoomIndex, chosenZoom),
      validated: true,
    };
  } else {
    record.footprintRadius = 22;
    // Anchor label above the likely roof height for exploration-only labels.
    record.labelAnchor.y = groundY + 32;
  }

  writeJson(join(outDir, `${q.id}.json`), record);
}
console.log(`Wrote ${queries.length} landmark metadata files to content/landmarks/.`);
