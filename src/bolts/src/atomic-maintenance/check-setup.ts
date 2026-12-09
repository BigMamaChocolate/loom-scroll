// caps: none
// Bolts (thin wrapper over the vault adapter, the index and the chosen AI): Check the setup. The smaller `doctor` of
// dev/engine/zk.py: the notes folder and the inbox folders are there (and how many files wait), the AI answers a
// one-line test, meaning search is on or it is words only, and how many notes the index holds. No GPU, Whisper or
// Python. It only reports: nothing blocks, nothing is changed, and it never throws. With the AI Off the test call is
// not made and the one Off line is shown.
// checkSetup({ adapter, settings, index, embed, chatJson, isOn }) -> { isOk, items: [{ isOk, text }], lines }
//   lines: "ok    <text>" or "FIX   <text>" per item; the sentences are draft words
// Tested in Node (test/atomic-maintenance/check-setup.test.js).
const { listNoteFiles } = require('../atomic-index/index-files.ts');
const { FILING_WAITS_WORDS, isOffError } = require('../atomic-filer/off-words.ts');

type Item = { isOk: boolean; text: string };

const AI_TEST = {
  system: 'You answer with JSON only.',
  user: 'Reply with ok set to true.',
  schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
  maxTokens: 20,
  temperature: 0
};

const getCountWords = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

async function checkNotesFolder(adapter: any, folder: string): Promise<Item> {
  if (!(await adapter.exists(folder))) return { isOk: false, text: `Notes folder not found: ${folder}` };
  const notes: string[] = await listNoteFiles(adapter, folder);
  return { isOk: true, text: `Notes folder: ${folder} (${getCountWords(notes.length, 'note', 'notes')})` };
}

async function checkInbox(adapter: any, folder: string): Promise<Item> {
  if (!(await adapter.exists(folder))) return { isOk: false, text: `Inbox folder not found: ${folder}` };
  const listing = await adapter.list(folder);
  const waiting = listing.files.filter((path: string) => !(path.split('/').pop() || '').startsWith('.')).length;
  const state = waiting ? `${getCountWords(waiting, 'file', 'files')} waiting` : 'nothing waiting';
  return { isOk: true, text: `Inbox: ${folder} (${state})` };
}

async function checkSources(adapter: any, folder: string): Promise<Item> {
  const isThere = await adapter.exists(folder);
  return { isOk: true, text: `Sources folder: ${folder}${isThere ? '' : ' (made when the first note is filed)'}` };
}

async function checkAi(options: { chatJson: any; isOn: () => boolean }): Promise<Item> {
  if (!options.isOn()) return { isOk: false, text: FILING_WAITS_WORDS };
  try {
    await options.chatJson(AI_TEST);
    return { isOk: true, text: 'The AI answered.' };
  } catch (error: any) {
    if (isOffError(error)) return { isOk: false, text: FILING_WAITS_WORDS };
    return { isOk: false, text: `The AI did not answer: ${(error && error.message) || String(error)}` };
  }
}

async function checkSearch(embed: any): Promise<Item> {
  try {
    const vectors = await embed(['test']);
    if (Array.isArray(vectors) && vectors.length === 1) {
      return { isOk: true, text: 'Search by meaning is on (embeddings answer here).' };
    }
  } catch (error) {
    // falls through to words
  }
  return { isOk: true, text: 'Search by words (no embeddings answer here, which is fine).' };
}

async function checkIndex(index: any): Promise<Item> {
  try {
    await index.sync();
  } catch (error: any) {
    return { isOk: false, text: `The index could not be read: ${(error && error.message) || String(error)}` };
  }
  return { isOk: true, text: `${getCountWords(index.size(), 'note', 'notes')} in the index` };
}

async function checkSetup(options: any) {
  const { adapter, settings } = options;
  const items: Item[] = [await checkNotesFolder(adapter, settings.notesFolder)];
  for (const folder of settings.inboxFolders) items.push(await checkInbox(adapter, folder));
  items.push(await checkSources(adapter, settings.sourcesFolder));
  items.push(await checkAi(options));
  items.push(await checkSearch(options.embed));
  items.push(await checkIndex(options.index));
  const lines = items.map((item) => `${item.isOk ? 'ok   ' : 'FIX  '} ${item.text}`);
  return { isOk: items.every((item) => item.isOk), items, lines };
}

if (typeof module !== 'undefined') module.exports = { checkSetup };
