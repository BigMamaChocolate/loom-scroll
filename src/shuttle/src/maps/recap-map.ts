// caps: none
// Shuttle (view-model) helper: the "since you last looked" recap of Work Home, from `change` findings (zones.js
// 169-180).
// build(changes, { seen }, { now, words }) ->{ card, recapState, recap }
//   card = what the kit's createRecap offers on 'open' (or null); recapState = { recent, lastSeen }; recap = the
//   createRecap object.
// Events are the changes after the user's last "Got it" (seen, else seven days back), newest first, thirty at most.
// kit requires (dev/tools/to-modules.js)
const { DAY_MS, LOOK_BACK_DAYS, getNewNames } = require('../../../bolts/src/zones/zones.js');
const { getTitleOfNote } = require('../../../bolts/src/text/note-names.ts');
const { createRecap } = require('../../../bolts/src/since-last-look/since-last-look.ts');
const loomWorkRecap = {
  eventLimit: 30,
  /**
   * @param {{ subject: string, data: { basename: string, mtime: number, ctime: number, line?: string } }[]} changes
   * @param {{ seen?: string }} host
   * @param {{ now: number, words: object }} when now in ms, and the recap words of the host's words table
   */
  build(changes, host, when) {
    const { now, words: recapWords } = when;
    const cutoff = host.seen || new Date(now - LOOK_BACK_DAYS * DAY_MS).toISOString();
    const after = changes.filter((found) => found.data.mtime && new Date(found.data.mtime).toISOString() > cutoff);
    const newest = after
      .sort((first, second) => second.data.mtime - first.data.mtime)
      .slice(0, loomWorkRecap.eventLimit);
    const events = newest.map((found) => ({
      when: new Date(found.data.mtime).toISOString(),
      source: found.subject,
      items: [
        {
          outcome: found.data.ctime && new Date(found.data.ctime).toISOString() > cutoff ? 'added' : 'changed',
          name: getTitleOfNote(found.data.basename, found.data.line)
        }
      ]
    }));
    const recapState = { recent: events, lastSeen: host.seen || cutoff };
    const words = Object.assign({}, recapWords, {
      line: (total, fresh) => getNewNames(fresh, 'added', 'New: ') || getNewNames(fresh, 'changed', 'Changed: '),
      held: () => (getNewNames(events, 'added', 'x') ? getNewNames(events, 'changed', 'Changed: ') : '')
    });
    const recap = createRecap({ state: { get: () => recapState, save: async () => {} }, words, now: () => now });
    return { card: recap.offer('open')[0] || null, recapState, recap };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkRecap };
