// caps: none
// The file a phone capture is, and the one an iPhone Shortcut writes into _phone-inbox\ (Scratch S16). Words only is
// still valid. With the Shortcut's context it is a front matter block, then the words:
//   ---
//   kind: thought
//   place: Mill Road Bakery
//   song: Fade Into You - Mazzy Star
//   focus: Personal
//   event: Call with Sam
//   ---
//   Get Mum the blue teapot
// Keys: place, song, focus, event (the calendar event on at the time). A key with no value is left out; keys it does
// not know are ignored; `kind` is a label for the person. The file name stays <YYYYMMDD-HHMMSS>-phone.md and the
// file must end with a newline (the drain waits for it). formatCaptureRecord(text, context) -> file text;
// parseCaptureRecord(raw) -> { text, context, label?, isDone? }; a label the person picked on the phone is two more
// lines, `label: idea` and (a Todo only) `done: true|false`; old files have neither;
// getCaptureFacts(record) -> the stamp facts (event is the stamp's
// phoneEvent). Pure (tested in Node: test/phone-inbox/capture-record.test.js).

const { getFrontMatter } = require('../note-text/note-text.ts');

const CONTEXT_KEYS = ['place', 'song', 'focus', 'event'];
const MARK_KEYS = ['label', 'done'];
const LINE = /^([A-Za-z]+):[ \t]*(.*)$/;
const QUOTED = /^(["'])([\s\S]*)\1$/;
const TAG = /^[\p{L}\p{N}_-]+$/u; // a label is one plain tag (scratch-label.js)
const TODO_TAG = 'todo';

/** @param {unknown} value @returns {string} the value on one line, trimmed */
const toOneLine = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();

/** @param {string} text the words @param {Record<string, string>} [context] place, song, focus, event
 * @param {{ label: string|null, isDone: boolean|null }} [mark] the label picked on the phone (the tag) and, for a
 * Todo, whether it is ticked (`label:` and `done:` lines)
 * @returns {string} the file text: the words and a closing newline, and the front matter block when context or a label
 * is set */
function formatCaptureRecord(text, context = {}, mark = { label: null, isDone: null }) {
  const words = String(text || '').trim();
  const lines = CONTEXT_KEYS.filter((key) => toOneLine(context[key])).map(
    (key) => `${key}: ${toOneLine(context[key])}`
  );
  const label = mark && mark.label && TAG.test(mark.label) ? mark.label.toLowerCase() : null;
  if (label) lines.push(`label: ${label}`);
  if (label === TODO_TAG && typeof mark.isDone === 'boolean') lines.push(`done: ${mark.isDone}`);
  if (!lines.length) return words + '\n';
  return ['---', 'kind: thought', ...lines, '---', words, ''].join('\n');
}

/** @param {string} raw a capture file's text
 * @returns {{ text: string, context: Record<string, string>, label?: string, isDone?: boolean }} the words, the
 * context that is set and the label picked on the phone (when there is one) */
function parseCaptureRecord(raw) {
  const whole = String(raw || '').replace(/\r\n/g, '\n');
  const front = getFrontMatter(whole, 'capture');
  if (!front) return { text: whole.trim(), context: {} };
  /** @type {Record<string, string>} */
  const context = {};
  /** @type {Record<string, string>} */
  const marks = {};
  for (const line of front.inner.split('\n')) {
    const found = LINE.exec(line);
    if (!found) continue;
    const key = found[1].toLowerCase();
    const value = toOneLine(found[2]).replace(QUOTED, '$2').trim();
    if (CONTEXT_KEYS.includes(key) && value) context[key] = value;
    else if (MARK_KEYS.includes(key) && value) marks[key] = value;
  }
  return { text: front.body.trim(), context, ...getMark(marks) };
}

/** @param {Record<string, string>} marks the raw `label` and `done` values
 * @returns {{ label?: string, isDone?: boolean }} only what is set and valid (`isDone` only for a Todo) */
function getMark(marks) {
  if (!marks.label || !TAG.test(marks.label)) return {};
  const label = marks.label.toLowerCase();
  if (label !== TODO_TAG || !/^(true|false)$/i.test(marks.done || '')) return { label };
  return { label, isDone: marks.done.toLowerCase() === 'true' };
}

/** @param {{ context: Record<string, string> }} record from parseCaptureRecord
 * @returns {Record<string, string>} the facts for the thought's stamp (the source is always the phone) */
function getCaptureFacts(record) {
  const { place, song, focus, event } = record.context || {};
  /** @type {Record<string, string>} */
  const facts = { source: 'phone' };
  if (place) facts.place = place;
  if (song) facts.song = song;
  if (focus) facts.focus = focus;
  if (event) facts.phoneEvent = event;
  return facts;
}

if (typeof module !== 'undefined') module.exports = { formatCaptureRecord, parseCaptureRecord, getCaptureFacts };
