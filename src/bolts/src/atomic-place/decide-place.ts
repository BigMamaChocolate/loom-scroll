// caps: none
// Bolts (pure): where does one idea go? Ports the decision of _place in dev/engine/zk.py: index hits + the judge's
// verdict + floors -> merge into a note, or a new note, with its links. The rules:
//   - "same" merges only above the merge floor, or when the note has exactly this title or alias; otherwise that
//     note is only "related";
//   - an identical title always merges ("Title (2)" is never made); the text is added unless the note already says it;
//   - a note that vanished while we worked is not a target: the idea is filed as new;
//   - a related note is linked only when the judge answered yes for it ("same subject") and its score reaches the
//     link floor; the judge's reason sentence is never read (it is for the filing log only);
//   - only the notes the judge said yes to are linked; when it was shown nothing (never asked) nothing is linked.
// Links are note names (file names without .md), only ever of real notes.
// getPlacement({ idea, hits, shown, exact, verdict, floors, vanished? })
//   -> { action: 'new' | 'merge', target, info, sim, links, reason }
//   hits: [{ rel, score }] the index's best; shown: [{ rel, score }] what the judge saw (the verdict numbers point
//   into it); exact: { rel, text, score } | null; vanished: rels known to be gone
// Tested in Node (test/atomic-place/decide-place.test.js).
const { toOneLine } = require('../atomic-note-format/clean-text.ts');

type Near = { rel: string; score: number };
type Exact = { rel: string; text: string; score: number };
type Verdict = { decision: string; same_as: number; related: number[]; new_information: string; reason: string };
type PlaceInput = {
  idea: { title: string; body: string; aliases?: string[] };
  hits: Near[];
  shown: Near[];
  exact: Exact | null;
  verdict: Verdict;
  floors: { candidate: number; merge: number; link: number };
  vanished?: string[];
};
type Placement = {
  action: 'new' | 'merge';
  target: string | null;
  info: string;
  sim: number | null;
  links: string[];
  reason: string;
};

const MD_EXTENSION = /\.md$/i;
const getStem = (rel: string): string => (rel.split('/').pop() || rel).replace(MD_EXTENSION, '');

/** The note a "same" verdict points at, when it is trusted: [target, info, sim, related-rel-when-not-trusted]. */
function readSameVerdict(input: PlaceInput) {
  const { verdict, shown, exact, floors } = input;
  const number = verdict.same_as;
  if (verdict.decision !== 'same' || number < 1 || number > shown.length) return null;
  const note = shown[number - 1];
  const isTrusted = note.score >= floors.merge || (exact !== null && note.rel === exact.rel);
  return { note, isTrusted };
}

/** An identical title is a merge too, whatever the judge said. */
function readIdenticalTitle(input: PlaceInput) {
  const { exact, idea } = input;
  if (!exact || getStem(exact.rel).toLowerCase() !== idea.title.toLowerCase()) return null;
  const isRepeated = toOneLine(idea.body) !== '' && toOneLine(exact.text).includes(toOneLine(idea.body));
  return { target: exact.rel, info: isRepeated ? '' : idea.body, sim: exact.score };
}

function pickTarget(input: PlaceInput, related: string[]) {
  const same = readSameVerdict(input);
  if (same && same.isTrusted) {
    return { target: same.note.rel, info: input.verdict.new_information.trim(), sim: same.note.score };
  }
  // the model said "same" but the texts are too far apart to trust that: the note is only related, and only when
  // the model also said yes for it (an explicit no is never linked)
  if (same && related.includes(same.note.rel)) related.unshift(same.note.rel);
  const identical = readIdenticalTitle(input);
  return identical || { target: null, info: '', sim: null };
}

function getPlacement(input: PlaceInput): Placement {
  const { verdict, shown } = input;
  const related = verdict.related
    .filter((number) => number >= 1 && number <= shown.length)
    .map((number) => shown[number - 1].rel);
  const picked = pickTarget(input, related);
  const isGone = picked.target !== null && (input.vanished || []).includes(picked.target);
  const target = isGone ? null : picked.target;
  const bestSim = input.hits.length ? input.hits[0].score : null;
  const sim = target ? picked.sim : bestSim;
  const gone = new Set(input.vanished || []);
  const scoreOf = new Map(shown.map((note) => [note.rel, note.score]));
  const isLinkable = (rel: string): boolean =>
    rel !== target && !gone.has(rel) && (scoreOf.get(rel) ?? 0) >= input.floors.link;
  const kept = [...new Set(related)].filter(isLinkable);
  const links = kept.map(getStem);
  if (target) return { action: 'merge', target, info: picked.info, sim, links, reason: verdict.reason };
  // only the notes the AI named with a yes are linked; when it was shown nothing there is no yes, so no link
  return { action: 'new', target: null, info: '', sim, links, reason: verdict.reason };
}

if (typeof module !== 'undefined') module.exports = { getPlacement, getStem };
