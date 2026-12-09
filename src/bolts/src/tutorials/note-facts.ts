// caps: none
// Bolts (tutorials): what a tutorial needs to know about one note, read from Obsidian's metadata cache for it (or any
// object of the same shape): its tags (in the text and in its properties, lower case, no #), whether it is a project,
// how many to-do boxes are open and ticked, and whether it records a liked video (a `youtube:` property).
//   getNoteFacts(cache) -> { isProject, tags, openTodos, doneTodos, hasVideoId }
// Pure. Tested in Node: test/tutorials/note-facts.test.js.
type CacheShape = {
  frontmatter?: Record<string, unknown>;
  tags?: { tag: string }[];
  listItems?: { task?: string }[];
};
type NoteFacts = {
  isQuoteNote: boolean;
  isProject: boolean;
  tags: string[];
  openTodos: number;
  doneTodos: number;
  hasVideoId: boolean;
};

const OPEN_BOX = ' ';
const getCleanTag = (tag: unknown): string =>
  String(tag)
    .replace(/[#[\]]/g, '')
    .trim()
    .toLowerCase();

function getPropertyTags(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,\s]+/) : [];
  return list.map(getCleanTag).filter(Boolean);
}

// what marks a quote note in Loom Personal (vault-conventions-personal.ts quoteNoteTag): the tag quote or quotes in the
// note's properties, or kind: quote. A #quote written in the text does not.
const QUOTE_WORD = /^quotes?$/i;
function getIsQuoteNote(properties: Record<string, unknown>): boolean {
  return (
    getPropertyTags(properties.tags).some((tag) => QUOTE_WORD.test(tag)) ||
    QUOTE_WORD.test(String(properties.kind || ''))
  );
}

function getNoteFacts(cache: CacheShape | null | undefined): NoteFacts {
  const properties = cache?.frontmatter || {};
  const inText = (cache?.tags || []).map((entry) => getCleanTag(entry.tag));
  const boxes = (cache?.listItems || []).map((item) => item.task).filter((task) => task !== undefined);
  return {
    isQuoteNote: getIsQuoteNote(properties),
    isProject: String(properties.type || '').toLowerCase() === 'project',
    tags: [...new Set([...inText, ...getPropertyTags(properties.tags)])],
    openTodos: boxes.filter((task) => task === OPEN_BOX).length,
    doneTodos: boxes.filter((task) => task !== OPEN_BOX).length,
    hasVideoId: !!String(properties.youtube ?? '').trim()
  };
}

if (typeof module !== 'undefined') module.exports = { getNoteFacts };
