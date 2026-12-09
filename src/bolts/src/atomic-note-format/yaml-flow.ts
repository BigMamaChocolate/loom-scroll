// caps: none
// Bolts (pure): cuts the inside of a YAML flow list or map ("a, 'b, c', [d, e]") into its items at the commas that are
// not inside quotes or inner brackets. An unclosed quote or bracket throws an Error.
// splitFlowItems(inside) -> the items, trimmed (a trailing comma adds none)
// Tested in Node (test/atomic-note-format/yaml-flow.test.js).
const OPENERS = '[{';
const CLOSERS = ']}';

/** +1 for an opening bracket, -1 for a closing one, else 0. */
function getDepthChange(character: string): number {
  if (OPENERS.includes(character)) return 1;
  return CLOSERS.includes(character) ? -1 : 0;
}

function splitFlowItems(inside: string): string[] {
  const items: string[] = [];
  let start = 0;
  let depth = 0;
  let quote = '';
  for (let position = 0; position < inside.length; position++) {
    const character = inside[position];
    if (quote) {
      quote = character === quote ? '' : quote;
      continue;
    }
    quote = character === '"' || character === "'" ? character : '';
    depth += getDepthChange(character);
    if (character === ',' && depth === 0) {
      items.push(inside.slice(start, position).trim());
      start = position + 1;
    }
  }
  if (quote || depth !== 0) throw new Error('unclosed flow');
  const last = inside.slice(start).trim();
  return last === '' ? items : [...items, last];
}

if (typeof module !== 'undefined') module.exports = { splitFlowItems };
