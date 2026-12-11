// caps: none
// Tapestry (view): Home, desktop: the words of the Headlines cards (Next event, Best guess, Now) start at the top of
// the card, a little under the label, and the first line of each stands at the same height (user, 2026-11-24). Their
// css
// puts the title one gap under the label; the foot rule (home-look-foot-words-view.ts) leaves these three alone. Now's
// title is set at the size Next event's and Best guess's titles are (it had stepped down to fit a few lines), with as
// many lines as its card holds above its button line; when even that cuts it, it keeps the size the fit gave it.
// Run last in every placing (home-look-headline-foot.ts dropWordsToFootInLine): the button lines of the row meet
// again, the Next event rows that now fit are shown, Now's title is sized, then the first lines meet on the lowest one.
// The sums are art/look-headline-top.ts. The measuring runs in the gate's Obsidian.
import type { HomeLookPartState } from './home-view-state';
const { getHeadlineTopLine, getHeadlineTopShift, getLinesThatFit } = require('../art/look-headline-top.ts');
const { WORDS_FOOT_GAP, getDropInside, getFootSamples, getBlockRows } = require('./home-look-foot-words.ts');
const { WORD_UNITS, HEADLINE_PARTS } = require('./home-look-foot-words-view.ts');

const { setGlyphClear } = require('./home-look-glyph.ts');
const { getRestShapeRect } = require('./home-glyph-rest-rect.ts');

const FOOT_ATTR = 'data-wh-l2-foot-drop';
const LABEL_ATTR = 'data-wh-l2-label-lift';
const HEAD = ':scope > .wh-l2-card:not(.wh-pic) > .wh-card-head';
/** A move under this many px is no move: layout rounds to half pixels. */
const TOLERANCE = 0.5;
/** A circle at least this share of the widest one is a big ring of the glyph. */
const BIG_RING = 0.9;
const TITLE = ':scope > .wh-l2-card > .wh-card-title';
const HEADLINE_TITLE_PARTS = ['next', 'guess'];
/** The gap above each block of words under the title (px). */
const BLOCK_GAP = 10;

interface HomeLookHeadlineTop extends HomeLookPartState {}
class HomeLookHeadlineTop {
  // The pass (desktop only; the phone's cards sit together at the foot already). `parts` are the placed slots: nothing
  // happens unless one of them is a Headlines card.
  alignHeadlineTop(parts: any[]) {
    if (this.isLookPhone() || this.feedEl?.classList.contains('wh-l2-narrow')) return;
    const row = (this.lookParts || []).filter((item) => HEADLINE_PARTS.includes(item.el.dataset.part));
    if (!row.some((item) => parts.includes(item))) return;
    this.alignRowButtonLines(row);
    this.fitNextEventRows?.(row);
    this.dropWordsToFoot(row); // (clears the last pass's moves; leaves these cards' words at the top)
    this.sizeNowTitle(row);
    this.alignNextTaskLabel(row);
    const placed = row
      .map((item) => ({ item, first: this.getFirstWords(item) }))
      .filter((each): each is { item: any; first: HTMLElement } => !!each.first);
    // (the line is held up to the lowest every card's words can stand inside its own shape: never behind a cut-out)
    const baselines = placed.map(({ first }) => this.getFirstBaseline(first)),
      limits = placed.map(({ item, first }, index) => baselines[index] + this.getShiftInside(item, first)),
      line = getHeadlineTopLine(baselines, limits);
    if (line === null) return;
    placed.forEach(({ first }, index) => this.moveFirstWords(first, getHeadlineTopShift(line, baselines[index])));
  }

  // The Next task card's label stands on the same line as the Next event and Now labels (user, 2026-11-24). Its card
  // keeps a taller top padding (room for a sample's stamp), so the label is moved up with a translate that moves
  // nothing else: the title and the rest of the card stay where they are. Taken off first, then measured again.
  alignNextTaskLabel(row: any[]) {
    const task = this.getHeadOf(row, 'guess');
    if (!task) return;
    task.style.removeProperty('translate');
    task.removeAttribute(LABEL_ATTR);
    const target = [this.getHeadOf(row, 'next'), this.getHeadOf(row, 'now')].find((head) => head?.offsetHeight);
    if (!target || !task.offsetHeight) return;
    const part = task.closest<HTMLElement>('.wh-l2-part'),
      scale = (part && part.offsetHeight ? part.getBoundingClientRect().height / part.offsetHeight : 1) || 1,
      shift = (target.getBoundingClientRect().top - task.getBoundingClientRect().top) / scale;
    if (Math.abs(shift) * scale <= TOLERANCE) return;
    task.style.setProperty('translate', `0 ${shift}px`);
    task.setAttribute(LABEL_ATTR, String(shift));
  }

  // The label row of a Headlines card showing in `row`; null when it is not there.
  getHeadOf(row: any[], name: string): HTMLElement | null {
    const item = row.find((each) => each.el.dataset.part === name);
    return item && item.el.offsetHeight ? item.el.querySelector(HEAD) : null;
  }

  // The Contradictions glyph's upper circle stands on the line the Headlines words start on (user, 2026-11-24: the
  // top of the Now and Next task words). The glyph is moved straight up (its left, right and size stay) by what is
  // between its circle and that line, on top of the place the clear pass gave it; a glyph the user placed is left.
  // Run after the glyphs are cleared (home-look-clear.ts keepGlyphsClear); desktop only.
  alignContraGlyph(parts: any[]) {
    const found = this.getContraGlyph(parts);
    if (!found) return;
    const { contra, glyph } = found;
    contra.el.classList.add('wh-l2-measuring');
    // (measured as in keepGlyphsClear; the glyph's circles are read at rest: home-glyph-rest-rect.ts)
    try {
      const wordsTop = this.getHeadlineWordsTop(this.lookParts || []),
        ringTop = this.getGlyphRingTop(glyph),
        scale = contra.el.getBoundingClientRect().height / contra.el.offsetHeight || 1;
      if (wordsTop === null || ringTop === null || Math.abs(wordsTop - ringTop) <= TOLERANCE) return;
      const [across, down] = (glyph.style.getPropertyValue('translate') || '0px 0px')
        .split(' ')
        .map((value) => parseFloat(value) || 0);
      setGlyphClear(contra.el, glyph, { dx: across, dy: down + (wordsTop - ringTop) / scale });
    } finally {
      contra.el.classList.remove('wh-l2-measuring');
    }
  }

  // The Contradictions part and its glyph holder when this placing concerns them (the part itself or a Headlines card
  // was placed) and the glyph is the automatic one, showing; null otherwise (the phone and the narrow column too).
  getContraGlyph(parts: any[]): { contra: any; glyph: HTMLElement } | null {
    if (this.isLookPhone() || this.feedEl?.classList.contains('wh-l2-narrow')) return null;
    const contra = (this.lookParts || []).find((item) => item.el.dataset.part === 'contra');
    if (!contra || !contra.el.offsetHeight) return null;
    if (!parts.some((item) => item === contra || HEADLINE_PARTS.includes(item.el.dataset.part))) return null;
    const glyph: HTMLElement | null = contra.el.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
    return glyph && glyph.style.display !== 'none' && !this.isGlyphKept(contra, glyph) ? { contra, glyph } : null;
  }

  // Where the words of the Next task and Now cards start (window px): the top of the first block of words of the first
  // of them showing; null when neither shows any.
  getHeadlineWordsTop(all: any[]): number | null {
    for (const name of ['guess', 'now']) {
      const item = all.find((each) => each.el.dataset.part === name),
        first = item && this.getFirstWords(item);
      if (first) return first.getBoundingClientRect().top;
    }
    return null;
  }

  // The top (window px) of the glyph's upper outline circle: the highest of its big rings (the small dots and rings
  // beside them do not count); null when it draws none.
  getGlyphRingTop(glyph: HTMLElement): number | null {
    const boxes = Array.from(glyph.querySelectorAll('circle'))
      .map((circle) => getRestShapeRect(circle))
      .filter((box) => box.width > 0);
    if (!boxes.length) return null;
    const widest = Math.max(...boxes.map((box) => box.width));
    return Math.min(...boxes.filter((box) => box.width >= widest * BIG_RING).map((box) => box.top));
  }

  // How far (screen px, down) a card's first block of words can move and still be inside the card's real shape (a
  // neighbour's circle or a curved foot cuts it): the same test the foot rule uses; 0 when it cannot move at all.
  getShiftInside(item: any, first: HTMLElement): number {
    const part: HTMLElement = item.el,
      frame = part.getBoundingClientRect(),
      scale = frame.height / part.offsetHeight || 1,
      box = first.getBoundingClientRect(),
      inside = this.getLookInside(item),
      isInside = (moved: number) =>
        getBlockRows(box.top, box.bottom).every((row) =>
          getFootSamples(box.left, box.right).every((across) =>
            inside((across - frame.left) / scale, (row + moved - frame.top) / scale)
          )
        );
    return getDropInside(Math.max(0, frame.bottom - box.bottom), isInside);
  }

  // The first block of words (the label excluded) of a card; null for a card with none showing.
  getFirstWords(item: any): HTMLElement | null {
    const article: HTMLElement | null = item.el.querySelector(':scope > .wh-l2-card:not(.wh-pic)');
    if (!article || !item.el.offsetHeight) return null;
    return Array.from<HTMLElement>(article.querySelectorAll(WORD_UNITS)).find((unit) => unit.offsetHeight) || null;
  }

  // A block of words moved down by `shift` px (screen px, the card's scale undone) with its own top margin;
  // resetFootWords (home-look-foot-words-view.ts) takes it off again at the next placing.
  moveFirstWords(first: HTMLElement, shift: number) {
    if (!shift) return;
    const part = first.closest<HTMLElement>('.wh-l2-part'),
      scale = (part && part.offsetHeight ? part.getBoundingClientRect().height / part.offsetHeight : 1) || 1,
      margin = parseFloat(getComputedStyle(first).marginTop) || 0;
    first.style.setProperty('margin-top', margin + shift / scale + 'px');
    first.setAttribute(FOOT_ATTR, String(shift / scale));
  }

  // Now's title at the size of Next event's and Best guess's, on as many lines as its card holds above its button line.
  // Put back as the fit left it when that still cuts the words.
  sizeNowTitle(row: any[]) {
    const now = row.find((item) => item.el.dataset.part === 'now');
    const title: HTMLElement | null = now?.el.querySelector(TITLE);
    if (!title || !title.offsetHeight || title.children.length) return;
    const sizes = this.getHeadlineTitleSizes(row),
      size = Math.min(...sizes);
    if (!sizes.length || !(size > 0)) return;
    const kept = this.keepTitle(title);
    title.style.setProperty('font-size', size + 'px');
    title.replaceChildren(title.dataset.full ?? kept.text);
    title.removeAttribute('title');
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight) || 0,
      room = this.getRoomForTitle(now.el, title);
    title.style.setProperty(
      '-webkit-line-clamp',
      String(getLinesThatFit({ room, lineHeight, floor: kept.clamp || 1 }))
    );
    if (title.scrollHeight > title.clientHeight + 1) this.restoreTitle(title, kept);
  }

  // The px size of the titles of Next event and Best guess, those showing.
  getHeadlineTitleSizes(row: any[]): number[] {
    const titles: Array<HTMLElement | null> = row
      .filter((item) => HEADLINE_TITLE_PARTS.includes(item.el.dataset.part))
      .map((item) => item.el.querySelector(TITLE));
    const shown = titles.filter((each): each is HTMLElement => !!each?.offsetHeight);
    return shown.map((each) => parseFloat(getComputedStyle(each).fontSize) || 0);
  }

  // The title as the fit left it, to put back.
  keepTitle(title: HTMLElement) {
    return {
      text: title.textContent ?? '',
      clamp: parseInt(title.style.getPropertyValue('-webkit-line-clamp'), 10) || 0,
      size: title.style.getPropertyValue('font-size'),
      hint: title.getAttribute('title')
    };
  }

  restoreTitle(title: HTMLElement, kept: { text: string; clamp: number; size: string; hint: string | null }) {
    title.replaceChildren(kept.text);
    if (kept.hint) title.setAttribute('title', kept.hint);
    if (kept.size) title.style.setProperty('font-size', kept.size);
    else title.style.removeProperty('font-size');
    if (kept.clamp) title.style.setProperty('-webkit-line-clamp', String(kept.clamp));
    else title.style.removeProperty('-webkit-line-clamp');
  }

  // The px a title may grow down to: from its top to one foot gap above what follows it (the words under it, then the
  // button line, then the card's foot padding), in the card's own px.
  getRoomForTitle(part: HTMLElement, title: HTMLElement): number {
    const article = part.querySelector<HTMLElement>(':scope > .wh-l2-card') as HTMLElement,
      scale = (part.offsetHeight ? part.getBoundingClientRect().height / part.offsetHeight : 1) || 1,
      box = article.getBoundingClientRect(),
      footPadding = parseFloat(getComputedStyle(article).paddingBottom) || 0,
      push: HTMLElement | null = article.querySelector(':scope > .wh-push'),
      hasPush = !!push && !!push.offsetHeight,
      titleBottom = title.getBoundingClientRect().bottom,
      kids = Array.from(article.children) as HTMLElement[],
      below = kids.filter(
        (kid) =>
          kid !== title && kid !== push && !!kid.offsetHeight && kid.getBoundingClientRect().top >= titleBottom - 1
      ),
      end = hasPush ? (push as HTMLElement).getBoundingClientRect().top : box.bottom - footPadding,
      under = below.reduce((sum, kid) => sum + kid.getBoundingClientRect().height + BLOCK_GAP * scale, 0);
    return (end - under - WORDS_FOOT_GAP * scale - title.getBoundingClientRect().top) / scale;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookHeadlineTop };
