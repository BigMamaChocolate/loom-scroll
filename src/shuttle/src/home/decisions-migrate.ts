// caps: none
// Shuttle: Work Home's old `away` map moves into `decisions` (contract D3), with the same keys (`loop:<path>|<text>`,
// `thin:<path>`...). Pure; tested in Node.
// whDecisionsMigrate(away, decisions, now) -> { decisions, added }
//   away      = { key: ms | 'never' } as kept in data.json until now (left as it was: the caller never edits it)
//   decisions = the table already in data.json; a key that is already there is never overwritten
//   'never' -> { status: 'never' }   a time -> { status: 'later', until }   anything else is skipped
/**
 * @param {Record<string, unknown> | undefined} away
 * @param {Record<string, any> | undefined} decisions
 * @param {number} now
 * @returns {{ decisions: Record<string, any>, added: number }}
 */
function getWhDecisionsMigrate(away, decisions, now) {
  const table = Object.assign({}, decisions);
  let added = 0;
  for (const [key, value] of Object.entries(away || {})) {
    if (table[key]) continue;
    if (value === 'never') table[key] = { status: 'never', at: now };
    else if (typeof value === 'number' && Number.isFinite(value))
      table[key] = { status: 'later', until: value, at: now };
    else continue;
    added++;
  }
  return { decisions: table, added };
}

if (typeof module !== 'undefined') module.exports = { getWhDecisionsMigrate };
