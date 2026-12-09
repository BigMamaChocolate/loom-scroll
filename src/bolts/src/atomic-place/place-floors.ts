// caps: none
// Bolts (pure): the three floors of a placement, per scale of the notes index. Vectors keep the engine's floors
// (candidate 0.40: shown to the judge; merge 0.65: "same" is trusted; link 0.40: a nearer note is linked, else none);
// words have their own, lower ones, because a share of words is not a cosine. The settings may change each one.
// getFloors(scale, settings?) -> { candidate, merge, link }; VECTOR_FLOORS, WORD_FLOORS
//   settings: candidateFloor, mergeFloor, linkFloor (vectors); wordCandidateFloor, wordMergeFloor, wordLinkFloor
// Tested in Node (test/atomic-place/place-floors.test.js).

type Floors = { candidate: number; merge: number; link: number };
type FloorSettings = Record<string, unknown>;

const VECTOR_FLOORS: Floors = { candidate: 0.4, merge: 0.65, link: 0.4 };
// a note must share about a sixth of the best score to be shown or linked, and a third to be trusted as "the same"
const WORD_FLOORS: Floors = { candidate: 0.15, merge: 0.3, link: 0.15 };

/** @returns {number} the setting when it is a real number, else the fallback */
function pickNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function getFloors(scale: string | undefined, settings: FloorSettings = {}): Floors {
  if (scale === 'words') {
    return {
      candidate: pickNumber(settings.wordCandidateFloor, WORD_FLOORS.candidate),
      merge: pickNumber(settings.wordMergeFloor, WORD_FLOORS.merge),
      link: pickNumber(settings.wordLinkFloor, WORD_FLOORS.link)
    };
  }
  return {
    candidate: pickNumber(settings.candidateFloor, VECTOR_FLOORS.candidate),
    merge: pickNumber(settings.mergeFloor, VECTOR_FLOORS.merge),
    link: pickNumber(settings.linkFloor, VECTOR_FLOORS.link)
  };
}

if (typeof module !== 'undefined') module.exports = { getFloors, VECTOR_FLOORS, WORD_FLOORS };
