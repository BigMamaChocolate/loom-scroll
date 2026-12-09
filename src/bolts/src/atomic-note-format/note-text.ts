// caps: none
// Bolts (pure): the body of a note. Ports add_to_section, semantic_text and note_text of dev/engine/zk.py.
// addToSection(body, {heading, before?}, entry) -> body with `entry` at the end of the "## heading" section (made
//   when missing, in front of "## before" when that exists, else at the end)
// getSemanticText(body) -> the part that carries meaning: no Related list, no Log bookkeeping, links as their names
// getNoteText(title, aliases, body) -> what gets embedded and shown to the judge (at most 6000 characters)
// Tested in Node (test/atomic-note-format/note-text.test.js).
const { PY_SPACE_CLASS, stripSpace, takeChars } = require('./py-text.ts');

const HEADING = new RegExp(`^#{1,2} +([^\\n]*?)${PY_SPACE_CLASS}*$`);
const WIKILINK_PARTS = /\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]/g;
const LOG_LINE = new RegExp(`^- [0-9]{4}-[0-9]{2}-[0-9]{2}\\b[^\\n]*?\\]\\]:${PY_SPACE_CLASS}*([^\\n]+)$`);
const BODY_BLANK_RUNS = /\n{3,}/g;
const NOTE_TEXT_LENGTH = 6000;

function findHeadingLine(lines: string[], name: string): number {
  const wanted = `## ${name}`.toLowerCase();
  return lines.findIndex((line) => stripSpace(line).toLowerCase() === wanted);
}

/** Where the section that starts at `start` ends: the next # or ## heading, minus the blank lines before it. */
function findSectionEnd(lines: string[], start: number): number {
  let end = lines.findIndex((line, index) => index > start && HEADING.test(line));
  if (end < 0) end = lines.length;
  while (end > start + 1 && !stripSpace(lines[end - 1])) end--;
  return end;
}

function addToSection(body: string, section: { heading: string; before?: string | null }, entry: string): string {
  const { heading, before } = section;
  const lines = stripSpace(body) ? body.replace(/\n+$/, '').split('\n') : [];
  const start = findHeadingLine(lines, heading);
  if (start >= 0) {
    lines.splice(findSectionEnd(lines, start), 0, entry);
    return `${lines.join('\n')}\n`;
  }
  const block = [`## ${heading}`, entry];
  const insertAt = before ? findHeadingLine(lines, before) : -1;
  if (insertAt < 0) return `${[...lines, ...(lines.length ? [''] : []), ...block].join('\n')}\n`;
  const head = lines.slice(0, insertAt);
  while (head.length && !stripSpace(head[head.length - 1])) head.pop();
  return `${[...head, ...(head.length ? [''] : []), ...block, '', ...lines.slice(insertAt)].join('\n')}\n`;
}

function getSemanticText(body: string): string {
  const kept: string[] = [];
  let section = '';
  for (const line of body.split('\n')) {
    const heading = HEADING.exec(line);
    if (heading) {
      section = heading[1].toLowerCase();
    } else if (section === 'log') {
      const info = LOG_LINE.exec(line);
      if (info) kept.push(info[1]);
    } else if (section !== 'related') {
      kept.push(line);
    }
  }
  const plain = kept
    .join('\n')
    .replace(WIKILINK_PARTS, (whole: string, target: string) => target.split('/').pop() ?? '');
  return stripSpace(plain.replace(BODY_BLANK_RUNS, '\n\n'));
}

function getNoteText(title: string, aliases: string[], body: string): string {
  const head = title + (aliases.length ? `\nAlso called: ${aliases.join(', ')}` : '');
  return takeChars(`${head}\n${getSemanticText(body)}`, NOTE_TEXT_LENGTH);
}

if (typeof module !== 'undefined') module.exports = { addToSection, getSemanticText, getNoteText };
