// caps: none
// Scratch stamp: the hidden note kept on the end of a top bullet of Scratch.md. It is an Obsidian comment, so reading
// view hides it and the file stays plain text:  - my thought %%loom {"written":"...","because":"..."}%%
// The body is JSON with every percent sign written as a unicode escape, so it never holds a %% or a newline.
// Fields: written (ISO time),
// context ({ source, event, eventBefore, phoneEvent, readBefore, prevThought, place, song, focus }, each optional),
// keptReason, because, sentOn (true or an ISO time), sentPath (the note the thought was sent as, so it can be taken
// back), editedAt (ISO time the words were last changed on the page; the keep rules read it), captureName (the file
// name of the phone capture the thought came from, so a capture drained twice is added once), filedTo (the project
// note a Todo was filed into) and filedOn (ISO time), triedFor (a whole number: the count of open projects a Todo was
// tried against and matched none, so it is not asked again until that count changes).
// Fields this version does not know are kept as they are on a rewrite (a newer Loom may have added them).
// Pure (tested in Node: test/scratch-page/scratch-stamp.test.js).

/** @typedef {{ source?: string, event?: string, eventBefore?: string, phoneEvent?: string, readBefore?: string,
 * prevThought?: string, place?: string, song?: string, focus?: string }} StampContext */
/** @typedef {{ written?: string, context?: StampContext, keptReason?: string, because?: string,
 * sentOn?: boolean|string, sentPath?: string, editedAt?: string, captureName?: string, filedTo?: string,
 * filedOn?: string, triedFor?: number }} Stamp */

const STAMP_PREFIX = '%%loom';
const STAMP_END = '%%';
const TEXT_FIELDS = ['written', 'keptReason', 'because'];
const CONTEXT_FIELDS = [
  'source',
  'event',
  'eventBefore',
  'phoneEvent',
  'readBefore',
  'prevThought',
  'place',
  'song',
  'focus'
];
const KNOWN_FIELDS = [
  ...TEXT_FIELDS,
  'context',
  'sentOn',
  'sentPath',
  'editedAt',
  'captureName',
  'filedTo',
  'filedOn',
  'triedFor'
];
// JSON.parse makes this an own key; copying it onto a plain object would swap that object's prototype.
const PROTOTYPE_KEY = '__proto__';
const STAMP_AT_END = /[ \t]*(%%loom [^\r\n]*%%)[ \t]*$/;

/** @param {Record<string, any>} source @param {string[]} fields
 * @returns {Record<string, any>} only the listed string fields that are set */
function pickStrings(source, fields) {
  /** @type {Record<string, any>} */
  const picked = {};
  for (const field of fields) if (typeof source[field] === 'string') picked[field] = source[field];
  return picked;
}

/** @param {Record<string, any>} source @param {string[]} knownFields
 * @returns {Record<string, any>} the fields this version does not know, so a rewrite keeps what a newer Loom wrote */
function pickUnknown(source, knownFields) {
  /** @type {Record<string, any>} */
  const unknown = {};
  for (const field of Object.keys(source)) {
    if (!knownFields.includes(field) && field !== PROTOTYPE_KEY) unknown[field] = source[field];
  }
  return unknown;
}

/** @param {Record<string, any>} raw @returns {Stamp} the known fields of a stamp, then any unknown ones unchanged */
function cleanStamp(raw) {
  const clean = pickStrings(raw, TEXT_FIELDS.slice(0, 1));
  if (raw.context && typeof raw.context === 'object' && !Array.isArray(raw.context)) {
    const context = { ...pickStrings(raw.context, CONTEXT_FIELDS), ...pickUnknown(raw.context, CONTEXT_FIELDS) };
    if (Object.keys(context).length) clean.context = context;
  }
  Object.assign(clean, pickStrings(raw, TEXT_FIELDS.slice(1)));
  if (typeof raw.sentOn === 'boolean' || typeof raw.sentOn === 'string') clean.sentOn = raw.sentOn;
  Object.assign(clean, pickStrings(raw, ['sentPath', 'editedAt', 'captureName', 'filedTo', 'filedOn']));
  if (Number.isInteger(raw.triedFor) && raw.triedFor >= 0) clean.triedFor = raw.triedFor;
  return Object.assign(clean, pickUnknown(raw, KNOWN_FIELDS));
}

/** @param {Stamp} stamp @returns {string} the one-line comment to put on a top bullet */
function encodeStamp(stamp) {
  const body = JSON.stringify(cleanStamp(stamp || {})).replace(/%/g, '\\u0025');
  return `${STAMP_PREFIX} ${body}${STAMP_END}`;
}

/** @param {string} comment @returns {Stamp|null} the stamp, or null when the text is not a readable stamp */
function decodeStamp(comment) {
  const text = String(comment || '');
  if (!text.startsWith(`${STAMP_PREFIX} `) || !text.endsWith(STAMP_END)) return null;
  try {
    const raw = JSON.parse(text.slice(STAMP_PREFIX.length + 1, -STAMP_END.length));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? cleanStamp(raw) : null;
  } catch {
    return null;
  }
}

/** @param {string} lineText a bullet's text (no marker, no line end)
 * @returns {{ text: string, stamp: Stamp|null }} the words and the stamp at the very end, if it reads */
function splitStamp(lineText) {
  const found = STAMP_AT_END.exec(lineText);
  const stamp = found ? decodeStamp(found[1]) : null;
  return stamp ? { text: lineText.slice(0, found.index), stamp } : { text: lineText, stamp: null };
}

if (typeof module !== 'undefined') {
  module.exports = { encodeStamp, decodeStamp, splitStamp, STAMP_PREFIX };
}
