// caps: none
// The shell's one dispatcher (contract: dev\docs\kit-feature-contract.md, review edit A). Pure, no Obsidian.
// Every plugin runs a contract feature's button the same way. makeShellDispatcher(opts) -> { add, act, dispatch, offer,
// undoLast, features }.
//   opts.features a ShellFeatures: a card whose source is switched off is refused (act is not called, nothing is
//   logged)
//   opts.undo       { run(label, fn), rec(op), pop() } from undo.js createUndoLog; the plugin's one undo log
//   opts.save() saves the plugin's data after undoLast pops a step opts.run(label, fn(say, signal)) the plugin's
//   progress runner (optional)
//   opts.wiring [{ from, kind, to }] plain rows: where a handoff record goes (from = feature id, its base name or "*")
//   opts.targets { to: (record, recFor, from) => any } what each "to" does; recFor(featureId) gives a rec() that undoes
//   through that feature
//   opts.said(text) a line to show opts.show(cards, fromCard) follow-up cards opts.fail(e) an error to show
// A result is { done, said?, next?, handoff?, error? } plus any extra fields (ignored). error = a failure the feature
// caught so its card could be drawn again (the dispatcher shows it through opts.fail after the follow-up cards).
// One press = ONE undo step: the feature's act, then every handoff record it returns is routed, inside the same
// undo.run.
// Ops are saved as { f, op } (plain JSON, in data.json); undo replays a step's ops newest first through
// features[f].undo(op).
// If routing throws, the whole step is undone at once and the error goes on (a half-done press is never left behind).
// If act itself throws (e.g. Stop), what it already wrote stays in the log, so it can still be undone.
// makeShellContext(posX) -> the values a press collected (a queue card hands over its own ctx).

/** @param {any} event @returns {boolean} true for a queue card */
const isShellCard = (event) =>
  Boolean(event) && typeof event === 'object' && typeof event.key === 'string' && Array.isArray(event.actions);

/** @param {any} value @returns {any} the value when it is an object, else {} */
const getPlainObject = (value) => (value && typeof value === 'object' ? value : {});

// what the drawing collected for this press: ShellQueue hands the dispatcher either a context object or the queue's own
// card (whose .ctx holds what the card's body collected: typed text, ticked lines)
function makeShellContext(posX) {
  return getPlainObject(isShellCard(posX) ? posX.ctx : posX);
}

// undoes a step's ops newest first through the features that made them; returns the errors
async function undoShellOps(feats, ops) {
  const errors = [];
  for (const entry of ops.slice().reverse()) {
    const feature = entry && feats.get(String(entry.f));
    if (!feature || typeof feature.undo !== 'function') {
      errors.push(new Error('Nothing can undo a step of ' + (entry && entry.f)));
      continue;
    }
    try {
      await feature.undo(entry.op);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

/** @returns {boolean} true when a wiring row takes a record of this kind from one of these sources */
function isShellRowFor(row, kind, sources) {
  return Boolean(row) && row.kind === kind && sources.includes(row.from);
}

// sends one handoff record to every wiring row that matches it
async function routeShellRecord(state, route, recFor) {
  const base = String(route.from).split(':')[0];
  for (const row of state.wiring) {
    if (!isShellRowFor(row, route.record.kind, [route.from, base, '*'])) continue;
    const target = state.opts.targets && state.opts.targets[row.to];
    if (typeof target === 'function') await target(route.record, recFor, route.from);
  }
}

// the ops of one press: recFor(featureId) gives the rec() a feature (or a target) writes its undo ops with
function makeShellRecorder(mine) {
  return (featureId) => (operation) => {
    mine.push({ f: featureId, op: operation });
  };
}

// One press as one undo step: the feature's act, then every handoff record it returns, routed.
class ShellPress {
  declare actionId: string;
  declare card: any;
  declare context: any;
  declare feature: any;
  declare mine: any[];
  declare recFor: any;
  declare result: any;
  declare state: any;
  declare threw: any;
  constructor(state, press) {
    this.state = state;
    this.feature = press.feature;
    this.card = press.card;
    this.actionId = press.actionId;
    this.context = makeShellContext(press.posX);
    this.mine = [];
    this.recFor = makeShellRecorder(this.mine);
    this.result = null;
    this.threw = null;
  }
  async runAct() {
    const { feature, card, actionId, context } = this;
    const label = typeof feature.busy === 'function' ? feature.busy(actionId, card) : '';
    const rec = this.recFor(feature.id);
    const getBody = (say, signal) => feature.act(card, actionId, Object.assign({}, context, { rec, say, signal }));
    try {
      const run = this.state.opts.run;
      this.result = label && run ? await run(label, getBody) : await getBody(() => {}, { stopped: false });
    } catch (error) {
      this.threw = error;
    }
  }
  async routeHandoffs() {
    const records = (this.result && this.result.handoff) || [];
    try {
      for (const record of records) await routeShellRecord(this.state, { from: this.feature.id, record }, this.recFor);
    } catch (error) {
      // routing failed: the whole press is undone now, and nothing is logged
      await undoShellOps(this.state.feats, this.mine.splice(0));
      throw error;
    }
  }
  async execute() {
    const { undo } = this.state.opts;
    await undo.run(this.card.title || this.card.key, async () => {
      await this.runAct();
      if (!this.threw) await this.routeHandoffs();
      for (const entry of this.mine) undo.rec(entry);
      if (this.threw) throw this.threw;
    });
    return this.result || { done: false };
  }
}

// presses and undo steps run one after another: a failure of one does not stop the next
class ShellSerial {
  declare chain: Promise<any>;
  constructor() {
    this.chain = Promise.resolve();
  }
  run(callback) {
    const next = this.chain.then(callback, callback);
    this.chain = next.then(
      () => {},
      () => {}
    );
    return next;
  }
}

/** @param {any} state @param {{ card: any, actionId: string, posX: any }} press @returns {Promise<any>} */
function stepShell(state, press) {
  const { card } = press;
  const feature = card && state.feats.get(String(card.source));
  if (!feature) return Promise.resolve({ done: false, missing: true });
  if (state.opts.features && !state.opts.features.isOn(String(card.source)))
    return Promise.resolve({ done: false, refused: true });
  return state.serial.run(() => new ShellPress(state, { ...press, feature }).execute());
}

// what to do with a result: the line to say, done(), the follow-up cards, a failure the feature caught so its card
// could still be drawn again
function makeShellFinisher(opts, card, done) {
  return (result) => {
    if (result.said && opts.said) opts.said(result.said);
    if (result.done && done) done();
    if (result.next && result.next.length && opts.show) opts.show(result.next, card);
    if (result.error && opts.fail) opts.fail(result.error);
    return result;
  };
}

// the function ShellQueue calls for an { id, label } action: args are (card, actionId, posX, done)
function dispatchShell(state, args) {
  const [card, actionId, posX, done] = args;
  const { opts } = state;
  return stepShell(state, { card, actionId, posX }).then(makeShellFinisher(opts, card, done), (error) => {
    if (opts.fail) opts.fail(error);
    else throw error;
  });
}

// a feature's offer, refused while its switch is off (then it is never called)
async function offerShell(state, request) {
  const feature = state.feats.get(String(request.recordId));
  if (!feature || (state.opts.features && !state.opts.features.isOn(String(request.recordId)))) return [];
  const given = { say: () => {}, signal: { stopped: false } };
  return (await feature.offer(request.moment, Object.assign(given, request.ctx || {}))) || [];
}

function undoShellLast(state) {
  const { opts } = state;
  return state.serial.run(async () => {
    const last = opts.undo.pop();
    if (!last) return null;
    const errors = await undoShellOps(state.feats, last.ops || []);
    if (opts.save) await opts.save();
    return { label: last.label, errors };
  });
}

/** @param {any} feature @param {Map<string, any>} feats @returns {any} the feature, now known to the dispatcher */
function addShellFeature(feature, feats) {
  if (feature && feature.id) feats.set(String(feature.id), feature);
  return feature;
}

function makeShellDispatcher(options) {
  const opts = options || {};
  const state = {
    opts,
    feats: new Map(),
    wiring: Array.isArray(opts.wiring) ? opts.wiring : [],
    serial: new ShellSerial()
  };
  return {
    add: (feature) => addShellFeature(feature, state.feats),
    act: (card, actionId, posX) => stepShell(state, { card, actionId, posX }),
    dispatch: (...args) => dispatchShell(state, args),
    offer: (recordId, moment, ctx) => offerShell(state, { recordId, moment, ctx }),
    undoLast: () => undoShellLast(state),
    features: state.feats
  };
}

if (typeof module !== 'undefined') module.exports = { makeShellContext, makeShellDispatcher };
