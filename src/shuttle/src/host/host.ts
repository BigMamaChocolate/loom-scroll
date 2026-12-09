// caps: notes-read, notes-write
// Shuttle: the one Loom, wired into the plugin by home-wire-core.ts (V1b). Tested in Node (test/host.test.js).
// whHost(deps) -> { loom, store, decisions, channels, start() }
//   deps = { manifestDir, adapter, io, state, undo, now, words, conv, jobs, mappers, log?, hostOf?, stamps?,
//   accounts?, hub?, drafts?, pictures?, chat?, onFirstUse?(channel) }   onFirstUse: the first get or subscribe of a
//   channel (jobs on demand); accounts(channel, cards, host) -> cards: stamps and filters cards by their notes' tags
//   (Personal only); a job's apply is handed the folder names saved in state.get() as ctx.folders;
//   chat = { json(req), release() } over the plugin's own Ollama (absent = no model findings)
//   stamps(cards) -> cards: optional, wraps loom.present for the channels (card-stamps.js keeps unchanged cards'
//   stamps)
//   manifestDir = Obsidian's manifest.dir; findings live at <manifestDir>/findings/<job>.json (contract D2)
//   adapter / io / state / undo are the thin Obsidian wrappers the plugin hands in, so this logic runs without
//   Obsidian:
//     adapter = vault adapter shape { exists, read, write, list, mkdir }   io = { list, read, write } over notes
//     state = { get(), save() } over data.json undo = the plugin's undo log hostOf() = the `host` object the mappers
//     get
// start(): loads the store, then moves `settings.away` into `decisions` once (D3; `away` itself is left as it was).
// Plain requires: V1b bundles this file as a local module (like zones.js), so esbuild pulls the kit files in.
const { createLoom } = require('../gateway/core.ts');
const { createFindingStore } = require('../../../bolts/src/store/store.ts');
const { createDecisions } = require('../../../bolts/src/decisions/decisions.ts');
const { createChannels } = require('../gateway/channels.ts');
const { getWhDecisionsMigrate } = require('../home/decisions-migrate.ts');
const { getFoldersOf } = require('../look/folders-settings.ts');
/**
 * @param {any} deps
 */
function getWhHost(deps) {
  const dir = String(deps.manifestDir).replace(/\/+$/, '') + '/findings';
  const store = createFindingStore(deps.adapter, dir);
  const decisions = createDecisions(deps.state);
  const log = deps.log || (() => undefined);
  const loom = createLoom({
    io: deps.io,
    store,
    decisions,
    undo: deps.undo,
    now: deps.now,
    chat: deps.chat,
    words: deps.words,
    conv: deps.conv,
    folders: () => getFoldersOf(deps.state.get()),
    jobs: deps.jobs,
    mappers: deps.mappers,
    hub: deps.hub,
    drafts: deps.drafts,
    pictures: deps.pictures,
    log
  });
  const mappersByChannel = {};
  for (const mapper of deps.mappers)
    (mappersByChannel[mapper.channel] = mappersByChannel[mapper.channel] || []).push(mapper);
  // deps.stamps(cards) may keep a card's old stamp while the card is unchanged (card-stamps.js); the channels see the
  // loom through it (flush and refresh too: a command that wrote a note reruns its jobs and lists the notes again
  // before the channels ask)
  // deps.accounts(channel, cards, host) -> cards: Personal's tags as accounts (home-accounts.ts), run before the stamps
  const shape = (channel, host) => {
    const cards = deps.accounts
      ? deps.accounts(channel, loom.present(channel, host), host)
      : loom.present(channel, host);
    return deps.stamps ? deps.stamps(cards) : cards;
  };
  const seen =
    deps.stamps || deps.accounts
      ? { present: shape, command: loom.command, on: loom.on, flush: loom.flush, refresh: loom.refresh }
      : loom;
  const channels = createChannels(seen, mappersByChannel, {
    hostOf: deps.hostOf,
    onFirstUse: deps.onFirstUse
  });

  async function moveAwayIntoDecisions() {
    const payload = deps.state.get();
    const moved = getWhDecisionsMigrate(payload.away, payload.decisions, deps.now());
    if (!moved.added) return;
    payload.decisions = moved.decisions;
    await deps.state.save();
  }

  async function start() {
    await moveAwayIntoDecisions();
    await loom.ready;
  }

  return { loom, store, decisions, channels, start };
}

if (typeof module !== 'undefined') module.exports = { getWhHost };
