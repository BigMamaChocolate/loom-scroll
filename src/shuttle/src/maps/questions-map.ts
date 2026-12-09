// caps: none
// Shuttle (view-model) mapper `work-questions` (channel feed; kind question): the Best guess card of the Home
// feed (swept, "Ask"). The answer is the card's quote. An answer the notes give says so and opens that note; an answer
// the model only guessed is labelled a guess and opens the meeting the question came from. One card, the newest
// finding. No finding, no card. No counts in its words. A question the model asked itself about a note (data.asker
// 'model', when the events gave none) says so on the card, and its guess opens that note.
// kit requires (dev/tools/to-modules.js)
const OWN_GUESS = 'Loom asked this about a note of yours. Labelled a guess: no note says it.';
const OWN_NOTED = 'Loom asked this about a note of yours.';
const EVENT_GUESS = 'Labelled a guess: no note says it.';

/** The line under the answer: the question, then who asked it and whether it is a guess. */
function getSub(question: string, isGuess: boolean, isOwn: boolean): string {
  if (isOwn) return `${question} ${isGuess ? OWN_GUESS : OWN_NOTED}`;
  return isGuess ? `${question} ${EVENT_GUESS}` : question;
}

const loomMapWorkQuestions = {
  id: 'work-questions',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['question'],
  present(findings, ctx) {
    const [found] = findings.slice().sort((first, second) => second.made - first.made);
    if (!found) return [];
    const { question, answer, basis, meeting, answerPath, asker } = found.data;
    const isGuess = basis === 'guess';
    const isOwn = asker === 'model';
    const opens = isGuess ? meeting : answerPath || meeting;
    const recordId = 'question:' + found.subject;
    return [
      {
        id: recordId,
        key: recordId,
        type: 'guess',
        moment: 'other',
        shape: 'swept',
        size: 'narrow',
        source: 'Ask',
        tag: isGuess ? 'Ask · best guess' : 'Ask · from your notes',
        quote: answer,
        sub: getSub(question, isGuess, isOwn),
        guess: isGuess,
        actions: [{ id: 'open', label: isGuess && !isOwn ? 'Open event' : 'Open note', style: 'ink', path: opens }],
        paths: [...new Set([meeting, answerPath].filter(Boolean))],
        findings: [found.id],
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkQuestions };
