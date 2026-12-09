// caps: none
// Bolts (model) words table for the daily model jobs (J2): the system text, the user template and the answer schema of
// each job. They are data, not code, so a model swap is a data change. A host passes its own table as `words.model`;
// anything it leaves out comes from here.
// getLoomModelWords(words, jobName) -> { system, user, schema }
// fillLoomModelWords(template, values) -> text; each {name} is replaced once, and a value is never read as a template.
// kit requires (dev/tools/to-modules.js)
const QUESTIONS_SYSTEM =
  'You answer one question for the user from the numbered notes below, and only from them. ' +
  'If a note answers it, set basis to "notes", give the number of that note, copy the sentence that answers it word ' +
  'for word into quote, and put a short answer in answer. ' +
  'If no note answers it, set basis to "guess", give a short best guess in answer (always give one for a real ' +
  'question), note 0 and an empty quote. ' +
  'Set basis to "none" only when the line is not a question at all (for example a task). ' +
  'Use basis "notes" only when quote is copied exactly from the note you name; otherwise use "guess". ' +
  'Never invent names, dates or figures.';
const OPEN_QUESTION_SYSTEM =
  "You read one of the user's notes and write the one question it leaves open: something the note raises but does " +
  "not answer, that the user's other notes might answer. Use only the names and things the note itself mentions; " +
  'never invent names, dates or figures. Write one short, plain question on one line, ending in "?". ' +
  'If the note leaves nothing open, set question to an empty string.';
const CONTRADICTIONS_SYSTEM =
  "You check whether two lines from the user's notes disagree about the same thing. " +
  'They disagree only when they give different dates or figures for one and the same thing: the same project, event, ' +
  'budget or deadline. If the lines are about different things, they do not disagree. ' +
  'When they disagree, name the thing in a few words, and copy a short stretch of each line, word for word, into ' +
  'quoteA and quoteB. Never change the words you copy. Each quote must contain the date or figure that differs. ' +
  'If they do not disagree, set conflict to false and leave thing, quoteA and quoteB empty.';
const RECAP_SYSTEM =
  "You write a short recap of the user's week from the numbered meeting recaps below, as a list of claims. " +
  'Each claim is one plain sentence that says only what its note says, and gives the number of that note. ' +
  'Use at most four claims. Add nothing, give no advice, and use no date, name or figure that is not in the note you ' +
  'name. Copy every date, name and figure exactly as the note writes it.';
const PERSON_MERGE_SYSTEM =
  "You decide whether two names in the user's notes are probably the same person. You get one name from a meeting " +
  "and one person from the user's people notes. Set same to true only when the meeting name looks like a short or " +
  'partial form of that person. Then write one short sentence in line that starts with the meeting name and says it ' +
  'may be that person (add their role when it is known). Otherwise same is false and line is empty.';

const CLIP_SUMMARY_SYSTEM =
  'You summarize a web page the user clipped (it may be a video transcript). Summarize in at most 10 short lines, ' +
  'each one fact or point, no preamble. Put the lines, one per line, in summary. Use only what the text says.';

const LOOM_MODEL_WORDS = {
  'clip-summary': {
    system: CLIP_SUMMARY_SYSTEM,
    user: 'Title: {title}\n\nClipped text:\n{text}',
    schema: {
      type: 'object',
      properties: { summary: { type: 'string' } },
      required: ['summary']
    }
  },
  questions: {
    system: QUESTIONS_SYSTEM,
    user: 'Question (from the meeting "{meeting}"):\n{question}\n\nNotes:\n{notes}',
    schema: {
      type: 'object',
      properties: {
        basis: { type: 'string', enum: ['notes', 'guess', 'none'] },
        answer: { type: 'string' },
        note: { type: 'integer' },
        quote: { type: 'string' }
      },
      required: ['basis', 'answer', 'note', 'quote']
    }
  },
  'open-question': {
    system: OPEN_QUESTION_SYSTEM,
    user: 'Note "{title}":\n{text}',
    schema: {
      type: 'object',
      properties: { question: { type: 'string' } },
      required: ['question']
    }
  },
  contradictions: {
    system: CONTRADICTIONS_SYSTEM,
    user: 'Line A (from "{noteA}"):\n{lineA}\n\nLine B (from "{noteB}"):\n{lineB}',
    schema: {
      type: 'object',
      properties: {
        conflict: { type: 'boolean' },
        thing: { type: 'string' },
        quoteA: { type: 'string' },
        quoteB: { type: 'string' }
      },
      required: ['conflict', 'thing', 'quoteA', 'quoteB']
    }
  },
  recap: {
    system: RECAP_SYSTEM,
    user: "The Recap lines of the week's meetings, oldest first:\n{notes}",
    schema: {
      type: 'object',
      properties: {
        claims: {
          type: 'array',
          items: {
            type: 'object',
            properties: { text: { type: 'string' }, note: { type: 'integer' } },
            required: ['text', 'note']
          }
        }
      },
      required: ['claims']
    }
  },
  'person-merge': {
    system: PERSON_MERGE_SYSTEM,
    user: 'Name in the meeting "{meeting}": {other}\nPerson on file: {person}{role}',
    schema: {
      type: 'object',
      properties: { same: { type: 'boolean' }, line: { type: 'string' } },
      required: ['same', 'line']
    }
  }
};

/** @param {any} words the host's words table (may hold `model`) @param {string} jobName */
function getLoomModelWords(words, jobName) {
  const own = words && words.model && words.model[jobName];
  return own || LOOM_MODEL_WORDS[jobName];
}

/** @param {string} template @param {Record<string, string>} values */
function fillLoomModelWords(template, values) {
  return template.replace(/\{(\w+)\}/g, (place, name) => (values[name] === undefined ? '' : String(values[name])));
}

if (typeof module !== 'undefined') module.exports = { LOOM_MODEL_WORDS, getLoomModelWords, fillLoomModelWords };
