// caps: none
// Bolts (pure): the words an AI-Off Home tag card shows from a note's text.
// getTagNoteText(text) -> { lines, heading, first, quote, paragraph }
//   lines = the body lines in plain words (no front matter, no heading mark, no emphasis or link marks, no line that
//   is only tags); heading = the first heading ('' when none); first = the first line that is not the heading; quote
//   = the first "> " line; paragraph = the lines of the first paragraph after the heading, joined by spaces.
// Tested in Node (test/tag-note-text/tag-note-text.test.js).

const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

const ONLY_TAGS = /^(?:#[\w/-]+\s*)+$/;
const CALLOUT = /^>\s*\[!/; // a callout's first line (> [!warning]): a box mark, not words
const HEADING = /^#{1,6}\s+/;
const QUOTE = /^>\s?/;
const WIKI = /\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g;
const LINK = /\[([^\]]*)\]\([^)]*\)/g;
const MARKS = /[*_`~]+/g;
const BULLET = /^(?:[-*+]\s+(?:\[.\]\s+)?|\d+\.\s+)/;

const getPlain = (line: string): string =>
  line.replace(WIKI, '$1').replace(LINK, '$1').replace(MARKS, '').replace(BULLET, '').trim();

function getTagNoteText(text: string) {
  const body: string = getBodyAfterFrontMatter(String(text || ''), 'person');
  const raw = body.split(/\r?\n/).map((line) => line.trim());
  const kept = raw.filter((line) => !ONLY_TAGS.test(line) && !CALLOUT.test(line));
  const lines = kept
    .filter(Boolean)
    .map((line) => getPlain(line.replace(HEADING, '').replace(QUOTE, '')))
    .filter(Boolean);
  const headingLine = kept.find((line) => HEADING.test(line));
  const heading = headingLine ? getPlain(headingLine.replace(HEADING, '')) : '';
  const quoteLine = kept.find((line) => QUOTE.test(line));
  const quote = quoteLine ? getPlain(quoteLine.replace(QUOTE, '')) : '';
  // the first paragraph: the first run of plain lines (no heading, no quote), up to a blank line
  const plain: string[] = [];
  for (const line of kept) {
    if (!line) {
      if (plain.length) break;
      continue;
    }
    if (HEADING.test(line) || QUOTE.test(line)) {
      if (plain.length) break;
      continue;
    }
    plain.push(getPlain(line));
  }
  const first = plain[0] ?? (lines.find((line) => line !== heading) || '');
  return { lines, heading, first, quote, paragraph: plain.filter(Boolean).join(' ') };
}

if (typeof module !== 'undefined') module.exports = { getTagNoteText };
