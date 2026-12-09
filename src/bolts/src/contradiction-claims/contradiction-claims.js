// caps: none
// Bolts (model) rules for the contradictions job (J2): which lines of which notes make a claim (one date, or one money
// or percent figure, about something), and which pairs of lines say different things about one thing. Rules only; the
// local model confirms the pairs.
//   getLoomDatesIn(line, now) -> ['2026-12-02', ...] ISO dates in a line (a year in the text wins, else the year of
//     now)
//   getLoomClaimsOf(note, text, now) -> [Claim]   Claim = { path, line, text, kind: 'date'|'figure', value, where:
//     'body'|'fm', words }. A line with two different values is no claim (it already admits a change); neither is a
//     `## Timeline` entry, a line led by a date, nor the `date`, `created`... properties.
//   getLoomClaimPairs(claims) -> [{ topic, a, b }]  one pair per topic word and kind: two claims of one kind with
//     different values that share the word; a is the smaller value (body line before a property), b the next
//     different one.
// A claim can also come from another job (the timeline job, J4) as long as it has this shape; the contradictions job
// reads `ctx.timelineClaims`.
// kit requires (dev/tools/to-modules.js)
const { getLoomNoteLines } = require('../note-lines/note-lines.js');

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH_NAMES =
  '(january|february|march|april|may|june|july|august|september|october|november|december|' +
  'jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)(?![a-z])\\.?';
const ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_NAMES}(?:,?\\s+(\\d{4}))?\\b`, 'gi');
const MONTH_DAY = new RegExp(`\\b${MONTH_NAMES}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'gi');
const FIGURE = /\$\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m)?\b|\b\d+(?:\.\d+)?\s?%/gi;
const SKIPPED_PROPERTIES = new Set(['date', 'created', 'modified', 'updated', 'mtime', 'ctime', 'time']);
const LED_BY_DATE = /^\s*(?:[-*]\s+)?\d{4}-\d{2}-\d{2}\s*[:\-–]/;
const WIKILINK = /\[\[[^\]]*\]\]/g;
const STOP_WORDS = new Set(
  (
    'that with from this have will were been they them what when where which would could should about into than then ' +
    'also each some there their said says because need needs over just only more most very much many such same other ' +
    'does done here your yours ours after before until while still back down next last first plan'
  ).split(' ')
);
const MAX_CLAIMS = 300;
const DATE_PART_DIGITS = 2;
const MONTH_SHORT_LETTERS = 3;
const THOUSAND = 1000;
const MILLION = 1000000;

/** @param {number} year @param {number} month 1-12 @param {number} day @returns {string} '' when the day is not real */
function toIso(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
  const pad = (part) => String(part).padStart(DATE_PART_DIGITS, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** @param {string} word a month name or short form @returns {number} 1-12 */
const getMonthNumber = (word) => MONTHS.indexOf(word.slice(0, MONTH_SHORT_LETTERS).toLowerCase()) + 1;

/** @param {string} line @param {number} now @returns {string[]} */
function getLoomDatesIn(line, now) {
  const text = String(line || '').replace(WIKILINK, ' ');
  const thisYear = new Date(now).getFullYear();
  const found = [];
  for (const match of text.matchAll(ISO_DATE)) found.push(toIso(+match[1], +match[2], +match[3]));
  for (const match of text.matchAll(DAY_MONTH))
    found.push(toIso(match[3] ? +match[3] : thisYear, getMonthNumber(match[2]), +match[1]));
  for (const match of text.matchAll(MONTH_DAY))
    found.push(toIso(match[3] ? +match[3] : thisYear, getMonthNumber(match[1]), +match[2]));
  return [...new Set(found.filter(Boolean))];
}

/** @param {string} figure '$40,000', '12 %', '$5k' @returns {string} digits only, thousands and millions applied */
function getFigureValue(figure) {
  const lower = figure.toLowerCase();
  const number = parseFloat(lower.replace(/[^\d.]/g, ''));
  const scale = /k$/.test(lower) ? THOUSAND : /m$/.test(lower) ? MILLION : 1;
  return String(number * scale) + (lower.includes('%') ? '%' : '');
}

/** @param {string} line @returns {string[]} the lowercase content words of a line (4+ letters, no month names) */
function getTopicWords(line) {
  const words = String(line || '')
    .replace(WIKILINK, ' ')
    .toLowerCase()
    .match(/[a-z]{4,}/g);
  const months = new RegExp(`^${MONTH_NAMES}$`);
  return [...new Set((words || []).filter((word) => !STOP_WORDS.has(word) && !months.test(word)))];
}

/** @param {string} text @returns {Set<number>} the line numbers under a "## Timeline" heading */
function getTimelineLines(text) {
  const inside = new Set();
  let isUnderTimeline = false;
  for (const line of getLoomNoteLines(text)) {
    if (/^#{1,6}\s/.test(line.text)) isUnderTimeline = /^#{1,6}\s+timeline\b/i.test(line.text);
    else if (isUnderTimeline) inside.add(line.number);
  }
  return inside;
}

/** @returns {any[]} the claim(s) one line makes: a date, a figure, both, or none */
function getLineClaims(note, line, now) {
  const claims = [];
  const base = {
    path: note.path,
    line: line.number,
    text: line.text.trim(),
    where: 'body',
    words: getTopicWords(line.text)
  };
  const dates = getLoomDatesIn(line.text, now);
  if (dates.length === 1) claims.push({ ...base, kind: 'date', value: dates[0] });
  const figures = [...new Set((line.text.replace(WIKILINK, ' ').match(FIGURE) || []).map(getFigureValue))];
  if (figures.length === 1) claims.push({ ...base, kind: 'figure', value: figures[0] });
  return claims;
}

/** @returns {any[]} a claim for each front matter property that is a plain ISO date (`launch: 2026-11-14`) */
function getPropertyClaims(note, text) {
  const claims = [];
  const lines = String(text || '').split(/\r?\n/);
  for (const [key, value] of Object.entries(note.fm || {})) {
    if (SKIPPED_PROPERTIES.has(key.toLowerCase()) || !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) continue;
    const lineIndex = lines.findIndex((line) => line.startsWith(key + ':'));
    claims.push({
      path: note.path,
      line: lineIndex + 1,
      text: lineIndex < 0 ? `${key}: ${value}` : lines[lineIndex].trim(),
      kind: 'date',
      value: String(value),
      where: 'fm',
      words: [key.toLowerCase()]
    });
  }
  return claims;
}

/** @param {{ path: string, fm?: any }} note @param {string} text @param {number} now */
function getLoomClaimsOf(note, text, now) {
  const timeline = getTimelineLines(text);
  const claims = getLoomNoteLines(text)
    .filter((line) => line.text.trim() && !/^#/.test(line.text) && !timeline.has(line.number))
    .filter((line) => !LED_BY_DATE.test(line.text))
    .flatMap((line) => getLineClaims(note, line, now));
  return claims.concat(getPropertyClaims(note, text)).slice(0, MAX_CLAIMS);
}

const getRank = (claim) => (claim.where === 'body' ? 0 : 1);
const compareByValueThenBody = (first, second) =>
  String(first.value).localeCompare(String(second.value), 'en', { numeric: true }) ||
  getRank(first) - getRank(second) ||
  first.path.localeCompare(second.path) ||
  first.line - second.line;
const getSpot = (claim) => `${claim.path}:${claim.line}`;

/** @param {any[]} claims @returns {{ topic: string, a: any, b: any }[]} */
function getLoomClaimPairs(claims) {
  const groups = new Map();
  for (const claim of claims)
    for (const word of claim.words || []) {
      const key = `${claim.kind}|${word}`;
      groups.set(key, [...(groups.get(key) || []), claim]);
    }
  const seen = new Set();
  const pairs = [];
  for (const [key, group] of [...groups.entries()].sort((first, second) => first[0].localeCompare(second[0]))) {
    const ordered = group.slice().sort(compareByValueThenBody);
    const smaller = ordered[0];
    const larger = ordered.find((claim) => claim.value !== smaller.value && getSpot(claim) !== getSpot(smaller));
    const spots = larger && `${getSpot(smaller)}|${getSpot(larger)}`;
    if (!larger || seen.has(spots)) continue;
    seen.add(spots);
    pairs.push({ topic: key.split('|')[1], a: smaller, b: larger });
  }
  return pairs;
}

/**
 * @param {{ kind: string, value: string }} claim @param {number} now
 * @returns {string} '14 November', '$40,000', '12%'
 */
function getLoomClaimLabel(claim, now) {
  if (claim.kind === 'figure') {
    if (claim.value.endsWith('%')) return claim.value;
    return '$' + Number(claim.value).toLocaleString('en-US');
  }
  const [year, month, day] = claim.value.split('-').map(Number);
  const name = new Date(year, month - 1, day).toLocaleString('en-GB', { month: 'long' });
  return `${day} ${name}` + (year === new Date(now).getFullYear() ? '' : ' ' + year);
}

if (typeof module !== 'undefined')
  module.exports = { getLoomDatesIn, getLoomClaimsOf, getLoomClaimPairs, getLoomClaimLabel };
