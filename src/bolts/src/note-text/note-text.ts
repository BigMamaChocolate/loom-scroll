// caps: none
// Bolts (pure): the front-matter fence of a note (the --- block at the top) and the body after it. Several bolts read
// the fence a little differently (line ends, spaces after a fence, an empty block, what the closing fence eats), and
// each keeps its own way: a style names one of them, so a bolt picks its style and never copies the pattern.
// getFrontMatter(text, style) -> { block, inner, body } or null; block is the fence as written (so block + body is the
//   text again), inner is what lies between the fences, body is the rest
// getBodyAfterFrontMatter(text, style) -> the text without its block (the text itself when there is none)
// getFrontMatterLineCount(lines, style) -> how many leading lines are front matter, both fences included (0: none)
// Text styles (none of them reads a leading BOM; every block must open on the first characters of the text):
//   python  LF only, spaces after a fence, an empty block counts (the Python engine's split_frontmatter)
//   clip    LF or CRLF, spaces after the closing fence, an empty block is not one
//   link    LF only, the closing fence ends the block (its line break stays in the body)
//   question  LF or CRLF, the closing fence eats every blank line after it, an empty block is not one
//   person  LF or CRLF, the closing fence takes one line break, an empty block is not one
//   merge   like clip, and spaces are allowed after the opening fence too
//   scratch  LF or CRLF, nothing may follow the closing fence on its line (no spaces), an empty block is not one
//   capture  LF only, the closing fence ends its line or the text; the body is the rest after that line break
//   tags    LF or CRLF, spaces after the closing fence are in the block, its line break is not
//   ask     LF only, the closing fence takes one line break, an empty block is not one
//   pick    the lenient reading of a note's top (space after the opener, a closing line with spaces): a block ends
//           with the line break after the closing fence, so a closing fence of a CRLF note stays in the body, a closing
//           fence with no line break after it is no front matter, an empty block counts; inner starts at the
//           opener's line break
// Line styles:
//   exact-opener  the first line is exactly --- (no spaces or \r after it), the next line that is only --- (spaces
//                 allowed after it) closes it, an empty block counts, a block that never closes is no front matter
// Tested in Node (test/note-text/note-text.test.js).
interface FrontMatter {
  block: string;
  inner: string;
  body: string;
}

// a closing fence line of pick: --- and then only blank space up to the line end (or the end of the text)
const PICK_CLOSING = '---[^\\S\\n]*(?:\\n|$)';

// every pattern holds the text between the fences in group 1
const FENCES: Record<string, RegExp> = {
  // group 1 is empty or ends at a line break, so the closing fence always starts its own line
  python: /^---[ \t]*\n((?:[\s\S]*?\n)??)---[ \t]*(?:\n|(?![\s\S]))/,
  clip: /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/,
  link: /^---\n([\s\S]*?)\n---/,
  question: /^---\r?\n([\s\S]*?)\r?\n---\s*/,
  person: /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/,
  merge: /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/,
  scratch: /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/,
  capture: /^---\n([\s\S]*?)\n---(?:\n|(?![\s\S]))/,
  tags: /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?=\r?\n|$)/,
  ask: /^---\n([\s\S]*?)\n---\n?/,
  pick: new RegExp(
    '^(?=---\\s*\\n)---([\\s\\S]*?)(?:\\r\\n(?=' + PICK_CLOSING + ')|\\n(?=' + PICK_CLOSING + ')---[^\\n]*\\n)'
  )
};
const FENCE_LINE = /^---\s*$/;
const FENCE_LINE_TEXT = '---';
const LINE_STYLE_EXACT_OPENER = 'exact-opener';

function getFencePattern(style: string): RegExp {
  const pattern = FENCES[style];
  if (!pattern) throw new Error('note-text: no front-matter style "' + style + '"');
  return pattern;
}

function getFrontMatter(text: string, style: string): FrontMatter | null {
  const found = getFencePattern(style).exec(text);
  if (!found) return null;
  return { block: found[0], inner: found[1], body: text.slice(found[0].length) };
}

const getBodyAfterFrontMatter = (text: string, style: string): string => text.replace(getFencePattern(style), '');

function getFrontMatterLineCount(lines: string[], style: string): number {
  if (style !== LINE_STYLE_EXACT_OPENER) throw new Error('note-text: no front-matter line style "' + style + '"');
  if (lines[0] !== FENCE_LINE_TEXT) return 0;
  const close = lines.findIndex((line, position) => position > 0 && FENCE_LINE.test(line));
  return close > 0 ? close + 1 : 0;
}

if (typeof module !== 'undefined')
  module.exports = { getFrontMatter, getBodyAfterFrontMatter, getFrontMatterLineCount };
