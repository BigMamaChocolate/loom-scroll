// caps: none
// Shuttle: when an empty Home seat still shows its sample. A sample goes for good once its seat has held a real card;
// the plugin remembers it per seat label (the empty-hint label of the slot) in settings.sampleSeatsFilled, a record
// { label: true }. After that the seat behaves as it did before samples existed. Pure, no Obsidian.
// Tested in Node: shuttle/test/home/sample-seats.test.js.

type Filled = Record<string, true>;
type Hint = { line?: string; button?: unknown; stays?: unknown; sample?: string };

/** The seat label a drawn card of this type fills (the labels the recipes give their empty seats). */
const LABEL_OF_CARD: Record<string, string> = {
  guess: 'Best guess',
  contra: 'Contradictions',
  twonotes: 'Contradictions',
  // (the bubble seat is labelled "Still open?": the resurfaced open loop, or a Verbal card, fills it)
  verbal: 'Still open?',
  resurfaced: 'Still open?',
  loop: 'Open loops',
  todos: 'Capture',
  meeting: 'Capture',
  person: 'Person',
  handme: 'Next task',
  recap: 'Look back'
};
const LABEL_OF_ZONE: Record<string, string> = { meeting: 'Next event' };

/** Whatever data.json holds -> a clean record: only seats flagged true stay. */
function getCleanSeatsFilled(value: unknown): Filled {
  const clean: Filled = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return clean;
  for (const [label, flag] of Object.entries(value as Record<string, unknown>)) if (flag === true) clean[label] = true;
  return clean;
}

/** @returns whether the seat of this label still shows its sample (a seat that never held a real card does). */
function isSampleKept(filled: Filled | undefined, label: string): boolean {
  return !(filled && Object.prototype.hasOwnProperty.call(filled, label) && filled[label] === true);
}

/** @returns the record with this seat added; the same record back when it was already there. */
function addSeatFilled(filled: Filled | undefined, label: string): Filled {
  if (filled && !isSampleKept(filled, label)) return filled;
  return { ...(filled || {}), [label]: true };
}

/** @returns the empty-hint label of the seat a drawn source fills, or '' (a source that has no sample seat). */
function getSeatLabel(source: { kind: string; zone?: string }, card?: { type?: string }): string {
  const getOwn = (table: Record<string, string>, key: string | undefined) =>
    key && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : '';
  if (source.kind === 'cover') return 'Projects';
  if (source.kind === 'zone') return getOwn(LABEL_OF_ZONE, source.zone);
  return getOwn(LABEL_OF_CARD, card?.type);
}

/** @returns the hint as it was before samples existed: without its sample; null when nothing else was in it. */
function getHintWithoutSample(hint: Hint | null | undefined): Hint | null {
  if (!hint) return null;
  if (!hint.sample) return hint;
  const rest = { ...hint };
  delete rest.sample;
  return rest.line || rest.button || rest.stays ? rest : null;
}

if (typeof module !== 'undefined')
  module.exports = { addSeatFilled, getCleanSeatsFilled, getHintWithoutSample, getSeatLabel, isSampleKept };
