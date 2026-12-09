// caps: none
// Tapestry (view): Home, Look 2: every automatic layout rule as one table (plan: cards-and-scroll.md, "Every rule, all
// at once") and one runner. RULE_TABLE: [{ id, scope, platform, check }]:
//   scope 'card'    check(part, row, ctx)  each card in its slot
//   scope 'row'     check(row, ctx)        each row as it is built
//   scope 'between' check(rows, ctx)       the whole page, row against row (home-look-between.ts)
//   scope 'page'    check(rows, ctx)       once per page
// Ids: C1-C8 are the existing checks (P1-P8 of home-look-rules.test.js, renamed so they never read as the phone checks
// Ph1-Ph11); 20, Ph4, Ph6, quote-line and picture-repeat the between-rows rules; end-last the page rule (today's end
// card stays the last of today, tides only under it, the page ends on an end card). C1-C3 and C7 are getFaults of
// home-look-rules.ts, unchanged; C4-C6 and C8 need the board's sizes (ctx.board, getBoardRefs) and are skipped without
// them. The geometry checks read board rows only: a one-column row (narrow, phone: a width of "full") has no board.
// runRuleTable({ rows }, ctx) -> ['<id> <row key>: <fault>', ...], empty when the page passes. ctx: { platform:
// 'desktop'|'phone', viewportH, isHeroFull, total, board? }. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/home/home-look-rule-table.test.js and home-scroll.test.js.
const { getFaults } = require('./home-look-rules.ts');
const { getBetweenFaults } = require('./home-look-between.ts');
const board = require('./home-look-rule-board.ts');
import type { Part, Row } from '../types/look-pack';

type Platform = 'desktop' | 'phone' | 'both';
type Ctx = { platform: 'desktop' | 'phone'; viewportH: number; isHeroFull?: boolean; total: number; board?: any };
type Rule = {
  id: string;
  scope: 'card' | 'row' | 'between' | 'page';
  platform: Platform;
  check: (...args: any[]) => string[];
};

const isBoardRow = (row: Row): boolean => row.parts.every((part) => typeof part.rect.w === 'number');
const isTide = (row: Row): boolean => /^tide\d/.test(row.key);
const hasEnd = (row: Row): boolean => row.parts.some((part) => part.source.kind === 'end');

/** One of getFaults' checks (its faults start with the old P id), under its C id. */
const getGeometry =
  (oldId: string, newId: string) =>
  (row: Row, ctx: Ctx): string[] =>
    isBoardRow(row)
      ? getFaults(row.parts, ctx.total)
          .filter((fault: string) => fault.startsWith(oldId + ' '))
          .map((fault: string) => newId + fault.slice(oldId.length))
      : [];

/** A board check (C4-C6, C8): needs the board's sizes. */
const getSized =
  (check: (parts: Part[], refs: any) => string[]) =>
  (row: Row, ctx: Ctx): string[] =>
    ctx.board && isBoardRow(row) ? check(row.parts, ctx.board) : [];

/** C8: on the board, every piece is a known one; on either platform, a Runner Row is a catalog Motif. */
const getApproved = (row: Row, ctx: Ctx): string[] => [
  ...(ctx.platform === 'desktop' ? getSized(board.getApprovedFaults)(row, ctx) : []),
  ...board.getRunnerFaults(row, ctx)
];

/** C7, one card at a time: a tonal tile has its motif. */
const getBlank = (part: Part, row: Row, ctx: Ctx): string[] =>
  isBoardRow(row) ? getGeometry('P7', 'C7')({ ...row, parts: [part] }, ctx) : [];

const getBetween =
  (ruleId: string) =>
  (rows: Row[], ctx: Ctx): string[] =>
    getBetweenFaults(rows, ctx)[ruleId] ?? [];

/** A page with no end card of today's own: fine when tide rows follow today's rows (they run straight on), a fault when
 *  nothing follows or a tide row is above a row of today. */
function getNoEndFaults(rows: Row[]): string[] {
  const firstTide = rows.findIndex(isTide);
  if (!rows.length) return [];
  if (firstTide < 0) return ['end-last today has no end card'];
  return rows
    .filter((row, index) => index > firstTide && !isTide(row))
    .map((row) => `end-last ${row.key} of today is under a tide`);
}

/** end-last: today's end card (when it is drawn: with tides it is not) is the last of today, every tide row is under it
 *  or under today's last row, the page ends on an end card or on a tide row (the scroll is still open: the next tide
 *  loads by itself, home-tides.ts). */
function getEndFaults(rows: Row[]): string[] {
  const todayEnd = rows.findIndex((row) => hasEnd(row) && !isTide(row));
  if (todayEnd < 0) return getNoEndFaults(rows);
  const faults: string[] = [];
  rows.forEach((row, index) => {
    if (index < todayEnd && isTide(row)) faults.push(`end-last ${row.key} is above today's end card`);
    if (index > todayEnd && !isTide(row)) faults.push(`end-last ${row.key} of today is under its end card`);
  });
  const last = rows[rows.length - 1];
  if (!hasEnd(last) && !isTide(last))
    faults.push(`end-last the page stops on ${rows[rows.length - 1].key}, not an end card`);
  return faults;
}

const RULE_TABLE: Rule[] = [
  { id: 'C1', scope: 'row', platform: 'desktop', check: getGeometry('P1', 'C1') }, // band edges
  { id: 'C2', scope: 'row', platform: 'desktop', check: getGeometry('P2', 'C2') }, // gutters, no overlap
  { id: 'C3', scope: 'row', platform: 'desktop', check: getGeometry('P3', 'C3') }, // no lone curve
  { id: 'C4', scope: 'row', platform: 'desktop', check: getSized(board.getCircleFaults) }, // circle size
  { id: 'C5', scope: 'row', platform: 'desktop', check: getSized(board.getStretchFaults) }, // no stretch
  { id: 'C6', scope: 'row', platform: 'desktop', check: getSized(board.getLeadFaults) }, // one lead per band
  { id: 'C7', scope: 'card', platform: 'desktop', check: getBlank }, // no blank tile
  { id: 'C8', scope: 'row', platform: 'both', check: getApproved }, // approved pieces only (Runner Rows: the catalog)
  { id: '20', scope: 'between', platform: 'desktop', check: getBetween('20') },
  { id: 'Ph4', scope: 'between', platform: 'phone', check: getBetween('Ph4') },
  { id: 'Ph6', scope: 'between', platform: 'phone', check: getBetween('Ph6') },
  { id: 'quote-line', scope: 'between', platform: 'both', check: getBetween('quote-line') },
  { id: 'picture-repeat', scope: 'between', platform: 'both', check: getBetween('picture-repeat') },
  { id: 'end-last', scope: 'page', platform: 'both', check: getEndFaults }
];

/** The try order for the matcher (home-look-match.ts): the try order of a row's layouts. The board recipe first (the
 *  61, ties go to the board), then the other candidates in an order seeded from the row's card ids and the width class
 *  (so the same cards at the same width give the same layout), then plain boxes, which always pass. */
const MATCH_ORDER = ['board', 'seeded', 'plain'];
/** The width class of the seed: a few pixels of resize keep the layout, another window size may change it. */
const MATCH_WIDTH_STEP = 100;

/** The checks a candidate layout must pass to be shown (C1-C3 and C7: getFaults of home-look-rules.ts). */
const getMatchFaults = (parts: Part[], total: number): string[] => getFaults(parts, total);

/** Every rule of the table that applies to the platform, over the whole page. */
function runRuleTable(page: { rows: Row[] }, ctx: Ctx): string[] {
  const { rows } = page,
    faults: string[] = [];
  for (const rule of RULE_TABLE) {
    if (rule.platform !== 'both' && rule.platform !== ctx.platform) continue;
    if (rule.scope === 'card')
      for (const row of rows)
        for (const part of row.parts) faults.push(...rule.check(part, row, ctx).map((text) => `${text} (${row.key})`));
    else if (rule.scope === 'row')
      for (const row of rows) faults.push(...rule.check(row, ctx).map((text) => `${text} (${row.key})`));
    else faults.push(...rule.check(rows, ctx));
  }
  return faults;
}

if (typeof module !== 'undefined')
  module.exports = {
    MATCH_ORDER,
    MATCH_WIDTH_STEP,
    RULE_TABLE,
    getMatchFaults,
    runRuleTable,
    getBoardRefs: board.getBoardRefs
  };
