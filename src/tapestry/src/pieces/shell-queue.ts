// caps: none
// The "one thing at a time" card queue (the shell's S2 part). Pure, no Obsidian.
// Cards are pushed by any feature; the desk shows ONE at a time. Order: not-yet-skipped before skipped, highest band
// first, oldest first inside a band, and never more than 2 in a row from one source. Memory (saved in data.json under
// "shell"): Skip = back of the line this session; Later = back after 5 other cards or the next day; Not needed = never
// again for that key.
// normalizeShellMemory(raw) -> { never, later, n }   the saved memory, made safe
// getShellCut(text, count) -> string                 a short, one-line cut of text
// ShellQueue(mem, opts)                               opts: { persist, dispatch, today, features }
// Old public names stay on the class as aliases (see the end of the file): current, done, later, never, allowed,
// featureOn, forSource, setAside, restoreAll. The old names are what every caller uses.
// kit requires (dev/tools/to-modules.js)
const { runSourceNextIndex } = require('../../../shuttle/src/feed/source-run.ts'); // at most 2 in a row from one source

const SHELL_LATER_AFTER = 5;
const RECENT_KEPT = 4;
const TITLE_LIMIT = 80;
const WHY_LIMIT = 140;
const BUTTONS_SHOWN = 3;
const DEFAULT_PRIORITY = 50;
const DAY_LENGTH = 10;

/** @param {any} value @returns {any} the value when it is an object, else {} */
const getPlainObject = (value) => (value && typeof value === 'object' ? value : {});

/** @param {any} value @returns {any[]} the value when it is a list, else [] */
const getList = (value) => (Array.isArray(value) ? value : []);

/** @param {any} value @returns {any[]|null} the value when it is a list, else null */
const getListOrNull = (value) => (Array.isArray(value) ? value : null);

/** @param {any} value @returns {boolean} */
const isPresent = (value) => value !== null && value !== undefined;

/** @param {any} raw @returns {{ never: any, later: any, n: number }} */
function normalizeShellMemory(raw) {
  const memory = getPlainObject(raw);
  return {
    never: getPlainObject(memory.never),
    later: getPlainObject(memory.later),
    n: Number.isFinite(memory.n) ? memory.n : 0
  };
}

/** @param {any} text @param {number} count @returns {string} one line, cut to count letters with an ellipsis */
const getShellCut = (text, count) => {
  const clean = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > count ? clean.slice(0, count - 1).trimEnd() + '…' : clean;
};

/** @param {any} action @param {any} dispatch @returns {boolean} an { id, label } action the dispatcher must run */
const isDispatchNeeded = (action, dispatch) =>
  typeof action.run !== 'function' && isPresent(action.id) && Boolean(dispatch);

/**
 * An action is { label, run(c, done) } or, for a feature made to the contract, { id, label }: then the plugin's
 * dispatcher runs it.
 * @param {any} event @param {any} dispatch @returns {any[]}
 */
function makeShellActions(event, dispatch) {
  const bind = (action) =>
    isDispatchNeeded(action, dispatch)
      ? Object.assign({}, action, { run: (press, done) => dispatch(event, String(action.id), press, done) })
      : action;
  return getList(event.actions)
    .filter((action) => action && action.label)
    .map(bind);
}

/** @param {{ event: any, text: any, actions: any[] }} parts @returns {any} the first half of a card */
function makeShellCardHead({ event, text, actions }) {
  return {
    key: String(event.key),
    source: String(event.source),
    title: getShellCut(text, TITLE_LIMIT),
    why: getShellCut(event.why, WHY_LIMIT),
    priority: Number.isFinite(event.priority) ? event.priority : DEFAULT_PRIORITY,
    body: typeof event.body === 'function' ? event.body : null,
    actions: actions.slice(0, BUTTONS_SHOWN),
    more: getList(event.more).concat(actions.slice(BUTTONS_SHOWN))
  };
}

/** @param {any} event @returns {any} the second half of a card: where it points and what it carries */
function makeShellCardLinks(event) {
  return {
    page: event.page || null,
    chapter: event.chapter || null,
    line: event.line || null,
    lines: getListOrNull(event.lines),
    quotes: getListOrNull(event.quotes),
    guess: Boolean(event.guess),
    data: event.data || null,
    ctx: event.ctx && typeof event.ctx === 'object' ? event.ctx : null
  };
}

/** @param {{ event: any, text: any, actions: any[], seq: number }} parts @returns {any} */
function makeShellCard({ event, text, actions, seq }) {
  return { ...makeShellCardHead({ event, text, actions }), ...makeShellCardLinks(event), seq };
}

class ShellQueue {
  declare cards: Map<any, any>;
  declare mem: any;
  declare opts: any;
  declare pinned: any;
  declare recent: any[];
  declare seq: number;
  declare skipped: Map<any, any>;
  declare tick: number;
  constructor(mem, opts) {
    this.mem = mem; // the object from normalizeShellMemory (kept inside plugin.state.shell)
    this.opts = Object.assign(
      { persist() {}, dispatch: null, today: () => new Date().toISOString().slice(0, DAY_LENGTH) },
      opts || {}
    );
    this.cards = new Map();
    this.seq = 0;
    this.tick = 0;
    this.skipped = new Map();
    this.recent = []; // sources of the last cards that were dealt with
  }
  // a feature switched off (S5): its cards are not accepted, and the ones already queued are kept but out of sight
  isFeatureOn(card) {
    return !this.opts.features || this.opts.features.isOn(card.source);
  }
  // limits are enforced here, so no feature can flood the desk
  push(event) {
    if (!event || !event.key || !event.source) return false;
    if (this.opts.features && !this.opts.features.isOn(String(event.source))) return false;
    const old = this.cards.get(event.key);
    const text = event.title ?? event.text;
    const actions = makeShellActions(event, this.opts.dispatch);
    const seq = old ? old.seq : ++this.seq;
    const card = makeShellCard({ event, text, actions, seq });
    this.cards.set(card.key, card);
    return true;
  }
  has(key) {
    return this.cards.has(key);
  }
  drop(key) {
    return this.cards.delete(key);
  }
  getSourceCards(recordId) {
    return [...this.cards.values()].filter((card) => card.source === recordId);
  }
  isAllowed(event) {
    if (!this.isFeatureOn(event)) return false;
    if (this.mem.never[event.key]) return false;
    const later = this.mem.later[event.key];
    if (later && this.mem.n - later.n < SHELL_LATER_AFTER && later.day === this.opts.today()) return false;
    return true;
  }
  order() {
    const line = [...this.cards.values()].filter((card) => this.isAllowed(card));
    const skipAt = (event) => this.skipped.get(event.key) || 0;
    return line.sort(
      (left, right) =>
        (skipAt(left) ? 1 : 0) - (skipAt(right) ? 1 : 0) ||
        (skipAt(left) ? skipAt(left) - skipAt(right) : right.priority - left.priority || left.seq - right.seq)
    );
  }
  show(key) {
    // bring one card up now (e.g. "Review held back"); it stays until the card is dealt with
    const card = this.cards.get(key);
    if (card && this.isAllowed(card)) {
      this.pinned = key;
      this.skipped.delete(key);
    }
  }
  getCurrent() {
    const pin = this.pinned && this.cards.get(this.pinned);
    if (pin && this.isAllowed(pin)) return pin;
    const line = this.order();
    if (!line.length) return null;
    return line[runSourceNextIndex(line, this.recent)];
  }
  // how many queued cards are out of sight because of Later or Not needed
  countSetAside() {
    return [...this.cards.values()].filter((card) => this.isFeatureOn(card) && !this.isAllowed(card)).length;
  }
  // the card was dealt with: its source goes on the list of the last four
  getDealtCard(key) {
    const card = this.cards.get(key);
    if (card) {
      this.recent.push(card.source);
      this.recent = this.recent.slice(-RECENT_KEPT);
    }
    return card;
  }
  finishCard(key) {
    this.pinned = null; // the card was dealt with (an action finished): it leaves the queue
    if (this.getDealtCard(key)) this.cards.delete(key);
    this.mem.n++;
    this.opts.persist();
  }
  skip(key) {
    this.pinned = null;
    this.getDealtCard(key);
    this.skipped.set(key, ++this.tick);
    this.mem.n++;
  }
  holdCard(key) {
    this.pinned = null;
    this.getDealtCard(key);
    this.mem.later[key] = { n: this.mem.n + 1, day: this.opts.today() }; // its own step does not count as one of the 5
    this.mem.n++;
    this.opts.persist();
  }
  retireCard(key) {
    this.pinned = null;
    this.getDealtCard(key);
    this.mem.never[key] = 1;
    this.mem.n++;
    this.opts.persist();
  }
  restoreAllCards() {
    this.recent = [];
    this.mem.never = {};
    this.mem.later = {};
    this.skipped.clear();
    this.opts.persist();
  }
}

// The names every caller uses. The methods above start with a verb (the code rules ask for that); these keep the old
// names working, on every queue.
Object.assign(ShellQueue.prototype, {
  featureOn: ShellQueue.prototype.isFeatureOn,
  forSource: ShellQueue.prototype.getSourceCards,
  allowed: ShellQueue.prototype.isAllowed,
  current: ShellQueue.prototype.getCurrent,
  setAside: ShellQueue.prototype.countSetAside,
  done: ShellQueue.prototype.finishCard,
  later: ShellQueue.prototype.holdCard,
  never: ShellQueue.prototype.retireCard,
  restoreAll: ShellQueue.prototype.restoreAllCards
});

if (typeof module !== 'undefined')
  module.exports = { ShellQueue, normalizeShellMemory, getShellCut, SHELL_LATER_AFTER };
