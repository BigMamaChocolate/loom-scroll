// caps: none
// Bolt: Home's note reading and wording helpers, no Obsidian in it (tested in Node: test/zones/zones-text.test.js).
// Plain text from Markdown, dates and times as a person says them, what one note holds (open lines, recap, agenda,
// images, quotes), and whether a note is an event or a project. zones.js uses these and passes them on.

const DAY_MS = 86400000;
/** Inside this many days a date is said as its weekday ("Monday"). */
const WEEK_DAYS = 7;
/** Two-digit date and time parts. */
const PAD_DIGITS = 2;
/** A 24-hour time: the last hour, and the hours of half a day. */
const LAST_HOUR = 23;
const HALF_DAY_HOURS = 12;
/** "New: A, B and C": at most this many names. */
const MAX_NAMES = 3;
/** A word card's word has at least this many letters. */
const MIN_WORD = 4;
/** A quote is this long (characters) at least and at most. */
const QUOTE_MIN = 12;
const QUOTE_MAX = 220;
/** The string hash (getHash) multiplies by this prime. */
const HASH_PRIME = 31;
/** An ISO date's length ("2026-11-04"). */
const ISO_DATE = 10;

const getPlain = (text) =>
  String(text || '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const getClip = (text, count) => (text.length <= count ? text : text.slice(0, count - 1).trimEnd() + '…');
const getPadded = (count) => String(count).padStart(PAD_DIGITS, '0');
const getIsoDate = (millis) => {
  const date = new Date(millis);
  return date.getFullYear() + '-' + getPadded(date.getMonth() + 1) + '-' + getPadded(date.getDate());
};
const MONTH_NAMES = [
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
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// A date as a person says it: Today, Yesterday, a weekday inside the last week, else "14 October".
function getSpokenDate(millis, now) {
  const then = new Date(getIsoDate(millis) + 'T00:00:00').getTime(),
    today = new Date(getIsoDate(now) + 'T00:00:00').getTime();
  const days = Math.round((today - then) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days === -1) return 'Tomorrow';
  if (days > 1 && days < WEEK_DAYS) return WEEKDAY_NAMES[new Date(millis).getDay()];
  const date = new Date(millis);
  return date.getDate() + ' ' + MONTH_NAMES[date.getMonth()];
}
function getClock(millis) {
  const date = new Date(millis);
  return getPadded(date.getHours()) + ':' + getPadded(date.getMinutes());
}
// Rule D: times on screen are 12-hour ("2:00 PM"). "14:05" or "9:30" -> "2:05 PM" / "9:30 AM"; text that is not a plain
// 24-hour time (already "2pm", "soon") stays as written.
function showTime(value) {
  const written = value === null || value === undefined ? '' : String(value);
  const match = /^(\d{1,2}):(\d{2})$/.exec(written.trim());
  if (!match || +match[1] > LAST_HOUR) return written;
  const hour = +match[1];
  return (hour % HALF_DAY_HOURS || HALF_DAY_HOURS) + ':' + match[2] + (hour < HALF_DAY_HOURS ? ' AM' : ' PM');
}

// "New: A, B and C." from the fresh events' names (newest first), at most three.
function getNewNames(fresh, outcome, lead) {
  const seen = [];
  for (const event of fresh || [])
    for (const item of event.items || [])
      if (item.outcome === outcome && item.name && !seen.includes(item.name)) seen.push(item.name);
  if (!seen.length) return '';
  const shown = seen.slice(0, MAX_NAMES);
  return lead + shown.join(', ') + (seen.length > MAX_NAMES ? ' and others' : '') + '.';
}

// ---------- reading one note ----------
function getBody(text) {
  return String(text || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
}

// The images a note embeds, in order: ![[x.png]] (an |size or #anchor after the name is dropped) and ![](x.jpg). Web
// addresses are not images of the vault.
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
// a clip's video (Loom clip: an mp4 or mov the card plays on tap, never by itself)
const VIDEO_EXTENSION = /\.(mp4|m4v|mov|webm)$/i;
const EMBED_LINK = /!\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]|!\[[^\]]*\]\(<?([^)>\s]+)>?(?:\s+"[^"]*")?\)/g;
function getImages(line) {
  return getEmbeds(line, IMAGE_EXTENSION);
}
function getVideos(line) {
  return getEmbeds(line, VIDEO_EXTENSION);
}
function getEmbeds(line, extension) {
  const out = [];
  for (const match of String(line).matchAll(EMBED_LINK)) {
    const link = getDecoded((match[1] || match[2] || '').trim());
    if (link && !/^[a-z][a-z0-9+.-]*:\/\//i.test(link) && extension.test(link)) out.push(link);
  }
  return out;
}
function getDecoded(link) {
  try {
    return decodeURIComponent(link);
  } catch (error) {
    return link; // keep it as written
  }
}

// What a note says that Home can use: its unchecked lines, its "## Recap" and "## Agenda" first lines, how much it
// has written, its first heading and first line, and its images.
function scanNote(text) {
  const out = { loops: [], recap: '', agenda: '', bodyLines: 0, images: [], heading: '', first: '' };
  let section = '';
  for (const raw of getBody(text).split(/\r?\n/)) {
    const heading = /^#{1,6}\s+(.*)$/.exec(raw);
    if (heading) {
      section = heading[1].trim().toLowerCase();
      if (!out.heading) out.heading = getPlain(heading[1]);
      continue;
    }
    const read = readLine(raw.trim());
    out.images.push(...read.images);
    if (!read.counts) continue;
    if (!out.first) out.first = read.first;
    out.bodyLines++;
    if (read.loop) out.loops.push(read.loop);
    if (section === 'recap' && !out.recap) out.recap = read.said;
    if (section === 'agenda' && !out.agenda) out.agenda = read.said;
  }
  return out;
}
// what one line of a note's body holds: its images, whether it counts as written, its text as a first line, its
// open loop and what it says (both '' / null when there is none)
function readLine(line) {
  const images = getImages(line);
  if (!line || line === '---' || /^>\s*\[!/.test(line))
    return { images, counts: false, first: '', loop: null, said: '' };
  const first = /^!\[/.test(line) ? '' : getPlain(line.replace(/^[-*]\s+(\[[ xX]\]\s+)?/, ''));
  const task = /^[-*]\s+\[ \]\s+(.+)$/.exec(line);
  if (task) {
    const query = getPlain(task[1]);
    return { images, counts: true, first, loop: query ? { raw: line, text: query } : null, said: '' };
  }
  return { images, counts: true, first, loop: null, said: getPlain(line.replace(/^[-*]\s+/, '')) };
}

// An event note: type: event (a Personal vault) or type: meeting (the Work vault), in any letter case, and a date:
// (the function keeps its old name; Home calls the note an event).
const EVENT_TYPES = ['event', 'meeting'];
const getIsMeeting = (note) =>
  note &&
  note.fm &&
  EVENT_TYPES.includes(String(note.fm.type || '').toLowerCase()) &&
  /^\d{4}-\d{2}-\d{2}/.test(String(note.fm.date || ''));
const getMeetDate = (note) => String(note.fm.date).slice(0, ISO_DATE);
const getIsProject = (note) =>
  note &&
  note.fm &&
  (String(note.fm.type || '').toLowerCase() === 'project' || !!note.fm.cover) &&
  !/^(done|archived|closed|dropped)$/i.test(String(note.fm.status || ''));
// An event's project: "Atlas launch", "[[Atlas launch]]", "[[Projects/Atlas launch|Atlas]]", or the object/list
// Obsidian can hand over for a link.
function getProjectKey(value) {
  const first = Array.isArray(value) ? value[0] : value;
  const link = first && typeof first === 'object' ? first.display || first.link || first.path || '' : first;
  const text = getPlain(link).replace(/\.md$/i, '');
  return text.slice(text.lastIndexOf('/') + 1).toLowerCase();
}
// "14:05" or "9:30" -> "HH:MM"; anything else -> '' (no usable time)
function getTimeOf(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || '').trim());
  return match ? getPadded(+match[1]) + ':' + match[2] : '';
}
// A word for a word card: the first word of four letters or more that is not filler ("Resilience", not "How"). '' when
// there is none.
const FILLER_WORDS = new Set([
  'this',
  'that',
  'with',
  'from',
  'into',
  'about',
  'your',
  'what',
  'when',
  'where',
  'which',
  'note',
  'notes',
  'meeting',
  'plan',
  'using',
  'how',
  'why'
]);
function getWordOf(text) {
  for (const word of getPlain(text).split(/[^\p{L}\p{N}'’-]+/u))
    if (word.length >= MIN_WORD && !FILLER_WORDS.has(word.toLowerCase())) return word[0].toUpperCase() + word.slice(1);
  return '';
}
const getHash = (text) => {
  let hash = 0;
  for (const char of String(text)) hash = (hash * HASH_PRIME + char.charCodeAt(0)) >>> 0;
  return hash;
};
// The quotes a note holds: in a note called Quotes every line (list marker and ">" dropped), in any other note the
// lines tagged #quote. A trailing "— Author" (or "- Author", "~ Author") is the author.
function getQuoteLines(text, whole) {
  const out = [];
  for (const raw of getBody(text).split(/\r?\n/)) {
    const quote = (whole || /(^|\s)#quotes?\b/i.test(raw)) && getQuoteOfLine(raw);
    if (quote) out.push(quote);
  }
  return out;
}
// one line as a quote { text, author }, or null when it is not one
function getQuoteOfLine(raw) {
  const line = raw
    .trim()
    .replace(/^>\s?/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/(^|\s)#quotes?\b/gi, ' ');
  if (!line || /^(#|---|\|)/.test(line)) return null;
  const plain = getPlain(line);
  const byline = /^(.*?)\s+(?:[—–~]|-{1,2})\s+([^—–~"“”]{2,60})$/.exec(plain);
  const said = (byline ? byline[1].trim() : plain).replace(/^["“”']+|["“”']+$/g, '').trim();
  if (said.length < QUOTE_MIN || said.length > QUOTE_MAX) return null;
  return { text: said, author: byline ? byline[2].trim() : '' };
}
const getFolderOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

// ---------- a note's tags and its own words ----------
// the tags in a note's properties, lowercased, without "#": a list, or one string split on commas and spaces
function getNoteTags(properties) {
  const raw = properties && properties.tags;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,\s]+/) : [];
  return list
    .map((tag) =>
      String(tag)
        .replace(/[#[\]]/g, '')
        .trim()
        .toLowerCase()
    )
    .filter(Boolean);
}
const getHasTag = (properties, pattern) => getNoteTags(properties).some((tag) => pattern.test(tag));
// a Zettel: in the Zettels folder, or tagged zettel (conv.zettel)
const getIsZettel = (note, conv) =>
  !!(conv && conv.zettel) && (conv.zettel.folder.test(note.path) || getHasTag(note.fm, conv.zettel.tag));
// a quote note: tagged quote in its properties, or kind: quote (conv.quoteNoteTag)
const getIsQuoteNote = (note, conv) =>
  !!(conv && conv.quoteNoteTag) &&
  (getHasTag(note.fm, conv.quoteNoteTag) || conv.quoteNoteTag.test(String((note.fm && note.fm.kind) || '')));
const HEADING_LINE = /^#{1,6}\s/;
const TEXT_HEADING = /^#{1,6}\s+text\s*$/i;
const CALLOUT_HEAD = /^>\s*\[!/;
// the first filled line that is not part of a callout block at the top of the body (its "> [!x]" line and the ">"
// lines under it), so a callout before the "# Title" line does not hide that the note has a title; -1 when none
function getFirstWordIndex(lines) {
  let isInCallout = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (!line) isInCallout = false;
    else if (CALLOUT_HEAD.test(line)) isInCallout = true;
    else if (!(isInCallout && line.startsWith('>'))) return index;
  }
  return -1;
}
// A note's own words, from its body lines: the lines under its last "## Text" heading (a filed screenshot or source),
// else the lines before its first heading (a Zettel's text, never its Related or Log lists); a "# Title" first line is
// skipped. -> [{ index, text }] with each line's index in `lines`, blank lines left out.
function getOwnLines(lines) {
  const textAt = lines.map((line) => TEXT_HEADING.test(line.trim())).lastIndexOf(true);
  const firstFilled = getFirstWordIndex(lines);
  const isTitled = firstFilled >= 0 && /^#\s/.test(lines[firstFilled].trim());
  const from = textAt >= 0 ? textAt + 1 : isTitled ? firstFilled + 1 : 0;
  const own = [];
  for (let index = from; index < lines.length; index++) {
    if (HEADING_LINE.test(lines[index].trim())) break;
    // (a callout line, "> [!note] ...", is a label on the note, not its words)
    if (lines[index].trim() && !/^>\s*\[!/.test(lines[index].trim())) own.push({ index, text: lines[index] });
  }
  return own;
}
// A learning note's words, from its body lines (Personal: front matter picks the note, the body only gives words).
// Every filled line that is not a heading or a callout, whatever the headings are; the lists under "Related" and "Log"
// (a Zettel's links) are never words. -> [{ index, text }] with each line's index in `lines`.
const LINK_SECTION = /^#{1,6}\s+(related|log)\s*$/i;
function getLearningLines(lines) {
  const own = [];
  let isInCallout = false;
  let isInLinks = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    if (HEADING_LINE.test(line)) isInLinks = LINK_SECTION.test(line);
    if (!line) isInCallout = false;
    else if (CALLOUT_HEAD.test(line)) isInCallout = true;
    else if (!HEADING_LINE.test(line) && !isInLinks && !(isInCallout && line.startsWith('>')))
      own.push({ index, text: lines[index] });
  }
  return own;
}
// the quote of a quote note: its own lines joined, when they read as one saying (a long post is none) -> [] or
// [{ text, author }]
function getOwnQuoteLines(text) {
  const own = getOwnLines(getBody(text).split(/\r?\n/)).map((line) => line.text.trim().replace(/^>\s?/, ''));
  const quote = own.length ? getQuoteOfLine(own.join(' ')) : null;
  return quote ? [quote] : [];
}

if (typeof module !== 'undefined')
  module.exports = {
    DAY_MS,
    getPlain,
    getClip,
    getIsoDate,
    getSpokenDate,
    getClock,
    showTime,
    getNewNames,
    getImages,
    getVideos,
    VIDEO_EXTENSION,
    scanNote,
    getIsMeeting,
    getMeetDate,
    getIsProject,
    getProjectKey,
    getTimeOf,
    getWordOf,
    getHash,
    getQuoteLines,
    getFolderOf,
    getNoteTags,
    getIsZettel,
    getIsQuoteNote,
    getOwnLines,
    getLearningLines,
    getOwnQuoteLines
  };
