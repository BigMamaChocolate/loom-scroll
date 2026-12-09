// caps: notes-read, local-model
// Bolts (model) job `contradictions` (kind contradiction; subject: "topic|path A|path B"): two notes that give
// different dates or figures for one thing. Rules pick the pairs (contradiction-claims.js: one date or money/percent
// figure per line, two lines that share a topic word and differ); the local model confirms; both quotes it copies must
// be in their notes, word for word, or there is no finding. Because every claim is a checked quote the finding is not
// a guess (D7).
// data: thing (the model's few words), a and b: { path, line, label ('14 November'), quote, kind, value, date (ISO
// for a date, '' for a figure) }; a is the smaller value. quotes: [a, b] with their line numbers. Sources: both notes.
// Cap 5, at most MAX_PAIRS model calls a run, cheapest rule order. No chat, or Ollama off: no finding.
// SEAM: `ctx.timelineClaims` (optional, [Claim] as in contradiction-claims.js) is read with the claims of the notes;
// the timeline job (J4) hands its dated entries in there. Nothing else changes when it does.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const {
  getLoomClaimsOf,
  getLoomClaimPairs,
  getLoomClaimLabel
} = require('../contradiction-claims/contradiction-claims.js');
const { getPoolFolderPattern } = /** @type {any} */ (require('../folder-names/folder-names.ts'));
const { makeLoomFinding } = /** @type {any} */ (require('../make-finding/make-finding.ts'));
const { loomHash } = /** @type {any} */ (require('../hash/hash.ts'));
const { askLoomModel } = require('../model-ask/model-ask.js');
const { getLoomQuoteIsIn, getLoomQuoteLine } = require('../model-quote/model-quote.js');

const MAX_PAIRS = 8;
const POOL_TYPES = new Set(['meeting', 'project', 'person', 'learning', 'decision']);

/** @param {any} claim @param {string} quote @param {{ text: string, now: number }} where text = the quote's note */
function getSide(claim, quote, where) {
  const { text, now } = where;
  return {
    path: claim.path,
    line: getLoomQuoteLine(text, quote) || claim.line,
    label: getLoomClaimLabel(claim, now),
    quote,
    kind: claim.kind,
    value: claim.value,
    date: claim.kind === 'date' ? claim.value : ''
  };
}

/** @returns {import('../contracts/contracts-types.ts').Finding} the finding for one confirmed pair */
function makeContradictionFinding(parts) {
  const { pair, reply, texts, metas, now } = parts;
  const [sideA, sideB] = [
    getSide(pair.a, reply.quoteA, { text: texts.get(pair.a.path), now }),
    getSide(pair.b, reply.quoteB, { text: texts.get(pair.b.path), now })
  ];
  const base = makeLoomFinding(loomJobContradictions, {
    kind: 'contradiction',
    subject: `${pair.topic}|${pair.a.path}|${pair.b.path}`,
    note: { path: pair.a.path, mtime: 0 },
    data: { thing: String(reply.thing || pair.topic).trim() || pair.topic, a: sideA, b: sideB },
    quotes: [
      { text: sideA.quote, path: sideA.path, line: sideA.line },
      { text: sideB.quote, path: sideB.path, line: sideB.line }
    ],
    now
  });
  const sources = [pair.a.path, pair.b.path].map((path) => ({
    path,
    hash: loomHash(texts.get(path)),
    mtime: (metas.get(path) || {}).mtime || 0
  }));
  return { ...base, by: 'model', sources };
}

/** @returns {Promise<{ claims: any[], texts: Map<string, string> }>} the claims of the notes and what was read */
async function gatherClaims(ctx) {
  const texts = new Map();
  const claims = [];
  for (const note of ctx.notes) {
    const text = await ctx.read(note.path);
    texts.set(note.path, text);
    claims.push(...getLoomClaimsOf(note, text, ctx.now));
  }
  for (const claim of ctx.timelineClaims || []) {
    if (!texts.has(claim.path)) texts.set(claim.path, await ctx.read(claim.path));
    claims.push(claim);
  }
  return { claims, texts };
}

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobContradictions = {
  id: 'contradictions',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['contradiction'],
  wakes: ['day-started', 'asked'],
  cap: 5,
  caps: ['notes-read', 'local-model'],
  reads: (note, conv) =>
    POOL_TYPES.has(String((note.fm && note.fm.type) || '').toLowerCase()) ||
    getPoolFolderPattern(conv && conv.folders).test(note.path),
  async run(ctx) {
    if (!ctx.chat) return [];
    const { claims, texts } = await gatherClaims(ctx);
    const metas = new Map(ctx.notes.map((note) => [note.path, note]));
    const getName = (path) =>
      (metas.get(path) || { basename: path.replace(/^.*\//, '').replace(/\.md$/, '') }).basename;
    /** @type {import('../contracts/contracts-types.ts').Finding[]} */
    const found = [];
    for (const pair of getLoomClaimPairs(claims).slice(0, MAX_PAIRS)) {
      if (found.length >= loomJobContradictions.cap) break;
      const reply = await askLoomModel(ctx, 'contradictions', {
        noteA: getName(pair.a.path),
        lineA: pair.a.text,
        noteB: getName(pair.b.path),
        lineB: pair.b.text
      });
      if (reply === null) break;
      const grounded =
        reply.conflict === true &&
        getLoomQuoteIsIn(texts.get(pair.a.path), reply.quoteA) &&
        getLoomQuoteIsIn(texts.get(pair.b.path), reply.quoteB) &&
        String(reply.quoteA).trim() !== String(reply.quoteB).trim();
      if (grounded) found.push(makeContradictionFinding({ pair, reply, texts, metas, now: ctx.now }));
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobContradictions };
