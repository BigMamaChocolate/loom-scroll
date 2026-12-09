// caps: none
// Bolts (pure): the "## Summary" section of a note.
// getHasSummary(text) -> true when the note has a `## Summary` heading of its own.
// getSummaryAtEnd(text, lines) -> the note with the lines as Summary bullets after everything (a liked-video note).
// getSummaryAtTop(text, lines) -> the same right after the properties, before the body (a clipping).
// An older Summary section (its heading and the lines up to the next blank line or heading) is replaced where it
// stands, so writing the same lines twice changes nothing. Everything else is kept byte for byte, and CRLF notes stay
// CRLF. No lines: the note as it was.
// Tested in Node (test/clip-summary-section/clip-summary-section.test.js).
const { getFrontMatter } = require('../note-text/note-text.ts');
const HEADING = '## Summary';
const SUMMARY_LINE = /^##[ \t]+Summary[ \t]*$/;
const ANY_HEADING = /^#{1,6}[ \t]+\S/;
const FENCE_STYLE = 'clip';
const TRAILING_BREAKS = /(?:\r?\n)+$/;
const BLANK_LINE_TAIL = 2;

const getEol = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
const getBlock = (lines: string[]): string[] => [HEADING, ...lines.map((line) => `- ${line}`)];
const getHasSummary = (text: string): boolean =>
  String(text || '')
    .split(/\r?\n/)
    .some((line) => SUMMARY_LINE.test(line));

/** How many line breaks end the text (2 or more counts as 2: a blank line already stands before what follows). */
function getTailBreaks(text: string): number {
  const tail = TRAILING_BREAKS.exec(text);
  return Math.min(tail ? tail[0].split('\n').length - 1 : 0, BLANK_LINE_TAIL);
}

/** The text with the existing Summary section swapped for the new one. */
function getReplaced(text: string, lines: string[]): string {
  const all = text.split(/\r?\n/);
  const start = all.findIndex((line) => SUMMARY_LINE.test(line));
  let end = start + 1;
  while (end < all.length && all[end].trim() !== '' && !ANY_HEADING.test(all[end])) end += 1;
  all.splice(start, end - start, ...getBlock(lines));
  return all.join(getEol(text));
}

function getSummaryAtEnd(text: string, lines: string[]): string {
  if (!lines.length) return text;
  if (getHasSummary(text)) return getReplaced(text, lines);
  const eol = getEol(text);
  return text + eol.repeat(BLANK_LINE_TAIL - getTailBreaks(text)) + getBlock(lines).join(eol) + eol;
}

function getSummaryAtTop(text: string, lines: string[]): string {
  if (!lines.length) return text;
  if (getHasSummary(text)) return getReplaced(text, lines);
  const eol = getEol(text);
  const front = getFrontMatter(text, FENCE_STYLE);
  const split = front ? front.block.length : 0;
  const head = text.slice(0, split);
  const rest = text.slice(split);
  const block = getBlock(lines).join(eol) + eol;
  return (head && !head.endsWith('\n') ? head + eol : head) + block + (rest ? eol + rest : '');
}

if (typeof module !== 'undefined') module.exports = { getHasSummary, getSummaryAtEnd, getSummaryAtTop };
