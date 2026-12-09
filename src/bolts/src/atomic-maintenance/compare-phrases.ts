// caps: none
// Bolts (model): Compare two phrases. Ports compare_result of dev/engine/zk.py: "would phrase A be folded into a note
// that says B?" The similarity is a cosine when the embedder answers (vectors) and a share of words when it does not
// (words); each scale has its own candidate and merge floors. Under the candidate floor the AI is not asked. Errors
// from the AI (the Off error included) pass through untouched.
// comparePhrases({ a, b, embed, chatJson, settings? }) -> { a, b, similarity, scale, candidateFloor, mergeFloor, says,
//   reason, adds, oneNote, outcome, explanation, mergeStyle }   (the outcome and explanation sentences are draft words)
// Tested in Node (test/atomic-maintenance/compare-phrases.test.js).
const { getVerdict } = require('../atomic-judge/get-verdict.ts');
const { getFloors } = require('../atomic-place/place-floors.ts');
const { searchWords } = require('../atomic-index/word-scores.ts');
const { getSimilarity } = require('../atomic-index/vector-scores.ts');
const { getVcUnit } = require('../vector-cache/vector-cache.ts');
const { toOneLine } = require('../atomic-note-format/clean-text.ts');

const PLACES = 2;
const PAIR = 2;
const NOT_ASKED = 'not asked: too far apart';

/** The similarity of the two phrases and the scale it is on: vectors when the embedder answers, else words. */
async function getSimilarityOf(
  first: string,
  second: string,
  embed: any
): Promise<{ similarity: number; scale: string }> {
  try {
    const vectors = await embed([first, second]);
    if (Array.isArray(vectors) && vectors.length === PAIR) {
      return { similarity: getSimilarity(getVcUnit(vectors[0]), getVcUnit(vectors[1])), scale: 'vector' };
    }
  } catch (error) {
    // no embeddings here: shared words answer instead
  }
  const hits = searchWords(first, [{ rel: 'b', title: second, text: second }], { k: 1 });
  return { similarity: hits.length ? hits[0].score : 0, scale: 'words' };
}

function getSays(verdict: any): string {
  if (verdict.decision === 'same') return 'the same idea';
  return verdict.related.includes(1) ? 'different ideas, but related' : 'different and unrelated';
}

/** The result in words for the person: [outcome, explanation, oneNote]. */
function getOutcome(facts: { similarity: number; isSame: boolean; isRelated: boolean; floors: any }) {
  const { similarity, isSame, isRelated, floors } = facts;
  const number = similarity.toFixed(PLACES);
  if (similarity < floors.candidate) {
    const explanation =
      `They are too far apart for the AI to be asked at all. ` +
      `Lower the candidate threshold below ${number} if these should meet.`;
    return { outcome: 'two notes. The AI is never asked.', explanation, oneNote: false };
  }
  if (isSame && similarity >= floors.merge) {
    return {
      outcome: 'ONE note. A is folded into the note that says B.',
      explanation: 'The first would be added to the note that says the second.',
      oneNote: true
    };
  }
  if (isSame) {
    const explanation =
      `The AI calls them the same idea, but their similarity is under the merge threshold, so they stay ` +
      `separate and are linked. Lower the merge threshold below ${number} to merge them.`;
    return {
      outcome: 'two notes, linked. The AI says same, but the similarity is under the merge threshold.',
      explanation,
      oneNote: false
    };
  }
  if (isRelated) {
    const explanation = 'Different ideas that belong together: each gets its own note, and the two are linked.';
    return { outcome: 'two notes, linked to each other.', explanation, oneNote: false };
  }
  return {
    outcome: 'two separate notes.',
    explanation: 'Different and unrelated: each gets its own note.',
    oneNote: false
  };
}

async function comparePhrases(options: { a: string; b: string; embed: any; chatJson: any; settings?: any }) {
  const first = String(options.a || '').trim();
  const second = String(options.b || '').trim();
  if (!first || !second) throw new Error('Type both phrases.');
  const settings = options.settings || {};
  const { similarity, scale } = await getSimilarityOf(first, second, options.embed);
  const floors = getFloors(scale, settings);
  const mergeStyle = settings.mergeStyle || 'broad';
  const isAsked = similarity >= floors.candidate;
  const verdict = isAsked
    ? await getVerdict({ title: first, aliases: [], body: '' }, [{ rel: '-', text: second }], {
        chatJson: options.chatJson,
        style: mergeStyle
      })
    : { decision: 'new', related: [], new_information: '', reason: '' };
  const isSame = verdict.decision === 'same';
  const words = getOutcome({ similarity, isSame, isRelated: verdict.related.includes(1), floors });
  return {
    a: first,
    b: second,
    similarity,
    scale,
    candidateFloor: floors.candidate,
    mergeFloor: floors.merge,
    says: isAsked ? getSays(verdict) : NOT_ASKED,
    reason: verdict.reason,
    adds: isSame ? toOneLine(verdict.new_information) : '',
    mergeStyle,
    ...words
  };
}

if (typeof module !== 'undefined') module.exports = { comparePhrases };
