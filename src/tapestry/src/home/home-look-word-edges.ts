// caps: none
// Tapestry (view): Work Home, Look 2: the words of cards stacked in one column of a Motif start on one vertical line
// (user, 2026-11-15: in the swoosh row the top card's words sat 20 px right of the lower card's, because the curve
// beside the top card pushed them in). Two tries, in this order, each kept only where it holds: (1) the card with the
// deeper inset gives it back (its words move out by a left margin, the right edge stays) if they still keep clear of
// every curve of their card (20 px); (2) the cards with the shallower inset move in to the deepest edge (a left
// padding) if, with the lines cut again to the new measure (fitLookText), the words still clear the curves and the
// button line stays where it was (30 px under buttons; side-by-side cards share one line). A move that does not hold
// is put back. Only parts drawn in a Motif's own shape are lined up, on the desktop, in the tides; the pure sums are
// art/look-word-edges.ts, the rows are gathered by the button lines' helper (getLookRowLines, home-look-clear.ts). Run
// on every placing (home-look-refit.ts) after the clearance pass; moved blocks are marked SHIFTED so the next
// clearance pass puts them back first. Tested in Node: tapestry/test/home/home-look-word-edges.test.js (the measuring
// itself runs in the gate's Obsidian).
const { getWordEdgePulls, getWordEdgeShifts, getBlockShifts, getButtonSide } = require('../art/look-word-edges.ts');
const { getClearShift } = require('../art/look-clear.ts');
const { setInlineSide, getInlineSide } = require('./home-look-inline-sides.ts');
const { fitLookCardWords } = require('./home-look-card-words.ts');

const SHIFTED = 'data-wh-l2-shift';
/** A block moved by this pass (home-look-clear.ts puts its margin and padding back with the others). */
const EDGE = 'data-wh-l2-edge';
/** The class that holds a card's animations still (home-look-motion.css), as the word lines hold them. */
const MEASURING = 'wh-l2-measuring';
/** A foot that moved more than this (px) when the words moved is put back. */
const FOOT_STILL = 1;
/** Cards it takes to share a line. */
const SIDE_BY_SIDE_MIN = 2;

type WordEdgeCard = {
  item: any;
  part: HTMLElement;
  left: number;
  edge: number;
  top?: number;
  width?: number;
  height?: number;
};
type Saved = { unit: HTMLElement; padding: string; margin: string; isShifted: boolean };

/** True for the blocks that are the card's buttons: they keep their own place. */
const isButtonBlock = (unit: HTMLElement): boolean =>
  unit.classList.contains('wh-push') || unit.classList.contains('wh-actions');

/** True for a row of buttons pushed to the card's right side (its flex alignment): no left edge to meet. */
const isPushedRight = (unit: HTMLElement): boolean =>
  isButtonBlock(unit) && ['flex-end', 'end', 'right'].includes(getComputedStyle(unit).justifyContent);

class HomeLookWordEdges {
  [member: string]: any;

  // Where the words of a block can run to, in the part's px: the right edge of the block's own content box (used by
  // the clearance pass, home-look-clear.ts). Padding a block narrows this lane, not its lines, so a short line in a
  // wide block (a label in a card's full-width head) is squeezed only once the lane is narrower than the line. 0 (the
  // widest line is the reading then) for a button row, whose buttons keep their own width.
  getLookLaneRight(unit: HTMLElement, part: HTMLElement): number {
    if (isButtonBlock(unit)) return 0;
    const frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1,
      right = (unit.getBoundingClientRect().right - frame.left) / scale;
    return right - (parseFloat(getComputedStyle(unit).paddingRight) || 0);
  }

  // How the clearance pass moves a block in from the right: by a margin on the desktop, so the block's box stops at its
  // new edge and stays on the drawn card (a box that kept its width ran under the neighbouring card's curve). A button
  // row (its inset is read from its padding) and the phone keep the padding.
  getLookShiftSide(unit: HTMLElement): string {
    return this.isLookPhone() || isButtonBlock(unit) ? 'padding' : 'margin';
  }

  // The side-by-side pass for the words of every row the parts belong to (the whole row is measured). Desktop only.
  alignRowWordEdges(parts) {
    // (the last fitting pass, so the card's own rules run here too: one left edge per card, then its label on one line
    // and its titles shrunk before they are cut: home-look-card-words.ts)
    this.alignCardWordEdges(parts);
    fitLookCardWords(parts, this.isLookPhone());
    if (this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) return;
    const rows: Map<string, WordEdgeCard[]> = this.getLookRowLines(parts, (item) => this.getWordEdgeCard(item));
    for (const cards of rows.values()) {
      if (cards.length < SIDE_BY_SIDE_MIN) continue;
      for (const { part } of cards) part.classList.add(MEASURING);
      try {
        this.alignWordEdges(cards);
      } finally {
        for (const { part } of cards) part.classList.remove(MEASURING);
      }
    }
  }

  // Every card, one rule: its label, title, text and buttons start on one left edge (user, 2026-11-24: "label, title
  // and text on one left edge in a card"). The blocks that start further left move in to the furthest-right one (a
  // curve pushed that one in), with the lines cut again to the new measure; put back as a whole when the words no
  // longer keep clear of the card's curves. Cards that centre their words, and phone media posts, are left alone.
  alignCardWordEdges(parts) {
    for (const item of parts) {
      const part: HTMLElement | undefined = item.el;
      if (!part || this.isEdgeLeftAlone(part)) continue;
      this.settleButtonSide(part);
      // (a phone button row keeps its own place: settlePhoneFoot owns it)
      // (a button row pushed to the right side stands where its curve and its side leave it: its left end is no
      // edge for the card's words to meet: New screenshot's words stood 106 px in to meet "File it")
      const units = Array.from(this.getLookUnits(part)).filter(
          ([unit, boxes]) =>
            boxes.length &&
            !unit.closest('.wh-todos-list') &&
            !(this.isLookPhone() && unit.classList.contains('wh-ph-foot')) &&
            !isPushedRight(unit)
        ),
        edges = units.map(([, boxes]) => Math.min(...boxes.map((box) => box.x))),
        shifts = getBlockShifts(edges),
        list = this.getTodosListShift(part, edges);
      if (!shifts.some((shift) => shift > 0) && !list) continue;
      part.classList.add(MEASURING);
      try {
        const saved: Saved[] = [];
        // (the Todos list stands on the same edge as the card's label and button: its check circles and lines move in)
        if (list) saved.push(this.moveBlockIn(list.unit, list.shift));
        units.forEach(([unit], index) => {
          if (shifts[index] > 0) saved.push(this.moveBlockIn(unit, shifts[index]));
        });
        this.fitLookText?.([item]);
        const card: WordEdgeCard = { item, part, left: part.offsetLeft, edge: 0 };
        if (this.isWordEdgeClear(card)) continue;
        for (const entry of saved) this.putBackWordEdge(entry);
        this.fitLookText?.([item]);
      } finally {
        part.classList.remove(MEASURING);
      }
    }
  }

  // A row of buttons the css puts on the right side (New screenshot's) stays there only where a big curve sits at the
  // card's bottom left; on a plain corner it stands on the words' left edge like every other card's buttons.
  settleButtonSide(part: HTMLElement) {
    const radius = parseFloat(getComputedStyle(part).borderBottomLeftRadius) || 0;
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(':scope > .wh-l2-card > .wh-actions'))) {
      unit.style.removeProperty('justify-content');
      if (getButtonSide(radius) === 'start' && isPushedRight(unit))
        unit.style.setProperty('justify-content', 'flex-start');
    }
  }

  // True for a part the one-left-edge rule leaves alone: not placed, a phone media post, or a card that centres words.
  isEdgeLeftAlone(part: HTMLElement): boolean {
    if (!part.offsetHeight || part.querySelector(':scope > .wh-ph-media.wh-ph-post')) return true;
    return /center/.test(getComputedStyle(part.querySelector(':scope > .wh-l2-card') || part).textAlign);
  }

  // A block moved in by `shift` px (a left padding on top of its own, marked SHIFTED); returns what it had.
  moveBlockIn(unit: HTMLElement, shift: number): Saved {
    const saved: Saved = {
      unit,
      padding: getInlineSide(unit, 'padding-left'),
      margin: unit.style.marginLeft,
      isShifted: unit.hasAttribute(SHIFTED)
    };
    setInlineSide(unit, 'padding-left', (parseFloat(getComputedStyle(unit).paddingLeft) || 0) + shift + 'px');
    unit.setAttribute(SHIFTED, '');
    return saved;
  }

  // The Todos list's own list element and how far (px) it moves in to stand on the furthest-right edge of the card's
  // other blocks; null when the card has no such list or it already stands there.
  getTodosListShift(part: HTMLElement, edges: number[]): { unit: HTMLElement; shift: number } | null {
    const unit = part.querySelector<HTMLElement>('.wh-todos-list');
    if (!unit || !edges.length) return null;
    const frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1,
      shift = Math.max(...edges) - (unit.getBoundingClientRect().left - frame.left) / scale;
    return shift > FOOT_STILL ? { unit, shift } : null;
  }

  // One row: the deeper insets give back what they can, then the shallower ones move in to the edge that is left.
  alignWordEdges(cards: WordEdgeCard[]) {
    const pulls = getWordEdgePulls(cards);
    cards.forEach((card, index) => {
      if (pulls[index] > 0) this.moveWordEdge(card, -pulls[index]);
    });
    const now = cards.map((card) => this.getWordEdgeCard(card.item)).filter((card): card is WordEdgeCard => !!card),
      shifts = getWordEdgeShifts(now);
    now.forEach((card, index) => {
      if (shifts[index] > 0) this.moveWordEdge(card, shifts[index]);
    });
  }

  // A part's card for this pass: placed and drawn in a Motif's shape, with words to line up.
  getWordEdgeCard(item): WordEdgeCard | null {
    if (!item.el.offsetHeight || !item.part || !item.part.motif) return null;
    let edge = Infinity;
    for (const [unit, boxes] of this.getLookUnits(item.el)) {
      if (isButtonBlock(unit)) continue;
      for (const box of boxes) edge = Math.min(edge, box.x);
    }
    if (edge === Infinity) return null;
    const part: HTMLElement = item.el;
    // (its box too: parts whose left sides differ a little stand in one column when one is above the other)
    return {
      item,
      part,
      left: part.offsetLeft,
      edge: part.offsetLeft + edge,
      top: part.offsetTop,
      width: part.offsetWidth,
      height: part.offsetHeight
    };
  }

  // The card's blocks of words moved by `shift` px, then the lines cut again to the new measure. Put back when the
  // words no longer keep clear of the card's curves or its button line moved.
  moveWordEdge(card: WordEdgeCard, shift: number) {
    const push = card.part.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic) > .wh-push'),
      before = push ? push.offsetTop : 0,
      saved = this.shiftWordBlocks(card.part, shift);
    this.fitLookText?.([card.item]); // (the lines are cut again, as on every placing)
    const isFootStill = !push || Math.abs(push.offsetTop - before) <= FOOT_STILL;
    if (isFootStill && this.isWordEdgeClear(card)) return;
    for (const entry of saved) this.putBackWordEdge(entry);
    this.fitLookText?.([card.item]);
  }

  // Right: a left padding on top of the block's own, so it narrows; left: a negative left margin, so it widens and
  // keeps its right edge. Returns what each block had.
  shiftWordBlocks(part: HTMLElement, shift: number): Saved[] {
    const saved: Saved[] = [];
    for (const unit of this.getLookUnits(part).keys()) {
      if (isButtonBlock(unit)) continue;
      saved.push({
        unit,
        padding: getInlineSide(unit, 'padding-left'),
        margin: unit.style.marginLeft,
        isShifted: unit.hasAttribute(SHIFTED)
      });
      const style = getComputedStyle(unit);
      if (shift > 0) setInlineSide(unit, 'padding-left', (parseFloat(style.paddingLeft) || 0) + shift + 'px');
      else unit.style.setProperty('margin-left', (parseFloat(style.marginLeft) || 0) + shift + 'px');
      unit.setAttribute(SHIFTED, '');
      unit.setAttribute(EDGE, '');
    }
    return saved;
  }

  // The margins this pass put on a part's blocks, taken off (their padding goes with the clearance pass's own).
  resetWordEdges(part: HTMLElement) {
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${EDGE}]`))) {
      unit.style.removeProperty('margin-left');
      unit.removeAttribute(EDGE);
    }
  }

  // One block as it was before this pass moved it.
  putBackWordEdge({ unit, padding, margin, isShifted }: Saved) {
    setInlineSide(unit, 'padding-left', padding);
    if (margin) unit.style.setProperty('margin-left', margin);
    else unit.style.removeProperty('margin-left');
    if (!isShifted) unit.removeAttribute(SHIFTED);
    unit.removeAttribute(EDGE);
  }

  // True when every block of words, as it now stands, keeps its clearance from every curve of its card.
  isWordEdgeClear(card: WordEdgeCard): boolean {
    const isInside = this.getLookInside(card.item);
    for (const [unit, boxes] of this.getLookUnits(card.part)) {
      if (isButtonBlock(unit)) continue;
      const inCard = boxes.filter((box) => box.x >= 0 && box.x + box.w <= card.part.offsetWidth),
        shift = getClearShift(inCard, isInside, { width: card.part.offsetWidth });
      if (shift.left || shift.right || shift.isTight || inCard.length < boxes.length) return false;
    }
    return true;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookWordEdges };
