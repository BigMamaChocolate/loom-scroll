// caps: none
// Bolts (pure): the knobs of the Tuning page, with their limits and defaults, and how a saved value is cleaned. Ports
// TUNABLE and set_settings of dev/engine/zk_server.py (merge style, merge, candidate, link and ask floors, top k),
// plus the floors of the words scale. The names are the ones the filer, placer and search already read.
// TUNING_FIELDS: [{ key, label, kind: 'choice' | 'float' | 'int', min, max, options, default }]
//   labels are draft words
// getTuningDefaults() -> { key: default }
// cleanTuning(input) -> { clean, errors, isEmpty }: a float is rounded to 2 places, an int cut; a value out of range, a
//   wrong choice or a non-number is an error for its key and is left out of `clean`; other keys are dropped
// Tested in Node (test/atomic-maintenance/tuning-settings.test.js).
const { VECTOR_FLOORS, WORD_FLOORS } = require('../atomic-place/place-floors.ts');

type TuningField = {
  key: string;
  label: string;
  kind: 'choice' | 'float' | 'int';
  min: number;
  max: number;
  options: string[];
  default: string | number;
};

const ASK_FLOOR = 0.4; // the engine's ask_floor
const FLOAT_PLACES = 100;
const FLOOR_RANGE = { min: 0, max: 1 };
const NO_OPTIONS: string[] = [];

function makeFloor(key: string, label: string, fallback: number): TuningField {
  return { key, label, kind: 'float', ...FLOOR_RANGE, options: NO_OPTIONS, default: fallback };
}

const TUNING_FIELDS: TuningField[] = [
  {
    key: 'mergeStyle',
    label: 'How readily ideas are merged into one note',
    kind: 'choice',
    min: 0,
    max: 0,
    options: ['broad', 'strict'],
    default: 'broad'
  },
  makeFloor('mergeFloor', 'How alike two ideas must be to merge (by meaning)', VECTOR_FLOORS.merge),
  makeFloor('candidateFloor', 'How alike a note must be to be shown to the AI (by meaning)', VECTOR_FLOORS.candidate),
  makeFloor('linkFloor', 'How alike a note must be to be linked (by meaning)', VECTOR_FLOORS.link),
  makeFloor('askFloor', 'How alike a note must be to show in a search (by meaning)', ASK_FLOOR),
  {
    key: 'topK',
    label: 'How many near notes to look at',
    kind: 'int',
    min: 1,
    max: 20,
    options: NO_OPTIONS,
    default: 5
  },
  makeFloor('wordMergeFloor', 'How alike two ideas must be to merge (by words)', WORD_FLOORS.merge),
  makeFloor('wordLinkFloor', 'How alike a note must be to be linked (by words)', WORD_FLOORS.link),
  makeFloor('wordCandidateFloor', 'How alike a note must be to be shown to the AI (by words)', WORD_FLOORS.candidate),
  makeFloor('wordAskFloor', 'How alike a note must be to show in a search (by words)', WORD_FLOORS.candidate)
];

function getTuningDefaults(): Record<string, string | number> {
  const defaults: Record<string, string | number> = {};
  for (const field of TUNING_FIELDS) defaults[field.key] = field.default;
  return defaults;
}

/** @returns {string | number} the cleaned value; throws when it is not valid for the field */
function cleanValue(field: TuningField, value: unknown): string | number {
  if (field.kind === 'choice') {
    if (typeof value !== 'string' || !field.options.includes(value)) throw new Error('not a choice');
    return value;
  }
  const number = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(number)) throw new Error('not a number');
  const clean = field.kind === 'int' ? Math.trunc(number) : Math.round(number * FLOAT_PLACES) / FLOAT_PLACES;
  if (clean < field.min || clean > field.max) throw new Error('out of range');
  return clean;
}

function cleanTuning(input: Record<string, unknown>) {
  const clean: Record<string, string | number> = {};
  const errors: Record<string, string> = {};
  for (const field of TUNING_FIELDS) {
    if (!(field.key in input)) continue;
    try {
      clean[field.key] = cleanValue(field, input[field.key]);
    } catch (error) {
      errors[field.key] = `${String(input[field.key])} is not a valid value for ${field.key}.`;
    }
  }
  return { clean, errors, isEmpty: !Object.keys(clean).length && !Object.keys(errors).length };
}

if (typeof module !== 'undefined') module.exports = { TUNING_FIELDS, getTuningDefaults, cleanTuning };
