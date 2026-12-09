// caps: none
// Shuttle (view-model): the channel door between the view and Loom. Plain functions and a tiny listener list, no
// framework, no port.
// createChannels(loom, mappersByChannel, hooks?) -> { available(), get(channel), subscribe(channel, fn) -> off,
// command(cardId, actionId, ctx), refresh(changed?) }
//   mappersByChannel = { zones: [mapper], shelf: [mapper], feed: [mapper], tide: [mapper] } (a channel with no mapper
//   is not offered; tide = the scroll past today, Personal only: forgotten-map.ts)
//   hooks.hostOf() = the `host` object the mappers get (lastOpen, seen, noteMeta...); optional, {} when left out
//   hooks.onFirstUse(channel) = called once, the first time a channel is read or subscribed (jobs on demand)
//   hooks.log(text) = where a throwing listener is written; the console when left out
// get: the last cards of the channel while it is clean; a channel is dirty when a job of one of its mappers' kinds
// finished (or one of their findings went stale) or a decision changed, and only then does it ask loom.present again.
// subscribe: fn({ added, updated, removed }) after a refresh changes the channel;
// added = cards not shown yet, updated = cards whose note paths are in `changed`, removed = ids of cards that are gone
// (loomCardDiff).
// refresh(changed): the owner calls it when jobs have finished (V1b: after events); the channels themselves never poll.
// command: looks the card up in the channels' shown cards (its key and finding ids make the Command v1), runs
// loom.command, then refreshes the channels; a command that wrote notes first runs loom.flush() and loom.refresh()
// (when the loom has them), so their cards are rebuilt and updated in place instead of removed.
// kit requires (dev/tools/to-modules.js)
const { getLoomCardDiff } = require('./card-diff.ts');
/**
 * @typedef {{ added: any[], updated: any[], removed: string[] }} ChannelChange
 */

/**
 * The last cards of each channel and which of them are dirty (see the header). `loom.on` is how a finished job or a
 * stale mark reaches it; a loom without `on` leaves the channels dirty only through refresh and command.
 * @param {any} loom
 * @param {Map<string, Set<string>>} kindsOf the kinds each channel's mappers read
 * @param {() => any} getHostNow
 */
function makeCardCache(loom, kindsOf, getHostNow) {
  /** @type {Map<string, { cards: any[], dirty: boolean }>} */
  const lastCards = new Map();
  const markDirty = (kinds) => {
    for (const [channel, entry] of lastCards)
      if (!kinds || Array.from(kinds).some((kind) => kindsOf.get(channel).has(kind))) entry.dirty = true;
  };
  if (loom.on) loom.on('cards-changed', (payload) => markDirty(payload && payload.kinds));
  function compute(channel) {
    const cards = loom.present(channel, getHostNow());
    lastCards.set(channel, { cards, dirty: false });
    return cards;
  }
  function read(channel) {
    const last = lastCards.get(channel);
    return last && !last.dirty ? last.cards : compute(channel);
  }
  return { markDirty, compute, read };
}

/** The notes a command wrote, once their jobs have rerun (a write marks their findings stale until then: run them now,
 *  so the card is updated in place and never folded away; user, 2026-11-08). */
async function getWrittenRerun(
  loom: { flush?(): Promise<any>; refresh?(): Promise<any> },
  result: any
): Promise<string[]> {
  const written = (result && result.paths) || [];
  if (written.length && loom.flush) await loom.flush();
  // (the jobs read the notes, so the note list's hashes moved: list again, or the new findings look stale and hide)
  if (written.length && loom.refresh) await loom.refresh();
  return written;
}

// One broken listener never stops the others, but it is not silent.
function tellListeners(entry, log, change) {
  for (const listener of Array.from<(change: unknown) => void>(entry.listeners)) {
    try {
      listener(change);
    } catch (error) {
      log('a channel listener threw: ' + ((error && error.message) || String(error)));
    }
  }
}

/**
 * @param {{ present(channel: string, host: any): any[], command(cmd: any): Promise<any>, on?(event: string, fn:
 * (payload: any) => void): any, flush?(): Promise<any> }} loom
 * @param {Record<string, any[]>} mappersByChannel
 * @param {{ hostOf?: () => any, onFirstUse?: (channel: string) => void, log?: (text: string) => void }} [hooks]
 */
function createChannels(loom, mappersByChannel, hooks) {
  const offered = Object.keys(mappersByChannel).filter((channel) => (mappersByChannel[channel] || []).length > 0);
  /** @type {Map<string, { shown: any[], listeners: Set<(change: ChannelChange) => void> }>} */
  const watching = new Map();
  const used = new Set();
  const log = (hooks && hooks.log) || ((text) => console.warn('Loom:', text));
  const kindsOf = new Map(
    offered.map((channel) => [channel, new Set([].concat(...mappersByChannel[channel].map((mapper) => mapper.kinds)))])
  );
  const cache = makeCardCache(loom, kindsOf, () => (hooks && hooks.hostOf ? hooks.hostOf() : {}));

  function get(channel) {
    if (!offered.includes(channel)) return [];
    if (!used.has(channel)) {
      used.add(channel);
      if (hooks && hooks.onFirstUse) hooks.onFirstUse(channel);
    }
    return cache.read(channel);
  }

  function subscribe(channel, onChange) {
    if (!watching.has(channel)) watching.set(channel, { shown: get(channel), listeners: new Set() });
    const entry = watching.get(channel);
    entry.listeners.add(onChange);
    return () => {
      entry.listeners.delete(onChange);
      // the next subscriber starts from what is shown then
      if (!entry.listeners.size && watching.get(channel) === entry) watching.delete(channel);
    };
  }

  // The owner's call: what the mappers see besides findings (settings, tides, the clock) may have changed too, so the
  // open channels ask again; the others are only marked dirty and ask when next read.
  function refresh(changed) {
    cache.markDirty(undefined);
    for (const [channel, entry] of watching) {
      if (!entry.listeners.size) continue;
      const cards = cache.compute(channel);
      const plan = getLoomCardDiff(entry.shown, cards, changed);
      entry.shown = cards;
      if (plan.waiting.length || plan.update.length || plan.fold.length)
        tellListeners(entry, log, { added: plan.waiting, updated: plan.update, removed: plan.fold });
    }
  }

  async function getCommand(cardId, actionId, ctx) {
    // (the shown cards: a clean channel gives its last cards, so nothing is presented again for a lookup)
    const card = offered.flatMap((channel) => get(channel)).find((each) => each.id === cardId);
    if (!card) return { done: false, error: 'that card is not there any more' };
    const result = await loom.command({
      v: 1,
      cardId,
      actionId,
      key: card.key,
      findingIds: card.findings || [],
      ctx: ctx || {}
    });
    refresh(await getWrittenRerun(loom, result)); // a decision (or a write) changed what the mappers drop
    return result;
  }

  return { available: () => offered.slice(), get, subscribe, command: getCommand, refresh };
}

if (typeof module !== 'undefined') module.exports = { createChannels };
