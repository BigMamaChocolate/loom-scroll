// caps: none
// Bolts (model): what the model is asked when a new note meets existing ones, word for word from JUDGE_SYSTEM,
// JUDGE_SCHEMA and MERGE_STYLES of dev/engine/zk.py. STYLE_RULE in the prompt is replaced by one of MERGE_STYLES.
// JUDGE_SYSTEM, JUDGE_SCHEMA, MERGE_STYLES ('broad' | 'strict')
// Tested in Node (test/atomic-judge/get-verdict.test.js).

const JUDGE_SYSTEM = [
  'You maintain a Zettelkasten. You get one NEW note and a numbered list of EXISTING notes that ' +
    'might overlap with it. Decide where the new note belongs.',
  '',
  '- decision "same": one existing note is already about the same idea as the new note, even when ' +
    'the wording differs or it uses a synonym, an abbreviation or another name for the same thing ' +
    '(for example "red" and "scarlet", or "standup" and "daily sync"). The new note would be a ' +
    "duplicate, a restatement or an addition to it. Set same_as to that note's number.",
  '- STYLE_RULE',
  '- decision "new": no existing note is about the same idea. A different idea about the same ' +
    'topic is NOT the same: it is new, and the existing note is related. Set same_as to 0.',
  '- same_subject: one entry for each existing note shown, in order: { note: its number, yes: true when ' +
    'that note is on the same subject as the new note, otherwise false }.',
  '- new_information: only when the decision is "same". One to three sentences giving the facts in ' +
    'the new note that the existing note does not already contain. Use an empty string if it adds ' +
    'nothing.',
  '- reason: one short sentence. Write it first.'
].join('\n');

const JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    reason: { type: 'string' },
    decision: { type: 'string', enum: ['same', 'new'] },
    same_as: { type: 'integer' },
    same_subject: {
      type: 'array',
      items: {
        type: 'object',
        properties: { note: { type: 'integer' }, yes: { type: 'boolean' } },
        required: ['note', 'yes']
      }
    },
    new_information: { type: 'string' }
  },
  required: ['reason', 'decision', 'same_as', 'same_subject', 'new_information']
};

const MERGE_STYLES: Record<string, string> = {
  broad:
    'A more specific or more general way of saying the same point also counts as the same idea (for example ' +
    '"I love walking my dog" and "I like spending time with my dog", or "the deploy is slow" and "releases ' +
    'take too long"). Put the extra detail in new_information. Opposite statements are never the same.',
  strict:
    'Only call it the same when both notes make the same point at the same level of detail. A more specific ' +
    'or more general version of a point is new, and the existing note is related.'
};

if (typeof module !== 'undefined') module.exports = { JUDGE_SYSTEM, JUDGE_SCHEMA, MERGE_STYLES };
