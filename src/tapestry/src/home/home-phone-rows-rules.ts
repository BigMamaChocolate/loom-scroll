// caps: none
// Tapestry (view): Home, the phone list cards' pure decisions (design laws, phone page, 2026-11-09). The recap card
// ("Since you last looked") and the "One note or two?" card are drawn on the phone as pill, one title, up to three list
// rows, then the template's one button row. A row is the kind in 13 px mute and the note name(s) in 15 px ink; it is a
// 44 px target that opens its note only when it names exactly one. More than three rows: "See all" (no number).
// Heights: every list card is the one main height now (B2); the kind below is only a hook for the layout. Three rows
// (pill, title, 3 x 44, the button row, the card's 32 and 30 padding) fit the main card on a 390 x 844 phone.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-phone-rows-rules.test.js.

/** Rows drawn before "See all". */
const ROWS_SHOWN = 3;
/** Rows a list holds at most. */
const ROWS_LIMIT = 30;
const TAG_LIST_MIN = 2; // (a tag card is drawn as a list from two notes)
/** The rows that still fit the standard card (with the title and the button row). */
const ROWS_IN_STANDARD = 2;

const SINCE_KINDS: Record<string, string> = { added: 'New', changed: 'Changed' };

type Row = { kind: string; names: string[]; paths: string[] };
type RecentEntry = { source?: string; items?: Array<{ outcome: string; name?: string }> };
type ListKind = 'recap' | 'since' | 'twonotes';

/** How many rows are shown and whether a "See all" is needed. */
function getRowsSplit(count: number): { shown: number; hasMore: boolean } {
  return { shown: Math.min(count, ROWS_SHOWN), hasMore: count > ROWS_SHOWN };
}

/** The rows of "Since you last looked": one per note (a note changed twice is one row), New or Changed, in order. The
 *  list shows three rows and stops (law 4, 2026-11-23): the extras are not kept, and there is no "See all". */
function getSinceRows(recent: RecentEntry[] | undefined): Row[] {
  const rows: Row[] = [],
    seen = new Set<string>();
  for (const entry of recent || [])
    for (const item of entry.items || []) {
      const kind = SINCE_KINDS[item.outcome];
      if (!kind || !item.name || seen.has(item.name)) continue;
      seen.add(item.name);
      rows.push({ kind, names: [item.name], paths: entry.source ? [entry.source] : [] });
    }
  return rows.slice(0, ROWS_SHOWN);
}

/** The rows a card brings (`card.rows`); a row with no note name is left out. */
function getCardRows(card: { rows?: Row[]; tagged?: unknown } | undefined): Row[] {
  const rows = ((card && card.rows) || []).filter((row) => row && row.names && row.names.length > 0);
  // (a tag card with one note has no list to show: its own title and words stay, as on the desktop)
  if (card && card.tagged && rows.length < TAG_LIST_MIN) return [];
  return rows.slice(0, ROWS_LIMIT);
}

/** What a row opens: its note (the path, else the name) when it names exactly one; '' for none. */
function getRowTarget(row: Row): string {
  return row.names.length === 1 ? row.paths[0] || row.names[0] : '';
}

/** The height of a list card: the two-note card and three or more rows are tall, a shorter list is standard. */
function getRowsHeightKind({ kind, count }: { kind: ListKind; count: number }): 'standard' | 'tall' {
  return kind === 'twonotes' || count > ROWS_IN_STANDARD ? 'tall' : 'standard';
}

if (typeof module !== 'undefined')
  module.exports = {
    ROWS_SHOWN,
    ROWS_LIMIT,
    getRowsSplit,
    getSinceRows,
    getCardRows,
    getRowTarget,
    getRowsHeightKind
  };
