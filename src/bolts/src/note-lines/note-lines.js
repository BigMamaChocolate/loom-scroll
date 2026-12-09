// caps: none
// Bolts (model) helper: a note's lines after its front matter.
// getLoomNoteLines(text) -> [{ number, text }]; `number` counts from 1 in the whole note (front matter included), so a
// quote can point at the right line. Blank lines are kept. A note that opens with --- but never closes it has no front
// matter.
const { getFrontMatterLineCount } = require('../note-text/note-text.ts');
const getLoomNoteLines = (text) => {
  const lines = String(text || '').split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  const first = getFrontMatterLineCount(lines, 'exact-opener');
  return lines.slice(first).map((line, position) => ({ number: first + position + 1, text: line }));
};

if (typeof module !== 'undefined') module.exports = { getLoomNoteLines };
