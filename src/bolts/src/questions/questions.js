// caps: notes-read, local-model
// Bolts (model) job `questions` (kind question; subject: "meeting path|line text"): open questions in the meetings of
// the last 30 days (a line ending in "?", or an unchecked line) answered from the user's own notes. The model is shown
// the three notes that share the most words with the line (never the meeting itself) and answers as JSON:
//   basis "notes": the answer plus a quote that must be in the cited note, word for word, and no figure the note lacks
//     -> a finding with that quote, not a guess;
//   anything else on a line ending in "?" (including a notes answer whose quote does not hold) -> a labelled guess;
//   an unchecked line that is not a question is answered only from notes, never guessed.
// data: question, answer, basis ('notes' | 'guess'), meeting (path), answerPath ('' for a guess). Newest meeting first,
// cap 3, at most MAX_ASKS model calls a run. No chat, or Ollama off: no finding. A model job runs on day-started or
// asked (core.js). Prompts come from the words table (model-words.js).
// When the events give no finding (user, 2026-11-14: the card must be useful with no events), the model asks the one
// question a recent idea or source note leaves open (open-question.js) and answers it the same way, from the other
// notes. With front matter marks (Personal) it asks only about a note whose front matter tags hold `question`.
// One finding: the first answer the notes give, else the first labelled guess. Its data says asker 'model' and
// `meeting` is the note it asked about.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { getIsMeeting, getMeetDate, getIsoDate, getPlain, DAY_MS } = require('../zones/zones.js');
const { getLoomNoteLines } = require('../note-lines/note-lines.js');
const { getHasFrontMatterTag } = require('../front-matter-tag/front-matter-tag.js');
const noteText = /** @type {{ getBodyAfterFrontMatter: (text: string, style: string) => string }} */ (
  require('../note-text/note-text.ts')
);
const { getPoolFolderPattern } = /** @type {any} */ (require('../folder-names/folder-names.ts'));
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { loomHash } = require('../hash/hash.ts');
const { askLoomModel } = require('../model-ask/model-ask.js');
const { getLoomQuoteIsIn, getLoomQuoteLine } = require('../model-quote/model-quote.js');
const { getGdUnsupportedFigures } = require('../grounded/grounded.ts');
const { getOpenQuestionNotes, getIsWorthAsking, askOpenQuestion } = require('../open-question/open-question.js');

const QUESTION_DAYS = 30;
const MAX_ASKS = 6;
const ASKS_A_NOTE = 2; // the model's own question about a note, then its answer
const NOTES_SHOWN = 3;
const NOTE_REACH = 700;
const QUOTE_SLACK = 2; // a quote within this many letters of the whole question only repeats it
const OPEN_BOX = /^\s*[-*]\s+\[ \]\s+(.*)$/;
const DONE_BOX = /^\s*[-*]\s+\[[xX]\]/;
const BULLET = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
const ASKED_WORDS = new Set(
  (
    'the and for you our not this that with from have has had any all get got need needs about there their then ' +
    'than into who what when where which why how does did are was were will would should could can'
  ).split(' ')
);
const POOL_TYPES = new Set(['meeting', 'project', 'person', 'learning', 'decision']);

/** @param {string} text @returns {string[]} the content words (3+ letters) of a question */
function getContentWords(text) {
  const words = String(text || '')
    .toLowerCase()
    .match(/[a-z]{3,}/g);
  return [...new Set((words || []).filter((word) => !ASKED_WORDS.has(word)))];
}

/**
 * @param {{ fm: any, path: string }} note @param {any} [conv]
 * @returns {boolean} meetings, projects, people, learning and decisions
 */
const getIsPoolNote = (note, conv) =>
  POOL_TYPES.has(String((note.fm && note.fm.type) || '').toLowerCase()) ||
  getPoolFolderPattern(conv && conv.folders).test(note.path);

// With conv.frontMatterMarks (Personal) only an event with the front matter tag `question` is searched for question
// lines; a table without marks (Work) searches every event.
/** @param {any} note @param {any} conv @returns {boolean} the note's front matter tags hold the question mark */
const getIsMarked = (note, conv) => getHasFrontMatterTag(note, conv.frontMatterMarks.question);

/** @param {any} note @param {any} conv @returns {boolean} */
const getIsAskedEvent = (note, conv) =>
  getIsMeeting(note) &&
  (!(conv && conv.frontMatterMarks) || getHasFrontMatterTag(note, conv.frontMatterMarks.question));

/** @param {string} text @returns {string} the body of a note after its front matter */
const getBodyOf = (text) => noteText.getBodyAfterFrontMatter(String(text || ''), 'question');

/** @returns {{ text: string, isQuestion: boolean, line: number }[]} the open questions of one meeting */
function getMeetingQuestions(text) {
  const found = [];
  for (const line of getLoomNoteLines(text)) {
    if (DONE_BOX.test(line.text)) continue;
    const open = OPEN_BOX.exec(line.text);
    const bullet = BULLET.exec(line.text);
    const plain = getPlain(open ? open[1] : bullet ? bullet[1] : line.text);
    const isQuestion = /\?$/.test(plain);
    if (!plain || /^#/.test(line.text) || (!open && !isQuestion)) continue;
    found.push({ text: plain, isQuestion, line: line.number });
  }
  return found;
}

/** @returns {Promise<{ n: number, path: string, title: string, text: string }[]>} the notes closest to a question */
async function getRelatedNotes(ctx, question, meetingPath) {
  const wanted = getContentWords(question);
  const scored = [];
  for (const note of ctx.notes) {
    if (note.path === meetingPath) continue;
    const text = await ctx.read(note.path);
    const words = new Set(getContentWords(note.basename + ' ' + getBodyOf(text)));
    const score = wanted.filter((word) => words.has(word)).length;
    if (score > 0) scored.push({ note, text, score });
  }
  scored.sort((first, second) => second.score - first.score || second.note.mtime - first.note.mtime);
  return scored.slice(0, NOTES_SHOWN).map((one, index) => ({
    n: index + 1,
    path: one.note.path,
    title: one.note.basename,
    text: one.text
  }));
}

/** @param {{ n: number, title: string, text: string }[]} related @returns {string} */
const getNotesPrompt = (related) =>
  related.length
    ? related.map((one) => `[${one.n}] ${one.title}\n${getBodyOf(one.text).trim().slice(0, NOTE_REACH)}`).join('\n\n')
    : '(no related notes)';

/** @returns {{ note: any, quote: string, answer: string } | null} the cited note when the reply is grounded */
function getGroundedReply(reply, related, question) {
  const note = related.find((one) => one.n === Number(reply.note));
  const quote = String(reply.quote || '');
  const answer = String(reply.answer || '').trim();
  if (reply.basis !== 'notes' || !note || !answer || !getLoomQuoteIsIn(note.text, quote)) return null;
  if (getLoomQuoteIsIn(question, quote) && quote.length >= question.length - QUOTE_SLACK) return null;
  const unsupported = getGdUnsupportedFigures(answer, note.text + ' ' + question);
  return unsupported.length ? null : { note, quote, answer };
}

/** @returns {import('../contracts/contracts-types.ts').Finding} the finding for one answered line */
function makeQuestionFinding(parts) {
  const { meeting, text, asked, grounded, answer, now, asker } = parts;
  const base = makeLoomFinding(loomJobQuestions, {
    kind: 'question',
    subject: `${meeting.path}|${asked.text}`,
    note: meeting,
    text,
    data: {
      question: asked.text,
      answer,
      basis: grounded ? 'notes' : 'guess',
      meeting: meeting.path,
      answerPath: grounded ? grounded.note.path : '',
      ...(asker ? { asker } : {})
    },
    now
  });
  if (!grounded) return { ...base, by: 'model', guess: true };
  const cited = { path: grounded.note.path, hash: loomHash(grounded.note.text), mtime: 0 };
  const quote = {
    text: grounded.quote,
    path: grounded.note.path,
    line: getLoomQuoteLine(grounded.note.text, grounded.quote)
  };
  return { ...base, by: 'model', sources: [...base.sources, cited], quotes: [quote] };
}

/** @returns {any[]} the meetings of the last QUESTION_DAYS days, newest first */
function getRecentMeetings(ctx) {
  const [fromDate, today] = [getIsoDate(ctx.now - QUESTION_DAYS * DAY_MS), getIsoDate(ctx.now)];
  return ctx.notes
    .filter((note) => getIsAskedEvent(note, ctx.conv) && getMeetDate(note) >= fromDate && getMeetDate(note) <= today)
    .sort((first, second) => getMeetDate(second).localeCompare(getMeetDate(first)));
}

/**
 * @returns {import('../contracts/contracts-types.ts').Finding | null} the finding for one reply: grounded in a note,
 * a labelled guess, or none
 */
function getReplyFinding(reply, parts) {
  const { meeting, text, asked, related, now, asker } = parts;
  const grounded = getGroundedReply(reply, related, asked.text);
  const answer = grounded ? grounded.answer : String(reply.answer || '').trim();
  const isGuess = !grounded && asked.isQuestion && reply.basis !== 'none' && !!answer;
  return grounded || isGuess ? makeQuestionFinding({ meeting, text, asked, grounded, answer, now, asker }) : null;
}

/**
 * The job's ctx with its model calls counted, so one run never makes more than MAX_ASKS.
 * @param {any} ctx @returns {{ ctx: any, getAsks: () => number }}
 */
function getCountedRun(ctx) {
  let asks = 0;
  /** @param {any} request */
  const askCounted = (request) => {
    asks++;
    return ctx.chat.json(request);
  };
  return { ctx: { ...ctx, chat: { json: askCounted } }, getAsks: () => asks };
}

/**
 * @param {any} ctx @param {{ basename: string }} note @param {{ text: string, related: any[] }} asked
 * @returns {Promise<any>} the model's reply to one question about `note`, from the notes closest to it (null = off)
 */
async function askAbout(ctx, note, asked) {
  const values = { meeting: note.basename, question: asked.text, notes: getNotesPrompt(asked.related) };
  return askLoomModel(ctx, 'questions', values);
}

/**
 * The open questions of the recent meetings, answered. isDown: the model could not be asked.
 * @param {{ ctx: any, getAsks: () => number }} run
 * @returns {Promise<{ found: import('../contracts/contracts-types.ts').Finding[], isDown: boolean }>}
 */
async function getEventFindings(run) {
  const { ctx } = run;
  /** @type {import('../contracts/contracts-types.ts').Finding[]} */
  const found = [];
  for (const meeting of getRecentMeetings(ctx)) {
    const text = await ctx.read(meeting.path);
    for (const asked of getMeetingQuestions(text)) {
      if (found.length >= loomJobQuestions.cap || run.getAsks() >= MAX_ASKS) return { found, isDown: false };
      const related = await getRelatedNotes(ctx, asked.text, meeting.path);
      const reply = await askAbout(ctx, meeting, { text: asked.text, related });
      if (reply === null) return { found, isDown: true };
      const finding = getReplyFinding(reply, { meeting, text, asked, related, now: ctx.now });
      if (finding) found.push(finding);
    }
  }
  return { found, isDown: false };
}

/**
 * The model's own question about one note, answered from the other notes.
 * @param {any} ctx @param {any} note @param {string} text
 * @returns {Promise<import('../contracts/contracts-types.ts').Finding | null | undefined>} undefined = the model is off
 */
async function getOpenFinding(ctx, note, text) {
  const question = await askOpenQuestion(ctx, note, text);
  if (question === null) return undefined;
  // (a question with a figure its note lacks is the model inventing: dropped)
  if (!question || getGdUnsupportedFigures(question, note.basename + ' ' + text).length) return null;
  const related = await getRelatedNotes(ctx, question, note.path);
  const reply = await askAbout(ctx, note, { text: question, related });
  if (reply === null) return undefined;
  const asked = { text: question, isQuestion: true };
  return getReplyFinding(reply, { meeting: note, text, asked, related, now: ctx.now, asker: 'model' });
}

/**
 * With no finding from the events: one question of the model's own, about a recent idea or source note. An answer the
 * notes give ends the search; a guess is kept only when no note answers any of the questions tried.
 * @param {{ ctx: any, getAsks: () => number }} run
 * @returns {Promise<import('../contracts/contracts-types.ts').Finding[]>}
 */
async function getOpenFindings(run) {
  const { ctx } = run;
  let guess = null;
  for (const note of getOpenQuestionNotes(ctx)) {
    if (run.getAsks() + ASKS_A_NOTE > MAX_ASKS) break;
    const text = await ctx.read(note.path);
    if (!getIsWorthAsking(text)) continue;
    const finding = await getOpenFinding(ctx, note, text);
    if (finding === undefined) break;
    if (finding && !finding.guess) return [finding];
    guess = guess || finding;
  }
  return guess ? [guess] : [];
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobQuestions = {
  id: 'questions',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['question'],
  wakes: ['day-started', 'asked'],
  cap: 3,
  caps: ['notes-read', 'local-model'],
  // (a marked note is read too, whatever its type: Personal events are not `type: meeting`, and the model's own
  // question is asked only about a marked note, which the pool would miss)
  reads: (note, conv) => getIsPoolNote(note, conv) || (!!conv && !!conv.frontMatterMarks && getIsMarked(note, conv)),
  async run(ctx) {
    if (!ctx.chat) return [];
    const run = getCountedRun(ctx);
    const { found, isDown } = await getEventFindings(run);
    return found.length || isDown ? found : getOpenFindings(run);
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobQuestions };
