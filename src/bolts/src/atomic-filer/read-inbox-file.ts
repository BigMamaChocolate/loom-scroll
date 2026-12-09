// caps: none
// Bolts (thin wrapper over the vault adapter): read one inbox file the way _transcribe of dev/engine/zk.py reads a
// typed note. A .md loses its front matter (its topics go on, the other properties stay with the original file); a
// .txt is read as it is. A parked thought (`<stamp>-park.md`) also loses its last line when that is only #tags: they
// go on as topics. Line breaks are \n, no byte order mark. The hash is of the whole file, so the same content
// is filed once whatever its name.
// readInboxFile(adapter, path) -> { text, topics, hash }; throws "There is no text in it" for an empty note
// getFileStamp(mtimeMs) -> { iso, date, time }: the file's modified time in local time ("2026-10-05T18:45:00",
//   "2026-10-05", "1845"), what the engine calls `recorded`
// Tested in Node (test/atomic-filer/read-inbox-file.test.js).
const { splitFrontMatter } = require('../atomic-note-format/front-matter.ts');
const { getTopicsOf } = require('../atomic-note-format/clean-text.ts');
const { normaliseNoteText } = require('../atomic-note-format/merge.ts');
const { stripSpace } = require('../atomic-note-format/py-text.ts');
const { loomHash } = require('../hash/hash.ts');
const { isParkName, takeParkTags } = require('./park-note-tags.ts');

const PAD = 2;
const pad = (number: number): string => String(number).padStart(PAD, '0');

function getFileStamp(mtimeMs: number) {
  const moment = new Date(mtimeMs);
  const date = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  const clock = `${pad(moment.getHours())}:${pad(moment.getMinutes())}:${pad(moment.getSeconds())}`;
  return { iso: `${date}T${clock}`, date, time: `${pad(moment.getHours())}${pad(moment.getMinutes())}` };
}

async function readInboxFile(adapter: any, path: string) {
  const raw: string = await adapter.read(path);
  const hash = `${loomHash(raw)}:${raw.length}`;
  const normal = normaliseNoteText(raw);
  const isMarkdown = /\.md$/i.test(path);
  const split = isMarkdown ? splitFrontMatter(normal) : null;
  const body: string = split ? split.body : normal;
  const topics: string[] = split ? getTopicsOf(split.meta) : [];
  const parked = isMarkdown && isParkName(path) ? takeParkTags(body) : { text: body, tags: [] as string[] };
  const text = parked.text;
  for (const tag of getTopicsOf({ tags: parked.tags })) if (!topics.includes(tag)) topics.push(tag);
  if (!stripSpace(text)) throw new Error('There is no text in it (an empty file).');
  return { text, topics, hash };
}

if (typeof module !== 'undefined') module.exports = { readInboxFile, getFileStamp };
