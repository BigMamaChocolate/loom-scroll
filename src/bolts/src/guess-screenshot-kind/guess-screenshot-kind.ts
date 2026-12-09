// caps: none
// A local model guesses what KIND of thing a screenshot's cleaned text is; the user confirms in the review window.
// The model is reached only through the `ask` function the plugin passes in (its existing local Ollama client's
// chatJson, desktop only), so the text never leaves the PC and this file holds no client of its own.
// SHOT_KINDS: the one list of kinds (add a word here to add a kind everywhere).
// getKindGuess(text, ask, timeoutMs?) -> a kind, or null (blank text, Ollama down, too slow, or an answer that
//   is not one of the kinds). Never throws, so filing is never blocked.
// makeKindGuesser(ask, { timeoutMs? }) -> { start(key, text), get(key, text) }: start() begins a guess in the
//   background (one question to the model at a time) so the next screenshot is ready while the user reviews the
//   current one; get() answers from it (starting one if none was started).
const { withTimeLimit } = require('../with-time-limit/with-time-limit.ts');
const SHOT_KINDS = ['quote', 'project', 'person', 'to-do', 'event', 'idea', 'music', 'other'];
const GUESS_TIMEOUT_MS = 4000;
const GUESS_MAX_TOKENS = 20;
const GUESS_SYSTEM = [
  'You sort screenshots, read as text, into one kind.',
  `The kinds are: ${SHOT_KINDS.join(', ')}.`,
  'quote = words worth keeping from someone; project = something being worked on or planned; person = about a ' +
    'person or their details; to-do = things to do or buy; event = a date, time or place to be at; ' +
    'idea = a thought or idea to come back to, often starting with Idea; music = a song, artist, album or ' +
    'playlist; other = anything else.',
  'Openers like "Remember to" and "You still need to" mean to-do.',
  'Answer with the kind only.'
].join('\n');
const GUESS_SCHEMA = {
  type: 'object',
  properties: { kind: { type: 'string', enum: SHOT_KINDS } },
  required: ['kind']
};

type AskModel = (request: { system: string; user: string; schema: object; maxTokens: number }) => Promise<any>;

/** The model's answer as one of the kinds, or null. */
function getKindFromAnswer(answer: any): string | null {
  const word = String((answer && answer.kind) || '')
    .trim()
    .toLowerCase();
  return SHOT_KINDS.includes(word) ? word : null;
}

async function getKindGuess(text: string, ask: AskModel, timeoutMs: number = GUESS_TIMEOUT_MS) {
  if (!String(text || '').trim()) return null;
  const request = { system: GUESS_SYSTEM, user: String(text), schema: GUESS_SCHEMA, maxTokens: GUESS_MAX_TOKENS };
  try {
    return getKindFromAnswer(await withTimeLimit(ask(request), timeoutMs));
  } catch (error) {
    return null;
  }
}

function makeKindGuesser(ask: AskModel, options: { timeoutMs?: number } = {}) {
  const guesses = new Map<string, Promise<string | null>>();
  let lastInLine: Promise<unknown> = Promise.resolve();
  const start = (key: string, text: string): Promise<string | null> => {
    if (!guesses.has(key)) {
      // one question at a time; the time limit starts when the model is asked, not while it waits its turn
      const guess = lastInLine.then(() => getKindGuess(text, ask, options.timeoutMs));
      lastInLine = guess;
      guesses.set(key, guess);
    }
    return guesses.get(key) as Promise<string | null>;
  };
  return { start: (key: string, text: string) => void start(key, text), get: start };
}

if (typeof module !== 'undefined') module.exports = { SHOT_KINDS, GUESS_TIMEOUT_MS, getKindGuess, makeKindGuesser };
