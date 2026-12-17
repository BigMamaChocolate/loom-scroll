// caps: none
// Shuttle (mapping): cuts a thought's words into the marks Obsidian's toolbar makes: **bold**, *italic*
// (or _italic_), ~~strikethrough~~, ==highlight== and `inline code`, nested (a bold word with an italic one inside).
// Pure, no screen. A mark that is not balanced (an opening with no closing, a star with a space after it) is left as
// typed. The words are never changed: a cut only says where each mark starts and ends. Links and pictures are cut out
// first by the caller (scratch-page-paste.ts), so a mark can hold one. Tested in Node:
// test/home/scratch-inline-marks.test.js. getMarkNodes(words) -> [{ kind: 'text', text } | { kind: 'mark', style,
// children: [...] }]

type MarkStyle = 'bold' | 'italic' | 'strike' | 'highlight' | 'code';
type MarkNode = { kind: 'text'; text: string } | { kind: 'mark'; style: MarkStyle; children: MarkNode[] };
type Open = { style: MarkStyle; mark: string; end: number; content: string };

const BOLD = '**';
const STRIKE = '~~';
const HIGHLIGHT = '==';
const STAR = '*';
const UNDERSCORE = '_';
const BACKTICK = '`';
const DOUBLES: Array<{ mark: string; style: MarkStyle }> = [
  { mark: BOLD, style: 'bold' },
  { mark: STRIKE, style: 'strike' },
  { mark: HIGHLIGHT, style: 'highlight' }
];
const MARK_AND_A_LETTER = 2; // (a one-character mark has at least one letter inside it: the closing is after that)
const WORD_CHARACTER = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

const isSpace = (character: string | undefined): boolean => character === undefined || SPACE.test(character);
const isWord = (character: string | undefined): boolean => character !== undefined && WORD_CHARACTER.test(character);

/** @returns where the closing of a two-character mark starts (the last two of a run of its character), or -1 */
function findDoubleEnd(words: string, mark: string, from: number): number {
  for (let index = words.indexOf(mark, from); index !== -1; index = words.indexOf(mark, index + 1)) {
    if (isSpace(words[index - 1])) continue;
    let end = index;
    while (words[end + mark.length] === mark[0]) end += 1; // (the last two of ***: the closing of **...*)
    return end;
  }
  return -1;
}

/** @returns where the closing of a one-character mark (a star or an underscore) is, or -1 */
function findSingleEnd(words: string, mark: string, from: number): number {
  for (let index = words.indexOf(mark, from); index !== -1; index = words.indexOf(mark, index + 1)) {
    if (isSpace(words[index - 1]) || words[index - 1] === mark || words[index + 1] === mark) continue;
    if (mark === UNDERSCORE && isWord(words[index + 1])) continue; // (snake_case is not italic)
    return index;
  }
  return -1;
}

/** @returns the mark that opens at `at` (with where it closes), or null when none opens there or it is not balanced */
function readOpen(words: string, index: number): Open | null {
  const first = words[index];
  if (first === BACKTICK) {
    const end = words.indexOf(BACKTICK, index + 1);
    return end > index + 1 ? { style: 'code', mark: BACKTICK, end, content: words.slice(index + 1, end) } : null;
  }
  const double = DOUBLES.find((each) => words.startsWith(each.mark, index));
  if (double) {
    const start = index + double.mark.length;
    const end = isSpace(words[start]) ? -1 : findDoubleEnd(words, double.mark, start + 1);
    return end === -1 ? null : { style: double.style, mark: double.mark, end, content: words.slice(start, end) };
  }
  const isItalic = first === STAR || (first === UNDERSCORE && !isWord(words[index - 1]));
  if (!isItalic || isSpace(words[index + 1]) || words[index + 1] === first) return null;
  const end = findSingleEnd(words, first, index + MARK_AND_A_LETTER);
  return end === -1 ? null : { style: 'italic', mark: first, end, content: words.slice(index + 1, end) };
}

/** @returns how many characters to pass when no mark opens at `at`: a two-character mark is passed whole, so **a* is
 * not read as a star and an italic */
function getUnopenedLength(words: string, index: number): number {
  const double = DOUBLES.find((each) => words.startsWith(each.mark, index));
  return double ? double.mark.length : 1;
}

/** Adds words to the end of the nodes (to the last text node when there is one). */
function addText(nodes: MarkNode[], text: string): void {
  const last = nodes[nodes.length - 1];
  if (last && last.kind === 'text') last.text += text;
  else nodes.push({ kind: 'text', text });
}

/** @returns the words cut into text and marks (a mark's own words are cut again, except in inline code) */
function getMarkNodes(words: string): MarkNode[] {
  const nodes: MarkNode[] = [];
  let index = 0;
  while (index < words.length) {
    const open = readOpen(words, index);
    if (!open) {
      const skipped = getUnopenedLength(words, index);
      addText(nodes, words.slice(index, index + skipped));
      index += skipped;
      continue;
    }
    const inner: MarkNode[] =
      open.style === 'code' ? [{ kind: 'text', text: open.content }] : getMarkNodes(open.content);
    nodes.push({ kind: 'mark', style: open.style, children: inner });
    index = open.end + open.mark.length;
  }
  return nodes;
}

if (typeof module !== 'undefined') module.exports = { getMarkNodes };
