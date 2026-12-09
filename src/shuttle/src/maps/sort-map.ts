// caps: none
// Shuttle (view-model) mapper `work-sort` (channel feed; kind sort-proposal): the "Sort this note?" card, one note at a
// time (the newest note with a proposal), Accept / Edit / Not now.
// The card's title is the note's title, its text the lines Accept would write. Accept is a command (the job's apply
// writes the front matter, one undo step); Edit opens the note; Not now puts the card away until tomorrow.
// The card names the label finding first, then the classify one; the commander passes both to apply.
// kit requires (dev/tools/to-modules.js)
const { getSortMerged, getSortOrdered } = require('../../../bolts/src/sort-apply/sort-apply.js');
const { getDecisionIsPutAway } = require('../../../bolts/src/decisions/decisions.ts');

const getBasename = (path: string): string => String(path).replace(/^.*\//, '').replace(/\.md$/i, '');

/** @param {any} finding */
const getMtimeOf = (finding: any): number => (finding.sources && finding.sources[0] && finding.sources[0].mtime) || 0;

/** @param {any[]} findings @returns {Map<string, any[]>} the findings of each note, label first */
function getFindingsByNote(findings: any[]): Map<string, any[]> {
  const byNote = new Map<string, any[]>();
  for (const finding of findings) byNote.set(finding.subject, [...(byNote.get(finding.subject) || []), finding]);
  for (const [path, list] of byNote) byNote.set(path, getSortOrdered(list));
  return byNote;
}

/** @param {any[]} list @returns {string} what Accept would do: the lines it writes, then the notes it would make */
function getSortText(list: any[], add: Record<string, any>): string {
  const lines = Object.entries(add).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`);
  const split = list.find((finding) => finding.data && finding.data.split);
  if (split) lines.push('Split into: ' + split.data.split.parts.map((part: any) => part.title).join(' · '));
  return lines.join(' · ');
}

/** @param {any[]} list */
const getNewestMtime = (list: any[]): number => Math.max(...list.map(getMtimeOf));

const loomMapWorkSort = {
  id: 'work-sort',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['sort-proposal'],
  present(findings, ctx) {
    const byNote = getFindingsByNote(findings.filter((finding) => finding.kind === 'sort-proposal'));
    const paths = Array.from(byNote.keys()).sort(
      (first, second) => getNewestMtime(byNote.get(second)) - getNewestMtime(byNote.get(first))
    );
    // (the core drops a put-away card after the mapper, so the mapper skips those notes itself: Not now shows the
    // next one)
    const isAway = (each) => getDecisionIsPutAway(ctx.decisions && ctx.decisions.get('sort:' + each), ctx.now);
    const path = paths.find((each) => !isAway(each));
    if (!path) return [];
    const list = byNote.get(path);
    const merged = getSortMerged(list);
    const recordId = 'sort:' + path;
    return [
      {
        id: recordId,
        type: 'sort',
        moment: 'other',
        shape: 'plain',
        size: 'narrow',
        tone: 'teal',
        source: 'Sorting',
        tag: 'Sort this note?',
        title: getBasename(path),
        text: getSortText(list, merged.add),
        sub: (merged.guess ? 'A guess. ' : '') + merged.why.join(' '),
        guess: merged.guess,
        actions: [
          { id: 'accept', label: 'Accept', style: 'solid' },
          { id: 'edit', label: 'Edit', style: 'line', path },
          { id: 'notnow', label: 'Not now', style: 'line' }
        ],
        paths: [path],
        key: recordId,
        findings: list.map((finding) => finding.id),
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkSort };
