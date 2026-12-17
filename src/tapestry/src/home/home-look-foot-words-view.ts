// caps: none
// Tapestry (view): Home, desktop: the words of a card sit with its buttons at the foot of the card (the rule and its
// numbers are home-look-foot-words.ts). After every placing a card whose words end well above its button line (or its
// foot padding, when it has no buttons) has its words dropped onto it, by a top margin on its first block of words; the
// name (tag) stays at the top. Cards side by side in a feed row drop their first blocks to ONE line, the highest their
// own drops would reach (getRowFootLine), and the dropped words keep the law's 20 px from a curved edge under and to
// the right of them. A roomy card (Next event, Best guess, Now, Word, a liked video's card) with plain empty
// space left above its words takes the phone card's look: the class `wh-l2-roomy` asks home-look-clear.ts to centre its
// glyph in that space. The phone's cards are built that way already (home-phone-card.ts).
const { isGlyphComposed } = require('./home-glyph-clear.ts');
const {
  WORDS_FOOT_GAP,
  getWordsDrop,
  getDropInside,
  getFootSamples,
  getBlockRows,
  getRaiseInside,
  getRowFootLine,
  getRowFootDrop,
  getLabelShifts,
  isRoomyCard,
  hasRoomyEmpty
} = require('./home-look-foot-words.ts');

const FOOT_ATTR = 'data-wh-l2-foot-drop';
const LABEL_ATTR = 'data-wh-l2-foot-label';
const ROOMY_CLASS = 'wh-l2-roomy';
/** Cards it takes to share a line. */
const SIDE_BY_SIDE_MIN = 2;
const NO_DROP_KINDS = ['person', 'thin', 'media'];
/** The Headlines cards: their words start at the top, so the foot rule leaves them (home-look-headline-top.ts). */
const HEADLINE_PARTS = ['next', 'guess', 'now'];
const WORD_UNITS = [
  ':scope > .wh-card-title',
  ':scope > .wh-card-text',
  ':scope > .wh-card-sub',
  ':scope > .wh-card-list',
  ':scope > .wh-card-quote',
  ':scope > .wh-card-from',
  ':scope > .wh-word-row',
  ':scope > .wh-ph-shot-row', // (New screenshot's lines: left out, the drop ran past them and pushed the buttons out)
  ':scope > .wh-next-rows'
].join(', ');

/** The box of a label's own words (its lane is wider, to the card's margin); the lane's box when it cannot be read. */
function getLabelWordsBox(head: HTMLElement, lane: DOMRect): DOMRect {
  if (typeof document === 'undefined') return lane;
  // (a range over the label's text nodes: a range over its block would be the whole lane again)
  const walker = document.createTreeWalker(head, NodeFilter.SHOW_TEXT),
    first = walker.nextNode();
  if (!first) return lane;
  let last: Node = first;
  for (let next = walker.nextNode(); next; next = walker.nextNode()) last = next;
  const range = document.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  const words = range.getBoundingClientRect();
  return words.width && words.height ? words : lane;
}

type FootCard = { article: HTMLElement; footTop: number; units: HTMLElement[] };
type FootPlan = {
  item: any;
  card: FootCard;
  boxes: DOMRect[];
  scale: number;
  top: number;
  wanted: number;
  /** The most the words could drop and stay WORDS_FOOT_GAP above the foot and inside the shape (the part's px). */
  reach: number;
  /** The part's top on the screen, and the drop this pass gave the words (the part's px). */
  frameTop: number;
  applied: number;
  isBoxInside: (box: DOMRect, moved: number) => boolean;
  isMovedInside: (moved: number, extra: number) => boolean;
};

class HomeLookFootWords {
  [member: string]: any;

  // True for a glyph composed with its card's words by design (the desktop thin rings, a project cover's halo): left as
  // drawn. The phone's thin glyph is centred like every other phone glyph.
  isGlyphComposedHere(item: any, glyph: HTMLElement): boolean {
    const symbol = glyph.className.replace(/.*wh-l2-sym-/, '');
    return isGlyphComposed({
      symbol: symbol === 'thin' && this.isLookPhone() ? '' : symbol,
      isCover: item.el.hasAttribute('data-cover')
    });
  }

  // True when a glyph is centred in the empty space under its card's name: every phone card, a roomy desktop card, and
  // Contradictions (user, 2026-11-24: its twin centred in the free area above its words).
  isGlyphCentred(part: HTMLElement): boolean {
    return this.isLookPhone() || part.classList.contains(ROOMY_CLASS) || part.dataset?.part === 'contra';
  }

  // The desktop pass, run last in every placing (home-look-refit.ts): each card whose words end well above its foot
  // drops them onto it. Cards side by side in a row of the feed share one line for the first block of their words
  // (user, 2026-12-17: "words start on the same line across a row"): the lowest line every card of the row can reach.
  dropWordsToFoot(parts: any[]) {
    if (this.isLookPhone()) return;
    this.joinFeedRows(parts);
    const plans: FootPlan[] = [];
    for (const item of parts) {
      const part: HTMLElement = item.el;
      this.resetFootWords(part);
      if (!part.offsetHeight || HEADLINE_PARTS.includes(part.dataset.part || '')) continue;
      const card = this.getFootCard(part);
      // (a card above the infinite scroll that has a glyph keeps it where it is: words dropped onto its buttons would
      // leave it no room and it would go; user, 2026-11-23: "whatever ... already had a glyph keeps it")
      if (card && !part.closest('.wh-l2-tide') && part.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)')) continue;
      if (card) plans.push(this.planCardDrop(item, card));
    }
    this.dropFootPlans(plans);
    this.alignSinceTitleWithRecent?.(parts); // (Since you looked's headline meets Recent's: home-look-word-lines.ts)
    this.alignRowWordsAfterFoot?.(parts); // (the Inspiration row's words meet the quote's: home-look-word-lines.ts)
  }

  // The rest of every feed row the parts belong to joins them (held still like the rest), so the row's words are
  // dropped together and the glyph pass clears each glyph again where its words moved.
  joinFeedRows(parts: any[]) {
    const rows = new Set(parts.filter((item) => item.el?.closest?.('.wh-l2-tide')).map((item) => item.row));
    for (const item of this.lookParts || []) {
      if (!rows.has(item.row) || parts.includes(item) || !item.el.offsetHeight) continue;
      item.el.classList.add('wh-l2-measuring');
      parts.push(item);
    }
  }

  // The plans of the cards drop in one go: those side by side in a feed row (the same row, the same top) first agree
  // on one line, then each card goes to it as far as its shape lets it; a card on its own drops as it would alone.
  // The labels of a row then meet on its lowest label as far as the dropped words give them room.
  dropFootPlans(plans: FootPlan[]) {
    const groups = this.getFootGroups(plans),
      lines = new Map<FootPlan, number>();
    for (const group of groups) {
      const line = getRowFootLine(group.map((plan) => ({ top: plan.top, drop: plan.reach })));
      for (const plan of group) lines.set(plan, line);
    }
    for (const plan of plans) {
      const line = lines.get(plan),
        shift =
          line === undefined
            ? plan.wanted
            : getRowFootDrop(line, plan.top, (moved) => plan.isMovedInside(moved * plan.scale, WORDS_FOOT_GAP));
      plan.applied = Math.max(0, shift);
      if (shift > 0) {
        this.moveWords(plan.card.units[0], shift);
        this.markRoomyCard(plan.item, { article: plan.card.article, first: plan.card.units[0], scale: plan.scale });
      } else this.raiseCardWords(plan);
    }
    for (const group of groups) this.alignFootLabels(group);
  }

  // The plans of cards side by side in a feed row (one row, one top), each group of two or more.
  getFootGroups(plans: FootPlan[]): FootPlan[][] {
    const groups = new Map<string, FootPlan[]>();
    for (const plan of plans) {
      const part: HTMLElement = plan.item.el;
      if (!part.closest('.wh-l2-tide')) continue;
      const key = plan.item.row + '|' + part.offsetTop;
      groups.set(key, (groups.get(key) || []).concat(plan));
    }
    return Array.from(groups.values()).filter((group) => group.length >= SIDE_BY_SIDE_MIN);
  }

  // The labels of a row go down onto its lowest label (a translate: the title and the words stay where the drop put
  // them), as far as each card's drop gave room and its shape lets the label stand.
  alignFootLabels(group: FootPlan[]) {
    const labels = group.flatMap((plan) => {
      const head = plan.card.article.querySelector<HTMLElement>(':scope > .wh-card-head');
      return head && head.offsetHeight ? [{ plan, head, box: head.getBoundingClientRect() }] : [];
    });
    if (labels.length < SIDE_BY_SIDE_MIN) return;
    const shifts = getLabelShifts(
      labels.map(({ plan, box }) => ({ top: (box.top - plan.frameTop) / plan.scale, give: plan.applied }))
    );
    labels.forEach(({ plan, head, box }, index) => {
      if (shifts[index] <= 0) return;
      // (the shape test reads the words of the label, not its lane: the lane runs on, empty, to the card's margin, and
      // its far end met the curve beside the card, so a label with room stayed up: the tan card's WORLD)
      const words = getLabelWordsBox(head, box);
      const moved = getDropInside(shifts[index], (shift) => plan.isBoxInside(words, shift * plan.scale));
      if (moved <= 0) return;
      head.style.setProperty('translate', '0 ' + moved + 'px');
      head.setAttribute(LABEL_ATTR, String(moved));
    });
  }

  // A part's card with its blocks of words and the line they should sit above; null for a card that keeps its own
  // layout (a round, thin or plain media card, a button line placed absolutely) or has no words above the line.
  getFootCard(part: HTMLElement): FootCard | null {
    const article: HTMLElement | null = part.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
    if (!article || NO_DROP_KINDS.includes(article.dataset.l2 || '')) return null;
    const push: HTMLElement | null = article.querySelector(':scope > .wh-push');
    if (push && getComputedStyle(push).position === 'absolute') return null;
    const box = article.getBoundingClientRect(),
      footPadding = parseFloat(getComputedStyle(article).paddingBottom) || 0,
      footTop =
        push && push.offsetHeight ? push.getBoundingClientRect().top : box.bottom - footPadding + WORDS_FOOT_GAP,
      units = Array.from<HTMLElement>(article.querySelectorAll(WORD_UNITS)).filter(
        (unit) => unit.offsetHeight && unit.getBoundingClientRect().top < footTop
      );
    return units.length ? { article, footTop, units } : null;
  }

  // What a card wants of the foot rule, measured and not yet done: where its first block of words stands (the part's
  // px), the drop it would take on its own (the part's px, kept inside the card's real shape with the 20 px the law
  // keeps from a curved edge under and to the right of the words), and the test of any other drop.
  planCardDrop(item: any, card: FootCard): FootPlan {
    const part: HTMLElement = item.el,
      { units, footTop } = card,
      boxes = units.map((unit) => unit.getBoundingClientRect()),
      wordsBottom = Math.max(...boxes.map((box) => box.bottom)),
      drop = getWordsDrop({ wordsBottom, footTop });
    const frame = part.getBoundingClientRect(),
      scale = frame.height / part.offsetHeight || 1,
      inside = this.getLookInside(item),
      // (moved: positive drops the words, negative raises them; `extra` is the clear space kept under the foot and to
      // the right of the words, tested on the foot row only)
      isMovedInside = (moved: number, extra: number) =>
        boxes.every((box) => {
          const rows = getBlockRows(box.top, box.bottom + extra);
          return rows.every((row, index) =>
            getFootSamples(box.left, box.right + (index === rows.length - 1 ? extra : 0)).every((across) =>
              inside((across - frame.left) / scale, (row + moved - frame.top) / scale)
            )
          );
        }),
      most = Math.max(0, Math.round(footTop - wordsBottom - WORDS_FOOT_GAP)),
      reached = most > 0 ? getDropInside(most, (dropped) => isMovedInside(dropped, WORDS_FOOT_GAP)) : 0,
      fitted = drop > 0 ? getDropInside(drop, (dropped) => isMovedInside(dropped, WORDS_FOOT_GAP)) : 0;
    return {
      item,
      card,
      boxes,
      scale,
      isMovedInside,
      top: (boxes[0].top - frame.top) / scale,
      wanted: fitted / scale,
      reach: reached / scale,
      frameTop: frame.top,
      applied: 0,
      isBoxInside: (box, moved) =>
        [box.top, box.bottom].every((row) =>
          getFootSamples(box.left, box.right).every((across) =>
            inside((across - frame.left) / scale, (row + moved - frame.top) / scale)
          )
        )
    };
  }

  // Words that cannot drop and sit behind a neighbour's circle go up out of it, keeping the plain gap under them.
  raiseCardWords(plan: FootPlan) {
    const { card, boxes, scale } = plan,
      head = card.article.querySelector(':scope > .wh-card-head'),
      headBottom = (head || card.article).getBoundingClientRect()[head ? 'bottom' : 'top'],
      room = Math.min(...boxes.map((box) => box.top)) - headBottom - WORDS_FOOT_GAP,
      raised = getRaiseInside(room, (lifted) => plan.isMovedInside(-lifted, WORDS_FOOT_GAP));
    if (raised > 0) this.moveWords(card.units[0], -raised / scale);
  }

  // The first block of a card's words moved down (up when negative) by `shift` px: its own margin, which
  // resetFootWords undoes.
  moveWords(first: HTMLElement, shift: number) {
    first.style.setProperty('margin-top', (parseFloat(getComputedStyle(first).marginTop) || 0) + shift + 'px');
    first.setAttribute(FOOT_ATTR, String(shift));
  }

  // A card dropped to its foot that is one of the roomy kinds, with plain empty space above its words, gets the phone
  // card's look: the class that asks for the centred glyph (home-look-clear.ts).
  markRoomyCard(item: any, look: { article: HTMLElement; first: HTMLElement; scale: number }) {
    const part: HTMLElement = item.el,
      head = look.article.querySelector(':scope > .wh-card-head'),
      headBottom = (head || look.article).getBoundingClientRect()[head ? 'bottom' : 'top'],
      empty = (look.first.getBoundingClientRect().top - headBottom) / look.scale;
    const isRoomy = isRoomyCard({
      isInScroll: !!part.closest('.wh-l2-tide'),
      slotHeight: part.offsetHeight,
      hasPicture: !!part.querySelector('.wh-pic-frame')
    });
    part.classList.toggle(ROOMY_CLASS, isRoomy && hasRoomyEmpty(empty));
  }

  // The drop this pass put on a part's words, taken off (the words are where the css rests them).
  resetFootWords(part: HTMLElement) {
    for (const unit of Array.from<HTMLElement>(part.querySelectorAll(`[${FOOT_ATTR}]`))) {
      unit.style.removeProperty('margin-top');
      unit.removeAttribute(FOOT_ATTR);
    }
    for (const label of Array.from<HTMLElement>(part.querySelectorAll(`[${LABEL_ATTR}]`))) {
      label.style.removeProperty('translate');
      label.removeAttribute(LABEL_ATTR);
    }
    part.classList.remove(ROOMY_CLASS);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookFootWords, WORD_UNITS, HEADLINE_PARTS };
