// caps: none
// Bolts (thin wrapper over the vault adapter and the notes index): Check links and Link notes that have none. Ports
// Pipeline.lint of dev/engine/zk.py: every note should link to another real note. A link is working when its target is
// the title or an alias of a note, and that note is not the note itself. With `isFix` each note without a working link
// gets one line under "## Related" to its nearest note (never anything else rewritten); a note with nothing close
// enough is left as it is and said so.
// checkNoteLinks({ adapter, notesFolder, knownFolders?, index, isFix }) -> { total, dead, orphans, lines }
//   orphans: [{ rel, name, nearest: { name, score } | null, isFixed }]; lines: the report, one string each
//   knownFolders: other folders whose note names also make a link work (the sources folder), as the engine counts every
//   note of the vault
// Tested in Node (test/atomic-maintenance/lint-links.test.js).
const { splitFrontMatter, getLinkTargets } = require('../atomic-note-format/front-matter.ts');
const { addToSection } = require('../atomic-note-format/note-text.ts');
const { normaliseNoteText } = require('../atomic-note-format/merge.ts');
const { listNoteFiles } = require('../atomic-index/index-files.ts');
const { getStem } = require('../atomic-place/decide-place.ts');

const SCORE_PLACES = 2;

type Orphan = { rel: string; name: string; nearest: { name: string; score: number } | null; isFixed: boolean };

/** The lower-case names of the notes in the known folders (the engine counts every note of the vault). */
async function readKnownNames(adapter: any, folders: string[]): Promise<Set<string>> {
  const names = new Set<string>();
  for (const folder of folders) {
    for (const rel of await listNoteFiles(adapter, folder)) names.add(getStem(rel).toLowerCase());
  }
  return names;
}

/** What one note's links look like: how many are dead and whether any works (not the note itself). */
function readLinks(body: string, rel: string, context: { index: any; known: Set<string> }) {
  const own = getStem(rel).toLowerCase();
  const targets: string[] = getLinkTargets(body).map((target: string) => target.toLowerCase());
  const isThere = (target: string): boolean => context.index.lookup(target) !== null || context.known.has(target);
  return {
    dead: targets.filter((target) => !isThere(target)).length,
    isWorking: targets.some((target) => isThere(target) && target !== own && context.index.lookup(target) !== rel)
  };
}

async function findNearest(rel: string, index: any): Promise<Orphan['nearest']> {
  const hits = await index.search({ text: index.shown(rel) || getStem(rel) }, 1, { exclude: [rel] });
  return hits.length ? { name: getStem(hits[0].rel), score: hits[0].score } : null;
}

async function linkToNearest(rel: string, nearestName: string, options: { adapter: any; index: any }) {
  const text = normaliseNoteText(await options.adapter.read(rel));
  const { body, raw } = splitFrontMatter(text);
  const linked = raw + addToSection(body, { heading: 'Related', before: 'Log' }, `- [[${nearestName}]]`);
  await options.adapter.write(rel, linked);
  await options.index.put(rel, linked);
}

function getOrphanLine(orphan: Orphan, isFix: boolean): string {
  if (!orphan.nearest) return `${orphan.name}: no other note close enough to link to yet`;
  const score = orphan.nearest.score.toFixed(SCORE_PLACES);
  if (orphan.isFixed) return `${orphan.name} -> linked to [[${orphan.nearest.name}]] (${score})`;
  return isFix ? `${orphan.name}: could not link` : `${orphan.name} (nearest: ${orphan.nearest.name}, ${score})`;
}

async function checkNoteLinks(options: {
  adapter: any;
  notesFolder: string;
  knownFolders?: string[];
  index: any;
  isFix: boolean;
}) {
  const { adapter, index, isFix } = options;
  await index.sync();
  const files: string[] = await listNoteFiles(adapter, options.notesFolder);
  const known = await readKnownNames(adapter, options.knownFolders || []);
  const orphans: Orphan[] = [];
  let dead = 0;
  for (const rel of files) {
    const { body } = splitFrontMatter(normaliseNoteText(await adapter.read(rel)));
    const links = readLinks(body, rel, { index, known });
    dead += links.dead;
    if (links.isWorking) continue;
    const nearest = await findNearest(rel, index);
    const isFixed = Boolean(isFix && nearest);
    if (isFixed && nearest) await linkToNearest(rel, nearest.name, { adapter, index });
    orphans.push({ rel, name: getStem(rel), nearest, isFixed });
  }
  const lines = [`${files.length} notes, ${orphans.length} without a working link, ${dead} dead link(s)`];
  lines.push(...orphans.map((orphan) => getOrphanLine(orphan, isFix)));
  if (orphans.length && !isFix) lines.push('Use "Link notes that have none" to link each one to its nearest note.');
  return { total: files.length, dead, orphans, lines };
}

if (typeof module !== 'undefined') module.exports = { checkNoteLinks };
