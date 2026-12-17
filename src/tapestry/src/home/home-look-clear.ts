// caps: none
// Tapestry (view): Work Home, Look 2: after the cards are placed, (1) the button lines of cards that end on one line
// sit on one line, and (2) every block of words or buttons is moved in until it keeps CURVE_MARGIN from every curve of
// its card: corners, clip curves and bites. The geometry is pure (art/look-clear.ts); this measures the real boxes.
// Tested in Node: tapestry/test/home/home-look-clear.test.js (the pure helpers; the rest runs in the gate's Obsidian).
import type { HomeFreedPartState } from './home-view-state';
const { isInsideShape, getClearShift, getFootLifts, getButtonsToHide } = require('../art/look-clear.ts');
const { getClipFacts, getClipPath } = require('../art/look-shapes.ts');
const { setInlineSide, getInlineSide } = require('./home-look-inline-sides.ts');
const { getPartClip } = require('./home-look-part-clip.ts');
const { getGlyphPlaceMove } = require('./home-glyph-place.ts');
const { isThinFollowingWords } = require('./home-glyph-row-view.ts');
const { getGlyphBox, getHeaderBottom } = require('./home-glyph-measure.ts');
const { isGlyphChosen, setGlyphClear } = require('./home-look-glyph.ts');
const { getPhoneFootLift, getPhoneFootPull } = require('./home-phone-foot-lift.ts');
const { getSharedButtonLines, getLineDrop } = require('../art/look-button-line.ts');
const { getShownLineRects } = require('./home-shown-line-rects.ts');

/** A row button keeps this far (px) from every curve of its card (words and buttons keep 20 px clear of curves). */
const BUTTON_CURVE = 20;

/** A button line further than this (px) from its card's foot is not a foot line (Best guess, the person circle). */
const FOOT_REACH = 120;
/** The least room under a button line (at least 30 px under buttons). */
const FOOT_GAP = 30;
/** Cards it takes to share a line. */
const SIDE_BY_SIDE_MIN = 2;
/** Rounds of measuring: moving a block in rewraps its words, so it is measured again. */
const CLEAR_ROUNDS = 3;
const PERCENT = 100;
const HALF = 2;
const TEXT_NODE = 3;
const LIFT = 'data-wh-lift';
const SHIFTED = 'data-wh-l2-shift';
const TIGHT = 'data-wh-l2-tight';
const FOOT_LIFTED = 'data-wh-ph-lift';
const FOOT_PULLED = 'data-wh-ph-pull';

type Box = { x: number; y: number; w: number; h: number };

/** One corner of the computed style ("40px", "40px 30px" or "50%") as an ellipse in px, never past half the box. */
function getCorner(value: string, size: { w: number; h: number }): { rx: number; ry: number } {
  const [first, second = first] = value.split(' '),
    toPx = (side: string, whole: number) =>
      side.endsWith('%') ? (parseFloat(side) / PERCENT) * whole : parseFloat(side) || 0;
  return { rx: Math.min(toPx(first, size.w), size.w / HALF), ry: Math.min(toPx(second, size.h), size.h / HALF) };
}

/** The words a reader sees: an element with its own text, or a button. */
function isWordLeaf(element: {
  tagName: string;
  childNodes: ArrayLike<{ nodeType: number; textContent: string | null }>;
  classList?: { contains: (name: string) => boolean };
}) {
  // (the card's ⚙ is placed by its shape on its own: home-card-art-spot.ts; padding it in would stretch it)
  if (element.classList?.contains('wh-l2-artbtn')) return false;
  return (
    element.tagName === 'BUTTON' ||
    Array.from(element.childNodes).some((node) => node.nodeType === TEXT_NODE && (node.textContent || '').trim() !== '')
  );
}

interface WorkHomeLookClear extends HomeFreedPartState {}
class WorkHomeLookClear {
  // Called by placeLook once every part has its size and its words.
  // (a closed view has no feed element and no parts: its feed went to the plugin with onClose, so nothing is measured)
  keepLookClear(parts = this.lookParts || []) {
    for (const item of parts) this.resetLookClear(item.el);
    if (this.feedEl && !this.feedEl.classList.contains('wh-l2-narrow')) this.alignLookButtons(parts);
    // (no animation while measuring: the boxes are where they rest. Only the measured cards are held, as
    // keepGlyphsClear does: a class on the root restyled the whole feed, 12 ms for each card that woke, and started
    // every animation in the feed again)
    for (const item of parts) item.el.classList.add('wh-l2-measuring');
    try {
      this.clearLookParts(parts);
    } finally {
      for (const item of parts) item.el.classList.remove('wh-l2-measuring');
    }
  }

  // The measuring itself: each part moved clear, again while something still moves (up to CLEAR_ROUNDS).
  clearLookParts(parts) {
    for (let round = 0; round < CLEAR_ROUNDS; round++) {
      let isMoved = false;
      for (const item of parts) isMoved = this.clearLookPart(item) || isMoved;
      if (!isMoved) break;
    }
    // (the phone's button rows come last: each is pulled back to the plain inset, then lifted off any curve)
    if (this.isLookPhone()) for (const item of parts) this.settlePhoneFoot(item);
  }

  isLookPhone(): boolean {
    return this.layout === 'phone' || !!(this.isPhoneHero && this.isPhoneHero());
  }

  // The hide rule: a row button that cannot keep the card's inset from the sides, 30 px under it and 20 px
  // clear of its curves leaves the row and heads the "..." list, with the act it had. "..." always stays; the phone is
  // untouched. Redone on every placing: what was held is put back first, so a wider card gets its button back.
  hideLookButtons(parts) {
    if (this.isLookPhone()) return;
    for (const item of parts) {
      const article: HTMLElement | null = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
      const push: HTMLElement | null = article && article.querySelector(':scope > .wh-push');
      if (!article || !push) continue;
      this.releaseLookButtons(push);
      if (article.classList.contains('is-review')) this.reviewHoldNotNow(article, push); // (home-review-card.ts)
      const buttons = Array.from<HTMLElement>(
        push.querySelectorAll(':scope > button.wh-btn:not(.wh-row-more):not(.wh-person-more):not([data-wh-held])')
      );
      if (!item.el.offsetWidth) continue;
      if (buttons.length) {
        const { boxes, facts } = this.measureLookButtons(item, article, buttons),
          held = getButtonsToHide(boxes, facts, this.getLookInside(item));
        if (held.length) this.holdLookButtons({ article, push, buttons, held });
      }
      this.placeLookMore(item, article, push);
      this.alignFootLines(item);
    }
  }

  // The side-by-side pass for every row the parts belong to (the whole row is measured); run on every placing
  // (home-look-refit.ts), after the buttons are final. Desktop only.
  alignRowButtonLines(parts) {
    if (this.isLookPhone() || this.feedEl.classList.contains('wh-l2-narrow')) return;
    for (const lines of this.getLookRowLines(parts, (item) => this.getLookLine(item)).values()) {
      this.alignSideBySideLines(lines);
      this.alignMoreLines(lines);
    }
  }

  // The cards of every row the parts belong to (the whole row, not only the parts that changed), each read through
  // `getLine` (null: the part has no line for the pass). One gatherer for the button lines and the word lines
  // (home-look-word-lines.ts).
  getLookRowLines(parts, getLine: (item: any) => any): Map<string, any[]> {
    const rowKeys = new Set(parts.map((item) => item.row)),
      rows = new Map<string, any[]>();
    for (const item of this.lookParts || []) {
      if (!rowKeys.has(item.row)) continue;
      const line = getLine(item);
      if (line) rows.set(item.row, (rows.get(item.row) || []).concat(line));
    }
    return rows;
  }

  // A part's glyph as it is drawn now, in the part's px; null when it draws none (or is left out).
  getLookGlyphBox(part: HTMLElement): Box | null {
    const glyph: HTMLElement | null = part.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
    if (!glyph || !part.offsetWidth) return null;
    const frame = part.getBoundingClientRect();
    return getGlyphBox(glyph, { frame, scale: frame.width / part.offsetWidth || 1 });
  }

  // A part's button line for the side-by-side pass: in the flow, on a card that is not round. Unlike getLookFoot it
  // may be far above its part's bottom: Next event's part runs on below its flat foot as the horn's tail (user,
  // 2026-11-14: its button stayed 60 px above Now's).
  getLookLine(item) {
    if (!item.el.offsetHeight) return null; // (not placed yet: its box means nothing)
    const article: HTMLElement | null = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)'),
      push: HTMLElement | null = article && article.querySelector(':scope > .wh-push');
    if (!article || !push || !push.offsetHeight) return null;
    if (['absolute', 'fixed'].includes(getComputedStyle(push).position)) return null;
    return { item, article, part: item.el as HTMLElement, push, isRound: article.dataset.l2 === 'person' };
  }

  // How far this card's row buttons may drop towards a line `reach` px below, inside the card's real shape. A round
  // card keeps the curve's 20 px only (the 30 px foot gap leaves circles out).
  getLookLineDrop({ item, article, push, isRound }, reach: number): number {
    if (reach <= 0) return 0;
    const buttons = Array.from<HTMLElement>(push.querySelectorAll(':scope > button.wh-btn')).filter(
      (button) => !button.hidden && button.offsetWidth
    );
    const { boxes } = this.measureLookButtons(item, article, buttons);
    return getLineDrop(boxes, this.getLookInside(item), { reach, under: isRound ? 0 : FOOT_GAP, curve: BUTTON_CURVE });
  }

  // After the words are fitted: each automatic line-art glyph keeps GLYPH_CLEAR from its card's words and buttons. It
  // stays put when clear, else moves to the nearest clear spot, else is left out (home-glyph-clear.ts). A glyph or
  // place the user chose in the picture editor is never moved; the thin rings sit round their words by design. The
  // phone's cards are measured the same way (their words sit low, so the glyph keeps the room above them).
  // Only the measured cards are marked (css: home-look-motion.css stops their other motion; the glyph parts keep
  // running and their shapes are read at rest: home-glyph-rest-rect.ts): each is measured against its own frame, and a
  // class on the root restyles the whole feed (20-27 ms for one card on the phone layout).
  keepGlyphsClear(parts = this.lookParts || []) {
    for (const item of parts) item.el.classList.add('wh-l2-measuring');
    try {
      this.dropWordsToFootInLine?.(parts); // (words first, Headlines on one line: home-look-headline-foot.ts)
      for (const item of parts) this.clearLookGlyph(item);
      require('./home-glyph-row-view.ts').alignRowGlyphs(this, parts); // (a row's glyphs on one line)
      this.alignContraGlyph?.(parts); // (its circle on the Headlines words' line: home-look-headline-top.ts)
    } finally {
      for (const item of parts) item.el.classList.remove('wh-l2-measuring');
    }
  }

  // True for a glyph that is left exactly as drawn: the thin rings and a project cover's halo are composed with their
  // centred words; a glyph the user chose is kept where it is (on the phone only a place the user chose keeps it, since
  // the phone centres every glyph itself).
  isGlyphKept(item, glyph: HTMLElement): boolean {
    const art = (this.getPartArt && this.getPartArt(item.part)) || {};
    return (
      (this.isGlyphComposedHere(item, glyph) && !isThinFollowingWords(this, glyph)) ||
      (this.isLookPhone() ? !!(art.gx || art.gy) : isGlyphChosen(art))
    );
  }

  clearLookGlyph(item) {
    const part: HTMLElement = item.el,
      glyph: HTMLElement | null = part.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
    if (!glyph || !part.offsetWidth || this.isGlyphKept(item, glyph)) return;
    setGlyphClear(part, glyph, null); // (measured where the board draws it, at its drawn size)
    const frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1;
    const box = getGlyphBox(glyph, { frame, scale });
    if (!box) return;
    const ride = this.getLookGlyphRide(part);
    box.y += ride; // (a glyph that rides down with its words starts its search from there)
    const look = {
      glyph: box,
      card: { w: part.offsetWidth, h: part.offsetHeight },
      words: this.getLookGlyphWords(part), // (words, buttons and the "Sample" stamp: home-look-pill.ts)
      isInside: this.getLookInside(item),
      anchors: require('./home-glyph-anchors.ts').readGlyphAnchors(part) // (lines up with the text block)
    };
    if (require('./home-glyph-free-area-view.ts').fillFreeArea(this, item, { glyph, look, ride })) return;
    const move = getGlyphPlaceMove({
      look,
      headerBottom: getHeaderBottom(part, { frame, scale }),
      isCentred: this.isGlyphCentred(part),
      isPhone: this.isLookPhone(),
      isTile: part.classList.contains('wh-l2-tile'),
      part: item.part
    });
    if (!move) setGlyphClear(part, glyph, 'out');
    else if (move.dx || move.dy || ride) setGlyphClear(part, glyph, { dx: move.dx, dy: move.dy + ride });
  }

  // The px a part's glyph has dropped with its words (the word lines pass sets it: home-look-word-lines.ts); the
  // phone's glyphs are centred by their own pass and never ride.
  getLookGlyphRide(part: HTMLElement): number {
    return this.isLookPhone() ? 0 : this.getGlyphRide(part) || 0;
  }

  resetLookClear(part: HTMLElement) {
    this.resetFootWords(part); // (the words dropped to the foot go back: home-look-foot-words-view.ts)
    this.resetWordLines(part); // (the word lines are measured from where the css rests them: home-look-word-lines.ts)
    this.resetWordEdges(part); // (so are the stacked cards' word edges: home-look-word-edges.ts)
    this.resetWordDrop(part); // (and the drop of words below a curve: home-look-drop.ts)
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${SHIFTED}]`))) {
      unit.style.paddingRight = unit.style.marginRight = '';
      setInlineSide(unit, 'padding-left', '');
      unit.removeAttribute(SHIFTED);
    }
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${FOOT_LIFTED}]`))) {
      unit.style.marginBottom = '';
      unit.removeAttribute(FOOT_LIFTED);
    }
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${FOOT_PULLED}]`))) {
      unit.style.marginRight = '';
      unit.removeAttribute(FOOT_PULLED);
    }
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${TIGHT}]`))) unit.removeAttribute(TIGHT);
    this.resetMorePull(part); // (home-look-hold.ts)
  }

  // The lift this card's foot already has from an earlier pass (0 once the card's padding was set again since).
  getLookLift(article: HTMLElement): number {
    const [lift, padding] = (article.getAttribute(LIFT) || '').split('@');
    return padding === getInlineSide(article, 'padding-bottom') ? parseFloat(lift) || 0 : 0;
  }

  // A part's foot button line, if it has one in the flow near its foot: the card, the gap under the line without any
  // lift (the natural gap), the room between its words and the line, whether the card is round, and its foot.
  getLookFoot(item) {
    if (!item.el.offsetHeight) return null; // (not placed yet: its box means nothing)
    const article = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)'),
      push = article && article.querySelector(':scope > .wh-push');
    // (a line placed absolutely, as the Thin card's, is not in the flow: its gap is the css's own)
    if (!push || ['absolute', 'fixed'].includes(getComputedStyle(push).position)) return null;
    const lift = this.getLookLift(article),
      gap = article.offsetHeight - push.offsetTop - push.offsetHeight - lift;
    if (gap < 0 || gap > FOOT_REACH) return null;
    return {
      article,
      gap,
      lift,
      room: Infinity, // (as before: the words are not measured; the words-clear rule is the open follow-up)
      isRound: article.dataset.l2 === 'person',
      bottom: item.el.offsetTop + item.el.offsetHeight
    };
  }

  // Cards of one row whose feet are on one line: their foot button lines take the deepest gap of the group (never past
  // their words; a round card keeps its own line). The whole row is measured, not only the parts that changed, and from
  // the natural gaps, so the same row gives the same lines however often it is placed.
  alignLookButtons(parts) {
    const rowKeys = new Set(parts.map((item) => item.row)),
      items = new Set<any>(parts);
    for (const item of this.lookParts || []) if (rowKeys.has(item.row)) items.add(item);
    const rows = new Map<string, any[]>();
    for (const item of items) {
      const foot = this.getLookFoot(item);
      if (foot) rows.set(item.row, (rows.get(item.row) || []).concat(foot));
    }
    for (const feet of rows.values()) {
      const lifts = getFootLifts(feet);
      feet.forEach((foot, index) => {
        if (lifts[index] === foot.lift) return;
        const article: HTMLElement = foot.article,
          base = (parseFloat(getComputedStyle(article).paddingBottom) || 0) - foot.lift;
        setInlineSide(article, 'padding-bottom', base + lifts[index] + 'px');
        article.setAttribute(LIFT, lifts[index] + '@' + getInlineSide(article, 'padding-bottom'));
      });
    }
  }

  // Buttons of side-by-side cards share one line (user, 2026-11-12): cards of the row that start on one top drop their
  // button lines onto one line where each can reach it, keeping the 30 px foot gap (art/look-button-line.ts). A round
  // card keeps its own line.
  alignSideBySideLines(all) {
    const round = all.filter((line) => line.isRound),
      placed = all.filter((line) => !line.isRound);
    for (const { push } of round) push.style.top = ''; // (measured where the css rests it)
    const lines = this.alignFlatLines(placed);
    for (const line of round) this.dropRoundLine(line, placed, lines);
  }

  // A round card (the People circle) drops its "..." onto the deepest line of the cards on its top that it can reach
  // while keeping 20 px from its curve (user, 2026-11-14: "Yes, drop it"). Only the button row moves (css top): the
  // words stay centred. With no line in reach it keeps its own.
  dropRoundLine(line, placed, lines: number[]) {
    const push: HTMLElement = line.push,
      own = line.part.offsetTop + push.offsetTop + push.offsetHeight,
      reaches = lines
        .filter((other, index) => placed[index].part.offsetTop === line.part.offsetTop && other > own)
        .map((other) => other - own)
        .sort((first, second) => second - first),
      drop = reaches.find((reach) => this.getLookLineDrop(line, reach) === reach);
    if (drop) push.style.setProperty('top', drop + 'px');
  }

  // The flat cards of a row: their lines after the pass, in the same order.
  alignFlatLines(placed): number[] {
    const own: number[] = placed.map(({ part, push }) => part.offsetTop + push.offsetTop + push.offsetHeight),
      // (a line is only measured as far down as the deepest line of the cards on its top: the furthest it could go)
      getReach = (index: number) =>
        Math.max(...own.filter((line, other) => placed[other].part.offsetTop === placed[index].part.offsetTop)) -
        own[index];
    if (placed.length < SIDE_BY_SIDE_MIN) return own;
    const lines = getSharedButtonLines(
      placed.map((line, index) => ({
        top: line.part.offsetTop,
        line: own[index],
        lowest: own[index] + this.getLookLineDrop(line, getReach(index))
      }))
    );
    placed.forEach(({ article, push }, index) => {
      const drop = lines[index] - own[index];
      if (drop <= 0) return;
      const padding = parseFloat(getComputedStyle(article).paddingBottom) || 0,
        value = padding - drop + 'px';
      // (a card with its "..." on the left has its foot padding from the css: it reads this property)
      if (push.querySelector(':scope > [data-wh-left]')) article.style.setProperty('--wh-foot', value);
      else setInlineSide(article, 'padding-bottom', value);
    });
    return lines;
  }

  // One part: each block of words is measured against the part's real shape and moved in from the side whose curve
  // it is too close to. True when something moved.
  clearLookPart(item): boolean {
    const part: HTMLElement = item.el;
    if (!part.offsetWidth || !part.offsetHeight) return false;
    // (a phone media post has its own padding, 32 px, and its picture runs to the card's sides: nothing moves in)
    if (part.querySelector(':scope > .wh-ph-media.wh-ph-post')) return false;
    const isInside = this.getLookInside(item);
    let isMoved = false;
    for (const [unit, boxes] of this.getLookUnits(part)) {
      // (a word wider than its card spills past the card's side: no sideways move can fix it, so it is left to the
      // overflow guard instead of squeezing the lines round it)
      const inCard = boxes.filter((box) => box.x >= 0 && box.x + box.w <= part.offsetWidth),
        shift = getClearShift(inCard, isInside, {
          width: part.offsetWidth,
          laneRight: this.getLookLaneRight(unit, part),
          isShifted: unit.hasAttribute(SHIFTED)
        });
      if (shift.isTight) unit.setAttribute(TIGHT, '');
      isMoved = this.moveLookUnit(unit, shift) || isMoved;
    }
    return isMoved;
  }

  // The blocks of a part (a direct child of its card, its picture quote, or the part) and the boxes of their words and
  // buttons, in the part's own px (the part's enter animation may scale it: that is taken back out).
  getLookUnits(part: HTMLElement): Map<HTMLElement, Box[]> {
    const frame = part.getBoundingClientRect(),
      scale = frame.width / part.offsetWidth || 1,
      units = new Map<HTMLElement, Box[]>();
    for (const leaf of Array.from<HTMLElement>(part.querySelectorAll('*'))) {
      // (the stamp is out of the flow: never padded. The "Add more projects" card is one button over the whole card:
      // padding it would shrink the tap target and push its words and plus off the card's middle. A project cover's
      // name on the desktop row is centred the same way: moving it in on one side moved it off its card's middle)
      const isDesktopRowName = !part.closest('.wh-l2-narrow') && !!leaf.closest('.wh-l2-cover-name');
      const isStamp =
        !this.isLookPhone() && (!!leaf.closest('.wh-sample-pill, .wh-l2-add-project') || isDesktopRowName);
      const unit =
        isWordLeaf(leaf) && !isStamp && !leaf.closest('.wh-l2-sym, .wh-l2-artedit')
          ? this.getLookUnit(leaf, part)
          : null;
      if (!unit) continue;
      const rects = this.isOutlined(leaf) ? [leaf.getBoundingClientRect()] : this.getLineRects(leaf, part),
        boxes = rects
          .filter((rect) => rect.width && rect.height)
          .map((rect) => ({
            x: (rect.left - frame.left) / scale,
            y: (rect.top - frame.top) / scale,
            w: rect.width / scale,
            h: rect.height / scale
          }));
      units.set(unit, (units.get(unit) || []).concat(boxes));
    }
    return units;
  }

  // Moves one block in by its shift (on top of its own padding). True when it moved.
  moveLookUnit(unit: HTMLElement, shift: { left: number; right: number }): boolean {
    if (!shift.left && !shift.right) return false;
    // (a phone button row never moves sideways, so every "..." keeps one vertical line: it goes up instead)
    if (this.isLookPhone() && unit.classList.contains('wh-ph-foot')) return false; // (settlePhoneFoot owns the row)
    const style = getComputedStyle(unit),
      side = this.getLookShiftSide(unit);
    if (shift.left) setInlineSide(unit, 'padding-left', parseFloat(style.paddingLeft) + shift.left + 'px');
    if (shift.right) unit.style.setProperty(`${side}-right`, parseFloat(style[`${side}Right`]) + shift.right + 'px');
    unit.setAttribute(SHIFTED, '');
    return true;
  }

  // One phone part's button row: pulled back to the plain inset, then (up to CLEAR_ROUNDS times) lifted while a
  // curve is still too close to it.
  settlePhoneFoot(item: any) {
    const part: HTMLElement = item.el;
    this.pullPhoneFoot(part);
    const card = part.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic)'),
      foot = card && card.querySelector<HTMLElement>(':scope > .wh-ph-foot');
    if (!foot || !part.offsetWidth) return;
    const isInside = this.getLookInside(item);
    for (let round = 0; round < CLEAR_ROUNDS; round++) {
      const boxes = this.getLookUnits(part).get(foot);
      if (!boxes) return;
      const inCard = boxes.filter((box) => box.x >= 0 && box.x + box.w <= part.offsetWidth),
        shift = getClearShift(inCard, isInside, { width: part.offsetWidth });
      if (!this.liftPhoneFoot(foot, shift)) return;
    }
  }

  // A phone card whose own right padding is wider than the plain card's (room kept for a curve) pulls its button row
  // back out to the plain inset, so every "..." sits on one vertical line; a curve in the way: liftPhoneFoot.
  pullPhoneFoot(part: HTMLElement) {
    const card = part.querySelector<HTMLElement>(':scope > .wh-l2-card:not(.wh-pic)'),
      foot = card && card.querySelector<HTMLElement>(':scope > .wh-ph-foot');
    if (!card || !foot) return;
    const pull = getPhoneFootPull(parseFloat(getComputedStyle(card).paddingRight));
    foot.style.marginRight = pull ? pull + 'px' : '';
    if (pull) foot.setAttribute(FOOT_PULLED, '');
    else foot.removeAttribute(FOOT_PULLED);
  }

  // The phone's button row, one step up (margin below it) where the curve would have pushed it sideways; true when it
  // moved.
  liftPhoneFoot(unit: HTMLElement, shift: { left: number; right: number }): boolean {
    const was = parseFloat(unit.style.marginBottom) || 0,
      lift = getPhoneFootLift(was, shift);
    if (lift === was) return false;
    unit.style.setProperty('margin-bottom', lift + 'px');
    unit.setAttribute(FOOT_LIFTED, '');
    return true;
  }

  // A button the reader sees as a shape (a pill with a border or a fill) is measured whole; a quiet link, or a cover's
  // name (a button with no outline), by its words only.
  isOutlined(leaf: HTMLElement): boolean {
    if (leaf.tagName !== 'BUTTON') return false;
    const style = getComputedStyle(leaf),
      isFilled = !/rgba\(0, 0, 0, 0\)|transparent/.test(style.backgroundColor);
    return isFilled || (parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none');
  }

  // The line boxes of an element's words (a paragraph's lines, not its whole block) that the reader can see: a line a
  // clamp or a clipping box hides is no word on the card (home-shown-line-rects.ts).
  getLineRects(leaf: HTMLElement, part: HTMLElement): DOMRect[] {
    return getShownLineRects(leaf, part);
  }

  // The block a leaf moves with: the child of its card (or picture quote, or part) that holds it.
  getLookUnit(leaf: HTMLElement, part: HTMLElement): HTMLElement | null {
    const root = leaf.closest('.wh-pic-quote, .wh-l2-card:not(.wh-pic), .wh-l2-part');
    if (!root || !part.contains(root)) return null;
    let unit: HTMLElement | null = leaf;
    while (unit && unit.parentElement !== root) unit = unit.parentElement;
    return unit;
  }

  // The part's shape as a point test: its corners (as drawn), its clip curve, its bite and, on a Motif card, the circle
  // bites cut from it (part.motif.holes: each circle's radius plus one gutter, in the part's px).
  getLookInside(item) {
    const part: HTMLElement = item.el,
      size = { w: part.offsetWidth, h: part.offsetHeight },
      style = getComputedStyle(part),
      radii = [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius
      ],
      bite = item.part.bite,
      bites = [...(bite ? [bite] : []), ...(item.part.motif?.holes || [])],
      shape = { ...size, corners: radii.map((value) => getCorner(value, size)), bites };
    const clip = item.part.clip,
      // (a slot clipped by its own inline path, as a tide card is, is read from that path)
      own = /^path\("(.+)"\)$/.exec(getPartClip(part));
    if ((!clip && !own) || typeof Path2D === 'undefined')
      return (pointX: number, pointY: number) => isInsideShape(shape, pointX, pointY);
    const path = new Path2D(own ? own[1] : getClipPath(clip, { ...size, ...getClipFacts(item.part) }));
    this.clearPen = this.clearPen || document.createElement('canvas').getContext('2d');
    return (pointX: number, pointY: number) =>
      isInsideShape(shape, pointX, pointY) && this.clearPen.isPointInPath(path, pointX, pointY);
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeLookClear, getCorner, isWordLeaf };
