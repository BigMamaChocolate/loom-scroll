// caps: none
// The rows of the YouTube likes review page (the approved mock design-pack/intake/youtube-likes.html): one row per
// liked video with its picture, the title, a mute line "Channel · Liked 7 November 2026", up to two topics and a choice
// (File / Let go / Skip). Same shape as sort-batch-rows, so the Sort old screenshots page state serves both. A video
// with no topic cannot be filed (everything is tagged before it goes in the vault) and starts on Skip. Pure rows.
// makeBatchRow(item, guess) -> row; getRowCanFile(row); setRowChoice, addRowTopic, removeRowTopic;
// applyRowGuess(row, guess) -> row; getBatchAnswers(rows) -> { [videoId]: { action, tags? } }
//   item = { hash: videoId, title, channel, likedAt, pic }; guess = { topics }
// Tested in Node (test/home/youtube-review-rows.test.js).
const { makeRowOps, MAX_TOPICS } = require('./sort-batch-rows.ts');

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;
const SEPARATOR = ' · ';

type Choice = 'file' | 'out' | 'skip';
interface LikeRow {
  hash: string;
  line: string;
  from: string;
  pic: string;
  topics: string[];
  choice: Choice;
  /** true once the user changed anything: a guess arriving later leaves the row alone */
  isTouched: boolean;
}

const getRowCanFile = (row: { topics: string[] }): boolean => row.topics.length > 0;

/** "Liked 7 November 2026" from an ISO time; '' when it does not read. */
function getLikedLabel(likedAt: string): string {
  const found = DAY_PATTERN.exec(String(likedAt || ''));
  if (!found) return '';
  return `Liked ${Number(found[3])} ${MONTHS[Number(found[2]) - 1]} ${found[1]}`;
}

function makeBatchRow(item: any, guess: { topics?: string[] } | null | undefined): LikeRow {
  const topics = ((guess && guess.topics) || []).slice(0, MAX_TOPICS);
  const label = getLikedLabel(item.likedAt);
  return {
    hash: item.hash,
    line: String(item.title || ''),
    from: [item.channel, label].filter(Boolean).join(SEPARATOR),
    pic: String(item.pic || ''),
    topics,
    choice: topics.length ? 'file' : 'skip',
    isTouched: false
  };
}

type Guess = { topics?: string[] } | null | undefined;
/** What makeRowOps hands back, with this page's own row and choice set. */
interface LikeOps {
  addRowTopic: (row: LikeRow, topic: string) => LikeRow;
  removeRowTopic: (row: LikeRow, topic: string) => LikeRow;
  setRowChoice: (row: LikeRow, choice: Choice) => LikeRow;
  applyRowGuess: (row: LikeRow, guess: Guess) => LikeRow;
}
const { addRowTopic, removeRowTopic, setRowChoice, applyRowGuess }: LikeOps = makeRowOps({
  getCanFile: getRowCanFile,
  letGo: 'out',
  getGuessFields: (guess: { topics?: string[] }) => ({ topics: (guess.topics || []).slice(0, MAX_TOPICS) })
});

/** What the filing takes: File with the topics as tags, Let go or Skip, by each row's video id. */
function getBatchAnswers(rows: LikeRow[]): Record<string, { action: string; tags?: string[] }> {
  const answers: Record<string, { action: string; tags?: string[] }> = {};
  for (const row of rows)
    answers[row.hash] = row.choice === 'file' ? { action: 'file', tags: row.topics.slice() } : { action: row.choice };
  return answers;
}

if (typeof module !== 'undefined')
  module.exports = {
    makeBatchRow,
    getRowCanFile,
    setRowChoice,
    addRowTopic,
    removeRowTopic,
    applyRowGuess,
    getBatchAnswers
  };
