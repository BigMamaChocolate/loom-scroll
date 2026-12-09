// caps: none
// The shell's one box (S3): rules only, no model. Is what was typed a question for the wizard, something to file, or
// not clear? Pure, no Obsidian.
// shellClassify(text, opts) -> ask, file or unsure (empty for nothing typed). opts.files (optional) turns find on: a
// short line with no sentence marks that matches a note title or alias is find, not unsure.
// findShellNotes(files, query, max) -> the notes whose title or alias holds the query. files = [{ path, basename,
// aliases? }]. Starts-with beats a word start beats contains; shorter titles first.
// findShellSearch(files, query, opts) -> titles first, then full-text hits from an optional search (Omnisearch's
// `search(query)`), no repeats. A failing search just adds nothing.
// kit requires (dev/tools/to-modules.js)
const { getSentenceCount } = require('../../../shuttle/src/view-models/sentence-count.ts');

const SHELL_WH = /^(who|whom|whose|what|where|when|why|how|which)\b/i;
const SHELL_AUX = /^(is|are|am|was|were|does|do|did|can|could|will|would|should|has|have|had|shall|may|might)\b/i;
const SHELL_IMPER = /^(tell me|show me|remind me|list (all|the|every)|explain|summari[sz]e|describe)\b/i;
const WORD_START = /[\s\-_/(]/;
const MAX_FILE_CHARS = 300;
const MAX_FILE_LINES = 3;
const MAX_ASK_WORDS = 16;
const MAX_FIND_WORDS = 5;
const MAX_NAME_WORDS = 2;
const SCORE_STARTS_WITH = 3;
const SCORE_WORD_START = 2;
const SCORE_CONTAINS = 1;
const DEFAULT_MAX_NOTES = 6;

/** @param {string} text @param {number} index where the query starts @returns {number} how good the match */
function getShellMatchScore(text, index) {
  if (index === 0) return SCORE_STARTS_WITH;
  return WORD_START.test(text[index - 1]) ? SCORE_WORD_START : SCORE_CONTAINS;
}

/** @param {any} file @param {string} query lower case @returns {number} the best score of its title and aliases */
function getShellNoteScore(file, query) {
  let best = 0;
  for (const name of [file.basename].concat(file.aliases || [])) {
    const text = String(name || '').toLowerCase();
    const index = text.indexOf(query);
    if (index < 0) continue;
    best = Math.max(best, getShellMatchScore(text, index));
  }
  return best;
}

/** @returns {number} sort order: better score first, then shorter titles, then alphabetical */
const compareShellNotes = (left, right) =>
  right.score - left.score ||
  left.file.basename.length - right.file.basename.length ||
  left.file.basename.localeCompare(right.file.basename);

function findShellNotes(files, query, max) {
  const needle = String(query ?? '')
    .trim()
    .toLowerCase();
  if (!needle) return [];
  const scored = [];
  for (const file of files || []) {
    const score = getShellNoteScore(file, needle);
    if (score) scored.push({ file, score });
  }
  scored.sort(compareShellNotes);
  return scored.slice(0, max || DEFAULT_MAX_NOTES).map((entry) => entry.file);
}

/** @returns {Promise<any[]>} the hits of the plugin's own search; a failing search gives none */
async function readShellSearchHits(search, query) {
  try {
    return (await search(query)) || [];
  } catch (error) {
    return [];
  }
}

/** @param {string} path @returns {string} the file name without its folder and extension */
const getShellBasename = (path) =>
  String(path)
    .replace(/^.*\//, '')
    .replace(/\.[^.]+$/, '');

// adds the hits that are new (by path) until the list holds max
function addShellHits(out, hits, max) {
  const seen = new Set(out.map((file) => file.path));
  for (const hit of hits) {
    if (out.length >= max) break;
    if (!hit || !hit.path || seen.has(hit.path)) continue;
    seen.add(hit.path);
    out.push({ path: hit.path, basename: hit.basename || getShellBasename(hit.path) });
  }
}

async function findShellSearch(files, query, opts) {
  const options = opts || {};
  const max = options.max || DEFAULT_MAX_NOTES;
  const out = findShellNotes(files, query, max);
  const isFull = out.length >= max;
  if (isFull || typeof options.search !== 'function' || !String(query ?? '').trim()) return out;
  addShellHits(out, await readShellSearchHits(options.search, query), max);
  return out;
}

// a question, or a command: "ask" when it is one thing, "unsure" when it is several ("He fell. Who caught him?")
function classifyShellAsk(line) {
  const isSeveral = getSentenceCount(line) > 1;
  if (line.endsWith('?') || SHELL_IMPER.test(line)) return isSeveral ? 'unsure' : 'ask';
  if (!SHELL_WH.test(line) && !SHELL_AUX.test(line)) return '';
  // "When the king died, the bell rang." is a fact that starts with a question word; only a bare short line is read
  // as a question
  if (/[,;:.!]/.test(line)) return 'unsure';
  return line.split(' ').length <= MAX_ASK_WORDS ? 'ask' : 'unsure';
}

/** @returns {boolean} true for a short line, with no marks, that names a note */
function isShellFind(line, opts) {
  const words = line.split(' ').length;
  if (!opts || !opts.files || words > MAX_FIND_WORDS || /[,;:.!?]/.test(line)) return false;
  return findShellNotes(opts.files, line, 1).length > 0;
}

function classifyShellLine(text, opts) {
  const raw = String(text ?? '').trim();
  const line = raw.replace(/\s+/g, ' ');
  if (!line) return '';
  // a long or many-lined note is something to file
  if (line.length > MAX_FILE_CHARS || raw.split('\n').length > MAX_FILE_LINES) return 'file';
  const asked = classifyShellAsk(line);
  if (asked) return asked;
  if (isShellFind(line, opts)) return 'find';
  // "Milo" or "the castle": a name alone says nothing
  if (line.split(' ').length <= MAX_NAME_WORDS && !/[.!]$/.test(line)) return 'unsure';
  return 'file';
}

if (typeof module !== 'undefined')
  module.exports = { shellClassify: classifyShellLine, findShellNotes, findShellSearch };
