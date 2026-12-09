// caps: none
// Tapestry (art): the Motif boards Home has laid out, kept between launches so the next launch does not lay them out
// again (art/look-motif-board.ts keeps them in memory only; laying one costs 30 to 250 ms, about 1.7 s for all of
// Home's next tides, spread over seconds right after Home opens). makeStore turns the memo's boards into a record
// stamped with the build that laid them and cut to the newest widths; readStore gives the boards back only for the
// same stamp, and drops anything that does not parse or has the wrong shape (a layout is never served from a
// different build's code, and a damaged record costs a layout, never a wrong board).
// Pure: no Obsidian, no storage; the plugin hands the record in and takes it out. Tested in Node:
// tapestry/test/art/laid-boards-store.test.js.
const BYTES_PER_KB = 1024;
const MEMO_FIELDS = 4; // (key, platform, width, grow: a layout with its own tried sizes is never stored)
const WIDTH_FIELD = 2;
const CORNERS = 4;
const PLATFORMS = ['desktop', 'phone'];

/** A board as look-motif-board.ts keeps it, with its memo slot. */
type StoredBoard = { memo: string; board: any };
/** `sizeKb` is the size of the boards as text, noted when the record is made so that reading it need not measure it. */
type Store = { stamp: string; sizeKb: number; boards: StoredBoard[] };
type ReadResult = { boards: StoredBoard[]; sizeKb: number; reason: string };

const isNumber = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value);
const hasNumbers = (value: any, names: string[]): boolean => !!value && names.every((name) => isNumber(value[name]));
const hasTexts = (value: any, names: string[]): boolean => names.every((name) => typeof value[name] === 'string');
const isRect = (value: any): boolean => hasNumbers(value, ['x', 'y', 'w', 'h']);

/** The lists of a part: its bites, and the radius at each corner. */
const hasPartLists = (part: any): boolean =>
  Array.isArray(part.holes) &&
  part.holes.every((hole: any) => hasNumbers(hole, ['x', 'y', 'r'])) &&
  Array.isArray(part.corners) &&
  part.corners.length === CORNERS &&
  part.corners.every(isNumber);

function isPartShape(part: any): boolean {
  if (!part || !hasTexts(part, ['id', 'name', 'kind', 'path']) || !isRect(part.rect)) return false;
  const hasFlags = typeof part.isCircle === 'boolean' && typeof part.isCard === 'boolean';
  const hasRooms = [part.safe, part.words].every((room) => room === undefined || isRect(room));
  return hasFlags && hasRooms && hasPartLists(part);
}

/** Whether a board is a laid Motif of that key and platform. */
const isBoardOf = (board: any, key: string, platform: string): boolean =>
  !!board &&
  board.key === key &&
  board.platform === platform &&
  PLATFORMS.includes(platform) &&
  hasNumbers(board, ['w', 'h', 'gap']) &&
  Array.isArray(board.parts) &&
  board.parts.every(isPartShape);

/** Whether a stored memo slot and board fit together: a board is null (no layout there) or a laid Motif of that key
 *  and platform. */
function isStoredBoard(entry: any): boolean {
  if (!entry || typeof entry.memo !== 'string') return false;
  const fields = entry.memo.split('|');
  if (fields.length !== MEMO_FIELDS) return false;
  return entry.board === null || isBoardOf(entry.board, fields[0], fields[1]);
}

const getWidthOf = (entry: StoredBoard): string => entry.memo.split('|')[WIDTH_FIELD];

/** The record to keep: the boards at the `keepWidths` widths used last (the list is oldest use first), stamped. */
function makeStore(input: { boards: StoredBoard[]; stamp: string; keepWidths: number }): Store {
  const { boards, stamp, keepWidths } = input,
    newestFirst = [...new Set(boards.map(getWidthOf).reverse())],
    kept = new Set(newestFirst.slice(0, keepWidths)),
    cut = boards.filter((entry) => kept.has(getWidthOf(entry)));
  return { stamp, sizeKb: JSON.stringify(cut).length / BYTES_PER_KB, boards: cut };
}

const makeNothing = (reason: string, sizeKb = 0): ReadResult => ({ boards: [], sizeKb, reason });

/** The record as the plugin stored it (text or the parsed object), as the boards it holds for this stamp: none for
 *  another stamp (or none), for text that does not parse or for a record of the wrong shape; an entry of the wrong
 *  shape is left out. `sizeKb` is the record's size, `reason` why nothing came back ('' when something did or nothing
 *  was stored). */
function readStore(raw: unknown, stamp: string): ReadResult {
  if (raw === null || raw === undefined) return makeNothing('');
  let record: any = raw;
  if (typeof raw === 'string') {
    try {
      record = JSON.parse(raw);
    } catch (error) {
      return makeNothing('parse', raw.length / BYTES_PER_KB);
    }
  }
  if (!record || typeof record.stamp !== 'string' || !Array.isArray(record.boards)) return makeNothing('shape');
  const sizeKb = isNumber(record.sizeKb) ? record.sizeKb : 0;
  if (!stamp || record.stamp !== stamp) return makeNothing('stamp', sizeKb);
  return { boards: record.boards.filter(isStoredBoard), sizeKb, reason: '' };
}

if (typeof module !== 'undefined') module.exports = { makeStore, readStore };
