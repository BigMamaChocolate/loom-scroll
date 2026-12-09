// caps: none
// Bolts (model): a typed note -> candidate notes. Ports _extract of dev/engine/zk.py for typed notes only (the
// person's own words: keep every point). The text is cut in chunks (1500 words), each chunk goes to the chosen AI
// (chatJson of the model-provider), at most 8 notes come back per chunk, titles are cleaned and never repeated, and
// a typed note is never thrown away: when nothing comes back, the text itself becomes the note. Errors from
// chatJson (the Off error included) pass through untouched; the filer words them.
// getIdeas(text, { written, chatJson, chunkWords?, maxNotesPerChunk? }) -> [{ title, body, aliases }]
// Tested in Node (test/atomic-split/get-ideas.test.js).
const { chunkText } = require('../atomic-note-format/chunk.ts');
const { cleanProse, cleanTitle, cleanAliases } = require('../atomic-note-format/clean-text.ts');
const { NOTE_SYSTEM, EXTRACT_SCHEMA } = require('./split-prompts.ts');

const CHUNK_WORDS = 1500;
const MAX_NOTES_PER_CHUNK = 8;
const MAX_ANSWER_TOKENS = 3000;
const FALLBACK_BODY_LENGTH = 2000;
const FALLBACK_TITLE_WORDS = 8;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type Idea = { title: string; body: string; aliases: string[] };
type IdeaOptions = {
  written: Date;
  chatJson: (ask: any) => Promise<any>;
  chunkWords?: number;
  maxNotesPerChunk?: number;
};

const DATE_DIGITS = 2;
const pad = (number: number): string => String(number).padStart(DATE_DIGITS, '0');

/** @returns {string} "Tuesday 2026-11-17": the day the text was written, as the engine words it */
function getWrittenDay(written: Date): string {
  const date = `${written.getFullYear()}-${pad(written.getMonth() + 1)}-${pad(written.getDate())}`;
  return `${WEEKDAYS[written.getDay()]} ${date}`;
}

function getUserText(written: Date, chunk: string, place: { part: number; parts: number }): string {
  return `Written on: ${getWrittenDay(written)}\nPart ${place.part} of ${place.parts}\n\nText:\n${chunk}`;
}

function isNoteObject(note: any): boolean {
  return Boolean(note) && typeof note === 'object' && !Array.isArray(note);
}

/** The notes of one answer that are worth keeping: cleaned, with a title and a body, no title seen before. */
function pickIdeas(answer: any, limit: number, seen: Set<string>): Idea[] {
  const notes = answer && Array.isArray(answer.notes) ? answer.notes : [];
  const kept: Idea[] = [];
  for (const note of notes.slice(0, limit).filter(isNoteObject)) {
    const title = cleanTitle(note.title ?? '');
    const body = cleanProse(note.body ?? '');
    if (!title || !body || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    kept.push({ title, body, aliases: cleanAliases(title, note.aliases || []) });
  }
  return kept;
}

/** The note made from the text itself, for when the model returned nothing. */
function getFallbackIdea(text: string): Idea {
  const body = cleanProse(text).slice(0, FALLBACK_BODY_LENGTH);
  const firstWords = body.split(/\s+/).filter(Boolean).slice(0, FALLBACK_TITLE_WORDS).join(' ');
  return { title: cleanTitle(firstWords) || 'Quick note', body, aliases: [] };
}

async function getIdeas(text: string, options: IdeaOptions): Promise<Idea[]> {
  const limit = options.maxNotesPerChunk ?? MAX_NOTES_PER_CHUNK;
  const chunks = chunkText(text, options.chunkWords ?? CHUNK_WORDS);
  const system = NOTE_SYSTEM.replace('MAX_NOTES', String(limit));
  const found: Idea[] = [];
  const seen = new Set<string>();
  for (const [index, chunk] of chunks.entries()) {
    const user = getUserText(options.written, chunk, { part: index + 1, parts: chunks.length });
    const answer = await options.chatJson({ system, user, schema: EXTRACT_SCHEMA, maxTokens: MAX_ANSWER_TOKENS });
    found.push(...pickIdeas(answer, limit, seen));
  }
  // Something the person wrote down is never thrown away, even when the model returns nothing.
  if (chunks.length && !found.length) found.push(getFallbackIdea(text));
  return found;
}

if (typeof module !== 'undefined') module.exports = { getIdeas };
