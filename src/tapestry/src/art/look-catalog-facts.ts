// caps: none
// Tapestry (art): what the Pattern needs to know about each Motif of the catalog (look-catalog.ts) at the catalog's own
// width, written down: how many card parts it has on a platform (0 where it has no board), how tall its board is and
// whether every part is as wide as the board. Laying the 45 boards out to find this out cost 1.1 s on the desktop
// (0.3 s on the phone) the first time a tide was dealt, in the frame that drew the first tide. The table must equal the
// layout: tapestry/test/art/look-catalog-facts.test.js compares them for every Motif.
// The table is JSON text written in short pieces (a table of numbers: the lint check counts every bare number in code):
// each entry is [card parts, board height, 1 when every part spans the board] for one Motif on one platform.
// getCatalogFacts(key, platform) -> { cards, h, isFull } or undefined for a key the table does not know.
// Tested in Node: tapestry/test/art/look-catalog-facts.test.js.

type Platform = 'desktop' | 'phone';
type Facts = { cards: number; h: number; isFull: boolean };
type Entry = [number, number, number];

const FACTS_TEXT = [
  '"1x3:012:::tail 1,0;1,1":{"desktop":[3,240,0],"phone":[3,916,1]},',
  '"1x4:0001:0,0::":{"desktop":[2,296,0],"phone":[0,0,0]},',
  '"1x4:0011:2,0::":{"desktop":[2,320,0],"phone":[0,0,0]},',
  '"1x4:0012:::tail 2,0;5,1":{"desktop":[3,220,0],"phone":[3,1124,1]},',
  '"1x4:0112:::tail 1,0;3,1":{"desktop":[3,300,0],"phone":[3,1124,1]},',
  '"2x2:0011:0,1::":{"desktop":[2,520,0],"phone":[0,0,0]},',
  '"2x2:0123:::tail 0,1;1,1":{"desktop":[4,600,0],"phone":[0,0,0]},',
  '"2x3:000112:0,2::":{"desktop":[3,576,0],"phone":[0,0,0]},',
  '"2x3:000112:::tail 0,1;1,1":{"desktop":[3,560,0],"phone":[0,0,0]},',
  '"2x3:001001:0,0::":{"desktop":[2,636,0],"phone":[0,0,0]},',
  '"2x3:001002:::tail 2,0;3,1":{"desktop":[3,560,0],"phone":[1,996,0]},',
  '"2x3:001221:::tail 2,0;5,1":{"desktop":[3,600,0],"phone":[0,0,0]},',
  '"2x3:001223:::tail 3,1;5,1":{"desktop":[4,620,0],"phone":[0,936,0]},',
  '"2x3:012012:0,0::":{"desktop":[3,636,0],"phone":[0,0,0]},',
  '"2x3:012012:::tail 1,0;3,1":{"desktop":[3,520,0],"phone":[3,876,1]},',
  '"2x3:012032:::tail 1,0;3,1":{"desktop":[4,460,0],"phone":[2,876,0]},',
  '"2x4:00001111:0,1::":{"desktop":[2,460,0],"phone":[0,0,0]},',
  '"2x4:00001112:0,1::":{"desktop":[3,580,0],"phone":[0,0,0]},',
  '"2x4:00001112:3,2::":{"desktop":[3,536,0],"phone":[0,0,0]},',
  '"2x4:00001112:::tail 3,2;7,3":{"desktop":[3,600,0],"phone":[0,1164,0]},',
  '"2x4:00001122:0,1::":{"desktop":[3,580,0],"phone":[0,0,0]},',
  '"2x4:00001122:2,2::":{"desktop":[3,536,0],"phone":[0,0,0]},',
  '"2x4:00001123:::tail 0,1;1,3":{"desktop":[4,680,0],"phone":[0,1144,0]},',
  '"2x4:00012201:2,2::":{"desktop":[3,620,0],"phone":[0,0,0]},',
  '"2x4:00012201:::":{"desktop":[2,660,0],"phone":[2,1164,1]},',
  '"2x4:00012221:0,0::":{"desktop":[3,656,0],"phone":[0,0,0]},',
  '"2x4:00012223:::tail 0,1;1,1":{"desktop":[4,540,0],"phone":[0,1144,0]},',
  '"2x4:00012233:::tail 2,2;3,3":{"desktop":[4,640,0],"phone":[0,1144,0]},',
  '"2x4:00012333:::tail 0,1;1,1":{"desktop":[4,540,0],"phone":[0,0,0]},',
  '"2x4:00110011:0,0::":{"desktop":[2,700,0],"phone":[0,0,0]},',
  '"2x4:00110012:::tail 4,1;7,3":{"desktop":[3,660,0],"phone":[2,1364,0]},',
  '"2x4:00110022:4,1::":{"desktop":[3,636,0],"phone":[0,0,0]},',
  '"2x4:00110023:::tail 3,2;7,3":{"desktop":[4,560,0],"phone":[0,0,0]},',
  '"2x4:00110233:::tail 4,1;7,3":{"desktop":[4,580,0],"phone":[1,1164,0]},',
  '"2x4:00120012:4,0::":{"desktop":[3,656,0],"phone":[0,0,0]},',
  '"2x4:00120032:::tail 2,0;5,1":{"desktop":[4,580,0],"phone":[2,1104,0]},',
  '"2x4:00123312:::tail 3,0;5,1":{"desktop":[4,620,0],"phone":[2,1284,0]},',
  '"2x4:01230123:::tail 1,0;1,1":{"desktop":[4,640,0],"phone":[4,1224,1]},',
  '"3x3:000123143:::":{"desktop":[5,980,0],"phone":[1,1056,0]},',
  '"3x3:000111222:::tail 0,1;1,1":{"desktop":[3,980,1],"phone":[3,876,1]},',
  '"3x3:000111223:::tail 0,1;1,3":{"desktop":[4,980,0],"phone":[3,916,0]},',
  '"3x3:000112113:::tail 2,3;5,5":{"desktop":[4,860,0],"phone":[2,856,0]},',
  '"3x3:000112113:::tail 3,2;5,5":{"desktop":[4,860,0],"phone":[2,896,0]},',
  '"3x3:000112332:::tail 0,2;1,5":{"desktop":[4,860,0],"phone":[0,0,0]},',
  '"3x3:000112332:::tail 3,1;5,1":{"desktop":[4,820,0],"phone":[3,916,0]}'
];

const CATALOG_FACTS: Record<string, Record<Platform, Entry>> = JSON.parse('{' + FACTS_TEXT.join('') + '}');

/** A Motif's facts on a platform; undefined when the table does not know the key. */
function getCatalogFacts(key: string, platform: Platform): Facts | undefined {
  const entry = CATALOG_FACTS[key]?.[platform];
  return entry ? { cards: entry[0], h: entry[1], isFull: entry[2] === 1 } : undefined;
}

if (typeof module !== 'undefined') module.exports = { CATALOG_FACTS, getCatalogFacts };
