// caps: none
// Bolts (thin wrapper over the vault adapter and the chosen AI): place one idea. Ports _place of dev/engine/zk.py:
// search the index, show the near notes to the judge (getVerdict), decide (getPlacement), then write: merge into the
// note (aliases, links, one dated log line, nothing already there rewritten) or make a new note. A dry run does the
// same thinking and writes nothing (it does not see the notes earlier ideas of the same run would have made).
// placeIdea(idea, context) -> { title, action: 'new' | 'merged', note, links, sim, reason, added }
//   context: { adapter, index, chatJson, embed, settings, takenNames, sourceName, date, topics, isDry }
// Tested in Node through the filer (test/atomic-filer/integrate-file.test.js).
const { getNoteText } = require('../atomic-note-format/note-text.ts');
const { cleanAliases, toOneLine } = require('../atomic-note-format/clean-text.ts');
const { getSafeName, getUniqueName } = require('../atomic-note-format/names.ts');
const { renderZettel } = require('../atomic-note-format/render.ts');
const { mergeIntoNote } = require('../atomic-note-format/merge.ts');
const { getVerdict } = require('../atomic-judge/get-verdict.ts');
const { getFloors } = require('../atomic-place/place-floors.ts');
const { pickShown } = require('../atomic-place/pick-shown.ts');
const { getPlacement, getStem } = require('../atomic-place/decide-place.ts');
const { ensureFolder } = require('../atomic-index/index-files.ts');

const TOP_HITS = 5;
const NO_VERDICT = { decision: 'new', same_as: 0, related: [] as number[], new_information: '', reason: '' };

type Idea = { title: string; body: string; aliases: string[] };

/** The exact-title or alias match the judge must see, with the score it has against this idea. */
function getExact(idea: Idea, search: { vector: ArrayLike<number> | null; hits: any[] }, context: any) {
  const rel: string | null = context.index.lookup(idea.title);
  if (!rel) return null;
  const hit = search.hits.find((candidate) => candidate.rel === rel);
  const sim = hit ? hit.score : search.vector ? context.index.sim(rel, search.vector) : null;
  return { rel, text: context.index.shown(rel) || '', score: sim === null || sim === undefined ? 1 : sim };
}

/** What the judge says about the near notes (asked once, even when the decision is made again). */
async function askJudge(found: any, context: any) {
  const { idea, hits, exact } = found;
  const floors = getFloors(hits.length ? hits[0].scale : context.index.scale(), context.settings);
  const shown = pickShown({ hits, exact, candidateFloor: floors.candidate });
  if (!shown.length) return { floors, shown, verdict: NO_VERDICT };
  const list = shown.map((note: any) => ({ rel: note.rel, text: context.index.shown(note.rel) || '' }));
  const verdict = await getVerdict(idea, list, { chatJson: context.chatJson, style: context.settings.mergeStyle });
  return { floors, shown, verdict };
}

/** @param {object} found idea, hits, exact, vanished (rels known to be gone) */
function getDecision(found: any, judged: any) {
  const { idea, hits, exact, vanished } = found;
  return getPlacement({ idea, hits, exact, ...judged, vanished });
}

async function writeMerge(idea: Idea, decision: any, context: any) {
  const text: string = await context.adapter.read(decision.target);
  const name = getStem(decision.target);
  const merged = mergeIntoNote({
    text,
    title: name,
    info: decision.info,
    aliases: cleanAliases(name, [idea.title, ...idea.aliases]),
    links: decision.links,
    sourceName: context.sourceName,
    date: context.date
  });
  if (merged !== text) await context.adapter.write(decision.target, merged);
  await context.index.put(decision.target, merged);
  return name;
}

/** @param {object} made the idea, its decision and its vector */
async function writeNew(made: any, context: any) {
  const { idea, decision, vector } = made;
  const name = getUniqueName(getSafeName(idea.title), context.takenNames);
  context.takenNames.add(name.toLowerCase());
  if (context.isDry) return name;
  const folder: string = context.settings.notesFolder;
  const rel = folder && folder !== '.' ? `${folder}/${name}.md` : `${name}.md`;
  const text = renderZettel({
    body: idea.body,
    aliases: idea.aliases,
    links: decision.links,
    sourceName: context.sourceName,
    date: context.date,
    topics: context.topics
  });
  await ensureFolder(context.adapter, folder);
  await context.adapter.write(rel, text);
  await context.index.put(rel, text, vector || undefined);
  return name;
}

async function writeDecision(made: any, context: any): Promise<string> {
  const { idea, decision } = made;
  if (!decision.target) return writeNew(made, context);
  return context.isDry ? getStem(decision.target) : writeMerge(idea, decision, context);
}

async function placeIdea(idea: Idea, vector: ArrayLike<number> | null, context: any) {
  const query = { text: getNoteText(idea.title, idea.aliases, idea.body), vector: vector || undefined };
  // the tuning slider's topK; TOP_HITS when it is unset or not a number
  const topHits = Number(context.settings.topK) || TOP_HITS;
  const hits = await context.index.search(query, topHits);
  const exact = getExact(idea, { vector, hits }, context);
  const judged = await askJudge({ idea, hits, exact }, context);
  let decision = getDecision({ idea, hits, exact, vanished: [] }, judged);
  if (decision.target && !context.isDry && !(await context.adapter.exists(decision.target))) {
    const vanished = [decision.target]; // it vanished while we worked: file the idea as new
    decision = getDecision({ idea, hits, exact, vanished }, judged);
  }
  const note = await writeDecision({ idea, decision, vector }, context);
  const action = decision.target ? 'merged' : 'new';
  const added = toOneLine(decision.info);
  return { title: idea.title, action, note, links: decision.links, sim: decision.sim, reason: decision.reason, added };
}

if (typeof module !== 'undefined') module.exports = { placeIdea };
