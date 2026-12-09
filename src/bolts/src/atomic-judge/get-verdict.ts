// caps: none
// Bolts (model): where does a new note belong? Ports _judge of dev/engine/zk.py. The chosen AI (chatJson of the
// model-provider) sees the new note and the numbered existing notes (700 characters each) and says same, new and
// related; normaliseVerdict makes the answer safe. Errors from chatJson (the Off error included) pass through.
// getVerdict(newNote, shown, { chatJson, style? }) -> verdict; shown = [{ rel, text }] in the order they are numbered
// Tested in Node (test/atomic-judge/get-verdict.test.js).
const { getNoteText } = require('../atomic-note-format/note-text.ts');
const { JUDGE_SYSTEM, JUDGE_SCHEMA, MERGE_STYLES } = require('./judge-prompts.ts');
const { normaliseVerdict } = require('./normalise-verdict.ts');

const SHOWN_LENGTH = 700;
const MAX_ANSWER_TOKENS = 600;

type NewNote = { title: string; aliases: string[]; body: string };
type ShownNote = { rel: string; text: string };
type VerdictOptions = { chatJson: (ask: any) => Promise<any>; style?: string };

/** The first `length` characters, counted as Python counts them (whole characters, never half a pair). */
function takeCharacters(text: string, length: number): string {
  return Array.from(text).slice(0, length).join('');
}

function getUserText(newNote: NewNote, shown: ShownNote[]): string {
  const listing = shown.map((note, index) => `[${index + 1}] Title: ${takeCharacters(note.text, SHOWN_LENGTH)}`);
  const noteText = getNoteText(newNote.title, newNote.aliases, newNote.body).trim();
  return `NEW NOTE\nTitle: ${noteText}\n\nEXISTING NOTES\n${listing.join('\n\n')}`;
}

async function getVerdict(newNote: NewNote, shown: ShownNote[], options: VerdictOptions) {
  const rule = MERGE_STYLES[options.style || 'broad'] || MERGE_STYLES.broad;
  const system = JUDGE_SYSTEM.replace('STYLE_RULE', rule);
  const user = getUserText(newNote, shown);
  const answer = await options.chatJson({
    system,
    user,
    schema: JUDGE_SCHEMA,
    maxTokens: MAX_ANSWER_TOKENS,
    temperature: 0
  });
  return normaliseVerdict(answer);
}

if (typeof module !== 'undefined') module.exports = { getVerdict };
