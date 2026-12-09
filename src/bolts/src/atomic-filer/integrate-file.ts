// caps: none
// Bolts (thin wrapper over the vault adapter and the chosen AI): file one inbox note. Ports _integrate and
// _finish_file of dev/engine/zk.py for typed notes. The Source note is written first ("_Still processing._") so the
// text is safe whatever fails later; the ideas are found once and kept; each idea is placed with the progress saved,
// so a crash resumes at the next idea; the Source note is rewritten with its note list; the file goes to Obsidian's
// trash (it can be taken back). A dry run (Preview) reads and thinks the same and writes nothing, the Source note
// included.
// placeInboxFile(file, content, context) -> [placement] (the ideas placed in THIS run)
//   file: { path, name, mtime }; content: { text, topics, hash } from readInboxFile
//   context: { adapter, trash, index, chatJson, embed, settings, state, takenNames, isDry }
// Tested in Node through the filer (test/atomic-filer/integrate-file.test.js).
const { getIdeas } = require('../atomic-split/get-ideas.ts');
const { getNoteText } = require('../atomic-note-format/note-text.ts');
const { getSourceLabel, getUniqueName } = require('../atomic-note-format/names.ts');
const { renderSource } = require('../atomic-note-format/render.ts');
const { ensureFolder } = require('../atomic-index/index-files.ts');
const { placeIdea } = require('./place-idea.ts');
const { getFileStamp } = require('./read-inbox-file.ts');

/** The vector of a text, or null when no embedder answers (then words do the searching). */
async function tryEmbed(embed: any, text: string): Promise<ArrayLike<number> | null> {
  try {
    const vectors = await embed([text]);
    return Array.isArray(vectors) && vectors.length === 1 ? vectors[0] : null;
  } catch (error) {
    return null;
  }
}

async function writeSource(context: any, source: { path: string; parts: any }, results: any[] | null): Promise<void> {
  await ensureFolder(context.adapter, context.settings.sourcesFolder);
  await context.adapter.write(source.path, renderSource({ ...source.parts, results }));
}

/** @param {object} note the inbox file and its content; rec: its saved progress */
async function findIdeas(note: { file: any; content: any; rec: any }, context: any) {
  const { file, content, rec } = note;
  if (rec.candidates) return rec.candidates;
  const written = new Date(file.mtime);
  const ideas = await getIdeas(content.text, { written, chatJson: context.chatJson });
  if (!context.isDry) {
    context.state.set(content.hash, { candidates: ideas, done: 0, results: [], status: 'extracted' });
    await context.state.save();
  }
  return ideas;
}

async function placeInboxFile(file: any, content: any, context: any) {
  const { state, takenNames, isDry, settings } = context;
  const rec = state.get(content.hash) || {};
  const stamp = getFileStamp(file.mtime);
  const label = `${stamp.date} ${stamp.time} ${getSourceLabel(file.name)}`;
  const sourceName: string = rec.sourceNote || getUniqueName(label, takenNames);
  takenNames.add(sourceName.toLowerCase());
  const sourcePath = `${settings.sourcesFolder}/${sourceName}.md`;
  const parts = {
    fileName: file.name,
    recorded: stamp.iso,
    durationSeconds: null as number | null,
    transcript: content.text,
    kind: 'note',
    topics: content.topics
  };
  const source = { path: sourcePath, parts };
  if (!isDry && !rec.sourceNote) {
    await writeSource(context, source, null);
    state.set(content.hash, { name: file.name, sourceNote: sourceName, status: 'new', candidates: null });
    await state.save();
  }
  const ideas = await findIdeas({ file, content, rec }, context);
  const done: number = rec.done || 0;
  const results: any[] = [...(rec.results || [])];
  const placements: any[] = [];
  const placeContext = { ...context, sourceName, date: stamp.date, topics: content.topics };
  for (const [offset, idea] of ideas.slice(done).entries()) {
    const text = getNoteText(idea.title, idea.aliases, idea.body);
    const vector = context.index.scale() === 'vector' ? await tryEmbed(context.embed, text) : null;
    const placement = await placeIdea(idea, vector, placeContext);
    placements.push(placement);
    results.push({ note: placement.note, action: placement.action });
    if (isDry) continue;
    state.set(content.hash, { done: done + offset + 1, results });
    await state.save();
  }
  if (isDry) return placements;
  await writeSource(context, source, results);
  state.set(content.hash, { status: 'done', text: '', candidates: null });
  await state.save();
  await context.trash(file.path);
  await context.index.flush();
  return placements;
}

if (typeof module !== 'undefined') module.exports = { placeInboxFile };
