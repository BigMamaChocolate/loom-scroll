// caps: none
// Tapestry (view): Home, desktop: the words of a card sit with its buttons at the foot of the card (the rule and its
// numbers are home-look-foot-words.ts). After every placing a card whose words end well above its button line (or its
// foot padding, when it has no buttons) has its words dropped onto it, by a top margin on its first block of words; the
// name (tag) stays at the top. A roomy card (Next event, Best guess, Now, Word, a liked video's card) with plain empty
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
  isRoomyCard,
  hasRoomyEmpty
} = require('./home-look-foot-words.ts');

const FOOT_ATTR = 'data-wh-l2-foot-drop';
const ROOMY_CLASS = 'wh-l2-roomy';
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

type FootCard = { article: HTMLElement; footTop: number; units: HTMLElement[] };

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
  // drops them onto it.
  dropWordsToFoot(parts: any[]) {
    if (this.isLookPhone()) return;
    for (const item of parts) {
      const part: HTMLElement = item.el;
      this.resetFootWords(part);
      if (!part.offsetHeight || HEADLINE_PARTS.includes(part.dataset.part || '')) continue;
      const card = this.getFootCard(part);
      // (a card above the infinite scroll that has a glyph keeps it where it is: words dropped onto its buttons would
      // leave it no room and it would go; user, 2026-11-23: "whatever ... already had a glyph keeps it")
      if (card && !part.closest('.wh-l2-tide') && part.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)')) continue;
      if (card) this.dropCardWords(item, card);
    }
    this.alignSinceTitleWithRecent?.(parts); // (Since you looked's headline meets Recent's: home-look-word-lines.ts)
    this.alignRowWordsAfterFoot?.(parts); // (the Inspiration row's words meet the quote's: home-look-word-lines.ts)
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

  // The drop of one card, kept inside the card's real shape (a curved foot or a bite takes room).
  dropCardWords(item: any, card: FootCard) {
    const part: HTMLElement = item.el,
      { units, footTop } = card,
      boxes = units.map((unit) => unit.getBoundingClientRect()),
      wordsBottom = Math.max(...boxes.map((box) => box.bottom)),
      drop = getWordsDrop({ wordsBottom, footTop });
    const frame = part.getBoundingClientRect(),
      scale = frame.height / part.offsetHeight || 1,
      inside = this.getLookInside(item),
      // (moved: positive drops the words, negative raises them; `extra` is the clear space kept under the foot)
      isMovedInside = (moved: number, extra: number) =>
        boxes.every((box) =>
          getBlockRows(box.top, box.bottom + extra).every((row) =>
            getFootSamples(box.left, box.right).every((across) =>
              inside((across - frame.left) / scale, (row + moved - frame.top) / scale)
            )
          )
        ),
      fitted = drop > 0 ? getDropInside(drop, (dropped) => isMovedInside(dropped, 0)) : 0;
    const first = units[0];
    if (fitted > 0) {
      this.moveWords(first, fitted / scale);
      this.markRoomyCard(item, { article: card.article, first, scale });
      return;
    }
    // (words that cannot drop and sit behind a neighbour's circle go up out of it, keeping the plain gap under them)
    const head = card.article.querySelector(':scope > .wh-card-head'),
      headBottom = (head || card.article).getBoundingClientRect()[head ? 'bottom' : 'top'],
      room = Math.min(...boxes.map((box) => box.top)) - headBottom - WORDS_FOOT_GAP,
      raised = getRaiseInside(room, (lifted) => isMovedInside(-lifted, WORDS_FOOT_GAP));
    if (raised > 0) this.moveWords(first, -raised / scale);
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
    part.classList.remove(ROOMY_CLASS);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookFootWords, WORD_UNITS, HEADLINE_PARTS };
