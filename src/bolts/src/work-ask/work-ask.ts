// caps: local-model
/*
 * Ask Work (step 3c-2), no Obsidian in it (tested in Node: test/ask.test.js).
 * The kit's createAsk does the asking; this file gives it Work's words and a way to find the lines of the vault's notes
 * closest to a question (waCreateGather), then shapes its turn into what the box shows under it (waShape).
 * - Answer only from the notes' own lines, each quoted with its note; or a labelled best guess; or "The notes don't
 * say."
 *  - No counts and no shame words, in the prompts and in what is shown.
 */
const { createAsk } = require('../ask-world/ask-world.ts');
const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');
const { getSentences } = require('../sentence-split/sentence-split.js');
const { getNotePickWords, getPickWords } = require('../note-pick-words/note-pick-words.ts');

const WA_NONE = "The notes don't say.";
const WA_LEAD = "The notes don't say, but if you ask me, ";
const WA_REL = 0.38; // a line this close to the question is worth handing over (a guess for bge-m3, as in the kit)
const WA_FACTS = 14;
const WA_PER_NOTE = 4;
const WA_MIN_LINE = 24;
const WA_MAX_LINE = 400;
const WA_LINES_PER_NOTE = 80;
const WA_MAX_LINES = 3000;
const WA_BATCH = 16;
const WA_MIN_WORD = 3; // shorter words never count as a question word or a note's name
const WA_MIN_TOKEN = 2; // shorter scraps of a reply are not names or numbers
const WA_LEX_WEIGHT = 0.3; // how much shared words count against meaning in a line's score
const WA_NAMED_BONUS = 0.25; // a line from a note the question names
const WA_LEX_REL = 0.5; // a line sharing this share of the question's words is worth handing over
const WA_UNGROUNDED_MAX = 6; // names and numbers listed for a second look
const WA_WORD_NOTES = 6; // notes the by-words picker hands over when there are no embeddings
const WA_WORD_READ_NOTES = 400; // newest notes the by-words picker reads
const WA_WORD_READ_CHARS = 6000; // how much of each note it reads
const WA_WORD_LEAD_LINES = 2; // lines taken from a picked note none of whose lines share a word
const WA_STOP = new Set(
  (
    'tell about what who whom where when why how does did doing can could would will you your the are was ' +
    ('were there this that these those have has had with from into them they their than then say said talk ' +
      ('know like look give show please more some any anything something is of to in on for and or a an it ' +
        'be do my me our we i'))
  ).split(' ')
);

class WaProblem extends Error {}
class WaStopped extends Error {}

const WA_SYSTEM =
  `You answer the user's question about their own work, using only their notes.

RULES
- Use ONLY the numbered FACTS. They are lines from the user's notes. Add no names, causes, numbers, ` +
  `dates, places or details that are not in them, and use no outside knowledge.
- If the facts do not answer the question, do not guess: reply with the single word "unknown" and leave ` +
  `"used" empty (a separate step offers a labelled best guess).
- If the facts disagree with each other, say so plainly rather than choosing one.
- Plain, calm words, 1 to 3 sentences, no lists. Never use counts, scores or words like overdue, behind, late or failed.
- "used": the numbers of the facts your reply relies on. Empty when it relies on none.`;

const WA_RIFF_SYSTEM =
  `You are a calm helper for someone's own work notes. Their notes do not answer the ` +
  `question, so you may offer a best guess, as an idea for them to react to. It will be shown labelled as a guess.

RULES
- Answer the question with one specific, sensible suggestion.
- If NEARBY NOTES are given, stay consistent with them and build on them. Never contradict them.
- Do not state invented dates, amounts or names as fact: say "probably", "likely" or "might".
- 2 to 3 sentences, plain words, no lists, no hedging about being an AI. Never use counts, scores or ` +
  `words like overdue, behind, late or failed.
- Write "idea" as the middle of a sentence: it continues "if you ask me, ...", so begin with a lowercase ` +
  `word (for example "the review probably...").`;

const WA_WORDS = {
  none: WA_NONE,
  riffLead: WA_LEAD,
  system: WA_SYSTEM,
  riffSystem: WA_RIFF_SYSTEM,
  asker: 'YOU ASK',
  speaker: 'You',
  writeFirst: 'Write a question first.',
  looking: 'Looking through your notes',
  reading: 'Reading what it found',
  thinking: 'Thinking up a best guess'
};

// One line of a note as it would be quoted: markers and checkboxes taken off; '' for a heading, a rule, a tag or link
// line or a short scrap.
function getWaCleanLine(raw) {
  const trimmed = raw.trim();
  if (!trimmed || /^#{1,6}\s/.test(trimmed) || /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return '';
  const line = trimmed
    .replace(/^>+\s*/, '')
    .replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (line.length < WA_MIN_LINE || /^(#[\w/-]+\s*)+$/.test(line) || /^!?\[\[[^\]]*\]\]$/.test(line)) return '';
  return line.slice(0, WA_MAX_LINE);
}

// The lines of a note worth quoting: no front matter, no code, no headings; markers and checkboxes taken off; short
// scraps dropped.
function getWaChunks(text) {
  let body = String(text || '').replace(/\r\n/g, '\n');
  body = getBodyAfterFrontMatter(body, 'ask');
  const out = [],
    seen = new Set();
  let isFenced = false;
  for (const raw of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) {
      isFenced = !isFenced;
      continue;
    }
    if (isFenced) continue;
    const line = getWaCleanLine(raw);
    if (!line || seen.has(line)) continue;
    seen.add(line);
    out.push(line);
    if (out.length >= WA_LINES_PER_NOTE) break;
  }
  return out;
}

const getWaWords = (text) =>
  String(text || '')
    .toLowerCase()
    .match(/[\p{L}\p{N}']+/gu) || [];
const getWaUnit = (value) => {
  const list = Float32Array.from(value);
  let count = 0;
  for (const entry of list) count += entry * entry;
  count = Math.sqrt(count) || 1;
  for (let i = 0; i < list.length; i++) list[i] /= count;
  return list;
};
const getWaDot = (list, other) => {
  let sum = 0;
  const count = Math.min(list.length, other.length);
  for (let i = 0; i < count; i++) sum += list[i] * other[i];
  return sum;
};

// The vault's lines closest to a question: by meaning (embeddings), by the question's own words, and by note names it
// mentions.
// deps.files() -> [{ path, basename, mtime }]   deps.read(path) -> text   deps.embed(texts) -> [vector]
// Vectors are kept in memory per note and made again only for a note that changed.
function createWaGather(deps) {
  const notes = new Map(); // path -> { mtime, rows: [{ text, vec }] }

  async function refresh(say) {
    const files = (deps.files() || []).slice().sort((left, right) => (right.mtime || 0) - (left.mtime || 0));
    const live = new Set(files.map((file) => file.path));
    for (const path of [...notes.keys()]) if (!live.has(path)) notes.delete(path);
    let total = 0;
    for (const file of files) {
      const have = notes.get(file.path);
      if (have && have.mtime === file.mtime) {
        total += have.rows.length;
        continue;
      }
      if (total >= WA_MAX_LINES) continue;
      const lines = getWaChunks(await deps.read(file.path)).slice(0, WA_MAX_LINES - total);
      const rows = [];
      if (say && lines.length) say('Reading ' + file.basename);
      for (let i = 0; i < lines.length; i += WA_BATCH) {
        const part = lines.slice(i, i + WA_BATCH);
        const vecs = await deps.embed(part.map((lineText) => file.basename + ': ' + lineText));
        part.forEach((lineText, j) => rows.push({ text: lineText, vec: getWaUnit(vecs[j]) }));
      }
      notes.set(file.path, { mtime: file.mtime, rows });
      total += rows.length;
    }
    return files;
  }

  async function gatherByMeaning(question: string, say?: (message: string) => void) {
    const files = await refresh(say);
    const query = getWaUnit((await deps.embed([question]))[0]);
    return pickWaFacts(getWaScoreRows(notes, files, { question, query }));
  }

  const gatherByWords = createWaWordGather(deps);
  let way = 'meaning';
  async function gather(question: string, say?: (message: string) => void) {
    if (deps.embed) {
      try {
        const facts = await gatherByMeaning(question, say);
        way = 'meaning';
        return facts;
      } catch (error) {
        if (!getWaIsEmbedOut(error)) throw error;
      }
    }
    way = 'words';
    return gatherByWords(question);
  }
  gather.getWay = () => way;
  return gather;
}

/** One note as the by-words path hands it to the picker. */
interface WaWordNote {
  path: string;
  title: string;
  text: string;
}

/** True when an error means "no embeddings here": a cloud client with none (noEmbed) or Ollama out of reach (down). */
function getWaIsEmbedOut(error: any): boolean {
  return !!error && (error.noEmbed === true || error.down === true);
}

/** The lines of the picked notes that share a word with the question; a note with none gives its first lines. */
function getWaWordFacts(question: string, picked: WaWordNote[]) {
  const want = getPickWords(question);
  const out: any[] = [];
  for (const note of picked) {
    const lines = getWaChunks(note.text);
    const rows = lines.map((text: string) => {
      const have = new Set(getWaWords(text));
      const lex = want.length ? want.filter((word) => have.has(word)).length / want.length : 0;
      return { title: note.title, path: note.path, text, sim: 0, lex, named: false, score: lex };
    });
    const sharing = rows.filter((row) => row.lex > 0).sort((left, right) => right.score - left.score);
    out.push(...(sharing.length ? sharing : rows.slice(0, WA_WORD_LEAD_LINES)).slice(0, WA_PER_NOTE));
  }
  return out.slice(0, WA_FACTS);
}

// Notes found by the question's own words (no embeddings): reads the newest notes (kept per note until it changes),
// lets the picker choose a few, then hands over their best lines. Cruder than meaning: other words for the same thing
// are not found.
function createWaWordGather(deps: any) {
  const texts = new Map<string, { mtime: number; text: string }>(); // path -> { mtime, text }
  return async function gatherByWords(question: string) {
    const files = (deps.files() || []).slice().sort((left: any, right: any) => (right.mtime || 0) - (left.mtime || 0));
    const newest = files.slice(0, WA_WORD_READ_NOTES);
    const live = new Set(newest.map((file: any) => file.path));
    for (const path of [...texts.keys()]) if (!live.has(path)) texts.delete(path);
    const notes: WaWordNote[] = [];
    for (const file of newest) {
      let have = texts.get(file.path);
      if (!have || have.mtime !== file.mtime) {
        have = { mtime: file.mtime, text: String((await deps.read(file.path)) || '').slice(0, WA_WORD_READ_CHARS) };
        texts.set(file.path, have);
      }
      notes.push({ path: file.path, title: file.basename, text: have.text });
    }
    return getWaWordFacts(question, getNotePickWords(question, notes, WA_WORD_NOTES));
  };
}

/** Every embedded line of every note, scored against the asked question (meaning, shared words, note named). */
function getWaScoreRows(notes, files, asked) {
  const { question, query } = asked;
  const qWords = getWaWords(question),
    qText = ' ' + qWords.join(' ') + ' ';
  const want = [...new Set(qWords.filter((qWord) => qWord.length >= WA_MIN_WORD && !WA_STOP.has(qWord)))];
  const rows = [];
  for (const file of files) {
    const count = notes.get(file.path);
    if (!count) continue;
    const title = getWaWords(file.basename).join(' ');
    const isNamed = title.length >= WA_MIN_WORD && qText.includes(' ' + title + ' ');
    for (const row of count.rows) {
      const sim = getWaDot(query, row.vec);
      const have = new Set(getWaWords(file.basename + ' ' + row.text));
      const lex = want.length ? want.filter((word) => have.has(word)).length / want.length : 0;
      const score = sim + WA_LEX_WEIGHT * lex + (isNamed ? WA_NAMED_BONUS : 0);
      rows.push({ title: file.basename, path: file.path, text: row.text, sim, lex, named: isNamed, score });
    }
  }
  return rows;
}

/** The best relevant rows, at most a few per note and a few in all. */
function pickWaFacts(rows) {
  const per = new Map(),
    out = [];
  for (const row of rows
    .filter((entry) => entry.sim >= WA_REL || entry.lex >= WA_LEX_REL || entry.named)
    .sort((left, right) => right.score - left.score)) {
    const taken = per.get(row.path) || 0;
    if (taken >= WA_PER_NOTE) continue;
    per.set(row.path, taken + 1);
    out.push(row);
    if (out.length >= WA_FACTS) break;
  }
  return out;
}

// Names and numbers in a reply that no quoted line (and not the question) has: worth a second look against the quotes.
// (The same rule as the kit's expUngrounded, which lives in explore.js with the novel's modules.)
function getWaUngrounded(reply, sources) {
  const have = new Set(getWaWords(sources.join(' ')).map((width) => width.replace(/'s$/, '')));
  const out = [];
  for (const sentence of getSentences(String(reply))) {
    sentence.split(/\s+/).forEach((raw: string, i: number) => {
      const width = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/, '');
      if (width.length < WA_MIN_TOKEN) return;
      if (!/^\d/.test(width) && !(i > 0 && /^\p{Lu}/u.test(width))) return;
      if (!have.has(width.toLowerCase()) && !out.includes(width)) out.push(width);
    });
  }
  return out.slice(0, WA_UNGROUNDED_MAX);
}

// "Folder / Note" as the box shows where a line came from.
function getWaWhere(path) {
  return String(path || '')
    .replace(/\.md$/i, '')
    .split('/')
    .join(' / ');
}

// A kit turn -> what the box draws: { question, text, quotes: [{ text, where, path }], guess, grounded, checks }.
// grounded: the answer leans on quoted lines. Otherwise "The notes don't say." with the labelled best guess when there
// is one.
function getWaShape(turn) {
  const shown = turn || {};
  // [[Theo]] -> Theo
  const getPlain = (text) =>
    String(text || '').replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (whole, name, alias) => alias || name);
  if (shown.grounded) {
    return {
      question: shown.text,
      text: getPlain(shown.reply),
      grounded: true,
      guess: null,
      checks: (shown.warn || []).slice(),
      quotes: (shown.used || []).map((used) => ({ text: used.text, where: getWaWhere(used.path), path: used.path }))
    };
  }
  const guess = shown.riff ? getPlain(String(shown.reply || '').slice(WA_LEAD.length)).trim() : '';
  return { question: shown.text, text: WA_NONE, grounded: false, guess: guess || null, checks: [], quotes: [] };
}

// deps: { files, read, embed, chat }; embed is optional: without it, or when it refuses (noEmbed) or is down, notes are
// found by words. chat({ system, user, schema, maxTokens, temperature }) -> parsed JSON (kit ollama chatJson).
// Returns { run(question, { say, signal }) -> shaped answer, feature }.
function createWaAsk(deps) {
  const gather = createWaGather(deps);
  let sayNow = null;
  const feature = createAsk({
    gather: (query) => gather(query, sayNow),
    chat: (request) => deps.chat(request),
    ungrounded: getWaUngrounded,
    ProblemError: WaProblem,
    StopError: WaStopped,
    words: WA_WORDS
  });
  return {
    feature,
    // how the last question's notes were found: 'meaning' (embeddings) or 'words' (no embeddings)
    getWay: () => gather.getWay(),
    async run(question, options) {
      sayNow = (options && options.say) || null;
      try {
        return getWaShape(await feature.run(question, options));
      } finally {
        sayNow = null;
      }
    }
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    WA_NONE,
    WA_LEAD,
    WA_WORDS,
    WA_REL,
    WA_MIN_LINE,
    WaProblem,
    WaStopped,
    getWaChunks,
    createWaGather,
    getWaUngrounded,
    getWaShape,
    getWaWhere,
    createWaAsk
  };
