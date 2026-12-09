// caps: notes-read, notes-write, outside-vault, local-model
// Loom Personal: the review card's wiring. The card is the existing New screenshot card; this file keeps what it
// shows (the in-vault inbox through the one shared reader, so the phone works with no "Bring in" on the PC; S13: a
// Scratch note no longer gets this card) and does what its buttons do. Nothing reaches the feed until File it.
// makeReviewCard(plugin, deps, { guard, onChange?, listPending? }) -> {
//   refresh()                        read the inbox and Scratch again, start the guess for the top card, tell onChange
//   getHost()                        { item, guess, lastKind } for the mapper (host.review); with no card waiting
//                                    { life: { lastText, stuck } } (the sign-of-life line); none before the first read
//   snooze(id) / pause() / never(path)   Not now (this run only), Pause (this run only), Don't ask again (kept)
//   file(card, choice)               File it = Keep (tags-by you when changed, else model) / Add topic:
//                                    { done, needsTopics?, said?, error? }; choice = { kind, topics, lines, isChanged }
//   letGo(card) / park(card)         Not needed (set aside, never deleted) / the words to the park door, then set aside
//   getLine(card, choice) / getTopics()   the guess line for what the user changed so far / the approved topic list
//   getPictureUrl(card)              always null now (no inbox outside the vault; Home still asks)
//   settleGuess()                    resolves when the guess running now has answered (tests)
// registerReviewCard(plugin, deps, parts) makes it and keeps it as plugin.review (the screenshot job, every 30 s and on
// load, calls plugin.review.refresh()).
// deps = { shots: { bringInShots }, askModel?, engineHandOver? } (as commands.js has them).
// Tested in Node (test/review-card-wiring.test.js).
const { getReviewItem, getReviewAnswer, getGuessLine } = require('../../../bolts/src/review-card/review-card.ts');
const { makeKindGuesser } = require('../../../bolts/src/guess-screenshot-kind/guess-screenshot-kind.ts');
const { removePii } = require('../../../bolts/src/remove-personal-numbers/remove-personal-numbers.ts');
const { INBOX_DIR } = require('../../../bolts/src/inbox-record/inbox-record.ts');
const {
  listPendingShots,
  listInboxLife
} = require('../../../bolts/src/file-screenshot-notes/file-screenshot-notes.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const { getSignOfLife } = require('../../../bolts/src/inbox-record/sign-of-life.ts');
const { makeTopicSuggester } = require('../../../shuttle/src/home/topic-intake.ts');
const { getCleanTopics } = require('../../../shuttle/src/home/topic-tags.ts');

const ITEM_PREFIX = 'review:';
const STILL_ARRIVING = 'It is still arriving. Try again in a moment.';
const BUSY = 'Bringing in is running. Try again in a moment.';

const getHashOf = (card) => String(card.id).slice(ITEM_PREFIX.length);
const getIsOutside = (record) => !String(record.path).startsWith(INBOX_DIR + '/');

/** The cards' guesses: the kind from the local model and topics from the approved list; each fails to nothing. */
function makeGuessers(plugin, deps) {
  if (!deps.askModel) return null;
  const kinds = makeKindGuesser(deps.askModel);
  const suggest = makeTopicSuggester({
    askModel: deps.askModel,
    getTopics: () => getCleanTopics(plugin.settings.topics)
  });
  return {
    shot: async (item) => ({
      kind: (await kinds.get(item.hash, removePii(item.body))) || '',
      topics: await suggest('Screenshot', removePii(item.body))
    })
  };
}

function getItemOf(ctx) {
  const { state, plugin } = ctx;
  return getReviewItem({
    records: state.records,
    scratch: [], // (S13: a Scratch note no longer gets the "Add a topic?" card)
    snoozed: state.snoozed,
    ignored: plugin.settings.reviewNeverAsk,
    isPaused: state.isPaused,
    isOutside: getIsOutside
  });
}

/** One guess for the card on top; a guess that fails is no guess (the card shows without one). */
async function readGuess(ctx, item) {
  try {
    return await ctx.guessers.shot(item);
  } catch (error) {
    console.warn('Loom Personal: could not guess for the review card', error);
    return null;
  }
}

/** Starts the guess for the card on top (once); when it answers the view is told. */
function startGuess(ctx) {
  const item = getItemOf(ctx);
  if (!item || !ctx.guessers || ctx.state.guesses.has(item.id)) return;
  ctx.state.guesses.set(item.id, null);
  Object.assign(ctx.state, {
    pending: readGuess(ctx, item).then((guess) => {
      ctx.state.guesses.set(item.id, guess);
      ctx.notify();
    })
  });
}

/** The sign-of-life line's facts: the newest arrival (saved in the settings) and why things are stuck. */
async function readLife(ctx) {
  const { plugin, state } = ctx;
  try {
    const read = await ctx.listLife(plugin.app.vault.adapter);
    const saved = plugin.settings.lastFromPhone || '';
    const life = getSignOfLife({ names: read.names, reasons: read.reasons, lastStamp: saved });
    Object.assign(state, { life: { lastText: life.lastText, stuck: life.stuck } });
    if (life.stamp !== saved) {
      Object.assign(plugin.settings, { lastFromPhone: life.stamp }); // (kept, so the time survives a restart)
      await plugin.saveSettings();
    }
  } catch (error) {
    console.warn('Loom Personal: could not read the inbox for the sign-of-life line', error);
  }
}

async function refreshReview(ctx) {
  const { plugin, state } = ctx;
  try {
    state.records = await ctx.listPending(plugin.app.vault.adapter);
  } catch (error) {
    console.warn('Loom Personal: could not look for things to review', error);
  }
  await readLife(ctx);
  startGuess(ctx);
  ctx.notify();
}

/** The vault's AI choice, so the guess line names no service on a cloud choice (a plugin with no setting is Local). */
const getChoiceOf = (plugin) => (plugin.getAi ? plugin.getAi().get().choice : 'local');

function getHostOf(ctx) {
  const item = getItemOf(ctx);
  if (!item) return ctx.state.life ? { life: ctx.state.life } : undefined; // (no card waits: the sign-of-life line)
  const guess = ctx.state.guesses.get(item.id) || null;
  return { item, guess, lastKind: ctx.plugin.settings.reviewLastKind || '', choice: getChoiceOf(ctx.plugin) };
}

/** Not now: the card (a shot's hash, a Scratch note's path) is hidden until Obsidian restarts. */
function setSnoozed(ctx, itemId) {
  const text = String(itemId);
  ctx.state.snoozed.add(text.startsWith(ITEM_PREFIX) ? text.slice(ITEM_PREFIX.length) : text);
  startGuess(ctx);
  ctx.notify();
}

/** Pause: no review card until Obsidian restarts. */
function setPaused(ctx) {
  Object.assign(ctx.state, { isPaused: true });
  ctx.notify();
}

function addNeverAsk(ctx, path) {
  Object.assign(ctx.plugin.settings, { reviewNeverAsk: [...ctx.plugin.settings.reviewNeverAsk, path] });
  startGuess(ctx);
  ctx.notify();
  return ctx.plugin.saveSettings();
}

/** One record through bringInShots with a fixed answer: the rest of the inbox is not touched. */
async function runAnswer(ctx, card, answer) {
  const { plugin, deps } = ctx;
  const run = await ctx.guard.run(() =>
    deps.shots.bringInShots(plugin.app.vault.adapter, undefined, {
      only: getHashOf(card),
      review: async () => answer,
      handOver: deps.engineHandOver,
      folders: getFoldersOf(plugin.settings)
    })
  );
  if (!run.ran) return { done: false, error: BUSY };
  await refreshReview(ctx);
  return { done: run.result.filed.length + run.result.trashed > 0, said: STILL_ARRIVING };
}

async function runFile(ctx, card, choice) {
  const result = await runAnswer(ctx, card, getReviewAnswer({ item: card, ...choice }));
  if (result.done && choice.kind) {
    Object.assign(ctx.plugin.settings, { reviewLastKind: choice.kind });
    await ctx.plugin.saveSettings();
  }
  return result;
}

async function runPark(ctx, card) {
  await ctx.plugin.park(card.lines.join('\n'));
  return runAnswer(ctx, card, { action: 'trash' });
}

/** The guess line as the card shows it now (the guess, or what the user changed on it). */
const getLineOf = (ctx, card, choice) =>
  getGuessLine({
    source: card.reviewSource,
    kind: choice.kind,
    topics: choice.topics,
    lastKind: ctx.plugin.settings.reviewLastKind,
    choice: getChoiceOf(ctx.plugin)
  });

function makeReviewCard(plugin, deps, parts) {
  const ctx = {
    plugin,
    deps,
    guard: parts.guard,
    listPending: parts.listPending || listPendingShots,
    listLife: parts.listLife || listInboxLife,
    state: {
      records: [],
      snoozed: new Set(),
      isPaused: false,
      guesses: new Map(),
      pending: null,
      life: null
    },
    guessers: makeGuessers(plugin, deps),
    notify: () => (typeof parts.onChange === 'function' ? parts.onChange() : undefined)
  };
  return {
    refresh: () => refreshReview(ctx),
    getHost: () => getHostOf(ctx),
    getLine: (card, choice) => getLineOf(ctx, card, choice),
    getTopics: () => getCleanTopics(plugin.settings.topics),
    snooze: (itemId) => setSnoozed(ctx, itemId),
    pause: () => setPaused(ctx),
    never: (path) => addNeverAsk(ctx, path),
    file: (card, choice) => runFile(ctx, card, choice),
    letGo: (card) => runAnswer(ctx, card, { action: 'trash' }),
    park: (card) => runPark(ctx, card),
    getPictureUrl: () => Promise.resolve(null),
    settleGuess: () => ctx.state.pending
  };
}

/** The plugin's review card: made and kept as plugin.review. */
function registerReviewCard(plugin, deps, parts) {
  const onChange = () => plugin.home && plugin.home.channels && plugin.home.channels.refresh([]);
  const review = makeReviewCard(plugin, deps, { onChange, ...parts });
  Object.assign(plugin, { review });
  return review;
}

if (typeof module !== 'undefined') module.exports = { makeReviewCard, registerReviewCard };
