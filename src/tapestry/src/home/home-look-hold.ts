// caps: none
// Tapestry (view): Work Home, Look 2: the hide rule's hands (rule 11). A row button that cannot keep its clearances is
// held: hidden in the row and given, with the act it had, to the card's "..." list (made when the card has none). A
// later placing releases what was held first, so a wider card gets its button back. The decision is pure
// (art/look-clear.ts getButtonsToHide); home-look-clear.ts measures and calls these.
// The pure rule is tested in tapestry/test/art/look-clear.test.js; hold and release in
// tapestry/test/home/home-look-hold.test.js.
import type { HomeLookPartState } from './home-view-state';
const { getAct } = require('./home-acts.ts');

/** The side inset of a button row is at least this (px), whatever padding a card has. */
const MIN_ROW_INSET = 32;

const { getMoreSide, getFootLifts } = require('../art/look-clear.ts');
const { setInlineSide } = require('./home-look-inline-sides.ts');
const { getMoreShift } = require('../art/look-button-line.ts');
const HALF = 2;
const MORE_PULLED = 'data-wh-more-pull';

/** Slots whose bottoms are this close (px) end on one line; a line is shared by at least this many slots. */
const SAME_FOOT_PX = 2;
const MIN_NEIGHBOURS = 2;
const LEFT = 'data-wh-left';
const LEFT_CARD = 'wh-more-left'; // (the card's mark while its lone "..." sits left: css reads it, not :has)
const HAS_MORE = 'wh-has-more'; // (the button row's mark while it holds a "...")
const HELD = 'data-wh-held';
const HELD_MORE = 'data-wh-held-more';
const MORE = ':scope > .wh-row-more, :scope > .wh-person-more';

type Entry = { label: string; act: unknown; heldBy?: unknown };
type Held = { article: HTMLElement; push: HTMLElement; buttons: HTMLElement[]; held: number[] };

/** A "..." made only for held buttons goes, with the marks its row and card wore for it. */
function dropHeldMore(push: HTMLElement, more: HTMLElement) {
  more.remove();
  push.classList.remove(HAS_MORE);
  push.parentElement?.classList.remove(LEFT_CARD);
}

interface WorkHomeLookHold extends HomeLookPartState {}
class WorkHomeLookHold {
  // The boxes of a card's row buttons in the part's own px, and the card's facts (size, side inset).
  measureLookButtons(item: any, article: HTMLElement, buttons: HTMLElement[]) {
    const frame = item.el.getBoundingClientRect(),
      scale = frame.width / item.el.offsetWidth || 1,
      style = getComputedStyle(article);
    const boxes = buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return {
        x: (rect.left - frame.left) / scale,
        y: (rect.top - frame.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
        need: button.scrollWidth // (wider than the button: its label is clipped)
      };
    });
    const facts = {
      w: item.el.offsetWidth,
      h: item.el.offsetHeight,
      inset: {
        left: Math.max(MIN_ROW_INSET, parseFloat(style.paddingLeft) || 0),
        right: Math.max(MIN_ROW_INSET, parseFloat(style.paddingRight) || 0)
      }
    };
    return { boxes, facts };
  }

  // Puts back the buttons an earlier placing held, and takes their list items out (a "..." made only for them goes).
  releaseLookButtons(push: HTMLElement) {
    for (const button of Array.from<HTMLElement>(push.querySelectorAll(`:scope > [${HELD}]`))) {
      const more = push.querySelector<HTMLElement>(MORE),
        entries: Entry[] = (more && getAct(more, 'click')?.args?.entries) || [];
      const index = entries.findIndex((entry) => entry.heldBy === button);
      if (index >= 0) entries.splice(index, 1);
      button.removeAttribute(HELD);
      button.hidden = false;
    }
    const own = push.querySelector<HTMLElement>(`:scope > [${HELD_MORE}]`);
    if (own && !(getAct(own, 'click')?.args?.entries || []).length) dropHeldMore(push, own);
  }

  // Side-by-side slots that end on one line share one button line (rule 13), tide slots included (they are placed one
  // at a time, so the row pass never saw them together): the lines meet at the deepest one the room allows.
  alignFootLines(item: any) {
    const slots = Array.from<HTMLElement>(item.el.parentElement?.querySelectorAll(':scope > .wh-l2-part') || []),
      bottom = item.el.offsetTop + item.el.offsetHeight,
      feet = slots
        .map((slot) => this.getFootLine(slot))
        .filter((foot) => !!foot && Math.abs(foot.bottom - bottom) <= SAME_FOOT_PX);
    if (feet.length < MIN_NEIGHBOURS) return;
    const lifts: number[] = getFootLifts(feet);
    for (const [index, foot] of feet.entries()) {
      const card: HTMLElement = foot.article;
      if (lifts[index] <= 0) continue;
      const value = foot.padding + lifts[index] + 'px';
      // (a card with its "..." on the left has its foot padding from the css: it reads this property)
      if (card.querySelector(':scope > .wh-push > [' + LEFT + ']'))
        card.style.setProperty('--wh-foot', value); // (css: --tp-foot, renamed by the build)
      else setInlineSide(card, 'padding-bottom', value);
    }
  }

  // A slot's foot line: its card, the gap under its button line, the room above the line, its bottom (null: none).
  getFootLine(slot: HTMLElement) {
    const article = slot.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic)'),
      push = article && article.querySelector<HTMLElement>(':scope > .wh-push'),
      above = push && (push.previousElementSibling as HTMLElement | null);
    if (!article || !push || !above || !push.offsetHeight || getComputedStyle(push).position === 'absolute')
      return null;
    if (article.dataset.l2 === 'person') return null;
    return {
      article,
      padding: parseFloat(getComputedStyle(article).paddingBottom) || 0,
      gap: article.offsetHeight - (push.offsetTop + push.offsetHeight),
      room: push.offsetTop - (above.offsetTop + above.offsetHeight),
      isRound: false,
      bottom: slot.offsetTop + slot.offsetHeight
    };
  }

  // Rule 16: a row that holds only "..." keeps it at the right end unless a big curve at the bottom right keeps it
  // from 20 px clear; then it sits at the left inset (the css reads data-wh-left; its list opens from that side).
  placeLookMore(item: any, article: HTMLElement, push: HTMLElement) {
    const more = push.querySelector<HTMLElement>(':scope > .wh-row-more');
    if (!more) return;
    more.removeAttribute(LEFT);
    article.classList.remove(LEFT_CARD);
    const others = push.querySelectorAll(':scope > button.wh-btn:not(.wh-row-more):not([' + HELD + '])');
    if (others.length || !more.offsetWidth) return;
    const { boxes, facts } = this.measureLookButtons(item, article, [more]),
      box = boxes[0],
      right = { ...box, x: facts.w - facts.inset.right - box.w },
      left = { ...box, x: facts.inset.left };
    if (getMoreSide({ right, left }, this.getLookInside(item), { w: facts.w, h: facts.h }) !== 'left') return;
    // (the css then drops the foot padding that kept it off the curve: it meets its neighbours)
    more.setAttribute(LEFT, '');
    article.classList.add(LEFT_CARD);
  }

  // The Verbal card's button row meets the Capture card's "..." (user, 2026-11-15: "move the voice memo buttons to
  // align with the Capture buttons ... so the two ...'s line up"): the row's right edge moves left (a margin; the
  // buttons keep their order and gaps) until both "..." share one centre x. Left only, and not when the row has no
  // room to give (art/look-button-line.ts getMoreShift); it then keeps its place.
  alignMoreLines(lines) {
    const verbal = lines.find((line) => line.part.dataset.part === 'verbal'),
      capture = lines.find((line) => line.part.dataset.part === 'capture');
    if (!verbal) return;
    verbal.push.style.marginRight = ''; // (measured where the css and the clearing rest it)
    verbal.push.removeAttribute(MORE_PULLED);
    if (!capture) return;
    const own = this.getMoreFacts(verbal),
      target = this.getMoreFacts(capture);
    if (!own || !target) return;
    const shift = getMoreShift({ own: own.centre, target: target.centre, spare: own.spare });
    if (!shift) return;
    verbal.push.style.setProperty('margin-right', shift + 'px');
    verbal.push.setAttribute(MORE_PULLED, '');
  }

  // A placing starts from the css: a row pulled left by alignMoreLines is let go (home-look-clear.ts resetLookClear).
  resetMorePull(part: HTMLElement) {
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${MORE_PULLED}]`))) {
      unit.style.marginRight = '';
      unit.removeAttribute(MORE_PULLED);
    }
  }

  // A button row's "...": its centre in the row's px (the part's left plus its place in the part) and the room the
  // row can give up: its free width after every button and gap, so the buttons keep their size and gaps and move
  // together; null with no "...".
  getMoreFacts({ part, push }): { centre: number; spare: number } | null {
    const more: HTMLElement | null = push.querySelector(':scope > .wh-row-more');
    if (!more || more.hidden || !more.offsetWidth) return null;
    const frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1,
      box = more.getBoundingClientRect(),
      buttons = Array.from<HTMLElement>(push.querySelectorAll(':scope > button.wh-btn')).filter(
        (button) => !button.hidden && button.offsetWidth
      ),
      style = getComputedStyle(push),
      gaps = (parseFloat(style.columnGap) || 0) * (buttons.length - 1),
      inner = push.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0),
      used = buttons.reduce((sum, button) => sum + button.offsetWidth, gaps);
    return {
      centre: part.offsetLeft + (box.left + box.width / HALF - frame.left) / scale,
      spare: inner - used
    };
  }
  // The "..." button of the row: the card's own, or a new one when it has none.
  getLookMore(article: HTMLElement, push: HTMLElement): HTMLElement {
    const old = push.querySelector<HTMLElement>(MORE);
    if (old) return old;
    const args = { host: article, entries: [] as Entry[], button: null as unknown },
      more = this.makeHomeButton(push, { label: '…', style: 'line' }, { do: 'actPhoneMenuToggle', args });
    more.classList.add('wh-row-more');
    push.classList.add(HAS_MORE);
    more.setAttribute('aria-label', 'More');
    more.setAttribute('aria-haspopup', 'true');
    more.setAttribute(HELD_MORE, '');
    args.button = more;
    return more;
  }

  holdLookButtons({ article, push, buttons, held }: Held) {
    const entries: Entry[] = getAct(this.getLookMore(article, push), 'click').args.entries;
    for (const index of held) {
      const button = buttons[index],
        act = getAct(button, 'click');
      if (!act) continue;
      entries.push({ label: button.textContent || '', act, heldBy: button });
      button.setAttribute(HELD, '');
      button.hidden = true;
    }
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeLookHold };
