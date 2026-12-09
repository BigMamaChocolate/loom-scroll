// caps: none
// The rows of the "Sort old screenshots" page (fix 7.3): one row per waiting screenshot, with the first line of its
// text, a kind, up to two topics and a choice (file / trash / skip). Pure: every function returns a new row.
// A row with no kind (other) and no topic cannot be filed (everything is tagged before it goes in the vault), so it
// starts on skip. A guess that arrives late fills a row only while the user has not changed it. No counts anywhere.
// getBatchAnswers(rows, getExtra?) adds each row's name and pick (the name field) and skips a row that needs a chip;
// a filed row says tagsBy: 'model' when the user never touched it, else 'you'.
// makeBatchRow(shot, guess) -> row; getRowCanFile(row); setRowKind, setRowChoice, addRowTopic, removeRowTopic
// applyRowGuess(row, guess) -> row; getBatchAnswers(rows) -> { [hash]: the answer the filing path takes }
// Tested in Node (test/home/sort-batch-rows.test.js).
const { SHOT_KINDS } = require('../../../bolts/src/guess-screenshot-kind/guess-screenshot-kind.ts');

const NO_TAG_KIND = 'other';
const MAX_TOPICS = 2;
const NO_TEXT_LINE = 'No text on this one';

type Choice = 'file' | 'trash' | 'skip';
interface BatchRow {
  hash: string;
  line: string;
  /** the cleaned text, for the name guess of a named kind */
  body: string;
  kind: string;
  topics: string[];
  choice: Choice;
  /** true once the user changed anything: a guess arriving later leaves the row alone */
  isTouched: boolean;
}
interface Guess {
  kind?: string | null;
  topics?: string[];
}

const getRowCanFile = (row: { kind: string; topics: string[] }): boolean =>
  (!!row.kind && row.kind !== NO_TAG_KIND) || row.topics.length > 0;

function getFirstLine(body: string): string {
  const line = String(body || '')
    .split('\n')
    .map((text) => text.replace(/\s+/g, ' ').trim())
    .find((text) => text.length > 0);
  return line || NO_TEXT_LINE;
}

const getCleanKind = (kind: string | null | undefined): string =>
  kind && SHOT_KINDS.includes(kind) ? kind : NO_TAG_KIND;

function makeBatchRow(shot: { hash: string; body: string }, guess: Guess | null | undefined): BatchRow {
  const row: BatchRow = {
    hash: shot.hash,
    line: getFirstLine(shot.body),
    body: String(shot.body || ''),
    kind: getCleanKind(guess && guess.kind),
    topics: ((guess && guess.topics) || []).slice(0, MAX_TOPICS),
    choice: 'skip',
    isTouched: false
  };
  return { ...row, choice: getRowCanFile(row) ? 'file' : 'skip' };
}

/**
 * The one row model both review pages share (Sort old screenshots here, YouTube likes in youtube-review-rows): the
 * topic edits, the choice rules and the late guess. A page gives it how its row can be filed, the name of its
 * "let go" choice (trash here, out for likes) and the fields a guess fills; every function returns a new row.
 */
interface EditableRow<Pick extends string = string> {
  topics: string[];
  choice: Pick;
  isTouched: boolean;
}
interface RowOptions<Row extends EditableRow, Guessed> {
  getCanFile: (row: Row) => boolean;
  letGo: Row['choice'];
  getGuessFields: (guess: Guessed) => Partial<Row>;
}
function makeRowOps<Row extends EditableRow, Guessed>(options: RowOptions<Row, Guessed>) {
  const { getCanFile, letGo, getGuessFields } = options;
  /** The choice a row falls to after an edit: a let-go row stays; otherwise file if it can be, else skip. */
  const getSettledChoice = (row: Row): Row['choice'] =>
    row.choice === letGo ? letGo : ((getCanFile(row) ? 'file' : 'skip') as Row['choice']);
  const settle = (row: Row): Row => ({ ...row, choice: getSettledChoice(row) });
  return {
    getSettledChoice,
    addRowTopic(row: Row, topic: string): Row {
      if (row.topics.includes(topic) || row.topics.length >= MAX_TOPICS) return row;
      return settle({ ...row, topics: [...row.topics, topic], isTouched: true });
    },
    removeRowTopic: (row: Row, topic: string): Row =>
      settle({ ...row, topics: row.topics.filter((name) => name !== topic), isTouched: true }),
    /** File is refused on a row that cannot be filed; let go and skip always work. */
    setRowChoice(row: Row, choice: Row['choice']): Row {
      if (choice === 'file' && !getCanFile(row)) return { ...row, choice: 'skip' as Row['choice'], isTouched: true };
      return { ...row, choice, isTouched: true };
    },
    /** A guess that arrives late: only an untouched row takes it, and only what is valid. */
    applyRowGuess(row: Row, guess: Guessed | null | undefined): Row {
      if (row.isTouched || !guess) return row;
      const next = { ...row, ...getGuessFields(guess) };
      return { ...next, choice: (getCanFile(next) ? 'file' : 'skip') as Row['choice'] };
    }
  };
}

const rowOps = makeRowOps<BatchRow, Guess>({
  getCanFile: getRowCanFile,
  letGo: 'trash',
  getGuessFields: (guess) => ({ kind: getCleanKind(guess.kind), topics: (guess.topics || []).slice(0, MAX_TOPICS) })
});
const { getSettledChoice, addRowTopic, removeRowTopic, setRowChoice, applyRowGuess } = rowOps;

function setRowKind(row: BatchRow, kind: string): BatchRow {
  const next = { ...row, kind: getCleanKind(kind), isTouched: true };
  return { ...next, choice: getSettledChoice(next) };
}

type Answer = {
  action: string;
  kind?: string;
  tags?: string[];
  name?: string;
  pick?: string;
  tagsBy?: 'you' | 'model';
};
/** What the page knows beyond the row: the name field's text, the person chosen, and whether a chip must be tapped. */
type Extra = { name?: string; pick?: string; isBlocked?: boolean };

/**
 * What the filing path takes: file (kind and topics as tags, the name and the pick when the row has them), trash or
 * skip, by each row's hash. A row to file that still needs a chip tapped is skipped (it stays waiting).
 */
function getBatchAnswers(rows: BatchRow[], getExtra: (hash: string) => Extra = () => ({})): Record<string, Answer> {
  const answers: Record<string, Answer> = {};
  for (const row of rows) {
    const extra = getExtra(row.hash) || {};
    if (row.choice !== 'file' || extra.isBlocked) {
      answers[row.hash] = { action: row.choice === 'trash' ? 'trash' : 'skip' };
      continue;
    }
    // a row nobody touched files the model's guess, marked `tags-by: model` (decided 2026-11-11)
    const answer: Answer = {
      action: 'file',
      kind: row.kind,
      tags: row.topics.slice(),
      tagsBy: row.isTouched ? 'you' : 'model'
    };
    if (extra.name) answer.name = extra.name;
    if (extra.pick) answer.pick = extra.pick;
    answers[row.hash] = answer;
  }
  return answers;
}

if (typeof module !== 'undefined')
  module.exports = {
    makeBatchRow,
    getRowCanFile,
    setRowKind,
    setRowChoice,
    addRowTopic,
    removeRowTopic,
    applyRowGuess,
    makeRowOps,
    MAX_TOPICS,
    getBatchAnswers
  };
