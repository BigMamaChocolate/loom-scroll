// caps: none
// Tapestry (view): Home acts. What a click on a feed element does is data on the element (an act: the name of a view
// method and its arguments), never a closure over the view. One listener per event type on the feed's root finds the
// act and runs it on the CURRENT view, so a feed kept across Back (home-keep-feed.ts) stays clickable under a new view.
// Tested in Node: tapestry/test/home/home-acts.test.js.

const { toShowOriginal } = require('./home-picture-fallback.ts');
const { releasePicture } = require('./home-picture-wait.ts');
const { markFadeHost } = require('./home-fade-host.ts');

/** Node.nodeType of a text node. */
const TEXT_NODE = 3;
/** The attribute that shows an element's acts (for tests and debugging). */
const ACT_ATTR = 'data-wh-act';
/** Events that bubble: one listener on the root. */
const BUBBLING = ['click', 'keydown', 'pointerdown'];
/** Events that do not bubble: the root listens in the capture phase. */
const CAPTURED = ['load', 'error', 'blur'];

type Act = { do: string; args?: any };

const actsOf = new WeakMap<object, Map<string, Act>>();

/** Gives `element` an act for `event`: on that event the view runs `this[act.do](act.args, event, element)`. */
function setAct(element: any, event: string, act: Act): void {
  let own = actsOf.get(element);
  if (!own) actsOf.set(element, (own = new Map()));
  own.set(event, act);
  if (element.setAttribute)
    element.setAttribute(ACT_ATTR, [...own].map(([name, each]) => `${name}:${each.do}`).join(' '));
}

/** The act `element` has for `event`, or undefined. */
function getAct(element: any, event: string): Act | undefined {
  return element ? actsOf.get(element)?.get(event) : undefined;
}

/** From the event's target up to `root` (inclusive): the first element with an act for `event`, or null. */
function findActTarget(start: any, root: any, event: string): any {
  let element = start && start.nodeType === TEXT_NODE ? start.parentElement : start;
  while (element) {
    if (getAct(element, event)) return element;
    if (element === root) return null;
    element = element.parentElement;
  }
  return null;
}

// One listener per event type on the feed's root (onOpen, once the page is drawn). They belong to this view, so they
// go when it unloads; the feed's elements carry no listener of their own.
function listenActs(this: any, root = this.rest) {
  if (!root) return;
  for (const name of BUBBLING) this.registerDomEvent(root, name, (event) => this.actsRun(name, event, root));
  for (const name of CAPTURED)
    this.registerDomEvent(root, name, (event) => this.actsRun(name, event, root), { capture: true });
}

// Finds the act under the event and runs it on this view.
function runActs(this: any, name: string, event: any, root: any) {
  // (the picture arrived: its still block goes, home-picture-wait.ts)
  if (name === 'load' && event.target?.removeAttribute) releasePicture(event.target);
  // (a picture that failed on its small copy shows the original first: home-picture-fallback.ts)
  if (name === 'error' && toShowOriginal(event.target)) {
    this.plugin?.pictureBad?.(event.target.getAttribute('data-pic-path')); // (its copy is not handed out again)
    return;
  }
  const element = findActTarget(event.target, root, name),
    act = element && getAct(element, name),
    method = act && this[act.do];
  if (typeof method === 'function') method.call(this, act.args, event, element);
}

class HomeActs {
  [member: string]: any;

  // ---------- acts that more than one place uses ----------
  actRemove(_args: unknown, _event: unknown, element: any) {
    element.remove();
    markFadeHost(element); // (a marked picture taken out of its frame: the frame stops wearing the fade class)
  }

  actOpenNote(args: { target: string }) {
    this.openNote(args.target);
  }

  // Enter or Space on an element that acts as a button.
  actKeyOpenNote(args: { target: string }, event: any) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.openNote(args.target);
  }

  // "Back to the top": the page scrolls up and the field takes focus.
  actBackToTop() {
    if (this.phoneHero)
      this.scrollPhoneToTop(); // (the phone: all the way, whatever the depth: home-scroll-top-view.ts)
    else this.contentEl.scrollTo({ top: 0, behavior: 'smooth' });
    if (this.input) this.input.focus({ preventScroll: true });
  }
}
// (the names the view, its state type and the tests call)
HomeActs.prototype.actsListen = listenActs;
HomeActs.prototype.actsRun = runActs;

if (typeof module !== 'undefined') module.exports = { setAct, getAct, findActTarget, HomeActs, ACT_ATTR };
