// caps: none
// Shuttle (view-model): the "Show me how" button of a Sample card. A card that is still showing its sample, and that a
// tutorial fills, gets it, but only while that tutorial's note is there (a removed tutorial, or an install that never
// had them, leaves no button that goes nowhere). A button the card already has stays: the view draws this one after it.
//   getShowMeHow(hint, label, hasNote) -> { label, tutorial } | null
//     hint = the empty-card words ({ sample? }); label = the card's seat label; hasNote(tutorialId) = the note is there
// Pure. Tested in Node: shuttle/test/home/sample-show-how.test.js.
const { getTutorialOfSample, SHOW_ME_HOW } = require('../../../bolts/src/tutorials/tutorial-of-sample.ts');

function getShowMeHow(
  hint: { sample?: string } | null | undefined,
  label: string,
  hasNote: (tutorialId: string) => boolean
): { label: string; tutorial: string } | null {
  if (!hint || !hint.sample) return null;
  const tutorial = getTutorialOfSample(label);
  return tutorial && hasNote(tutorial) ? { label: SHOW_ME_HOW, tutorial } : null;
}

if (typeof module !== 'undefined') module.exports = { getShowMeHow };
