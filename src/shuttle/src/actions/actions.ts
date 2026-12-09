// caps: none
// Shuttle (view-model): the action registry (growth-levers.md L4): one file per action in this folder,
// `{ id, run(card, act, host) -> Promise<outcome> }`. Cards list action ids; resolveAction says which entry runs a
// button; the view applies the outcome. General: any surface (Home today, a Novel feed later) uses the same entries.
// outcome: { open?: path, away?: 'done'|'later'|'keep'|'never', gone?: true, next?: true, said?, error?,
//   ask?: question, soon?: label }
//   (open = open the note; away = put the card away with that decision; gone = hide it, the command already did the
//   work; next = show the next card of this kind at once, not in the "new cards" line (the Next task card); said /
//   error = tell the user; ask = put this question in Home's box and ask it (Explain a bit more); soon = the button is
//   not built yet).
// host: { command(cardId, actionId, ctx), tickLoop(loop), dealerAct(dealer, actionId), park?(text), unpark?(parked),
//   drop?: number[] } (what the view hands in; an entry uses only what it needs).
// An entry may declare `closes` (how it folds its card) and, for a shot action, `command` + `said`; CLOSES_OF and
// SAID_OF_COMMAND are those declarations by entry id and command id.
// resolveAction(card, act) -> entry id; runAction(card, act, host) -> outcome.
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/actions/actions.test.js.
const { accept } = require('./accept.ts');
const { askNow } = require('./ask-now.ts');
const { dealerCard } = require('./dealer-card.ts');
const { done } = require('./done.ts');
const { keep } = require('./keep.ts');
const { later } = require('./later.ts');
const { makeProject } = require('./make-project.ts');
const { merge } = require('./merge.ts');
const { never } = require('./never.ts');
const { notNow } = require('./not-now.ts');
const { open } = require('./open.ts');
const { openBoth } = require('./open-both.ts');
const { shotKeep } = require('./shot-keep.ts');
const { shotLetGo } = require('./shot-let-go.ts');
const { shotPark } = require('./shot-park.ts');
const { shotTrim } = require('./shot-trim.ts');
const { showNewer } = require('./show-newer.ts');
const { soon } = require('./soon.ts');
const { tagAway } = require('./tag-away.ts');
const { taskDone } = require('./task-done.ts');
const { tickLoop } = require('./tick-loop.ts');

/** How an act folds its card: the fold and what plays before it (read by tapestry's home-close-kind.ts). */
type Closes = { kind: 'done' | 'later' | 'never' | 'fold'; lead: 'tick' | 'tuck' | '' };
// An entry declares what it adds to the common shape: `closes` when it folds the card; `command` + `said` when it is a
// shot action (the command id the host runs and the fixed words said after it).
type Entry = {
  id: string;
  run: (card: any, act: any, host: any) => Promise<Record<string, any>>;
  closes?: Closes;
  command?: string;
  said?: string;
};

const ACTIONS: Record<string, Entry> = {};
for (const entry of [
  accept,
  askNow,
  dealerCard,
  done,
  keep,
  later,
  makeProject,
  merge,
  never,
  notNow,
  open,
  openBoth,
  shotKeep,
  shotLetGo,
  shotPark,
  shotTrim,
  showNewer,
  soon,
  tagAway,
  taskDone,
  tickLoop
])
  ACTIONS[entry.id] = entry;

/** The entries that fold their card, by entry id, as each declares it. */
const CLOSES_OF: Record<string, Closes> = {};
/** The fixed words of the shot actions, by the command id each runs, as each declares it. */
const SAID_OF_COMMAND: Record<string, string> = {};
for (const entry of Object.values(ACTIONS)) {
  if (entry.closes) CLOSES_OF[entry.id] = entry.closes;
  if (entry.command && entry.said) SAID_OF_COMMAND[entry.command] = entry.said;
}

// The card button ids that name an entry by another name (cards and bolts keep their ids; files have plain names).
const ENTRY_OF: Record<string, string> = {
  notnow: 'not-now',
  'shot-letgo': 'shot-let-go',
  newer: 'show-newer',
  more: 'ask-now' // (Explain a bit more on the Learn card)
};

// The buttons that edit an AI-Off tag card's note.
const TAG_AWAY = ['done', 'later', 'never'];

/** Which entry runs a button: a button with a path opens it; the dealer's card hands every button to the dealer; Done
 *  on an open loop ticks it; else the entry of the button's id; an id no entry has is not built yet. */
function resolveAction(card: any, act: { id: string; path?: string }): string {
  if (act.path) return 'open';
  if (card.tagged && TAG_AWAY.includes(act.id)) return 'tag-away'; // (an AI-Off tag card: a tag edit, no decision)
  if (card.dealer) return 'dealer-card';
  if (act.id === 'done' && card.loop) return 'tick-loop';
  const entryId = ENTRY_OF[act.id] ?? act.id;
  return ACTIONS[entryId] && entryId !== 'soon' ? entryId : 'soon';
}

/** Runs a button's entry; what the view does next is in the outcome. */
const runAction = (card: any, act: any, host: any): Promise<Record<string, any>> =>
  ACTIONS[resolveAction(card, act)].run(card, act, host);

if (typeof module !== 'undefined') module.exports = { ACTIONS, CLOSES_OF, SAID_OF_COMMAND, resolveAction, runAction };
