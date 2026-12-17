// caps: none
// Tapestry (view): Work Home, Look 2: the heads of cards side by side line up like their feet (user, 2026-11-15: in the
// Learn row the explainer's tag sat 36 px below the word card's). Cards of one row that start on one top take the
// deepest top offset of the group for (1) the tag, (2) the title, (3) the first body line, each only where both cards
// have that line. A line only moves down (a top margin on it), never into the buttons under the words, a curve, the
// disc or a glyph; a round card keeps its own line. The rows are gathered by the button lines' own helper
// (getLookRowLines, home-look-clear.ts) and the lines meet by theirs (art/look-word-lines.ts). Desktop only; measured
// from the words' natural places, so the same row gives the same lines however often it is placed.
// Tested in Node: tapestry/test/home/home-look-word-lines.test.js (the measuring itself runs in the gate's Obsidian).
import type { HomeLookPartState } from './home-view-state';
const { getWordLineShifts, getWordFit, getWordSqueeze } = require('../art/look-word-lines.ts');
const { CURVE_MARGIN } = require('../art/look-clear.ts');
const { DROPPED } = require('./home-look-drop.ts');

const LINE = 'data-wh-l2-line';
/** The px a part's glyph has dropped with its words (the part's attribute); the glyph clear pass starts from there
 *  (home-look-clear.ts clearLookGlyph). */
const RIDE = 'data-wh-l2-glyph-ride';
/** The rows whose glyph rides down with the words that must drop to meet the row's deepest line (user, 2026-11-15:
 *  in Inspiration the word card's tag sat 28 px above the quote card's, its glyph holding the words back). Every other
 *  row keeps its glyph where it is. */
const RIDING_ROWS = ['inspiration'];
const ROLES = ['tag', 'title', 'body'];
/** The id of the Inspiration row's word card: its glyph is placed again under its words (see isGlyphReplaced). */
const PANEL_ID = 'panel';
/** The row whose lines are measured again once its words have dropped to the foot (alignRowWordsAfterFoot). */
const AFTER_FOOT_ROW = 'inspiration';
/** The ids of the two cards of the second Headlines band, whose titles meet after the foot drop. */
const SINCE_PAIR = ['since', 'recent'];
/** The class that holds a card's animations still (home-look-motion.css), the one the glyph clearance uses. */
const MEASURING = 'wh-l2-measuring';
/** The selectors of each role, in the order tried: a word card's fixed word is its title, its meaning its body. */
const SELECTORS: Record<string, string[]> = {
  tag: [':scope > .wh-card-head'],
  title: [':scope > .wh-card-title', ':scope > .wh-word-row > .wh-word-frame'],
  body: [
    ':scope > .wh-card-text, :scope > .wh-card-sub, :scope > .wh-card-list, :scope > .wh-card-quote',
    ':scope > .wh-word-row > .wh-word-mean'
  ]
};
/** The most (px) the gap under a line gives back, and the least it keeps (a meaning sits 26 px under its word). */
const GAP_GIVE = 8;
const GAP_KEPT = 18;
/** A line that did not land within this many px of its target is put back. */
const LANDED = 1;
const FOLLOWING = 4; // Node.DOCUMENT_POSITION_FOLLOWING
/** Cards it takes to share a line. */
const SIDE_BY_SIDE_MIN = 2;

type Box = { x: number; y: number; w: number; h: number };
type WordCard = { item: any; article: HTMLElement; part: HTMLElement };

/** The speech-bubble card (Open loop): its quote is its headline, so it meets the titles of the cards beside it, not
 *  their body lines (a left-set thin note beside it pulled the quote 39 px down to meet the note's body line). */
const SPEECH_CARD = '[data-l2="verbal"]';
const QUOTE = ':scope > .wh-card-quote';
const SPEECH_BODY = ':scope > .wh-card-text, :scope > .wh-card-sub, :scope > .wh-card-list';

/** A card's tag, title or first body line, or null when it has none. */
function getWordRole(
  card: { querySelector: (selector: string) => any; matches?: (selector: string) => boolean },
  role: string
): HTMLElement | null {
  const isSpeech = !!card.matches?.(SPEECH_CARD) && !!card.querySelector(QUOTE);
  if (isSpeech && role === 'title') return card.querySelector(QUOTE);
  for (const selector of isSpeech && role === 'body' ? [SPEECH_BODY] : SELECTORS[role]) {
    const found = card.querySelector(selector);
    if (found) return found;
  }
  return null;
}

interface HomeLookWordLines extends HomeLookPartState {}
class HomeLookWordLines {
  // The side-by-side pass for the words of every row the parts belong to (the whole row is measured); run on every
  // placing (home-look-refit.ts), after the buttons are final. Desktop only.
  alignRowWordLines(parts) {
    if (this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) return;
    const rows: Map<string, WordCard[]> = this.getLookRowLines(parts, (item) => this.getWordCard(item));
    for (const cards of rows.values()) {
      // (the cards of the row are held still while they are measured: the fixed word of a word card and the words of a
      // thin card float up to 28 px with the scroll (home-look-motion.css), so a line measured mid-float landed
      // wherever the row sat on screen. Held the way keepGlyphsClear holds the cards it measures.)
      for (const { part } of cards) part.classList.add(MEASURING);
      try {
        for (const { part } of cards) this.resetWordLines(part);
        for (const role of ROLES) this.alignWordRole(cards, role);
      } finally {
        for (const { part } of cards) part.classList.remove(MEASURING);
      }
    }
  }

  // The Inspiration row's lines once more after its words have dropped to the foot (dropWordsToFoot, in
  // keepGlyphsClear): the quote's words stand low only then, and the word card's words go down to meet them (user,
  // 2026-11-24: "Text and glyph need to go down to align with the text in the quote"). Only the first body lines meet
  // (the margins the foot drop put on are kept: this pass does not reset them), and the parts stay held for
  // keepGlyphsClear.
  alignRowWordsAfterFoot(parts) {
    const row = parts.filter((item) => item.row === AFTER_FOOT_ROW);
    if (!row.length || this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) return;
    // (the row's other cards join the list, held still like the rest: their words move with the meeting, so
    // keepGlyphsClear clears their glyphs again too, and a glyph is never left under words that moved onto it)
    for (const item of this.lookParts || []) {
      if (item.row !== AFTER_FOOT_ROW || parts.includes(item)) continue;
      item.el.classList.add(MEASURING);
      parts.push(item);
    }
    const rows: Map<string, WordCard[]> = this.getLookRowLines(row, (item) => this.getWordCard(item));
    // (the lines meet on their baselines: the meaning is 15 px, the quote 24 px, so equal tops are not one line)
    this.isBaselineLines = true;
    try {
      for (const cards of rows.values()) this.alignWordRole(cards, 'body');
    } finally {
      this.isBaselineLines = false;
    }
  }

  // Since you looked and Recent stand side by side in one band: once their words have dropped to the foot (Since you
  // looked has a button line, Recent has none, so their feet differ), Since you looked's headline goes down to stand on
  // Recent's headline's baseline (user, 2026-11-24: "Align since you last looked body to the body of the recent
  // cards"). Only the titles meet; the margins the foot drop put on are kept.
  alignSinceTitleWithRecent(parts) {
    // (a feed parked when its tab closes has no feedEl: nothing to place)
    if (!this.feedEl || this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) return;
    const pair = (this.lookParts || []).filter((item) => SINCE_PAIR.includes(item.part?.id));
    if (pair.length < SIDE_BY_SIDE_MIN || !pair.some((item) => parts.includes(item))) return;
    const [since, recent] = SINCE_PAIR.map((name) => {
      const item = pair.find((each) => each.part?.id === name);
      return item && this.getWordCard(item);
    });
    if (!since || !recent) return;
    const sinceLine = getWordRole(since.article, 'title'),
      recentLine = getWordRole(recent.article, 'title');
    if (!this.isTitlePairInFlow(sinceLine, recentLine)) return;
    // (only Since you looked's headline may ever move, and only down, when it has the room: Recent is only measured.
    // The margin this pass put on it last time comes off first; with no room both headlines stay as they are)
    const mover = this.getWordMover(sinceLine);
    if (mover.hasAttribute(LINE)) this.resetWordLine(mover);
    since.part.classList.add(MEASURING);
    recent.part.classList.add(MEASURING);
    this.isBaselineLines = true;
    try {
      this.moveSinceTitleDown(since, sinceLine, this.measureWordLine(recent, recentLine));
    } finally {
      this.isBaselineLines = false;
      since.part.classList.remove(MEASURING);
      recent.part.classList.remove(MEASURING);
    }
  }

  // True when both headlines exist and stand in their cards' flow (a margin moves them).
  isTitlePairInFlow(first: HTMLElement | null, second: HTMLElement | null): boolean {
    return !!first && !!second && this.isWordLineInFlow(first) && this.isWordLineInFlow(second);
  }

  // Since you looked's headline down onto Recent's line (`target`, measured, never touched), only when its whole move
  // fits above its buttons; a move that does not land, or that pushes the buttons, is put back.
  moveSinceTitleDown(since: WordCard, line: HTMLElement, target: { y: number; top: number }) {
    const before = this.measureWordLine(since, line),
      shift = target.y - before.y;
    if (before.top !== target.top || shift <= LANDED) return;
    if (this.getWordLineFit(before, shift).room < shift) return; // (no room: both stay where they are)
    const gap = this.moveWordLine(before, shift),
      after = this.measureWordLine(since, line);
    if (Math.abs(after.y - target.y) <= LANDED && Math.abs(after.pushTop - before.pushTop) <= LANDED) return;
    this.resetWordLine(this.getWordMover(line));
    if (gap) this.resetWordLine(gap);
  }

  // Where a line's first baseline is, in px under its box top (the part's px): a zero-size probe stands on it.
  getWordLineBaseline(lineElement: HTMLElement, scale: number): number {
    const probe = lineElement.ownerDocument.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    lineElement.insertBefore(probe, lineElement.firstChild);
    const offset = (probe.getBoundingClientRect().bottom - lineElement.getBoundingClientRect().top) / scale;
    probe.remove();
    return offset;
  }

  // A part's card for this pass: placed, and not round (a round card keeps its own line).
  getWordCard(item): WordCard | null {
    if (!item.el.offsetHeight) return null; // (not placed yet: its box means nothing)
    const article: HTMLElement | null = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
    if (!article || article.dataset.l2 === 'person') return null;
    return { item, article, part: item.el };
  }

  // The margins this pass put on a part's lines, taken off (the words are where the css rests them).
  resetWordLines(part: HTMLElement) {
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${LINE}]`))) {
      unit.style.removeProperty('margin-top');
      unit.removeAttribute(LINE);
    }
    part.removeAttribute(RIDE);
  }

  // True when this card's glyph rides down with its words: a card of a riding row whose glyph is the automatic kind
  // (a glyph the user placed, or one composed with its words, stays where it is).
  isGlyphRiding(card: { item: any }): boolean {
    if (!RIDING_ROWS.includes(card.item.row)) return false;
    const glyph: HTMLElement | null = card.item.el.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
    return !!glyph && !this.isGlyphKept(card.item, glyph);
  }

  // True for the Inspiration word card ("panel") with an automatic glyph: that glyph is put in the free space under the
  // words after they move (home-glyph-free-area.ts), so the word lines pass does not hold it back.
  isGlyphReplaced(card: { item: any }): boolean {
    if (card.item.part?.id !== PANEL_ID) return false;
    const glyph: HTMLElement | null = card.item.el.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
    return !!glyph && !this.isGlyphKept(card.item, glyph);
  }

  // The px the part's glyph has ridden down so far in this pass (0: none).
  getGlyphRide(part: HTMLElement): number {
    return parseFloat(part.getAttribute(RIDE) || '') || 0;
  }

  addGlyphRide(part: HTMLElement, pixels: number) {
    part.setAttribute(RIDE, String(this.getGlyphRide(part) + pixels));
  }

  // One kind of line (tag, title or first body line) across the cards of a row that have it: the shallower ones move
  // down onto the deepest line of the cards on their top that they can reach.
  alignWordRole(cards: WordCard[], role: string) {
    const found = cards
      .map((card) => ({ card, el: getWordRole(card.article, role) }))
      .filter((line): line is { card: WordCard; el: HTMLElement } => !!line.el && this.isWordLineInFlow(line.el));
    // (a line that is not inside its card is not one the reader sees: left out)
    const all = found.map((line) => ({ line, look: this.measureWordLine(line.card, line.el) })),
      shown = all.filter(({ look }) => look.y >= 0 && look.y < look.card.part.offsetHeight),
      lines = shown.map(({ line }) => ({ ...line, role })),
      measured = shown.map(({ look }) => look);
    if (lines.length < SIDE_BY_SIDE_MIN) return; // (a line is only lined up with another card's)
    const getDeepest = (top: number) => Math.max(...measured.filter((each) => each.top === top).map((each) => each.y));
    const fits = measured.map((line) => this.getWordLineFit(line, getDeepest(line.top) - line.y)),
      shifts = this.getWordShifts(lines, measured, fits);
    const moved: Array<{ line: (typeof lines)[number]; index: number; gap: HTMLElement | null }> = [];
    lines.forEach((line, index) => {
      if (shifts[index] > 0) moved.push({ line, index, gap: this.moveWordLine(measured[index], shifts[index]) });
    });
    // (a line that did not land where it was meant to, or that took the buttons with it, is put back)
    for (const { line, index, gap } of moved) {
      const after = this.measureWordLine(line.card, line.el);
      const isLanded = Math.abs(after.y - (measured[index].y + shifts[index])) <= LANDED,
        isFootStill = Math.abs(after.pushTop - measured[index].pushTop) <= LANDED;
      if (!isLanded || !isFootStill) {
        this.resetWordLine(this.getWordMover(line.el));
        if (gap) this.resetWordLine(gap);
      } else if (measured[index].rides && shifts[index] > fits[index].still) {
        // (the glyph held these words back: it rides down with the words under the line, as far as they moved)
        const squeeze = gap ? getWordSqueeze(measured[index], shifts[index]) : 0;
        this.addGlyphRide(line.card.part, shifts[index] - squeeze);
      }
    }
  }

  // How far each line of the role moves down. Lines that can all reach the deepest one meet on it. When one is a label
  // the curve drop padded (its words stand low) and the others cannot reach that far, they still go as far as they can:
  // a smaller card then shows the gap it cannot close, not a wider one than before.
  getWordShifts(
    lines: Array<{ el: HTMLElement; role?: string }>,
    measured: any[],
    fits: Array<{ room: number }>
  ): number[] {
    const shifts: number[] = getWordLineShifts(
      measured.map((line, index) => ({ top: line.top, y: line.y, room: fits[index].room }))
    );
    // (a label under a curve stands low by its card's padding, or by the drop: either way the row's other labels go
    // down towards it as far as they can; a title or body line does so only for a dropped label)
    if (
      shifts.some(Boolean) ||
      !(lines.some((line) => line.role === 'tag') || lines.some((line) => this.getWordLinePad(line.el) > 0))
    )
      return shifts;
    const deepest = Math.max(...measured.map((line) => line.y));
    return measured.map((line, index) => Math.max(0, Math.min(deepest - line.y, fits[index].room)));
  }

  // True for a line in the card's flow (a line placed absolutely, as the thin card's, is not moved by a margin).
  isWordLineInFlow(lineElement: HTMLElement): boolean {
    return !!lineElement.offsetHeight && !['absolute', 'fixed'].includes(getComputedStyle(lineElement).position);
  }

  // The px of top padding the curve drop gave a line (home-look-drop.ts, on the card's first block): its words stand
  // that much lower than its box, and the words are what must meet across the row (user, 2026-11-24: the Learn row's
  // two labels on one line). 0 for every other line.
  getWordLinePad(lineElement: HTMLElement): number {
    return lineElement.hasAttribute(DROPPED) ? parseFloat(lineElement.style.paddingTop) || 0 : 0;
  }

  // Where a line is (the part's px, its enter animation's scale taken out), the part's top, the margin it has, the
  // words that move with it (this line and everything under it), where the buttons begin and the glyph's drawn box.
  measureWordLine(card: WordCard, lineElement: HTMLElement) {
    const { part, article } = card,
      frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1,
      { boxes, fixed, buttonsTop } = this.sortWordUnits(part, this.getLookUnit(lineElement, part)),
      push = article.querySelector(':scope > .wh-push'),
      { glyph, rides } = this.getWordGlyph(card, fixed);
    return {
      rides,
      card,
      el: lineElement,
      top: part.offsetTop,
      y:
        (lineElement.getBoundingClientRect().top - frame.top) / scale +
        this.getWordLinePad(lineElement) +
        (this.isBaselineLines ? this.getWordLineBaseline(lineElement, scale) : 0),
      pushTop: push ? (push.getBoundingClientRect().top - frame.top) / scale : 0,
      margin: parseFloat(getComputedStyle(this.getWordMover(lineElement)).marginTop) || 0,
      give: this.getWordLineGive(lineElement),
      slack: push ? this.getWordSlack(article, push, scale) : Infinity,
      boxes,
      buttonsTop,
      glyph
    };
  }

  // The part's boxes sorted for a line (`lead`: the block the line moves with): the words that move with it, what
  // stays (the buttons and the words above the line) and where the buttons begin.
  sortWordUnits(part: HTMLElement, lead: HTMLElement | null) {
    const boxes: Box[] = [],
      fixed: Box[] = [];
    let buttonsTop = Infinity;
    for (const [unit, unitBoxes] of this.getLookUnits(part)) {
      if (unit.classList.contains('wh-push') || unit.classList.contains('wh-actions')) {
        for (const box of unitBoxes) buttonsTop = Math.min(buttonsTop, box.y);
        fixed.push(...unitBoxes);
      } else if (lead && (unit === lead || lead.compareDocumentPosition(unit) & FOLLOWING)) boxes.push(...unitBoxes);
      else fixed.push(...unitBoxes);
    }
    return { boxes, fixed, buttonsTop };
  }

  // A card's glyph box for the pass, and what a glyph that rides down with the words needs (undefined: it stays).
  getWordGlyph(card: WordCard, fixed: Box[]) {
    const { part } = card;
    // (the Inspiration word card's glyph is placed again under its words once they have dropped to meet the quote's:
    // it neither holds the words back nor rides with them; home-glyph-free-area.ts)
    if (this.isGlyphReplaced(card)) return { glyph: null, rides: undefined };
    if (!this.isGlyphRiding(card)) return { glyph: this.getLookGlyphBox(part), rides: undefined };
    const glyph = this.getRiddenGlyphBox(part);
    return { glyph, rides: glyph ? { glyph, fixed, card: { w: part.offsetWidth, h: part.offsetHeight } } : undefined };
  }

  // The glyph of a riding card where the css draws it, with the drop it has ridden so far in this pass: the same box
  // every placing, whatever the clear pass last did with it (its move is taken off for the measuring and put back).
  getRiddenGlyphBox(part: HTMLElement): Box | null {
    const glyph = part.querySelector<HTMLElement>(':scope > .wh-l2-sym:not(.wh-l2-frame)'),
      moved = glyph ? glyph.style.translate : '';
    if (glyph) glyph.style.removeProperty('translate');
    const box = this.getLookGlyphBox(part);
    if (glyph && moved) glyph.style.setProperty('translate', moved);
    return box && { ...box, y: box.y + this.getGlyphRide(part) };
  }

  // How far a line may move down (px, at most `reach`): not into the buttons, a curve, the disc or a glyph (`still`:
  // how far if a riding glyph stayed where it is).
  getWordLineFit(line, reach: number): { room: number; still: number } {
    if (reach <= 0) return { room: 0, still: 0 };
    return getWordFit({
      rides: line.rides,
      boxes: line.boxes,
      isInside: this.getLookInside(line.card.item),
      curve: CURVE_MARGIN,
      buttonsTop: line.buttonsTop,
      glyph: line.glyph,
      give: line.give,
      slack: line.slack,
      reach
    });
  }

  // The px between the last box of a card above its button line and that line (the part's px). The line sits at the
  // bottom of the card on an auto margin: boxes that grow past this slack push it down, and with it the foot.
  getWordSlack(article: HTMLElement, push: Element, scale: number): number {
    let lastBottom = -Infinity;
    for (const child of Array.from<HTMLElement>(article.children as HTMLCollectionOf<HTMLElement>)) {
      if (child === push || push.compareDocumentPosition(child) & FOLLOWING || !child.offsetHeight) continue;
      if (['absolute', 'fixed'].includes(getComputedStyle(child).position)) continue;
      lastBottom = Math.max(lastBottom, child.getBoundingClientRect().bottom);
    }
    if (lastBottom === -Infinity) return Infinity;
    return Math.max(0, (push.getBoundingClientRect().top - lastBottom) / scale);
  }

  // The element a line's top margin goes on. A word card's fixed word is the first thing in its word row and has the
  // word's own top margin inside it, so a margin on the frame collapses into that one and moves nothing (the title of
  // the word card never moved by this pass): the margin goes on the row, which moves the word and its meaning together.
  getWordMover(lineElement: HTMLElement): HTMLElement {
    const row = lineElement.parentElement;
    // (the Inspiration word card's meaning goes down with its word: the pair moves as one, never a word left high above
    // its meaning)
    const isPanelMean =
      lineElement.classList.contains('wh-word-mean') && !!lineElement.closest(`[data-l2="${PANEL_ID}"]`);
    const isWord = lineElement.classList.contains('wh-word-frame') || isPanelMean;
    return isWord && row && row.classList.contains('wh-word-row') ? row : lineElement;
  }

  // The line right under a line in its card, when its top margin is a gap that may be a little tighter: not the
  // buttons' line (its margin is "auto") and not a line placed absolutely.
  getWordGap(lineElement: HTMLElement): HTMLElement | null {
    const next = lineElement.nextElementSibling as HTMLElement | null;
    if (!next || next.classList.contains('wh-push') || next.classList.contains('wh-actions')) return null;
    return ['absolute', 'fixed'].includes(getComputedStyle(next).position) ? null : next;
  }

  // How many px the gap under a line may give back (GAP_GIVE at most, never below GAP_KEPT): the words under a line
  // that cannot drop all the way (the 12 px above the buttons stays) then move that much less: the line still meets.
  getWordLineGive(lineElement: HTMLElement): number {
    const gap = this.getWordGap(lineElement);
    if (!gap) return 0;
    const margin = parseFloat(getComputedStyle(gap).marginTop) || 0;
    return Math.max(0, Math.min(GAP_GIVE, margin - GAP_KEPT));
  }

  // Moves a line down by `shift` (a top margin on top of its own); what the words under it cannot take (they stay
  // WORDS_TO_BUTTONS from the buttons) comes out of the gap under the line. Returns the element whose margin was
  // tightened, or null.
  moveWordLine(line: { el: HTMLElement; margin: number; boxes: Box[]; buttonsTop: number }, shift: number) {
    const { el } = line,
      mover = this.getWordMover(el),
      squeeze = getWordSqueeze(line, shift),
      gap = squeeze > 0 ? this.getWordGap(el) : null;
    mover.setAttribute(LINE, mover.style.marginTop);
    mover.style.setProperty('margin-top', line.margin + shift + 'px');
    if (!gap) return null;
    gap.setAttribute(LINE, gap.style.marginTop);
    gap.style.setProperty('margin-top', (parseFloat(getComputedStyle(gap).marginTop) || 0) - squeeze + 'px');
    return gap;
  }

  // A line put back to the margin it had before this pass moved it (the attribute keeps that inline value).
  resetWordLine(lineElement: HTMLElement) {
    const before = lineElement.getAttribute(LINE);
    if (before) lineElement.style.setProperty('margin-top', before);
    else lineElement.style.removeProperty('margin-top');
    lineElement.removeAttribute(LINE);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookWordLines, getWordRole };
