// caps: none
// Scratch stamp context: from the facts on hand, build the context saved in a bullet's stamp, and pick the one best
// phrase for the visible stamp line, e.g. "3:41 pm · during Call with Sam" (12-hour time, lower-case am/pm).
// Saved: every fact that is set (source, event, eventBefore, phoneEvent, readBefore, prevThought, place, song,
// focus); nothing is invented. eventBefore is the event that ended within the last 30 minutes
// (find-event-just-ended.ts).
// Shown, single best one, in this order: event on now ("during X") > event just ended ("after X") > phone event
// ("during X") > note read just before ("after reading X") > place ("at X") > song ("listening to X") > Focus
// ("in X Focus") > nothing set: "first thing, nothing open". The thought before it in a burst and the source are
// saved but never worded (the mock has no wording); a stamp holding only those shows the time alone.
// After the context come the mock's other parts, in its order: kept ("kept", "kept, you added to it", "kept, you came
// back and added to it", "kept, you wrote this twice", "kept, it names a day"), then "sent to the inbox" and
// "filed under <project>" (Loom-Pages: "became a note", "filed in <project>"). No counts.
// Pure (tested in Node: test/scratch-page/stamp-context.test.js).

/** @typedef {import('./scratch-stamp.js').Stamp} Stamp */
/** @typedef {import('./scratch-stamp.js').StampContext} StampContext */
/** @typedef {import('./keep-rules.js').KeepReason} KeepReason */
/** @typedef {{ source?: string, eventNow?: string, eventBefore?: string, phoneEvent?: string, readBefore?: string,
 * prevThought?: string, place?: string, song?: string, focus?: string }} StampFacts */

const SAVED_FACTS = ['source', 'eventBefore', 'phoneEvent', 'readBefore', 'prevThought', 'place', 'song', 'focus'];
const HOURS_ON_CLOCK = 12;
const MINUTE_DIGITS = 2;
const SEPARATOR = ' · ';
const NOTHING_OPEN = 'first thing, nothing open';
const KEPT_WORDS = {
  'sub-bullets': 'kept, you added to it',
  edited: 'kept, you added to it',
  twice: 'kept, you wrote this twice',
  'names-a-day': 'kept, it names a day',
  stamp: 'kept'
};
// the closing words of a thought that has gone somewhere: [sent, filed (the project follows)]
const CLOSING = ['sent to the inbox', 'filed under'];
const PAGES_CLOSING = ['became a note', 'filed in'];
// pick order: [context field, phrase]
const PHRASES = /** @type {[keyof StampContext, (text: string) => string][]} */ ([
  ['event', (text) => `during ${text}`],
  ['eventBefore', (text) => `after ${text}`],
  ['phoneEvent', (text) => `during ${text}`],
  ['readBefore', (text) => `after reading ${text}`],
  ['place', (text) => `at ${text}`],
  ['song', (text) => `listening to ${text}`],
  ['focus', (text) => `in ${text} Focus`]
]);

/** @param {unknown} value @returns {string} the trimmed text, or '' when it is not text */
function readText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** @param {StampFacts} facts what is known when the thought is written
 * @returns {StampContext} only the facts that are set (the meeting on now is saved as `event`) */
function buildStampContext(facts) {
  const given = /** @type {Record<string, any>} */ (facts || {});
  /** @type {Record<string, string>} */
  const context = {};
  const put = (field, value) => {
    if (readText(value)) context[field] = readText(value);
  };
  put('source', given.source);
  put('event', given.eventNow);
  for (const field of SAVED_FACTS.slice(1)) put(field, given[field]);
  return context;
}

/** @param {string} written ISO time @returns {string} "3:41 pm", local time, or '' when it does not read */
function formatTime(written) {
  const date = new Date(written);
  if (!written || Number.isNaN(date.getTime())) return '';
  const hour = date.getHours() % HOURS_ON_CLOCK || HOURS_ON_CLOCK;
  const minute = String(date.getMinutes()).padStart(MINUTE_DIGITS, '0');
  return `${hour}:${minute} ${date.getHours() < HOURS_ON_CLOCK ? 'am' : 'pm'}`;
}

/** @param {StampContext|undefined} context
 * @returns {string} the single best phrase; '' when only unworded facts are set */
function pickContextPhrase(context) {
  const known = /** @type {Record<string, any>} */ (context || {});
  for (const [field, say] of PHRASES) if (readText(known[field])) return say(readText(known[field]));
  const hasUnworded = readText(known.prevThought) !== '';
  return hasUnworded ? '' : NOTHING_OPEN;
}

/** @param {string} path a note's vault path @returns {string} its name: the file name without the folder and ".md" */
function getProjectName(path) {
  return String(path).replace(/^.*\//, '').replace(/\.md$/i, '');
}

/** @param {Stamp|null|undefined} stamp
 * @param {{ keepReason?: KeepReason|null, cameBack?: boolean, timeOnly?: boolean, isPagesWords?: boolean }} [options]
 * keepReason from keep-rules; cameBack is true when the edit came on a later day; timeOnly leaves the context phrase
 * out; isPagesWords gives Loom-Pages' closing words
 * @returns {string} the one visible stamp line, '' when there is no stamp */
function getVisibleStamp(stamp, options = {}) {
  if (!stamp) return '';
  const parts = [formatTime(stamp.written || ''), options.timeOnly ? '' : pickContextPhrase(stamp.context)];
  const reason = options.keepReason;
  if (reason)
    parts.push(reason === 'edited' && options.cameBack ? 'kept, you came back and added to it' : KEPT_WORDS[reason]);
  const [sentWords, filedWords] = options.isPagesWords ? PAGES_CLOSING : CLOSING;
  if (stamp.sentOn) parts.push(sentWords);
  if (stamp.filedTo) parts.push(`${filedWords} ${getProjectName(stamp.filedTo)}`);
  return parts.filter(Boolean).join(SEPARATOR);
}

if (typeof module !== 'undefined') {
  module.exports = { buildStampContext, getVisibleStamp, pickContextPhrase, getProjectName };
}
