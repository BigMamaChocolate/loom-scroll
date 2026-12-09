// caps: none
// Tapestry (view): Home, Look 2: the look rule table run on the live page, behind the `debugRules` setting (the gate's
// --rules turns it on). Each fault is one console.error ("Loom rule fault: ..."), which obsidian-check reads; one debug
// line says the table ran. Setting off: nothing runs. Tested in Node: tapestry/test/home/home-look-rules-live.test.js.
const { runRuleTable, getBoardRefs } = require('./home-look-rule-table.ts');
const { getLookRows } = require('./home-look-slots.ts');
import type { PlacedRow } from '../types/look-pack';

/** The most width the board is drawn at (the board's sizes for C4-C6 and C8 are read from it). */
const FEED_CAP = 1480;

/** @returns the faults found and logged (none when the setting is off) */
function checkLookRules(page: { settings: any; lookData: any; rows: PlacedRow[]; total: number; isNarrow: boolean }) {
  const { settings, lookData, rows, total, isNarrow } = page;
  if (!settings?.debugRules) return [];
  const board = isNarrow ? undefined : getBoardRefs(getLookRows(lookData, FEED_CAP));
  const faults: string[] = runRuleTable(
    { rows },
    { platform: 'desktop', viewportH: window.innerHeight, isHeroFull: true, total, board }
  );
  for (const fault of faults) console.error('Loom rule fault: ' + fault);
  console.debug(`Loom rules checked: ${rows.length} rows, ${faults.length} faults`);
  return faults;
}

if (typeof module !== 'undefined') module.exports = { checkLookRules };
