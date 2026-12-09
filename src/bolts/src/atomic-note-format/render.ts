// caps: none
// Bolts (pure): a new Zettel note and a new Source note as text, byte for byte what dev/engine/zk.py writes
// (render_zettel, render_source). Dates are text: "2026-10-05" and "2026-10-05T18:45:00".
// renderZettel({body, aliases, links, sourceName, date, topics}) -> the note text
// renderSource({fileName, recorded, durationSeconds, transcript, results, kind, topics}) -> the note text; results is
//   null (still processing), [] (nothing kept) or [{note, action}] with action "new" or anything else (updated);
//   kind "note" is a typed text, anything else (the default, "audio") a recording
// Tested in Node (test/atomic-note-format/render.test.js).
const { joinFrontMatter } = require('./front-matter.ts');
const { makeYamlDate } = require('./yaml-value.ts');
const { stripSpace, roundHalfToEven } = require('./py-text.ts');

const SECONDS_PER_MINUTE = 60;
const DATE_LENGTH = 10;
const TIME_AT = DATE_LENGTH + 1;
const TIME_LENGTH = 5;

type ZettelParts = {
  body: string;
  aliases: string[];
  links: string[];
  sourceName: string;
  date: string;
  topics?: string[] | null;
};
type SourceResult = { note: string; action: string };
type SourceParts = {
  fileName: string;
  recorded: string;
  durationSeconds?: number | null;
  transcript: string;
  results: SourceResult[] | null;
  kind?: string;
  topics?: string[] | null;
};

function renderZettel(parts: ZettelParts): string {
  const meta: Record<string, unknown> = {};
  if (parts.aliases.length) meta.aliases = parts.aliases;
  meta.tags = ['zettel', ...(parts.topics || [])];
  meta.cssclasses = ['zettel']; // picks up the Zettel Journal snippet in the vault
  meta.created = makeYamlDate(parts.date);
  const lines = [stripSpace(parts.body), ''];
  if (parts.links.length) lines.push('## Related', ...parts.links.map((name) => `- [[${name}]]`), '');
  lines.push('## Log', `- ${parts.date} · created from [[${parts.sourceName}]]`);
  return joinFrontMatter(meta, `${lines.join('\n')}\n`);
}

/** The "## Notes from this ..." lines: one per note, in the order first seen, "new" or "updated". */
function listSourceResults(results: SourceResult[] | null, isOwnText: boolean): string[] {
  const lines = [isOwnText ? '## Notes from this text' : '## Notes from this recording'];
  if (results === null) return [...lines, '_Still processing._'];
  if (results.length === 0) return [...lines, '_Nothing worth keeping was found._'];
  const firstAction = new Map<string, string>();
  for (const result of results) if (!firstAction.has(result.note)) firstAction.set(result.note, result.action);
  firstAction.forEach((action, name) => lines.push(`- [[${name}]] (${action === 'new' ? 'new' : 'updated'})`));
  return lines;
}

function renderSource(parts: SourceParts): string {
  const isOwnText = parts.kind === 'note';
  const meta: Record<string, unknown> = {
    type: 'source',
    recorded: makeYamlDate(parts.recorded.slice(0, DATE_LENGTH)),
    time: parts.recorded.slice(TIME_AT, TIME_AT + TIME_LENGTH),
    file: parts.fileName
  };
  if (parts.durationSeconds) {
    meta.duration_min = Math.max(1, roundHalfToEven(parts.durationSeconds / SECONDS_PER_MINUTE));
  }
  meta.tags = ['source', ...(parts.topics || [])];
  const lines = listSourceResults(parts.results, isOwnText);
  lines.push('', isOwnText ? '## Text' : '## Transcript', stripSpace(parts.transcript), '');
  return joinFrontMatter(meta, lines.join('\n'));
}

if (typeof module !== 'undefined') module.exports = { renderZettel, renderSource };
