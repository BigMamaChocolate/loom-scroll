// caps: none
// Tapestry (view): Work Home, Look 2 (desktop): words stand LOWER, below a curve, instead of being pushed in from it
// (user, 2026-11-24: "label and title stand lower, below the curve, so label, title and text share one left edge on
// the 32 px margin: one left edge per card wins"). The Learning explainer's label and title stood 53 px in because the
// card's 160 px top curve is near the top, while its text, lower down, stood on the straight side. For a card whose
// words the clearance pass pushed in from the left, the push is taken off (the lines cut again at the wider measure)
// and the stack drops by the least that clears the label and title (a top padding on its first block, which no placing
// of the card overwrites); the text is cut again to the room that is left. Kept only where every block then clears
// every curve on its own left edge and the words keep 18 px off the buttons and the foot its room: otherwise the
// push is put back. Run first of the passes that meet the lines of a row (home-look-refit.ts alignLookSlots), once the
// words are cut and the buttons settled; the drop is taken off with the card's other clearance (resetLookClear).
// dropRowWords(parts): the drop for each card of `parts`
// dropWordsBelowCurve(item): true when the card's words dropped
// resetWordDrop(part): the drop taken off
// Tested in Node on a made-up card: tapestry/test/home/home-look-drop.test.js (the measuring runs in the gate).
import type { HomeLookPartState } from './home-view-state';
const { getClearDrop, getClearShift } = require('../art/look-clear.ts');
const { setInlineSide, getInlineSide } = require('./home-look-inline-sides.ts');

const DROPPED = 'data-wh-l2-drop';
/** A block the clearance pass moved in (home-look-clear.ts). */
const SHIFTED = 'data-wh-l2-shift';
/** The least gap (px) the lowered words keep from the buttons under them. */
const WORDS_OVER_BUTTONS = 18;
/** The least room (px) under the lowest block, the card's foot. */
const FOOT_GAP = 30;
/** The most (px) the stack drops: further down the card has no room for its words. */
const MOST_DROP = 60;
const EDGE_SLACK = 1;

type Box = { x: number; y: number; w: number; h: number };
type Pushed = { unit: HTMLElement; padding: string };
type Units = Array<[HTMLElement, Box[]]>;

/** True for the blocks that are the card's buttons: they keep their own place. */
const isButtonBlock = (unit: HTMLElement): boolean =>
  unit.classList.contains('wh-push') || unit.classList.contains('wh-actions');

/** @returns the lowest bottom (px) of the boxes of the blocks `isWanted` picks, 0 when there are none */
const getLowest = (units: Units, isWanted: (unit: HTMLElement) => boolean): number =>
  Math.max(0, ...units.filter(([unit]) => isWanted(unit)).flatMap(([, boxes]) => boxes.map((box) => box.y + box.h)));

interface HomeLookDrop extends HomeLookPartState {}
class HomeLookDrop {
  // The drop for every card of `parts` (run first of the passes that meet the slots' lines: home-look-refit.ts).
  dropRowWords(parts: any[]): void {
    for (const item of parts) if (item.el) this.dropWordsBelowCurve(item);
  }

  // Drops the card's whole stack of words when that is what keeps them off its curve; true when it did.
  dropWordsBelowCurve(item: any): boolean {
    const part: HTMLElement = item.el;
    if (!this.isDroppable(part)) return false;
    const pushed = this.takeOffPush(part);
    if (!pushed.length) return false;
    this.fitLookText([item]); // (the lines are cut again at the measure the card has without the push)
    if (this.dropStack(item, part)) {
      for (const { unit } of pushed) unit.removeAttribute(SHIFTED);
      return true;
    }
    for (const { unit, padding } of pushed) setInlineSide(unit, 'padding-left', padding);
    this.fitLookText([item]);
    return false;
  }

  // True for a placed desktop card with left-set words (the phone, a narrow feed, a person card and a card that centres
  // its words are left alone).
  isDroppable(part: HTMLElement): boolean {
    const article = part.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic)');
    if (!article || !part.offsetHeight || this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) {
      return false;
    }
    return article.dataset.l2 !== 'person' && !/center/.test(getComputedStyle(article).textAlign);
  }

  // The left push the clearance pass gave the card's blocks of words, taken off; what each block had, to put back.
  takeOffPush(part: HTMLElement): Pushed[] {
    const pushed: Pushed[] = [];
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${SHIFTED}]`))) {
      if (isButtonBlock(unit) || !getInlineSide(unit, 'padding-left')) continue;
      pushed.push({ unit, padding: getInlineSide(unit, 'padding-left') });
      setInlineSide(unit, 'padding-left', '');
    }
    return pushed;
  }

  // The measuring: the drop (the least that clears the blocks near the curve, on their own left edge) put on the first
  // block, the text cut again to the room that is left; kept only when every block then clears its curves.
  dropStack(item: any, part: HTMLElement): boolean {
    const isInside = this.getLookInside(item),
      units: Units = Array.from(this.getLookUnits(part)),
      words = units.filter(([unit]) => !isButtonBlock(unit)),
      // (the last block is the text: it is cut again after the drop, and lower down is straighter, so it asks nothing)
      heads = words.length > 1 ? words.slice(0, -1) : words,
      headBoxes = heads.flatMap(([, boxes]) => boxes.filter((box) => box.x >= 0 && box.x + box.w <= part.offsetWidth)),
      drop = headBoxes.length ? getClearDrop(headBoxes, isInside, { cap: MOST_DROP }) : null;
    if (!drop) return false;
    const first = words[0][0],
      base = parseFloat(getComputedStyle(first).paddingTop) || 0,
      lowestBefore = getLowest(units, () => true);
    first.style.setProperty('padding-top', base + drop + 'px');
    first.setAttribute(DROPPED, '');
    this.fitLookText([item]);
    if (this.isDropKept(item, part, lowestBefore)) return true;
    this.resetWordDrop(part);
    return false;
  }

  // True when, after the drop, every block of the card keeps its clearance with no move sideways, the words keep
  // WORDS_OVER_BUTTONS from the buttons under them, and nothing runs below the card's foot room.
  isDropKept(item: any, part: HTMLElement, lowestBefore: number): boolean {
    const isInside = this.getLookInside(item),
      floor = Math.max(lowestBefore, part.offsetHeight - FOOT_GAP) + EDGE_SLACK,
      units: Units = Array.from(this.getLookUnits(part)),
      buttonTops = units.filter(([unit]) => isButtonBlock(unit)).flatMap(([, boxes]) => boxes.map((box) => box.y));
    if (
      buttonTops.length &&
      getLowest(units, (unit) => !isButtonBlock(unit)) > Math.min(...buttonTops) - WORDS_OVER_BUTTONS + EDGE_SLACK
    ) {
      return false;
    }
    for (const [unit, boxes] of units) {
      const inCard = boxes.filter((box: Box) => box.x >= 0 && box.x + box.w <= part.offsetWidth),
        shift = getClearShift(inCard, isInside, {
          width: part.offsetWidth,
          laneRight: this.getLookLaneRight(unit, part)
        });
      // (a button row keeps its own place and its own clearance: home-look-clear.ts moves it)
      if (!isButtonBlock(unit) && (shift.left || shift.right || shift.isTight)) return false;
      if (boxes.some((box: Box) => box.y + box.h > floor)) return false;
    }
    return true;
  }

  // The drop taken off a part's first block (the css padding is back).
  resetWordDrop(part: HTMLElement): void {
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${DROPPED}]`))) {
      unit.style.removeProperty('padding-top');
      unit.removeAttribute(DROPPED);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookDrop, DROPPED };
