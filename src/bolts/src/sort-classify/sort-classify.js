// caps: notes-read, local-model
// Bolts (model) job `sort-classify` (kind sort-proposal; subject: the note path): the type of a note nobody has sorted
// yet. data: { add: { type }, why }.
// Rules first (folder, dated name, key words: the same rules as sort-label). Only when the rules give nothing is the
// local model asked, at most CLASSIFY_MODEL_CAP notes a run, and the finding is labelled a guess (guess: true, by:
// 'model'). The model comes in as ctx.chat.ask(prompt) -> text; without ctx.chat no model is asked. Its answer must be
// one of the known types. A model job runs on day-started or asked (core.js); sort-label covers the live rules.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { loomHash } = require('../hash/hash.ts');
const { applySortProposal } = require('../sort-apply/sort-apply.js');
const {
  getSortBody,
  getSortIsOpen,
  getSortKnownTypes,
  getSortType,
  getSortTypeIsFree
} = require('../sort-rules/sort-rules.js');

const CLASSIFY_MODEL_CAP = 5;
// (notes the model could not place, as path|hash; asked again only after the note changes)
const unanswered = new Set();
const PROMPT_REACH = 600;

/** @param {any} conv @param {string} basename @param {string} text */
function getSortPrompt(conv, basename, text) {
  const choices = getSortKnownTypes(conv).join(', ');
  return (
    `Which one word fits this note best: ${choices}? Answer with that one word, or "none".\n\n` +
    `Title: ${basename}\n\n${getSortBody(text).slice(0, PROMPT_REACH)}`
  );
}

/** @param {{ chat: any, conv: any }} ctx @param {any} note @param {string} text @returns {Promise<string | null>} */
async function askSortModel(ctx, note, text) {
  const { chat, conv } = ctx;
  let answer;
  try {
    answer = await chat.ask(getSortPrompt(conv, note.basename, text));
  } catch (error) {
    return null;
  }
  const word = String(answer || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return getSortKnownTypes(conv).includes(word) ? word : null;
}

/** @param {{ note: any, text: string, found: any, now: number }} parts */
function makeSortClassifyFinding(parts) {
  const { note, text, found, now } = parts;
  const base = makeLoomFinding(loomJobSortClassify, {
    kind: 'sort-proposal',
    subject: note.path,
    note,
    text,
    data: { add: { type: found.type }, why: found.why },
    now
  });
  return found.isGuess ? { ...base, by: 'model', guess: true } : base;
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobSortClassify = {
  id: 'sort-classify',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['sort-proposal'],
  wakes: ['day-started', 'asked'],
  cap: 60,
  caps: ['notes-read', 'local-model'],
  reads: (note, conv) => getSortIsOpen(note, conv),
  apply: applySortProposal,
  async run(ctx) {
    const open = ctx.notes
      .filter((note) => loomJobSortClassify.reads(note, ctx.conv) && getSortTypeIsFree(note.fm))
      .sort((first, second) => second.mtime - first.mtime);
    const found = [];
    let asked = 0;
    for (const note of open) {
      const text = await ctx.read(note.path);
      let result = /** @type {{ type: string, why: string, isGuess?: boolean } | null} */ (
        getSortType(note, text, ctx.conv)
      );
      const asking = note.path + '|' + loomHash(text);
      if (!result && ctx.chat && ctx.chat.ask && asked < CLASSIFY_MODEL_CAP && !unanswered.has(asking)) {
        asked++;
        const type = await askSortModel(ctx, note, text);
        result = type ? { type, why: 'A guess by the local model.', isGuess: true } : null;
        if (!result) unanswered.add(asking);
      }
      if (result) found.push(makeSortClassifyFinding({ note, text, found: result, now: ctx.now }));
      if (found.length >= loomJobSortClassify.cap) break;
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobSortClassify };
