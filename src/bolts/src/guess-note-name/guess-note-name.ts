// caps: none
// A local model guesses the NAME or TITLE of the note a screenshot becomes (the title of an event, the name of a person
// or a project); the user confirms or edits it in the review window. Like guess-screenshot-kind, the model is reached
// only through the `ask` function the plugin passes in (its local Ollama client's chatJson, desktop only), so the text
// never leaves the PC and this file holds no client of its own.
// NAMED_KINDS: the kinds that have one name or title (a to-do makes a note per line, so it has none).
// getNameGuess({ kind, text }, ask, timeoutMs?) -> a file-name-safe name of at most 60 characters, or null (a kind
//   with no name, blank text, no model, a model that fails or is too slow, an empty answer). Never throws, so the field
//   just keeps the rules' guess.
const { toFileName } = require('../make-notes-from-kind/make-notes-from-kind.ts');

const NAMED_KINDS = ['event', 'person', 'project'];
const NAME_TIMEOUT_MS = 4000;
const NAME_MAX_TOKENS = 30;
const NAME_SCHEMA = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
const KIND_WORDS: Record<string, string> = {
  event: 'the title of the event',
  person: 'the full name of the person',
  project: 'the name of the project'
};

type AskModel = (request: { system: string; user: string; schema: object; maxTokens: number }) => Promise<any>;

function getNameSystem(kind: string): string {
  return [
    `You read a screenshot, as text, that is about a ${kind}.`,
    `Answer with ${KIND_WORDS[kind]} only, as it is written in the text: no extra words, at most six words.`
  ].join('\n');
}

/** The answer, or null when it takes longer than the limit; the timer is cleared either way. */
function getAnswerInTime(answer: Promise<any>, timeoutMs: number): Promise<any> {
  let timer: ReturnType<typeof setTimeout>;
  const giveUp = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const clear = () => clearTimeout(timer);
  return Promise.race([answer, giveUp]).finally(clear);
}

async function getNameGuess(
  question: { kind?: string; text?: string },
  ask: AskModel | undefined,
  timeoutMs: number = NAME_TIMEOUT_MS
): Promise<string | null> {
  const { kind, text } = question;
  if (!NAMED_KINDS.includes(String(kind)) || !ask || !String(text || '').trim()) return null;
  const request = { system: getNameSystem(kind), user: String(text), schema: NAME_SCHEMA, maxTokens: NAME_MAX_TOKENS };
  try {
    const answer = await getAnswerInTime(
      Promise.resolve().then(() => ask(request)),
      timeoutMs
    );
    return toFileName(answer && answer.name) || null;
  } catch (error) {
    return null;
  }
}

if (typeof module !== 'undefined') module.exports = { NAMED_KINDS, getNameGuess };
