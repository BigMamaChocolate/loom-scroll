// caps: notes-read, local-model
// Bolts (model) helper for the `questions` job: with no event question to answer, the model asks the one question a
// recent idea or source note leaves open (user, 2026-11-14: the Best guess card must be useful with no events).
// getOpenQuestionNotes(ctx) -> the idea and source notes of the last 30 days, newest first, turned by the day so the
//   note asked first changes daily and is the same all day.
// getIsWorthAsking(text) -> false for a thin note (it is on the Thin notes card) and for a screenshot note.
// askOpenQuestion(ctx, note, text) -> the question | '' (nothing usable) | null (no model to ask: stop asking).
//   A question is one line ending in "?", of a sane length (the job drops one with a figure the note lacks).
//   Prompt: model-words.js.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote, getIsMeeting, DAY_MS } = require('../zones/zones-text.js');
const { isSourceNote, isScreenshotText } = require('../source-note/source-note.js');
const { askLoomModel } = require('../model-ask/model-ask.js');
const { getHasFrontMatterTag } = require('../front-matter-tag/front-matter-tag.js');
const noteText = /** @type {{ getBodyAfterFrontMatter: (text: string, style: string) => string }} */ (
  require('../note-text/note-text.ts')
);

const OPEN_DAYS = 30;
const OPEN_TYPES = new Set(['idea', 'source']);
/** A note with fewer lines of its own than this is thin: too little to ask about. */
const MIN_BODY_LINES = 3;
const NOTE_REACH = 1200;
const MIN_QUESTION = 10;
const MAX_QUESTION = 160;

/** @param {{ fm: any, path: string }} note @param {any} [conv]
 * @returns {boolean} an idea or a source, by type or by the Sources folder */
const getIsOpenNote = (note, conv) =>
  !getIsMeeting(note) &&
  (OPEN_TYPES.has(String((note.fm && note.fm.type) || '').toLowerCase()) || isSourceNote(note, conv));

/**
 * With front matter marks (Personal, "no mark, no card") only a note whose front matter tags hold `question` is asked
 * about, whatever its type; a #question typed in the body is no mark. Without marks (Work): an idea or a source.
 * @param {{ fm: any, path: string }} note @param {any} conv @returns {boolean}
 */
const getIsAskable = (note, conv) =>
  conv && conv.frontMatterMarks
    ? !getIsMeeting(note) && getHasFrontMatterTag(note, conv.frontMatterMarks.question)
    : getIsOpenNote(note, conv);

/**
 * @param {{ notes: any[], now: number, conv?: any }} ctx
 * @returns {any[]} the notes to ask about, the first one set by the day
 */
function getOpenQuestionNotes(ctx) {
  const since = ctx.now - OPEN_DAYS * DAY_MS;
  const recent = ctx.notes
    .filter((note) => getIsAskable(note, ctx.conv) && note.mtime >= since)
    .sort((first, second) => second.mtime - first.mtime || first.path.localeCompare(second.path));
  if (!recent.length) return [];
  const turn = Math.floor(ctx.now / DAY_MS) % recent.length;
  return [...recent.slice(turn), ...recent.slice(0, turn)];
}

/** @param {string} text @returns {boolean} whether the note has enough of its own to leave a question open */
const getIsWorthAsking = (text) => !isScreenshotText(text) && scanNote(text).bodyLines >= MIN_BODY_LINES;

/** @param {string} text @returns {string} the body of a note after its front matter */
const getBodyOf = (text) => noteText.getBodyAfterFrontMatter(String(text || ''), 'question');

/** @param {string} question @returns {boolean} one line of a sane length that ends in "?" */
const getIsUsableQuestion = (question) =>
  question.length >= MIN_QUESTION &&
  question.length <= MAX_QUESTION &&
  !/[\r\n]/.test(question) &&
  /\?$/.test(question);

/**
 * @param {any} ctx the job's ctx (chat, words, say)
 * @param {{ basename: string }} note
 * @param {string} text the note's text
 * @returns {Promise<string | null>}
 */
async function askOpenQuestion(ctx, note, text) {
  const reply = await askLoomModel(ctx, 'open-question', {
    title: note.basename,
    text: getBodyOf(text).trim().slice(0, NOTE_REACH)
  });
  if (reply === null) return null;
  const question = String(reply.question || '').trim();
  return getIsUsableQuestion(question) ? question : '';
}

if (typeof module !== 'undefined') module.exports = { getOpenQuestionNotes, getIsWorthAsking, askOpenQuestion };
