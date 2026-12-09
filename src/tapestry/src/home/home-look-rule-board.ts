// caps: none
// Tapestry (view): Home, Look 2: the checks that need the board's own sizes (C4 circle size, C5 stretch, C6 one lead,
// C8 approved pieces; P4-P6 and P8 in home-look-rules.test.js, which keeps its own copy). getBoardRefs(boardRows) reads
// the sizes off the board as getLookRows draws it at 1480; each check takes a row's parts and those refs and returns
// its
// faults. A tide box (id `tide-*`) is an approved plain piece. A Runner Row (parts `motif-*`) is approved
// only
// when it is a Motif of the approved catalog, laid out at the row's width exactly as look-motif-board.ts lays it (which
// also runs the Motif's gap check and shape rules there): getRunnerFaults. Pure: no Obsidian, no DOM. Tested through
// the rule table: tapestry/test/home/home-look-rule-table.test.js.
const { getBands, isRound } = require('./home-look-rules.ts');
const { getMotifBoard } = require('../art/look-motif-board.ts');
const { ID_PREFIX, getPartMotif } = require('./home-tides-motif.ts');
import type { Part, Row } from '../types/look-pack';

const HEIGHT_SLACK = 1.15; // (a text card grows at most 15% past its board height)
const TIDE = /^tide-/;
const RUNNER = new RegExp('^' + ID_PREFIX);
// the pieces the board draws only when a card is missing or a row is opened (the rules test lists the same)
const ALSO_KNOWN = [
  'guess',
  'next',
  'contra',
  'now',
  'since',
  'recent',
  'verbal',
  'ask',
  'thin',
  'capture',
  'person',
  'task',
  'leaf',
  'word',
  'port',
  'panel',
  'quote',
  'recap',
  'sync',
  'circle',
  'end'
];

type BoardRefs = { w: Record<string, number>; h: Record<string, number>; bands: Set<string>; known: Set<string> };
type CheckPart = Part & { isStretched?: boolean; isTonal?: boolean };

const getBase = (partId: string): string => String(partId).replace(/\d+$/, '');
const getBandKey = (band: Part[]): string =>
  band
    .map((part) => part.id)
    .sort()
    .join();

/** The board's sizes, its bands and its pieces, from its rows at 1480. */
function getBoardRefs(rows: Row[]): BoardRefs {
  const refs: BoardRefs = { w: {}, h: {}, bands: new Set(), known: new Set(ALSO_KNOWN) };
  for (const row of rows) {
    for (const band of getBands(row.parts)) refs.bands.add(getBandKey(band));
    for (const part of row.parts) {
      refs.w[part.id] = part.rect.w;
      refs.h[part.id] = part.rect.h;
      refs.known.add(getBase(part.id));
    }
  }
  return refs;
}

/** C4: a circle is never larger than the board draws it, and stays square. */
const getCircleFaults = (parts: CheckPart[], refs: BoardRefs): string[] =>
  parts
    .filter(isRound)
    .flatMap((part) => [
      ...(refs.w[part.id] !== undefined && part.rect.w > refs.w[part.id]
        ? [`C4 ${part.id} is ${part.rect.w} wide, the board's is ${refs.w[part.id]}`]
        : []),
      ...(part.rect.w !== part.rect.h ? [`C4 ${part.id} is not square: ${part.rect.w}x${part.rect.h}`] : [])
    ]);

/** C5: nothing is stretched, and a text card is at most 15% taller than on the board. */
const getStretchFaults = (parts: CheckPart[], refs: BoardRefs): string[] =>
  parts.flatMap((part) => [
    ...(part.isStretched ? [`C5 ${part.id} is stretched`] : []),
    ...(refs.h[part.id] !== undefined && part.rect.h > refs.h[part.id] * HEIGHT_SLACK && !isRound(part)
      ? [`C5 ${part.id} is ${part.rect.h} tall, the board's is ${refs.h[part.id]}`]
      : [])
  ]);

/** C6: at most one full-colour picture in a band (a band drawn whole, as the board draws it, is left as approved). */
function getLeadFaults(parts: CheckPart[], refs: BoardRefs): string[] {
  const faults: string[] = [];
  for (const band of getBands(parts) as CheckPart[][]) {
    if (refs.bands.has(getBandKey(band)) && band.every((part) => part.source.kind !== 'empty')) continue;
    const full = band.filter((part) => part.tone === 'pic' && part.source.kind === 'card' && !part.isTonal);
    if (full.length > 1) faults.push(`C6 ${full.map((part) => part.id)} are all full colour in one band`);
  }
  return faults;
}

/** C8: every part is a known piece (an id the board draws, an empty partner of one, or a tide box). */
const getApprovedFaults = (parts: CheckPart[], refs: BoardRefs): string[] =>
  parts
    .filter((part) => !refs.known.has(getBase(part.id)) && !TIDE.test(part.id) && !RUNNER.test(part.id))
    .map((part) => `C8 ${part.id} is not an approved piece`);

/** Whether a part sits where the laid-out Motif puts its part, with its shape. */
const isSameAs = (part: Part, laid: any): boolean =>
  !!laid &&
  ['x', 'y', 'w', 'h'].every((side) => (part.rect as any)[side] === laid.rect[side]) &&
  (laid.isCircle ? !part.motif : part.motif?.path === laid.path && part.motif?.holes.length === laid.holes.length);

/** C8 for a Runner Row: its parts are one catalog Motif, all of it, laid out at the row's width as the catalog lays it
 *  out on this platform. Empty for a row with no Motif part. */
function getRunnerFaults(row: Row, ctx: { platform: 'desktop' | 'phone' }): string[] {
  const parts = row.parts.filter((part) => RUNNER.test(part.id));
  if (!parts.length) return [];
  const keys = new Set(parts.map(getPartMotif)),
    [key] = [...keys],
    width = Math.max(...parts.map((part) => part.rect.x + part.rect.w)),
    board = keys.size === 1 && key ? getMotifBoard(key, ctx.platform, width) : null;
  if (!board) return [`C8 ${row.key} is not a Motif of the approved catalog at ${width} px`];
  if (parts.length !== row.parts.length || parts.length !== board.parts.length)
    return [`C8 ${row.key} is not the whole Motif ${key}`];
  return parts
    .filter((part) => !isSameAs(part, board.parts[Number(part.id.slice(ID_PREFIX.length)) - 1]))
    .map((part) => `C8 ${part.id} is not where Motif ${key} puts it (${row.key})`);
}

if (typeof module !== 'undefined')
  module.exports = {
    getApprovedFaults,
    getBoardRefs,
    getCircleFaults,
    getLeadFaults,
    getRunnerFaults,
    getStretchFaults
  };
