// caps: none
// Merge pairs (from Worldkeeper): pages that are probably the same thing, found from vectors and names, offered as a
// card to merge (Worldkeeper's World.mergePage does the merge). The feature is createPairs(needs) at the end; pairsUse
// stays for the plugins that
// still pass what they read from the plugin.

// what this module reads from the plugin that uses it (each plugin carries its own copy of the kit)
// kit requires (dev/tools/to-modules.js)
const { getKtNameKey, ktNameTokens } = require('../text/text.ts');
const { undoRecordWorld, undoWorldOp } = require('../undo/undo.ts');
const pairsUseOpts = {};
function usePairs(o) {
  Object.defineProperties(pairsUseOpts, Object.getOwnPropertyDescriptors(o));
}

// Group 1, part B: likely duplicate pages. Same-type pages whose picture of the world (page vector) is close and whose
// names overlap
// (one name inside the other, e.g. Milo / Milo Moore, or a small spelling difference). ONE pair at a time, as a Desk
// card
// (source "pairs", band 30). Nothing changes until the author presses a Merge button, which is the existing
// World.mergePage
// (facts move, aliases and links follow, the old page goes to Obsidian's trash). "Not the same" and Later are the
// shell's memory.
// The thresholds are guesses (no score is ever shown).
function getPairsCos(list, b) {
  let vcDot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < list.length; i++) {
    vcDot += list[i] * b[i];
    na += list[i] * list[i];
    nb += b[i] * b[i];
  }
  return na && nb ? vcDot / Math.sqrt(na * nb) : 0;
}

function getPairsDist(list, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= list.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (list[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

function getPairsNameSignal(a, b) {
  const list = getKtNameKey(a.title),
    kb = getKtNameKey(b.title);
  if (!list || !kb) return false;
  if (a.aliases.some((aliase) => getKtNameKey(aliase) === kb) || b.aliases.some((aliase) => getKtNameKey(aliase) === list)) return true;
  const ta = new Set(ktNameTokens(a.title)),
    tb = new Set(ktNameTokens(b.title));
  const getSub = (posX, posY) => posX.size >= 1 && posY.size > posX.size && [...posX].every((t) => posY.has(t));
  if (getSub(ta, tb) || getSub(tb, ta)) return true;
  return Math.min(list.length, kb.length) >= 5 && getPairsDist(list, kb) <= 2;
}

// all candidate pairs, best first: [{ a, b, score }]
function pairsFind(world) {
  const pages = [...world.pages.values()];
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    for (let j = i + 1; j < pages.length; j++) {
      const a = pages[i],
        b = pages[j];
      if (a.type !== b.type) continue;
      const va = world.vectors.get(world.pageKey(a)),
        vb = world.vectors.get(world.pageKey(b));
      if (!va || !vb) continue;
      const cos = getPairsCos(va, vb);
      const sig = getPairsNameSignal(a, b);
      if ((sig && cos >= 0.55) || cos >= 0.9) out.push({ a, b, score: cos + (sig ? 0.15 : 0) });
    }
  }
  return out.sort((left, right) => right.score - left.score);
}

const getPairsKey = (p) => 'pair:' + [p.a.title, p.b.title].sort().join('|');

const getPairsFirst = (page) => {
  const f = page.facts.find((fact) => fact.section !== 'idea');
  return f ? f.text : '(no facts yet)';
};

// ---- the feature (contract: dev\docs\kit-feature-contract.md) ----
// createPairs(needs) -> { id, moments, offer, act, undo }. One pair of probably-the-same pages at a time; merging
// happens only on a press.
//   needs.world   the World (kit world.js), or a function that gives it: pages, vectors, rev, mergePage, store, state
//   needs.skip(card) -> true for a pair the person said is not the same (the plugin's own "Not the same" memory);
//   ctx.skip does the same per call
//   needs.words any of PAIRS_WORDS below needs.id this instance's id (default "pairs"; card keys start with it)
// Moment: asked (ctx.skip). offer is synchronous (no model) and gives [] when there is no vector index or no pair.
// Card: title, why, lines (the
// first fact of each page), data { keep, other, oldKey } and actions keep (the shorter name stays) / other. The merge
// is one undo step: every
// note it edits or trashes is recorded (undo.js), so undo puts the pages back. "Not the same" is the plugin queue's
// memory, not an action here.
const PAIRS_WORDS = {
  title: 'These two pages may be the same',
  why: (keep, other) =>
    `${keep} and ${other} look alike. Merging keeps one page and its facts; the other name becomes an alias.`,
  keepLabel: (title) => `Keep ${title}`,
  merged: (from, to, r) => `${from} is now part of ${to}: ${r.moved} facts moved, ${r.relinked} notes relinked.`,
  stopped: (msg) => 'The merge stopped: ' + msg,
  noFacts: '(no facts yet)'
};

function createPairs(needs) {
  const count = needs || {},
    recordId = count.id || 'pairs';
  const width = Object.assign({}, PAIRS_WORDS, count.words || {});
  const getWorld = () => (typeof count.world === 'function' ? count.world() : count.world);
  let sig = null,
    list = [];
  const getFirst = (page) => {
    const f = page.facts.find((fact) => fact.section !== 'idea');
    return f ? f.text : width.noFacts;
  };
  const getRef = (p) => ({ path: p.path, title: p.title });

  function getCard(pair) {
    // the shorter name stays by default
    const [keep, other] = pair.a.title.length <= pair.b.title.length ? [pair.a, pair.b] : [pair.b, pair.a];
    return {
      key: recordId + ':' + [pair.a.title, pair.b.title].sort().join('|'),
      source: recordId,
      priority: 30,
      title: width.title,
      why: width.why(keep.title, other.title),
      lines: [keep.title + ': ' + getFirst(keep), other.title + ': ' + getFirst(other)],
      data: { keep: getRef(keep), other: getRef(other), oldKey: getPairsKey(pair) },
      actions: [
        { id: 'keep', label: width.keepLabel(keep.title), primary: true },
        { id: 'other', label: width.keepLabel(other.title) }
      ]
    };
  }

  function offer(moment, ctx) {
    if (moment !== 'asked') return [];
    const wd = getWorld();
    if (!wd || !wd.vectors) return [];
    const now = wd.rev + ':' + wd.pages.size;
    if (sig !== now) {
      sig = now;
      list = pairsFind(wd);
    }
    const skip = (ctx && ctx.skip) || count.skip || (() => false);
    for (const entry of list) {
      if (!wd.pages.has(entry.a.path) || !wd.pages.has(entry.b.path)) continue;
      const c = getCard(entry);
      if (!skip(c)) return [c];
    }
    return [];
  }

  async function act(c, actionId, ctx) {
    if (actionId !== 'keep' && actionId !== 'other') return { done: false };
    const d = c.data || {},
      rec = (ctx && ctx.rec) || (() => {});
    const [stay, gone] = actionId === 'keep' ? [d.keep, d.other] : [d.other, d.keep];
    try {
      const r = await undoRecordWorld(getWorld(), rec, () => getWorld().mergePage(gone.path, stay.path));
      return { done: true, said: width.merged(gone.title, stay.title, r) };
    } catch (error) {
      return { done: false, said: width.stopped(error && error.message) };
    }
  }

  const undo = (operation) => undoWorldOp(getWorld(), operation);
  return { id: recordId, moments: ['asked'], offer, act, undo };
}

if (typeof module !== 'undefined')
  module.exports = {
    usePairs,
    getPairsCos,
    getPairsDist,
    getPairsNameSignal,
    pairsFind,
    getPairsKey,
    getPairsFirst,
    createPairs,
    PAIRS_WORDS
  };
