// caps: none
// Bolts (pure): whatever the model answered -> a verdict of fixed shape. Ports normalise_verdict of dev/engine/zk.py.
// "same" only counts with a note number above 0; numbers are real numbers cut to whole ones; related keeps only
// numbers above 0. The number is not checked against the list shown: the placer does that.
// normaliseVerdict(answer) -> { decision: 'same' | 'new', same_as, related, new_information, reason }
// Tested in Node (test/atomic-judge/get-verdict.test.js).

type Verdict = {
  decision: 'same' | 'new';
  same_as: number;
  related: number[];
  new_information: string;
  reason: string;
};

/** A real number cut to a whole one (toward zero, like Python's int); anything else is 0. */
function toWhole(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.trunc(value);
}

/** Python's str(): null and missing become an empty line. */
function toText(value: unknown): string {
  return value ? String(value) : '';
}

/** The note numbers the AI answered a plain yes for; a missing, unreadable or mixed answer counts as no. */
function getYesNotes(value: unknown): number[] {
  const entries = Array.isArray(value) ? value : [];
  const said = new Map<number, boolean>();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const number = toWhole((entry as any).note);
    if (number < 1) continue;
    said.set(number, (said.get(number) ?? true) && (entry as any).yes === true);
  }
  return [...said].filter(([, isYes]) => isYes).map(([number]) => number);
}

function normaliseVerdict(answer: any): Verdict {
  const source = answer && typeof answer === 'object' ? answer : {};
  const related = getYesNotes(source.same_subject);
  const sameAs = toWhole(source.same_as);
  return {
    decision: source.decision === 'same' && sameAs > 0 ? 'same' : 'new',
    same_as: sameAs,
    related,
    new_information: toText(source.new_information),
    reason: toText(source.reason)
  };
}

if (typeof module !== 'undefined') module.exports = { normaliseVerdict };
