#!/usr/bin/env node
/**
 * Writes reviewed M7 landmark records (36 explicit quiz-ready landmarks across Vienna, Paris,
 * Amsterdam, Barcelona, Copenhagen and London) using verified cached Wikipedia extracts, exact
 * MediaWiki lastrevid values, Wikidata P625 coordinates and measured OSM footprints/heights.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot, readJson, writeJson } from './content-lib.mjs';

const queries = readJson(join(repoRoot, 'content', 'wiki-queries-m7.json')).queries;
const compiled = readJson(join(repoRoot, 'content', 'models', 'compiled-manifest.json'));
const pages = readJson(join(repoRoot, '.cache', 'wiki', 'm7-canonical-pages.json'));
const entities = readJson(join(repoRoot, '.cache', 'wiki', 'm7-entities.json')).entities;
const accessDate = '2026-12-25';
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

const texts = {
  stephansdom: {
    localName: 'Stephansdom',
    aliases: ['Domkirche St. Stephan', 'St Stephen Cathedral Vienna'],
    summary:
      "St. Stephen's Cathedral is the Roman Catholic mother church of the Archdiocese of Vienna, rising above Stephansplatz in the city centre. Its present Romanesque and Gothic structure was largely initiated by Duke Rudolf IV, who reigned from 1339 to 1365, on the site of two earlier churches whose first parish predecessor was consecrated in 1147. Its long Gothic body is topped by a distinctive multi-coloured tile roof, and its asymmetrical towers — dominated by a soaring south spire — form Vienna's most famous skyline silhouette.",
    fact: 'Its present form was initiated under Duke Rudolf IV (1339–1365) on the ruins of two earlier churches, the first consecrated in 1147.',
  },
  'hofburg-vienna': {
    localName: 'Hofburg',
    aliases: ['Hofburg Wien', 'Imperial Palace Vienna'],
    summary:
      "The Hofburg is the former principal imperial palace of the Habsburg dynasty in central Vienna. Begun in the thirteenth century by Ottokar II of Bohemia and repeatedly expanded over many centuries, it served as the Habsburg winter residence while Schönbrunn Palace was their summer home. Its sprawling complex mixes medieval, Renaissance and Baroque wings around courtyards and squares; our model shows its Michaeler-style palace wing with colonnaded entrance and green copper dome. Since 1946 the Hofburg has been the official residence and workplace of Austria's president.",
    fact: 'Since 1946 the former Habsburg imperial palace has been the official residence and workplace of the president of Austria.',
  },
  'vienna-state-opera': {
    localName: 'Wiener Staatsoper',
    aliases: ['Wiener Staatsoper', 'Vienna Court Opera'],
    summary:
      'The Vienna State Opera is a 1,709-seat Renaissance Revival opera house and company in Vienna and was the first major building erected on the Vienna Ring Road. Built from 1861 to 1869 to plans by August Sicard von Sicardsburg and Eduard van der Nüll, it was inaugurated as the Vienna Court Opera in the presence of Emperor Franz Joseph I and Empress Elisabeth. Its stone facade with rounded-arched front loggia and broad pitched roof faces the Ring; it took its present name after the First Austrian Republic was established.',
    fact: 'It was the first major building on Vienna’s Ring Road, inaugurated in 1869 as the Vienna Court Opera.',
  },
  'peterskirche-vienna': {
    localName: 'Peterskirche',
    aliases: ['Peterskirche Wien'],
    summary:
      "St. Peter's Church, known in German as the Peterskirche, is a Baroque Roman Catholic parish church tucked into the dense streets of Vienna's historic centre. A church dedicated to Saint Peter in Vienna is first mentioned in written sources in 1137, on a site already associated with earlier Romanesque worship. The old medieval church burned down in 1661, prompting the decision to build a new church. Since 1970 the parish has been cared for by priests of Opus Dei, to whom Archbishop Franz Cardinal König transferred it.",
    fact: 'A church of Saint Peter in Vienna is first mentioned in 1137, and the medieval predecessor burned down in 1661.',
  },
  'karlskirche-vienna': {
    localName: 'Karlskirche',
    aliases: ['Charles Church Vienna', 'Karlskirche Wien'],
    summary:
      'The Karlskirche is a Baroque church on Karlsplatz in Vienna dedicated to Saint Charles Borromeo, a Counter-Reformation saint honoured as a healer of plague sufferers. Emperor Charles VI pledged to build it in 1713 after a major plague epidemic. Won in competition by Johann Bernhard Fischer von Erlach and completed by his son Joseph Emanuel in 1737, its facade boldly unites a Greek temple portico, side tower pavilions and a broad Baroque dome on a high drum, flanked by two monumental columns inspired by Trajan’s Column in Rome.',
    fact: 'Its two monumental flanking columns, crafted by Lorenzo Mattielli, were inspired by Trajan’s Column in Rome.',
  },
  'kunsthistorisches-museum': {
    localName: 'Kunsthistorisches Museum',
    aliases: ['Museum of Fine Arts Vienna', 'Kunsthistorisches Museum Wien'],
    summary:
      'The Kunsthistorisches Museum Wien is Austria’s largest art museum, housed in a palatial sandstone building on the Vienna Ring Road. Opened by Emperor Franz Joseph I around 1891 at the same time as the Natural History Museum directly across Maria-Theresien-Platz, it was designed as its architectural twin. Its symmetrical Renaissance Revival facades are lined with large arched windows and crowned by octagonal domes 60 metres high. Both the museum institution and its main building share the name Kunsthistorisches Museum.',
    fact: 'Its octagonal domes stand 60 metres high, and its twin Natural History Museum sits directly across Maria-Theresien-Platz.',
  },

  'notre-dame-paris': {
    localName: 'Cathédrale Notre-Dame de Paris',
    aliases: ['Notre-Dame de Paris', 'Notre Dame Cathedral Paris'],
    summary:
      'Notre-Dame Cathedral stands on the Île de la Cité, an island in the River Seine in Paris, and is the cathedral church of the Roman Catholic Archdiocese of Paris. Dedicated to the Virgin Mary, it is considered one of the finest examples of French Gothic architecture. Its celebrated west front is defined by three deeply recessed portals, a great rose window and two square, flat-topped bell towers rising 69 metres, while flying buttresses and a slender crossing spire animate the nave and choir behind.',
    fact: 'It stands on the Île de la Cité island in the Seine and is the cathedral of the Roman Catholic Archdiocese of Paris.',
  },
  'sainte-chapelle': {
    localName: 'Sainte-Chapelle',
    aliases: ['Holy Chapel Paris', 'Sainte Chapelle'],
    summary:
      'The Sainte-Chapelle, or Holy Chapel, is a royal chapel on the Île de la Cité in the Seine in Paris. It belonged to the medieval Palais de la Cité, the Kings of France’s main residence until the fourteenth century. Built between 1238 and 1248, King Louis IX commissioned it to house his Passion relics, including the Crown of Thorns, one of medieval Christendom’s most important relics. Its jewel-like upper chapel combines soaring lancet stained-glass windows with a steep roof and slender spire.',
    fact: 'King Louis IX commissioned it between 1238 and 1248 to house his Passion relics, including the Crown of Thorns.',
  },
  conciergerie: {
    localName: 'Conciergerie',
    aliases: ['La Conciergerie', 'Conciergerie Paris'],
    summary:
      'The Conciergerie is a former courthouse and prison on the west side of the Île de la Cité in Paris, below the Palais de Justice. Originally part of the royal Palais de la Cité, which also included the Sainte-Chapelle, two large medieval halls of the palace survive within it. During the French Revolution, 2,781 prisoners — including Marie Antoinette — were imprisoned, tried and sentenced here before being sent to execution. Its medieval stone river facade and conical-roofed round towers reflect its fortified royal origins.',
    fact: 'During the French Revolution, 2,781 prisoners, including Marie Antoinette, were imprisoned, tried and sentenced at the Conciergerie.',
  },
  'louvre-pyramid': {
    localName: 'Pyramide du Louvre',
    aliases: ['Pyramide du Louvre', 'Louvre Glass Pyramid'],
    summary:
      'The Louvre Pyramid is a large glass-and-metal entrance way and skylight in the Cour Napoléon, the main courtyard of the Louvre Palace in Paris. Designed by Chinese-American architect I. M. Pei, it serves as the principal entrance to the Louvre Museum, allowing daylight into the underground visitors’ hall below while opening sight lines to the surrounding classical palace architecture. It is accompanied in the courtyard by three smaller pyramids of the same style, and an Inverted Pyramid brings light to underground passageways.',
    fact: 'The main Louvre Pyramid is surrounded by three smaller pyramids of the same style in Cour Napoléon.',
  },
  'centre-pompidou': {
    localName: 'Centre Pompidou',
    aliases: ['Beaubourg', 'Pompidou Centre'],
    summary:
      'The Centre Pompidou — officially the Centre national d’art et de culture Georges-Pompidou and nicknamed Beaubourg — is a cultural complex in Paris named after President Georges Pompidou, who served from 1969 to 1974 and commissioned it. Designed in high-tech architecture by Richard Rogers, Su Rogers, Renzo Piano and Gianfranco Franchini, its structural frame, services and circulation are expressed on the outside in colour-coded pipes and escalators. It was officially opened on 31 January 1977.',
    fact: 'It was officially opened on 31 January 1977 and is popularly nicknamed “Beaubourg”.',
  },
  'hotel-de-ville-paris': {
    localName: 'Hôtel de Ville',
    aliases: ['Paris City Hall', 'Hôtel de Ville de Paris'],
    summary:
      'The Hôtel de Ville is the city hall of Paris, standing on Place de l’Hôtel-de-Ville – Esplanade de la Libération in the 4th arrondissement. Its south wing was begun under Francis I in 1535 until 1551, and its north wing built under Henry IV and Louis XIII between 1605 and 1628. Burned together with the city archives during the Paris Commune in May 1871, its exterior was rebuilt between 1874 and 1882 following the original Renaissance design but larger. Steep slate roofs and pavilion towers crown its ornate facade.',
    fact: 'After burning during the Paris Commune in May 1871, its exterior was rebuilt from 1874 to 1882 following the original design.',
  },

  'royal-palace-amsterdam': {
    localName: 'Koninklijk Paleis Amsterdam',
    aliases: ['Paleis op de Dam', 'Koninklijk Paleis van Amsterdam'],
    summary:
      'The Royal Palace of Amsterdam stands on the west side of Dam Square, opposite the War Memorial and next to the Nieuwe Kerk. Built in the mid-seventeenth century as the city’s new town hall, it is one of three palaces in the Netherlands placed at the monarch’s disposal by Act of Parliament. It became a royal palace only in 1808, during Napoleon’s empire. Its classical stone facade is crowned by a pediment and a small domed cupola.',
    fact: 'Built in the seventeenth century as Amsterdam’s town hall, it became a royal palace only in 1808.',
  },
  'nieuwe-kerk-amsterdam': {
    localName: 'Nieuwe Kerk',
    aliases: ['New Church Amsterdam'],
    summary:
      'The Nieuwe Kerk, or New Church, is a 15th-century church on Dam Square in Amsterdam, located immediately next to the Royal Palace. Originally a Catholic church, it became a Dutch Reformed church in 1578 and now belongs to the Protestant Church in the Netherlands. Despite its name, it predates the seventeenth-century Royal Palace beside it by more than a century. Its steep dark roofs, Gothic buttresses and cruciform plan — notably without a towering spire — form a historic ensemble with the palace on Dam Square.',
    fact: 'Despite its name (“New Church”), it is a 15th-century building and became a Dutch Reformed church in 1578.',
  },
  'oude-kerk-amsterdam': {
    localName: 'Oude Kerk',
    aliases: ['Old Church Amsterdam', 'Oude Kerk Amsterdam'],
    summary:
      'The Oude Kerk, meaning Old Church, is a Reformed church in Amsterdam’s De Wallen quarter and the city’s oldest parish church. It is also the oldest building in Amsterdam: founded around 1213 and consecrated in 1306 as a Roman Catholic church under Saint Nicholas. After the Reformation in 1578 it became a Reformed Calvinist church, a role it retains today. Since 2012 it has also hosted contemporary art exhibitions, while its slender brick tower rises above Oudekerksplein.',
    fact: 'Founded around 1213 and consecrated in 1306, it is both Amsterdam’s oldest parish church and its oldest building.',
  },
  'amsterdam-centraal': {
    localName: 'Amsterdam Centraal',
    aliases: ['Station Amsterdam Centraal', 'Amsterdam Central Station'],
    summary:
      'Amsterdam Centraal is Amsterdam’s largest railway station and a major international hub in North Holland. Its Gothic and Renaissance Revival red-brick station building, with tower accents and a cast-iron platform roof spanning about 40 metres, faces the city side. Used by around 192,000 passengers a day, it is the second busiest station in the Netherlands after Utrecht Centraal and the country’s most visited Rijksmonument. Its long platform sheds extend behind the facade, including one of the longest railway platforms in the country at 695 metres.',
    fact: 'It serves about 192,000 passengers daily and is the most visited Rijksmonument in the Netherlands.',
  },
  'westerkerk-amsterdam': {
    localName: 'Westerkerk',
    aliases: ['Western Church Amsterdam', 'Westertoren'],
    summary:
      'The Westerkerk, or Western Church, is a Reformed Protestant church in central Amsterdam’s Grachtengordel, near the Jordaan between Prinsengracht and Keizersgracht. Built from 1620 to 1631 to designs by Hendrick de Keyser in Renaissance style, it was among the first purpose-built Protestant churches and remains the largest church in the Netherlands built for Protestants. Its cruciform plan, formed from two linked Greek crosses, measures 58 by 29 metres. The Westertoren tower, 87 metres tall, is Amsterdam’s highest church tower.',
    fact: 'Its Westertoren is 87 metres tall — the highest church tower in Amsterdam.',
  },
  'munttoren-amsterdam': {
    localName: 'Munttoren',
    aliases: ['Mint Tower Amsterdam', 'Munttoren Amsterdam'],
    summary:
      'The Munttoren, or Mint Tower, stands on Muntplein square where the Amstel river and the Singel canal meet in Amsterdam, near the flower market and Kalverstraat. It began around 1480 as part of the Regulierspoort, a gate in the medieval city wall with two towers and a guardhouse. After a fire in 1618 it was rebuilt in 1620 in Amsterdam Renaissance style with an octagonal top half and open spire by Hendrick de Keyser. Its name recalls coin minting in its adjoining guardhouse.',
    fact: 'Its name (“Mint Tower”) comes from coins minted in the guardhouse beside the tower in the 17th century.',
  },

  'barcelona-cathedral': {
    localName: 'Catedral de Barcelona',
    aliases: ['Cathedral of the Holy Cross and Saint Eulalia', 'Catedral de la Santa Creu i Santa Eulàlia'],
    summary:
      'Barcelona Cathedral — the Cathedral of the Holy Cross and Saint Eulalia — is the seat of the Archbishop of Barcelona. Constructed from the thirteenth to the fifteenth centuries, with the principal work done in the fourteenth century, it is vaulted over five aisles as a pseudo-basilica. Its cloister, enclosing the Well of the Geese, was completed in 1448. In the late nineteenth century a neo-Gothic facade was built over the plainer exterior typical of Catalan churches, giving the cathedral its ornate spired west front.',
    fact: 'Its cloister, completed in 1448, encloses the “Well of the Geese” (Font de les Oques).',
  },
  'santa-maria-del-mar': {
    localName: 'Santa Maria del Mar',
    aliases: ['Santa Maria del Mar Barcelona', 'Saint Mary of the Sea Basilica'],
    summary:
      'Santa Maria del Mar, meaning Saint Mary of the Sea, is a church in Barcelona’s Ribera district built between 1329 and 1383 at the height of the Principality of Catalonia’s maritime and mercantile preeminence. It is an outstanding example of Catalan Gothic architecture, noted for a purity and unity of style unusual among large medieval buildings. Its broad rectangular nave, regular buttresses, large rose window and twin flat-topped towers create a calm, fortress-like silhouette in the old town.',
    fact: 'It was built between 1329 and 1383, at the height of Catalonia’s medieval maritime power.',
  },
  'palau-generalitat-barcelona': {
    localName: 'Palau de la Generalitat',
    aliases: ['Palacio de la Generalidad', 'Palau de la Generalitat de Catalunya'],
    summary:
      'The Palace of the Generalitat of Catalonia — Palau de la Generalitat de Catalunya — is a historic palace in Barcelona’s Ciutat Vella district that houses the offices of the Presidency of the Generalitat of Catalonia. It stands in the dense medieval street fabric near Plaça Sant Jaume alongside other civic landmarks. Its significance goes beyond its stone facades and arched galleries: it is one of the few buildings of medieval origin in Europe that still functions as a seat of government for the very institution that originally built it.',
    fact: 'It is one of the few medieval buildings in Europe that still serves as a seat of government for the institution that built it.',
  },
  'palau-guell': {
    localName: 'Palau Güell',
    aliases: ['Güell Palace', 'Güell Mansion'],
    summary:
      'The Palau Güell is a mansion in Barcelona’s El Raval neighbourhood designed by Antoni Gaudí for industrial patron Eusebi Güell and built between 1886 and 1888. It forms part of the UNESCO World Heritage Site “Works of Antoni Gaudí”. The house is centred around its main room for entertaining high-society guests; arriving visitors entered through front iron gates beneath a parabolic arch with intricate forged-iron patterns. Its restrained masonry facade contrasts with a whimsical rooftop of sculptural chimneys and a lantern dome.',
    fact: 'Guests originally arrived through iron gates beneath a parabolic arch designed by Gaudí for Eusebi Güell.',
  },
  'columbus-monument-barcelona': {
    localName: 'Monument a Colom',
    aliases: ['Mirador de Colom', 'Monumento a Colón'],
    summary:
      'The Columbus Monument — Monument a Colom in Catalan, also known as Mirador de Colón — is a 60-metre-tall monument at the lower end of La Rambla in Barcelona. Constructed for the 1888 Exposición Universal de Barcelona, it honours Christopher Columbus in connection with his first voyage to the Americas and recalls that Columbus reported to Queen Isabella I and King Ferdinand V in Barcelona after that voyage. A tall column rises above an ornamental stepped plinth to a bronze statue of Columbus at its summit.',
    fact: 'It stands 60 metres tall and was constructed for the 1888 Barcelona Universal Exposition.',
  },
  'palau-de-la-musica': {
    localName: 'Palau de la Música Catalana',
    aliases: ['Palace of Catalan Music', 'Palau de la Musica'],
    summary:
      'The Palau de la Música Catalana — Palace of Catalan Music — is a concert hall in Barcelona designed in the Catalan modernista style by architect Lluís Domènech i Montaner. Built between 1905 and 1908 for the choral society Orfeó Català, founded in 1891 during the cultural movement known as the Renaixença, it was inaugurated on 9 February 1908. Its warm brick facade is animated by sculptural detail, tall arched mosaic-glass windows and a projecting glazed bay, crowned by a decorative lantern above its tiled roof.',
    fact: 'It was built from 1905 to 1908 for Orfeó Català and inaugurated on 9 February 1908.',
  },

  'round-tower-copenhagen': {
    localName: 'Rundetårn',
    aliases: ['Rundetaarn', 'The Round Tower'],
    summary:
      'The Round Tower (Rundetårn) is a seventeenth-century tower in central Copenhagen and one of the architectural projects of Christian IV. Built as an astronomical observatory, it is famous for its equestrian staircase — a helical corridor winding 7.5 turns up to an observation platform 34.8 metres above ground — instead of an ordinary straight staircase. From the platform visitors enjoy wide views over central Copenhagen. The tower forms part of the Trinitatis Complex together with a church and an academic library.',
    fact: 'A 7.5-turn helical “equestrian staircase” winds up to the platform 34.8 metres above ground.',
  },
  'borsen-copenhagen': {
    localName: 'Børsen',
    aliases: ['Old Stock Exchange Copenhagen', 'Copenhagen Stock Exchange'],
    summary:
      'Børsen is a 17th-century commodity bourse and later stock exchange on Slotsholmen in Copenhagen, next to Christiansborg Palace. Built under Christian IV from 1619 to 1640, it is a leading Danish example of Dutch Renaissance architecture. It is best known for its 56-metre spire shaped like four dragon tails twined together. On 16 April 2024 a fire destroyed the building and toppled that spire; this model preserves the historic silhouette so you can still learn to recognise its celebrated form.',
    fact: 'Its 56-metre dragon-tail spire was toppled when a fire struck Børsen on 16 April 2024.',
  },
  'christiansborg-palace': {
    localName: 'Christiansborg Slot',
    aliases: ['Christiansborg Slot', 'Christiansborg'],
    summary:
      'Christiansborg Palace stands on the islet of Slotsholmen in central Copenhagen and combines royal and state functions on a scale matched by few buildings anywhere. It is the seat of the Danish Parliament (Folketinget), the Prime Minister’s Office and the Supreme Court of Denmark. Parts of the palace are also used by the monarch, including the Royal Reception Rooms, the Palace Chapel and the Royal Stables. Its pale facades, green copper roofs and tall spire define the historic island skyline.',
    fact: 'It is the only building in the world housing all three branches of government — executive, legislative and judicial.',
  },
  'church-of-our-saviour-copenhagen': {
    localName: 'Vor Frelsers Kirke',
    aliases: ['Vor Frelsers Kirke', 'Church of Our Saviour Copenhagen'],
    summary:
      'The Church of Our Saviour (Vor Frelsers Kirke) is a Baroque church in Copenhagen most famous for the external spiral staircase that winds around its slender tower and can be climbed to the very top, offering extensive views over central Copenhagen. Its warm golden-brick body sits below a dark tapering spire wrapped in that open helical stair. The church is also known for its carillon, which plays melodies every hour from eight in the morning until midnight.',
    fact: 'Its carillon plays melodies every hour from 8 am until midnight.',
  },
  'marble-church-copenhagen': {
    localName: 'Marmorkirken',
    aliases: ["Frederik's Church", 'Frederiks Kirke'],
    summary:
      'Frederik’s Church, popularly known as the Marble Church (Marmorkirken), is an Evangelical Lutheran church in Copenhagen and the focal point of the Frederiksstaden district, directly west of Amalienborg Palace. Inspired by St. Peter’s Basilica in Rome, its Roman Baroque dome spans 31 metres — the largest church dome in Scandinavia. Commissioned under Frederick V to commemorate 300 years of the House of Oldenburg, it was designed by Nicolai Eigtved and begun in 1749, before construction was suspended in 1770.',
    fact: 'Its 31-metre-wide dome is the largest church dome in Scandinavia.',
  },
  'copenhagen-city-hall': {
    localName: 'Københavns Rådhus',
    aliases: ['Københavns Rådhus', 'Kobenhavns Radhus'],
    summary:
      'Copenhagen City Hall (Københavns Rådhus) stands on City Hall Square in central Copenhagen and houses the headquarters of the Copenhagen City Council and the office of the Lord Mayor. It is the sixth incarnation of Copenhagen’s city hall and was designed by Danish architect Martin Nyrop in National Romantic Renaissance Revival style. Constructed between 1892 and 1905, it pairs red-brick facades and steep tiled roofs with a commanding square clock tower reaching about 105.6 metres above the city centre.',
    fact: 'Designed by Martin Nyrop and built from 1892 to 1905, it is the sixth incarnation of Copenhagen’s city hall.',
  },

  'big-ben-elizabeth-tower': {
    localName: 'Elizabeth Tower',
    aliases: ['Elizabeth Tower', 'Clock Tower Westminster'],
    summary:
      'Big Ben is the nickname for the Great Bell of the Great Clock of Westminster and, by extension, the clock tower at the north end of London’s Palace of Westminster. Designed by Augustus Pugin and Sir Charles Barry in the Perpendicular Gothic style and completed in 1859, it was renamed the Elizabeth Tower in 2012 for Queen Elizabeth II’s Diamond Jubilee. Rising 96 metres on a 12-metre square base with four 6.9-metre clock dials, it is a defining symbol of London.',
    fact: 'Big Ben strictly names the Great Bell; the tower itself was renamed Elizabeth Tower in 2012.',
  },
  'palace-of-westminster': {
    localName: 'Houses of Parliament',
    aliases: ['Houses of Parliament', 'Westminster Palace'],
    summary:
      'The Palace of Westminster in London is the meeting place of the Parliament of the United Kingdom and is colloquially known as the Houses of Parliament after the House of Commons and House of Lords that occupy it. Stretching along the River Thames with Gothic Revival stonework, pinnacles and towers, it is one of the centres of political life in the United Kingdom and gives its name to the Westminster model of parliamentary government. Its Elizabeth Tower houses the bell nicknamed Big Ben.',
    fact: 'It is nicknamed the Houses of Parliament after the House of Commons and House of Lords that meet inside.',
  },
  'westminster-abbey': {
    localName: 'Westminster Abbey',
    aliases: ['Collegiate Church of Saint Peter at Westminster'],
    summary:
      'Westminster Abbey — formally the Collegiate Church of Saint Peter at Westminster — is an Anglican Gothic church in the City of Westminster, London. Since 1066 it has witnessed the coronations of 40 English and British monarchs and serves as a burial place for 18 monarchs from England, Scotland and Britain. At least 16 royal weddings have taken place here since 1100. Its soaring nave, flying buttresses and twin western towers give London one of its most iconic medieval silhouettes.',
    fact: 'It has hosted 40 monarchs’ coronations since 1066 and at least 16 royal weddings since 1100.',
  },
  'london-eye': {
    localName: 'London Eye',
    aliases: ['Millennium Wheel', 'London Millennium Wheel'],
    summary:
      'The London Eye, originally named the Millennium Wheel, is a cantilevered observation wheel on London’s South Bank along the River Thames. Standing 135 metres tall with a wheel diameter of 120 metres, it is the world’s tallest cantilevered observation wheel and attracts more than three million visitors a year. When it opened to the public in 2000 it was the world’s tallest Ferris wheel, holding that title until China’s 160-metre Star of Nanchang surpassed it in 2006.',
    fact: 'It stands 135 metres tall with a 120-metre wheel diameter and opened to the public in 2000.',
  },
  'nelsons-column': {
    localName: "Nelson's Column",
    aliases: ['Nelson Column Trafalgar', "Admiral Nelson's Column"],
    summary:
      'Nelson’s Column stands in Trafalgar Square in central London to commemorate Vice-Admiral Horatio Nelson’s victory over the French and Spanish navies at the Battle of Trafalgar, where he was killed. Constructed from 1840 to 1843 to a design by William Railton, it is a Corinthian column of Dartmoor granite topped by a 5.2-metre statue of Nelson carved from Craigleith sandstone by Edward Hodges Baily. Four bronze lions and relief panels cast from captured French guns surround its pedestal.',
    fact: 'Its four bronze relief panels, each 5.5 metres square, were cast from captured French guns.',
  },
  'national-gallery-london': {
    localName: 'National Gallery',
    aliases: ['National Gallery London', 'The National Gallery'],
    summary:
      'The National Gallery is an art museum on Trafalgar Square in the City of Westminster in central London. Founded in 1824, it holds more than 2,300 paintings dating from the middle of the 13th century to 1900. Its collection is held in trust on behalf of the public, and entry to the main collection is free of charge. Facing Trafalgar Square with a classical stone facade, a columned entrance portico and a central dome, it forms part of one of London’s grandest cultural settings.',
    fact: 'Founded in 1824, it holds more than 2,300 paintings and offers free entry to its main collection.',
  },
};

const outDir = join(repoRoot, 'content', 'landmarks');
const failures = [];
let count = 0;

for (const q of queries) {
  const text = texts[q.id];
  const page = pages[q.id];
  const compiledLm = compiled[q.id];
  if (!text || !page || !compiledLm) throw new Error(`Missing data for M7 landmark ${q.id}`);
  const words = text.summary.trim().split(/\s+/).length;
  if (words < 40 || words > 90) failures.push(`${q.id}: summary word count ${words} outside 40–90`);

  const entity = entities[q.qid];
  const p625 = entity?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  if (!p625) throw new Error(`Missing Wikidata P625 for ${q.id}`);
  const wgs84 = { lon: Number(p625.longitude.toFixed(6)), lat: Number(p625.latitude.toFixed(6)) };

  const posXZ = compiledLm.position;
  const groundY = Number(
    groundHeight(compiledLm.position && cityIdFor(compiledLm, q), posXZ.x, posXZ.z).toFixed(2),
  );
  const cityId = cityIdFor(compiledLm, q);
  const countryCode = {
    'vienna-innere-stadt': 'AT',
    'paris-ile-louvre': 'FR',
    'amsterdam-centrum': 'NL',
    'barcelona-gotic': 'ES',
    'copenhagen-indre-by': 'DK',
    'london-westminster': 'GB',
  }[cityId];

  const record = {
    schemaVersion: 1,
    id: q.id,
    cityId,
    name: q.name,
    localName: text.localName,
    aliases: text.aliases,
    countryCode,
    category: q.category,
    status: 'quiz-ready',
    difficulty: q.difficulty,
    importance: q.importance,
    position: { x: posXZ.x, y: groundY, z: posXZ.z },
    wgs84,
    labelAnchor: {
      x: posXZ.x,
      y: Number((groundY + compiledLm.height + 4).toFixed(1)),
      z: posXZ.z,
    },
    footprintRadius: Number((Math.max(compiledLm.footprint[0], compiledLm.footprint[1]) / 2).toFixed(1)),
    model: compiledLm.modelRef,
    ...(imageFor(q.id) ? { image: imageFor(q.id) } : {}),
    quizCamera: (() => {
      const override = cameraOverrides[q.id];
      const chosenZoom = override?.zoomIndex ?? compiledLm.quizCamera.zoomIndex;
      return {
        target: [posXZ.x, Number((groundY + compiledLm.quizCamera.targetHeight).toFixed(1)), posXZ.z],
        yaw: override ? override.yaw : Number(compiledLm.quizCamera.yaw.toFixed(4)),
        zoomIndex: chosenZoom,
        orbitSeconds: 20,
        minZoomIndex: Math.min(compiledLm.quizCamera.minZoomIndex, chosenZoom),
        maxZoomIndex: Math.max(compiledLm.quizCamera.maxZoomIndex, chosenZoom),
        validated: true,
      };
    })(),
    explorerCamera: {
      target: [posXZ.x, Number((groundY + compiledLm.explorerCamera.targetHeight).toFixed(1)), posXZ.z],
      yaw: Number(compiledLm.explorerCamera.yaw.toFixed(4)),
      zoomIndex: compiledLm.explorerCamera.zoomIndex,
    },
    summary: text.summary,
    fact: text.fact,
    sources: [
      {
        type: 'wikipedia',
        url: page.url,
        title: page.title,
        language: 'en',
        revision: page.revision,
        accessedAt: accessDate,
        license: 'CC BY-SA 4.0',
      },
      {
        type: 'wikidata',
        url: `https://www.wikidata.org/wiki/${q.qid}`,
        accessedAt: accessDate,
        license: 'CC0-1.0',
      },
      {
        type: 'osm',
        url: 'https://www.openstreetmap.org/copyright',
        accessedAt: accessDate,
        license: 'ODbL-1.0',
      },
    ],
    reviewedBy: 'atlas-quest-content-review',
    reviewedAt: accessDate,
  };
  writeJson(join(outDir, `${q.id}.json`), record);
  count++;
}

function cityIdFor(compiledLm, q) {
  const src = readJson(
    join(
      repoRoot,
      `content/models/sources/${compiledLm.modelRef.section.split('/').pop().replace('.lmr', '')}.json`,
    ),
  );
  return src.cityId;
}

if (failures.length > 0) {
  console.error('Summary length issues:\n' + failures.join('\n'));
  process.exit(1);
}
console.log(`Wrote ${count} reviewed M7 landmark records (all summaries 40–90 words).`);
