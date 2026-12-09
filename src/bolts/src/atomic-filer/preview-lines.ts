// caps: none
// Bolts (pure): the lines Preview shows, and the filing log: one placement as text. Ports the new / merge log lines
// of _integrate in dev/engine/zk.py.
//   New note: <note>, then Linked to: <a>, <b> (no line when there are no links)
//   Added to: <note>
//   then, indented (the page puts them in one closed Details row): How alike: <score> (a merge with one), what a
//   merge adds (or "nothing new, a mention is logged") and why: the judge's reason
// formatPlacement(placement) -> lines; formatFailure(name, message) -> a line
// Tested in Node (test/atomic-filer/preview-lines.test.js).

type Placement = {
  title: string;
  action: string;
  note: string;
  links: string[];
  sim: number | null;
  reason: string;
  added: string;
};

const SIM_DIGITS = 2;

function formatPlacement(placement: Placement): string[] {
  const lines: string[] = [];
  if (placement.action === 'new') {
    lines.push(`New note: ${placement.note}`);
    if (placement.links.length) lines.push(`Linked to: ${placement.links.join(', ')}`);
  } else {
    lines.push(`Added to: ${placement.note}`);
    if (placement.sim !== null) lines.push(`  How alike: ${placement.sim.toFixed(SIM_DIGITS)}`);
    lines.push(placement.added ? `  adds: ${placement.added}` : '  nothing new, a mention is logged');
  }
  if (placement.reason) lines.push(`  why: ${placement.reason}`);
  return lines;
}

function formatFailure(name: string, message: string): string {
  return `FAILED ${name}: ${message}`;
}

if (typeof module !== 'undefined') module.exports = { formatPlacement, formatFailure };
