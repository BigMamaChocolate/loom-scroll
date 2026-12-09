// caps: none
// Bolts (pure): the snippet shown under a search hit. Ports _snippet of dev/engine/zk.py: the first words of the note's
// body from the text the index keeps (the title line and the "Also called:" line dropped), white space squeezed to
// single spaces, cut at 110 characters with an ellipsis.
// getSnippet(shownText, width = 110) -> string ('' when there is no body)
// Tested in Node (test/atomic-search/note-snippet.test.js).

const SNIPPET_WIDTH = 110;
const ALSO_CALLED = 'Also called:';

function getSnippet(shown: string | null, width: number = SNIPPET_WIDTH): string {
  if (!shown) return '';
  let lines = shown.split('\n').slice(1);
  if (lines.length && lines[0].startsWith(ALSO_CALLED)) lines = lines.slice(1);
  const text = lines.join(' ').split(/\s+/).filter(Boolean).join(' ');
  return text.length <= width ? text : `${text.slice(0, width - 1).trimEnd()}…`;
}

if (typeof module !== 'undefined') module.exports = { getSnippet };
