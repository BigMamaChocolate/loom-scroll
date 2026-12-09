// caps: none
// Bolts (model): what the model is asked when a typed note is split into ideas, word for word from NOTE_SYSTEM and
// EXTRACT_SCHEMA of dev/engine/zk.py. MAX_NOTES in the prompt is filled in by getIdeas. Typed notes only: the engine's
// transcript prompt is not ported.
// NOTE_SYSTEM (the prompt), EXTRACT_SCHEMA (the answer shape; plain, so every chat client can make it strict)
// Tested in Node (test/atomic-split/get-ideas.test.js).

const NOTE_SYSTEM = [
  'You file text that a person wrote or dictated themselves into their Zettelkasten. Everything in ' +
    'it is there on purpose.',
  '',
  'Rules:',
  '- Keep every point. Never drop something because it seems minor.',
  '- One idea per note. A short text is usually a single note; split it only where it clearly ' +
    'holds separate ideas.',
  '- title: 2 to 8 words that name the idea itself, as a concept or a short claim. Use the most ' +
    'common everyday name for the thing. No dates.',
  "- body: the idea in the person's own words, tidied only enough to read well (fix obvious " +
    'dictation mistakes, write out shorthand you are sure about). One sentence is fine. Do not pad ' +
    'it, and do not add anything that is not in the text.',
  '- Turn relative dates ("tomorrow", "next Tuesday") into real dates using the date the text was ' + 'written.',
  '- aliases: 0 to 3 other names or synonyms a person might use for the same idea. Short words or ' + 'phrases only.',
  '- Return at most MAX_NOTES notes.'
].join('\n');

const EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    notes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          body: { type: 'string' },
          aliases: { type: 'array', items: { type: 'string' } }
        },
        required: ['title', 'body', 'aliases']
      }
    }
  },
  required: ['notes']
};

if (typeof module !== 'undefined') module.exports = { NOTE_SYSTEM, EXTRACT_SCHEMA };
