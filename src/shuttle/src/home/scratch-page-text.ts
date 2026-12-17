// caps: none
// Shuttle (mapping): the text work behind the Scratch page's files (scratch-page-files.ts), with no vault in it: where
// a new day goes (above the older days, after the title), a thought as markdown bullets for the inbox, the text added
// to a month's Let go file, and the local day and file-name stamps. Tested in Node
// (test/home/scratch-page-files.test.js).
const { getThoughts, readPage, appendThought } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { splitStamp } = require('../../../bolts/src/scratch-page/scratch-stamp.js');
const { joinLabel } = require('../../../bolts/src/scratch-page/scratch-label.js');

type Identity = { written: string | null; words: string }; // the time a thought was written and its words as drawn
// the day and the thought (thoughts only) on the page; `identity` is added by the page drawing
type Place = { day: number; thought: number; identity?: Identity };
type Found = { day: any; thought: any; place: { day: number; thought: number } };

const DIGITS_2 = 2;
const DAY_DIGITS = 8; // YYYYMMDD

/** @returns the text with a line end on its last line ('' stays '') */
function closeText(text: string): string {
  return text && !text.endsWith('\n') ? `${text}\n` : text;
}

/** @returns the local day 'YYYY-MM-DD' */
function getLocalDay(moment: Date): string {
  const pad = (value: number) => String(value).padStart(DIGITS_2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** @returns the local time as 'YYYYMMDD-HHMMSS' (the stamp the engine hand-over's file names use) */
function getFileStamp(moment: Date): string {
  const pad = (value: number) => String(value).padStart(DIGITS_2, '0');
  const day = getLocalDay(moment).replace(/-/g, '').slice(0, DAY_DIGITS);
  return `${day}-${pad(moment.getHours())}${pad(moment.getMinutes())}${pad(moment.getSeconds())}`;
}

/** @returns whether the thought is the one the identity names */
function isIdentity(thought: any, identity: Identity): boolean {
  return ((thought.stamp && thought.stamp.written) || null) === identity.written && thought.text === identity.words;
}

/** @returns the thought a place names, with its day and where it sits on this page now, or null. A place with an
 * identity is found by it: at its own position when it still is that thought, else the one thought on the page that is
 * (none, or more than one, is no match). A place without one is found by position. */
function findThought(page: any, place: Place): Found | null {
  const day = page.days[place.day];
  const thought = day ? getThoughts(day)[place.thought] : undefined;
  const { identity } = place;
  const here = { day: place.day, thought: place.thought };
  if (!identity) return thought ? { day, thought, place: here } : null;
  if (thought && isIdentity(thought, identity)) return { day, thought, place: here };
  const matches: Found[] = [];
  page.days.forEach((each: any, dayIndex: number) =>
    getThoughts(each).forEach((candidate: any, thoughtIndex: number) => {
      if (isIdentity(candidate, identity))
        matches.push({ day: each, thought: candidate, place: { day: dayIndex, thought: thoughtIndex } });
    })
  );
  return matches.length === 1 ? matches[0] : null;
}

/** @returns the day with a line end on its last line, so a line can follow it */
function closeDay(day: any): any {
  const last = day.items[day.items.length - 1];
  if (!last) return day.heading !== null ? { ...day, heading: closeText(day.heading) } : day;
  const lines = last.lines.slice();
  lines[lines.length - 1] = closeText(lines[lines.length - 1]);
  return { ...day, items: [...day.items.slice(0, -1), { ...last, lines }] };
}

/** @returns the page with a new day holding the thought, placed above the first dated day (the newest on top) */
function addNewDayOnTop(
  page: any,
  entry: { date: string; text: string; stamp: object; subs?: { text: string; depth: number }[] },
  atIndex?: number
): any {
  const fresh = appendThought({ days: [] }, { date: entry.date, text: entry.text, subs: entry.subs }, entry.stamp)
    .days[0];
  const firstDated = page.days.findIndex((day: any) => day.date !== null);
  const index = atIndex ?? (firstDated < 0 ? page.days.length : firstDated);
  const blank = { kind: 'text', lines: ['\n'] };
  const before = page.days.slice(0, index).map((day: any, position: number) => {
    if (position !== index - 1) return day;
    const closed = closeDay(day);
    // a day placed last (an earlier day than all on the page) gets the blank line that separates days
    return index === page.days.length && day.date !== null ? { ...closed, items: [...closed.items, blank] } : closed;
  });
  const after = page.days.slice(index);
  const placed = after.length ? { ...fresh, items: [...fresh.items, blank] } : fresh;
  return { days: [...before, placed, ...after] };
}

/** @returns where a day for `date` goes so the dated days stay newest first: before the first dated day that is older
 * (the end of the page when none is) */
function getDayIndexFor(page: any, date: string): number {
  const older = page.days.findIndex((day: any) => day.date !== null && day.date < date);
  return older < 0 ? page.days.length : older;
}

/** @returns the thought as markdown bullets (the thought, then its sub-bullets, two spaces a level); a label is the tag
 * at the end of the first line, and a Todo is a checkbox, so intake can file by it */
function getBulletText(thought: any): string {
  // (a thought swiped in on the phone keeps its stamp as hidden text on its line: it is not part of the words)
  return thought.points
    .map((point: any, index: number) => {
      const words = splitStamp(point.text).text.trim();
      const text = index === 0 ? joinLabel({ text: words, label: thought.label || null, done: thought.done }) : words;
      return `${'  '.repeat(point.depth)}- ${text}`;
    })
    .join('\n');
}

/** @returns the month file's text with the let-go thought added, under its day heading when it has one */
function getLetGoText(existing: string, day: any, thought: any): string {
  let text = closeText(existing);
  const lastDay = readPage(existing).days.slice(-1)[0];
  if (day.date && !(lastDay && lastDay.date === day.date)) text += `${text ? '\n' : ''}## ${day.date}\n`;
  return text + closeText(thought.lines.join(''));
}

if (typeof module !== 'undefined') {
  module.exports = {
    closeText,
    getLocalDay,
    getFileStamp,
    findThought,
    addNewDayOnTop,
    getDayIndexFor,
    getBulletText,
    getLetGoText
  };
}
