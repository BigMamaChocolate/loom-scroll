// caps: none
// Bolts (pure): splits long text into pieces of at most `maxWords` words, on blank lines where it can (on single line
// breaks when the text is one paragraph, and in the middle of a paragraph only when that alone is too long). Ports
// chunk_text of dev/engine/zk.py.
// chunkText(text, maxWords) -> the pieces, paragraphs inside a piece joined by a blank line
// Tested in Node (test/atomic-note-format/chunk.test.js).
const { PY_SPACE_CLASS, stripSpace, splitWords } = require('./py-text.ts');

const PARAGRAPH_BREAK = new RegExp(`\\n${PY_SPACE_CLASS}*\\n`);

function splitParagraphs(text: string): string[] {
  const trimAll = (parts: string[]): string[] => parts.map((part) => stripSpace(part)).filter((part) => part !== '');
  const paragraphs = trimAll(text.split(PARAGRAPH_BREAK));
  return paragraphs.length === 1 ? trimAll(text.split('\n')) : paragraphs;
}

/** Paragraphs that fit in `maxWords`, with any longer one cut by words. */
function cutLongParagraphs(paragraphs: string[], maxWords: number): string[] {
  const pieces: string[] = [];
  for (const paragraph of paragraphs) {
    const words = splitWords(paragraph);
    if (words.length <= maxWords) {
      pieces.push(paragraph);
      continue;
    }
    for (let first = 0; first < words.length; first += maxWords) {
      pieces.push(words.slice(first, first + maxWords).join(' '));
    }
  }
  return pieces;
}

function chunkText(text: string, maxWords: number): string[] {
  const limit = Math.max(1, maxWords);
  const chunks: string[] = [];
  let current: string[] = [];
  let count = 0;
  for (const piece of cutLongParagraphs(splitParagraphs(text), limit)) {
    const size = splitWords(piece).length;
    if (current.length && count + size > limit) {
      chunks.push(current.join('\n\n'));
      current = [];
      count = 0;
    }
    current.push(piece);
    count += size;
  }
  if (current.length) chunks.push(current.join('\n\n'));
  return chunks;
}

if (typeof module !== 'undefined') module.exports = { chunkText };
