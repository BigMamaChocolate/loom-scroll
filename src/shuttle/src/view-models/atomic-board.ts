// caps: none
// Shuttle view model (atomic-board): what the Behind the scenes board and the Tuning page need from the atomic filing
// bolts, as plain data, so Tapestry never requires a bolt.
// getTuningRows(settings) -> one row per knob { key, label, kind, min, max, options, value } (saved value or default)
// saveTuningRows(settings, input) -> { settings: saved values merged over the old, errors }
// getBoardView({ isOn, run, waiting }) -> { headline, lines }: the Off line, or what waits and what the last run did
// MAINTENANCE_BUTTONS: [{ id, label }]
// All sentences are draft words the user approves.
const {
  TUNING_FIELDS,
  getTuningDefaults,
  cleanTuning
} = require('../../../bolts/src/atomic-maintenance/tuning-settings.ts');
const { FILING_WAITS_WORDS, PHONE_INBOX_WORDS } = require('../../../bolts/src/atomic-filer/off-words.ts');

const MAINTENANCE_BUTTONS = [
  { id: 'lint', label: 'Check links' },
  { id: 'lint_fix', label: 'Link notes that have none' },
  { id: 'reindex', label: 'Rebuild the index' },
  { id: 'doctor', label: 'Check the setup' }
];

type Row = {
  key: string;
  label: string;
  kind: string;
  min: number;
  max: number;
  options: string[];
  value: string | number;
};

function getTuningRows(settings: Record<string, unknown> = {}): Row[] {
  const defaults = getTuningDefaults();
  return TUNING_FIELDS.map((field: any) => {
    const saved = settings[field.key];
    return {
      key: field.key,
      label: field.label,
      kind: field.kind,
      min: field.min,
      max: field.max,
      options: [...field.options],
      value: saved === undefined || saved === null ? defaults[field.key] : (saved as string | number)
    };
  });
}

function saveTuningRows(settings: Record<string, unknown>, input: Record<string, unknown>) {
  const { clean, errors } = cleanTuning(input);
  return { settings: { ...settings, ...clean }, errors };
}

const getWaitingWords = (waiting: number): string =>
  waiting
    ? `${waiting} ${waiting === 1 ? 'note is' : 'notes are'} waiting to be filed.`
    : 'Nothing is waiting to be filed.';

function getBoardView(state: { isOn: boolean; run: any; waiting: number }) {
  if (!state.isOn) return { headline: FILING_WAITS_WORDS, lines: [] as string[] };
  const { run } = state;
  if (run && run.status === 'phone') return { headline: PHONE_INBOX_WORDS, lines: [] as string[] };
  if (run && run.status === 'down') {
    return { headline: 'The AI could not be reached. Notes stay in the inbox until it can.', lines: [] as string[] };
  }
  return { headline: getWaitingWords(state.waiting), lines: run ? [...run.lines] : [] };
}

if (typeof module !== 'undefined') {
  module.exports = {
    getTuningRows,
    saveTuningRows,
    getBoardView,
    MAINTENANCE_BUTTONS,
    FILING_WAITS_WORDS
  };
}
