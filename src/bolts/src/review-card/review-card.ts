// caps: none
// Bolts (pure): the review card on Home. Which ONE waiting thing the card shows (an inbox screenshot or voice note,
// else an untagged Scratch note), its guess line, and the answer File it hands to the filing. No counts anywhere: the
// card is one thing at a time. Reading and filing are other bolts' jobs (inbox-record/read-inbox,
// file-screenshot-notes).
// REVIEW_KINDS -> [{ kind, label }]: the kinds the "Change kind" list offers (the real screenshot kinds)
// getReviewItem({ records, scratch, snoozed?, ignored?, isPaused?, isOutside? }) -> the item to show, or null
//   records = ready inbox records (any type; only shot and voice get this card, oldest first); scratch = untagged
//   Scratch notes [{ path, title, lines }]; snoozed = hashes / paths hidden by "Not now"; ignored = Scratch paths
//   "Don't ask again" silenced; isPaused = the user paused the card (everything hidden); isOutside(record) = the
//   record sits in the folder outside the vault
// getShotItem(record, { isOutside? }) -> { source: 'inbox', id, hash, name, path, type, taken, title, lines, body,
//   picture?, isOutside? }
// getTimeLabel('YYYYMMDD-HHMMSS') -> '2:05 PM'
// getGuessLine({ source, kind?, topics?, lastKind? }) -> the one quiet line under the lines
// getReviewAnswer({ item, kind, topics, lines, isChanged }) -> the answer bringInShots takes:
//   { action: 'file', body, kind, tags, tagsBy } ('you' when the user changed it, else 'model'; kind words are no
//   topics)
// Tested in Node (test/review-card/review-card.test.js).
const { SHOT_KINDS } = require('../guess-screenshot-kind/guess-screenshot-kind.ts');
const { getShotTitle } = require('../file-screenshot-notes/file-screenshot-notes.ts');
const { getTopicsOf } = require('../tag-shape/tag-shape.ts');

const REVIEW_TYPES = ['shot', 'voice'];
const KIND_ORDER = ['idea', 'quote', 'music', 'to-do', 'person', 'event', 'project', 'other'];
const KIND_LABEL: Record<string, string> = { 'to-do': 'To-do' };
const NO_GUESS_WORDS = 'Guesses wait for Ollama';
const NO_GUESS_CLOUD_WORDS = 'Guesses will come later.';
const NO_GUESS_OFF_WORDS = 'No guesses while the AI is off.';

/** @returns the "no guess yet" line: Ollama words for Local only; a cloud choice and Off name no service */
function getNoGuessWords(choice?: string): string {
  if (choice === 'anthropic' || choice === 'other') return NO_GUESS_CLOUD_WORDS;
  return choice === 'off' ? NO_GUESS_OFF_WORDS : NO_GUESS_WORDS;
}
const SCRATCH_ASK = 'Add a topic?';
const NOON = 12;
const STAMP_TIME = /^\d{8}-(\d{2})(\d{2})/;

const getLabelOf = (kind: string): string => KIND_LABEL[kind] || kind.charAt(0).toUpperCase() + kind.slice(1);
const REVIEW_KINDS: { kind: string; label: string }[] = KIND_ORDER.filter((kind) => SHOT_KINDS.includes(kind)).map(
  (kind) => ({ kind, label: getLabelOf(kind) })
);

const getIsBacklog = (record: any): number => (record.from === 'backlog' ? 1 : 0);

type Hidden = Iterable<string> | undefined;
type ScratchNote = { path: string; title: string; lines: string[] };

/** 12-hour time of a record's stamp, "2:05 PM". */
function getTimeLabel(taken: string): string {
  const found = STAMP_TIME.exec(String(taken));
  if (!found) return '';
  const hour = Number(found[1]);
  return `${hour % NOON || NOON}:${found[2]} ${hour >= NOON ? 'PM' : 'AM'}`;
}

const getLinesOf = (text: string): string[] =>
  String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

/** 1 when the card's title is the note's first line, so the lines beside the thumbnail start after it. */
function getTitleSkip(record: any, title: string, lines: string[]): number {
  const isFirstLine = lines.length > 0 && getShotTitle(lines[0], record.taken, record.type) === title;
  return isFirstLine && title !== getShotTitle('', record.taken, record.type) ? 1 : 0;
}

function getShotItem(record: any, options: { isOutside?: boolean } = {}) {
  const lines = getLinesOf(record.body);
  const title = getShotTitle(record.body, record.taken, record.type);
  const item: Record<string, unknown> = {
    source: 'inbox',
    id: 'review:' + record.hash,
    hash: record.hash,
    name: record.name,
    path: record.path,
    type: record.type,
    taken: record.taken,
    title,
    lines,
    skip: getTitleSkip(record, title, lines),
    body: record.body
  };
  if (record.picture) item.picture = record.picture;
  if (getIsBacklog(record)) item.isBacklog = true;
  if (options.isOutside) item.isOutside = true;
  return item;
}

const getScratchItem = (note: ScratchNote) => ({
  source: 'scratch',
  id: 'review:' + note.path,
  path: note.path,
  title: note.title,
  lines: note.lines
});

function getReviewItem(setup: {
  records: any[];
  scratch: ScratchNote[];
  snoozed?: Hidden;
  ignored?: Hidden;
  isPaused?: boolean;
  isOutside?: (record: any) => boolean;
}) {
  if (setup.isPaused) return null;
  const snoozed = new Set(setup.snoozed || []);
  const ignored = new Set(setup.ignored || []);
  const waiting = setup.records
    .filter((record) => REVIEW_TYPES.includes(record.type) && !snoozed.has(record.hash))
    // (new shares first, the old backlog after them; each oldest first)
    .sort(
      (older, newer) =>
        getIsBacklog(older) - getIsBacklog(newer) || String(older.taken).localeCompare(String(newer.taken))
    );
  if (waiting.length) return getShotItem(waiting[0], { isOutside: !!(setup.isOutside && setup.isOutside(waiting[0])) });
  const note = setup.scratch.find((each) => !snoozed.has(each.path) && !ignored.has(each.path));
  return note ? getScratchItem(note) : null;
}

function getGuessLine(setup: {
  source: string;
  kind?: string;
  topics?: string[];
  lastKind?: string;
  choice?: string;
}): string {
  const topics = (setup.topics || []).join(', ');
  if (setup.source === 'scratch') return topics ? `${SCRATCH_ASK} · ${topics}` : SCRATCH_ASK;
  if (setup.kind) return topics ? `${getLabelOf(setup.kind)} · ${topics}` : getLabelOf(setup.kind);
  if (setup.lastKind) return `${getLabelOf(setup.lastKind)} (last kind) · ${getNoGuessWords(setup.choice)}`;
  return getNoGuessWords(setup.choice);
}

function getReviewAnswer(setup: { item: any; kind?: string; topics?: string[]; lines: string[]; isChanged: boolean }) {
  return {
    action: 'file',
    body: setup.lines.join('\n'),
    kind: setup.kind,
    tags: getTopicsOf(setup.topics || []),
    tagsBy: setup.isChanged ? 'you' : 'model'
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    REVIEW_KINDS,
    getReviewItem,
    getShotItem,
    getTimeLabel,
    getGuessLine,
    getReviewAnswer,
    getLabelOf
  };
