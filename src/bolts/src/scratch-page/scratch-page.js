// caps: none
// Scratch page: the text of Scratch.md as days and thoughts, and back again unchanged. A day starts at a heading
// "## YYYY-MM-DD" (display wording is not decided here). A thought is a top-level bullet and every line indented under
// it, at any depth. Each part keeps its own raw lines, so a page that is read and written is byte-equal, and text
// that is not a day heading or bullet (front matter, free text, blank lines) comes back as it was. Only the top
// bullet line can hold the thought's stamp (scratch-stamp.js). Writing never outputs a bullet with no text. Pure
// (tested in Node: test/scratch-page/scratch-page.test.js); the plugin does the file work.
const { encodeStamp, splitStamp } = require('./scratch-stamp.js');
const { parseBullets } = require('../bullet-tree/bullet-tree.js');
const { DEFAULT_TAGS, TODO_TAG, splitLabel, joinLabel } = require('./scratch-label.js');

/** @typedef {import('./scratch-stamp.js').Stamp} Stamp */
/** @typedef {{ text: string, depth: number }} Point */
/** @typedef {{ kind: string, lines: string[], text: string, stamp: Stamp|null, points: Point[], label: string|null,
 * done: boolean|null }} Thought (label: the tag at the end of the line, when it is in the list read; done: a Todo's
 * ticked state, else null) */
/** @typedef {{ kind: string, lines: string[] }} TextBlock */
/** @typedef {{ date: string|null, heading: string|null, items: Array<Thought|TextBlock> }} Day (heading: raw line) */
/** @typedef {{ days: Day[] }} Page */

const DAY_HEADING = /^##[ \t]+(\d{4}-\d{2}-\d{2})[ \t]*$/;
const TOP_BULLET = /^[-*+](?:[ \t]+(.*))?$/;
const ANY_BULLET = /^([ \t]*[-*+])(?:[ \t]+(.*))?$/;
const INDENTED = /^[ \t]+\S/;
const LINE_END = /\r?\n$/;

/** @param {string} line @returns {string} the line without its line end */
const stripLineEnd = (line) => line.replace(LINE_END, '');
/** @param {string} line @returns {string} the line end of the line ('' for a last line without one) */
const getLineEnd = (line) => (LINE_END.exec(line) || [''])[0];

/** @param {string} text @returns {string[]} the lines, each with its own line end */
function splitLines(text) {
  return String(text || '').match(/[^\n]*\n|[^\n]+$/g) || [];
}

/** @param {string[]} lines the top bullet line and the lines under it @param {string[]} [tags] the tags that are labels
 * @returns {Thought} */
function makeThought(lines, tags = []) {
  const top = TOP_BULLET.exec(stripLineEnd(lines[0]));
  const { text: lineText, stamp } = splitStamp(top[1] || '');
  const { text, label, done } = splitLabel(lineText.trim(), tags);
  const points = parseBullets(lines.map(stripLineEnd).join('\n'));
  points[0] = { text, depth: 0 };
  return { kind: 'thought', lines, text, stamp, points, label, done };
}

/** @param {Thought} thought @returns {string[]} the tags to read this thought again with (its own label, if any) */
const getOwnTags = (thought) => (thought.label ? [thought.label] : []);

/** @param {string[]} lines @param {number} start a top bullet line @returns {number} the end of its thought */
function getThoughtEnd(lines, start) {
  let end = start + 1;
  while (end < lines.length && INDENTED.test(lines[end])) end++;
  return end;
}

/** @param {string} markdown @param {string[]} [tags] the tags that count as labels (lower case)
 * @returns {Page} the page; its first day has no date when text comes before a heading */
function readPage(markdown, tags = DEFAULT_TAGS) {
  const lines = splitLines(markdown);
  const days = [];
  let day = null;
  const openDay = (date, heading) => {
    day = { date, heading, items: [] };
    days.push(day);
  };
  const addText = (line) => {
    if (!day) openDay(null, null);
    const last = day.items[day.items.length - 1];
    if (last && last.kind === 'text') last.lines.push(line);
    else day.items.push({ kind: 'text', lines: [line] });
  };
  for (let index = 0; index < lines.length;) {
    const heading = DAY_HEADING.exec(stripLineEnd(lines[index]));
    if (heading) {
      openDay(heading[1], lines[index]);
      index++;
    } else if (TOP_BULLET.test(stripLineEnd(lines[index]))) {
      if (!day) openDay(null, null);
      const end = getThoughtEnd(lines, index);
      day.items.push(makeThought(lines.slice(index, end), tags));
      index = end;
    } else {
      addText(lines[index]);
      index++;
    }
  }
  return { days };
}

/** @param {string} line @returns {string|null} the line, or null when it is a bullet with no words */
function keepLine(line) {
  const bullet = ANY_BULLET.exec(stripLineEnd(line));
  if (!bullet) return line;
  return splitStamp(bullet[2] || '').text.trim() === '' ? null : line;
}

/** @param {{ days: Day[] }} page @returns {string} the page text; bullets with no words are left out */
function writePage(page) {
  const out = [];
  for (const day of page.days) {
    if (day.heading !== null) out.push(day.heading);
    for (const item of day.items) for (const line of item.lines) out.push(keepLine(line));
  }
  return out.filter((line) => line !== null).join('');
}

/** @param {Day} day @returns {Thought[]} the thoughts of the day, in order */
function getThoughts(day) {
  return /** @type {Thought[]} */ (day.items.filter((item) => item.kind === 'thought'));
}

/** @param {Thought} thought @param {Stamp|null} stamp
 * @returns {Thought} the thought with the stamp on its top line only */
function withStamp(thought, stamp) {
  const top = thought.lines[0];
  const marker = /^[-*+]/.exec(top)[0];
  const text = joinLabel(thought);
  const stamped = stamp ? ` ${encodeStamp(stamp)}` : '';
  const line = `${marker}${text ? ` ${text}` : ''}${stamped}${getLineEnd(top)}`;
  return makeThought([line, ...thought.lines.slice(1)], getOwnTags(thought));
}

/** @param {Page} page @param {{ day: number, thought: number }} place
 * @param {(thought: Thought) => Thought|null} change
 * @returns {Page} a new page where the thought is the one change returns; the same page when the thought does not
 * exist or change returns null */
function changeThought(page, place, change) {
  const day = page.days[place.day];
  const target = day && getThoughts(day)[place.thought];
  const changed = target && change(target);
  if (!changed) return page;
  const items = day.items.map((item) => (item === target ? changed : item));
  return { days: page.days.map((each, index) => (index === place.day ? { ...day, items } : each)) };
}

/** @param {Page} page @param {{ day: number, thought: number }} place @param {string|null} label the tag (null clears)
 * @returns {Page} a new page where the thought has that tag at the end of its line (a Todo also gets an open checkbox,
 * any other label or none drops the checkbox). The stamp and sub-bullets stay; the same label changes nothing. */
function setThoughtLabel(page, place, label) {
  return changeThought(page, place, (thought) => {
    if (thought.label === label) return null;
    const done = label === TODO_TAG ? Boolean(thought.done) : null;
    return withStamp({ ...thought, label, done }, thought.stamp);
  });
}

/** @param {Page} page @param {{ day: number, thought: number }} place @param {boolean} done
 * @returns {Page} a new page where the Todo is ticked or not; a thought that is not a Todo changes nothing */
function setThoughtDone(page, place, done) {
  return changeThought(page, place, (thought) =>
    thought.label === TODO_TAG && thought.done !== done ? withStamp({ ...thought, done }, thought.stamp) : null
  );
}

/** @param {Page} page @param {{ day: number, thought: number }} place the day and the thought (counting thoughts only)
 * @param {Stamp|null} stamp
 * @returns {Page} a new page; the thought's top line holds the stamp (null removes it). Nothing changes when the
 * thought does not exist. */
function setStamp(page, place, stamp) {
  const day = page.days[place.day];
  if (!day) return page;
  const target = getThoughts(day)[place.thought];
  if (!target) return page;
  const items = day.items.map((item) => (item === target ? withStamp(/** @type {Thought} */ (item), stamp) : item));
  return { days: page.days.map((each, index) => (index === place.day ? { ...day, items } : each)) };
}

/** @param {Page} page @param {{ date: string, text: string, subs?: Point[] }} entry the day (YYYY-MM-DD), the new
 * thought's words and, optionally, its sub-bullets (level 1 and deeper, in order: a waiting phone thought folded in)
 * @param {Stamp|null} stamp @returns {Page} a new page with the thought at the top of that day (newest first; the
 * day is added at the end when it is missing). Blank text changes nothing. */
function appendThought(page, entry, stamp) {
  const { date, text } = entry;
  const words = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!words) return page;
  const subLines = (entry.subs || [])
    .filter((point) => toWords(point.text))
    .map((point) => `${'  '.repeat(point.depth)}- ${toWords(point.text)}\n`);
  const thought = withStamp(makeThought([`- ${words}\n`, ...subLines]), stamp);
  const index = page.days.findIndex((day) => day.date === date);
  if (index >= 0) {
    // newest first: the thought goes right under the day's heading (the heading keeps a line end)
    const day = page.days[index];
    const heading = day.heading !== null && !LINE_END.test(day.heading) ? `${day.heading}\n` : day.heading;
    const days = page.days.map((each, position) =>
      position === index ? { ...day, heading, items: [thought, ...day.items] } : each
    );
    return { days };
  }
  const days = page.days.map((day, position) => (position === page.days.length - 1 ? closeLastLine(day) : day));
  if (days.length) {
    const previous = days[days.length - 1];
    days[days.length - 1] = { ...previous, items: [...previous.items, { kind: 'text', lines: ['\n'] }] };
  }
  return { days: [...days, { date, heading: `## ${date}\n`, items: [thought] }] };
}

/** @param {string} text @returns {string} the words on one line, trimmed ('' when there are none) */
function toWords(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {Page} page @param {{ day: number, thought: number }} place the day and the thought (thoughts only)
 * @param {{ text: string, depth: number }} entry the new sub-bullet's words and level (1 = directly under the thought)
 * @returns {Page} a new page with the sub-bullet at the end of that thought (no stamp; the level is held to one below
 * the last line). Blank text, or a thought that is not there, changes nothing. */
function appendSubBullet(page, place, entry) {
  const day = page.days[place.day];
  const target = day && getThoughts(day)[place.thought];
  const words = toWords(entry.text);
  if (!target || !words) return page;
  const deepest = target.points[target.points.length - 1].depth + 1;
  const depth = Math.max(1, Math.min(entry.depth, deepest));
  const lines = target.lines.slice();
  if (!LINE_END.test(lines[lines.length - 1])) lines[lines.length - 1] += '\n';
  lines.push(`${'  '.repeat(depth)}- ${words}\n`);
  const items = day.items.map((item) => (item === target ? makeThought(lines, getOwnTags(target)) : item));
  return { days: page.days.map((each, index) => (index === place.day ? { ...day, items } : each)) };
}

/** @param {Page} page @param {{ day: number, thought: number }} place @param {string} text the new words
 * @returns {Page} a new page where the thought has the new words; its stamp and sub-bullets stay. Blank words, or a
 * thought that is not there, change nothing (a thought is never emptied). */
function setThoughtText(page, place, text) {
  const day = page.days[place.day];
  const target = day && getThoughts(day)[place.thought];
  const words = toWords(text);
  if (!target || !words) return page;
  const changed = withStamp({ ...target, text: words }, target.stamp);
  const items = day.items.map((item) => (item === target ? changed : item));
  return { days: page.days.map((each, index) => (index === place.day ? { ...day, items } : each)) };
}

/** @param {Day} day @returns {Day} the day with a line end on its last line, so a line can follow it */
function closeLastLine(day) {
  const items = day.items.slice();
  const last = items[items.length - 1];
  if (last) {
    const lines = last.lines.slice();
    if (!LINE_END.test(lines[lines.length - 1])) lines[lines.length - 1] += '\n';
    items[items.length - 1] = { ...last, lines };
    return { ...day, items };
  }
  return day.heading !== null && !LINE_END.test(day.heading) ? { ...day, heading: `${day.heading}\n` } : day;
}

if (typeof module !== 'undefined') {
  module.exports = {
    readPage,
    writePage,
    getThoughts,
    setStamp,
    appendThought,
    appendSubBullet,
    setThoughtText,
    setThoughtLabel,
    setThoughtDone
  };
  // (thoughtsOf is not exported: the verb-name rule wants getThoughts)
}
