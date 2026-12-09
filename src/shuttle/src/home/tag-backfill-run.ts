// caps: notes-read, notes-write, local-model
// Shuttle (mapping): the file work of "Tag notes by topic". getProposedTopics reads every note once and lets the
// local model tag it freely, then merges those tags into a PROPOSED topic list (the user edits and approves it).
// makeTopicRows then gives each note 1-2 topics from the approved list only (the model's schema is an enum of the
// list), plus a type tag from the folder rules for a note that has no tag at all. writeApprovedTags writes what the
// user approved into `tags`. Nothing is written by suggesting. Tested on a fake app in Node
// (test/home/tag-backfill-run.test.js).
// getNoteTags(app, file)          the note's tags (properties and inline), without the #
// getVaultTags(app)               the tags already in the vault, most used first
// getProposedTopics(app, options) { topics, isOllamaDown }: options = { rules, askModel?, onProgress?(done, total),
//                                 folders? }
// makeTopicRows(app, options)     { rows, isOllamaDown }: options = { topics, rules, folders?, askModel?, onRows?,
//                                 onRow?, onDown? }   (folders = the folder-names table's names)

// writeApprovedTags(app, path, tags)  merges the tags into the note's `tags` property; true when it wrote
const { getIsModelDown, getIsAiOff } = require('../../../bolts/src/errors/errors.ts');
const { getRuleTags, getTagPrompt, getModelTags, getMergedTags, getNormalTags } = require('./tag-backfill.ts');
const { getTypeTags, getMergedTopics, getTopicPrompt, getTopicPicks, getHasTopic } = require('./topic-tags.ts');
const { getFolderNames, getAnyOfPattern } = require('../../../bolts/src/folder-names/folder-names.ts');

type NoteFile = { path: string };
type TagApp = {
  vault: {
    getMarkdownFiles: () => NoteFile[];
    cachedRead: (file: NoteFile) => Promise<string>;
    getAbstractFileByPath: (path: string) => NoteFile | null;
  };
  metadataCache: { getTags: () => Record<string, number>; getFileCache: (file: NoteFile) => any };
  fileManager: { processFrontMatter: (file: NoteFile, change: (data: any) => void) => Promise<void> };
};
type TagRow = {
  path: string;
  title: string;
  tags: string[];
  source: 'rule' | 'model' | 'none';
  status: 'pending' | 'approved' | 'skipped';
};
type AskModel = (request: any) => Promise<any>;
type Rule = { folder: string; tag: string };
const MODEL_MAX_TOKENS = 80;

// machine folders: hidden ones (.obsidian), underscore ones (_phone-inbox), the Inbox, the raw box the note engine
// reads (its name is the folder names' inboxRaw) and Attachments (the same ones the cards skip,
// vault-conventions-personal.ts)
const MACHINE_FOLDERS = /^[._]/;

const getNotes = (app: TagApp, folders?: unknown): NoteFile[] => {
  const names = getFolderNames(folders);
  const skipped = getAnyOfPattern([names.parkInbox, names.attachments, names.inboxRaw]);
  return app.vault.getMarkdownFiles().filter((file) => !MACHINE_FOLDERS.test(file.path) && !skipped.test(file.path));
};
const getTitleOf = (file: NoteFile): string => file.path.split('/').pop()!.replace(/\.md$/i, '');

function getNoteTags(app: TagApp, file: NoteFile): string[] {
  const cache = (app.metadataCache.getFileCache(file) || {}) as any;
  const inline = (cache.tags || []).map((entry: any) => entry.tag);
  const property = cache.frontmatter ? cache.frontmatter.tags : [];
  const listed = Array.isArray(property) ? property : String(property || '').split(/[\s,]+/);
  return getNormalTags([...listed, ...inline]);
}

/** The tags already in the vault (from the metadata cache), most used first, without the #. */
async function getVaultTags(app: TagApp): Promise<string[]> {
  const counts = app.metadataCache.getTags() || {};
  return Object.keys(counts)
    .sort((first, second) => counts[second] - counts[first])
    .map((tag) => tag.replace(/^#/, ''));
}

/** A model failure: down = the chosen AI could not be reached, or the AI is off (stop asking); anything else only skips
 * this note. */
const isDown = (error: unknown): boolean =>
  getIsModelDown(error) || getIsAiOff(error) || (!!error && (error as any).down === true);

async function getProposedTopics(
  app: TagApp,
  options: { rules: Rule[]; askModel?: AskModel; onProgress?: (done: number, total: number) => void; folders?: unknown }
): Promise<{ topics: string[]; isOllamaDown: boolean }> {
  const { rules, askModel, onProgress, folders } = options;
  const types = getTypeTags(rules);
  const known = await getVaultTags(app);
  const seed = known.filter((tag) => !types.includes(tag));
  const notes = getNotes(app, folders);
  const candidates: string[][] = [];
  let isOllamaDown = !askModel;
  for (const [index, file] of notes.entries()) {
    if (isOllamaDown) break;
    try {
      const request = getTagPrompt(getTitleOf(file), await app.vault.cachedRead(file), known);
      candidates.push(getModelTags(await (askModel as AskModel)({ ...request, maxTokens: MODEL_MAX_TOKENS }), []));
    } catch (error) {
      isOllamaDown = isDown(error);
    }
    if (onProgress) onProgress(index + 1, notes.length);
  }
  return { topics: getMergedTopics(candidates, seed, { types }), isOllamaDown };
}

/** One note's row: the type tag by rule (only for a note with no tag at all); topics are added by the model after. */
function makeRow(file: NoteFile, existing: string[], rules: Rule[]): TagRow {
  const tags = existing.length ? [] : getRuleTags(file.path, rules);
  return { path: file.path, title: getTitleOf(file), tags, source: tags.length ? 'rule' : 'none', status: 'pending' };
}

/** The notes that still need a topic (open) or a type tag (every row), as rows. */
function getRowsToTag(
  app: TagApp,
  options: { topics: string[]; rules: Rule[]; folders?: unknown }
): { rows: TagRow[]; open: TagRow[] } {
  const { topics, rules, folders } = options;
  const rows: TagRow[] = [];
  const open: TagRow[] = [];
  for (const file of getNotes(app, folders)) {
    const existing = getNoteTags(app, file);
    const isTopicNeeded = !!topics.length && !getHasTopic(existing, topics);
    const row = makeRow(file, existing, rules);
    if (!isTopicNeeded && !row.tags.length) continue;
    rows.push(row);
    if (isTopicNeeded) open.push(row);
  }
  return { rows, open };
}

/** Asks the model for one row's topics (the list only) and fills the row. @returns whether Ollama is down */
async function askTopicsForRow(app: TagApp, row: TagRow, ask: { topics: string[]; askModel: AskModel }) {
  const { topics, askModel } = ask;
  try {
    const file = app.vault.getAbstractFileByPath(row.path) as NoteFile;
    const request = getTopicPrompt(row.title, await app.vault.cachedRead(file), topics);
    const picks = getTopicPicks(await askModel({ ...request, maxTokens: MODEL_MAX_TOKENS }), topics);
    if (picks.length) Object.assign(row, { tags: [...picks, ...row.tags], source: 'model' });
    return false;
  } catch (error) {
    return isDown(error);
  }
}

/**
 * Rows for the notes that still need something: a topic from the approved list, or a type tag. Rule rows are ready at
 * once (onRows). The model is asked one note at a time (onRow after each answer), and only for notes with no listed
 * topic yet. If Ollama cannot be reached it stops asking and says so (onDown); the rule rows are unaffected.
 */
async function makeTopicRows(
  app: TagApp,
  options: {
    topics: string[];
    rules: Rule[];
    folders?: unknown;
    askModel?: AskModel;
    onRows?: (rows: TagRow[]) => void;
    onRow?: (row: TagRow) => void;
    onDown?: () => void;
  }
): Promise<{ rows: TagRow[]; isOllamaDown: boolean }> {
  const { topics, rules, folders, askModel, onRows, onRow, onDown } = options;
  const { rows, open } = getRowsToTag(app, { topics, rules, folders });
  if (onRows) onRows(rows);
  let isOllamaDown = !!open.length && !askModel;
  for (const row of askModel ? open : []) {
    isOllamaDown = await askTopicsForRow(app, row, { topics, askModel: askModel as AskModel });
    if (isOllamaDown) break;
    if (onRow) onRow(row);
  }
  if (isOllamaDown && onDown) onDown();
  return { rows, isOllamaDown };
}

/** Writes the approved tags into the note's `tags` property, kept with what is there. @returns whether it wrote */
async function writeApprovedTags(app: TagApp, path: string, tags: string[]): Promise<boolean> {
  const file = app.vault.getAbstractFileByPath(path);
  if (!file || !tags.length) return false;
  await app.fileManager.processFrontMatter(file, (properties: any) => {
    Object.assign(properties, { tags: getMergedTags(properties.tags, tags) });
  });
  return true;
}

if (typeof module !== 'undefined')
  module.exports = { getNoteTags, getVaultTags, getProposedTopics, makeTopicRows, writeApprovedTags };
