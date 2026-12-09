// caps: none
// Tapestry (view): Home, desktop: where a card's "Sample" stamp sits. After the round "..." buttons are placed, each
// stamp goes to the first free place of its card (the rule and its number are home-pill-place.ts): top right, 12 px in,
// unless the "..." button or the card's own shape is there, then top left. The phone's stamp is in the card's flow and
// is not moved. The glyph pass (home-look-clear.ts) is given the stamp's box, so line art keeps 20 px from it.
import type { HomeLookPartState } from './home-view-state';
const { getStampPlace } = require('./home-pill-place.ts');

type Item = { el: HTMLElement };
type Box = { x: number; y: number; w: number; h: number };

interface HomeLookPill extends HomeLookPartState {}
class HomeLookPill {
  // The stamps of these parts, each in its place (desktop only).
  placeSamplePills(parts: Item[] = this.lookParts || []) {
    if (this.isLookPhone()) return;
    for (const item of parts) this.placeSamplePill(item);
  }

  // One part's stamp: laid by left and top inside its card, off the "..." button and on the card's shape.
  placeSamplePill(item: Item) {
    const part = item.el,
      pill = part.querySelector<HTMLElement>('.wh-sample-pill'),
      card = pill && (pill.offsetParent as HTMLElement | null);
    if (!pill || !card || !part.offsetWidth) return;
    const inside = this.getLookInside(item),
      button = part.querySelector<HTMLElement>(':scope > .wh-l2-artbtn'),
      // (the card's words and buttons are in the part's px: the card's offset in the part is taken off)
      taken: Box[] = Array.from(this.getLookUnits(part).values())
        .flat()
        .map((box: Box) => ({ ...box, x: box.x - card.offsetLeft, y: box.y - card.offsetTop }));
    // (the cards laid over this one, the Person circle over Capture, are taken too: getCardArtNeighbours)
    for (const box of this.getCardArtNeighbours(item) as Box[])
      taken.push({ ...box, x: box.x - card.offsetLeft, y: box.y - card.offsetTop });
    // (the button's box in the card's px: the part's px less the card's own offset in the part)
    if (button && button.offsetWidth)
      taken.push({
        x: button.offsetLeft - card.offsetLeft,
        y: button.offsetTop - card.offsetTop,
        w: button.offsetWidth,
        h: button.offsetHeight
      });
    const place = getStampPlace({
      card: { w: card.offsetWidth, h: card.offsetHeight },
      pill: { w: pill.offsetWidth, h: pill.offsetHeight },
      taken,
      isInside: (across: number, down: number) => inside(across + card.offsetLeft, down + card.offsetTop)
    });
    pill.style.setProperty('left', place.x + 'px');
    pill.style.setProperty('top', place.y + 'px');
    for (const side of ['right', 'bottom']) pill.style.setProperty(side, 'auto');
    pill.style.setProperty('transform', 'none');
  }

  // The boxes a glyph keeps 20 px clear of, in the part's px: every block of words and every button, the "Sample"
  // stamp (laid over the card, out of those blocks, so it is added here) and any card laid over the part.
  getLookGlyphWords(part: HTMLElement): Box[] {
    return [
      ...Array.from<Box[]>(this.getLookUnits(part).values()).flat(),
      ...this.getLookStampBoxes(part),
      ...this.getLookCoverBoxes(part)
    ];
  }

  // The cards laid over this part, where they cover some of it (the layout lets a big card run under its neighbour:
  // layout 40's liked video): line art under one is hidden, so the glyph keeps clear of it like it does of words. A
  // part with a bite (the Person circle over Capture) already has that card in its shape, so none are added.
  getLookCoverBoxes(part: HTMLElement): Box[] {
    const item = (this.lookParts || []).find((each: Item & { part?: any }) => each.el === part);
    if (!item || item.part?.bite || item.part?.motif?.holes?.length) return [];
    return (this.getCardArtNeighbours(item) as Box[]).filter(
      (box) => box.x < part.offsetWidth && box.x + box.w > 0 && box.y < part.offsetHeight && box.y + box.h > 0
    );
  }

  // The stamp's box in the part's px (empty when the part has none): the glyph pass keeps its line art clear of it.
  getLookStampBoxes(part: HTMLElement): Box[] {
    const pill = part.querySelector<HTMLElement>('.wh-sample-pill'),
      card = pill && (pill.offsetParent as HTMLElement | null);
    if (!pill || !card) return [];
    return [
      {
        x: card.offsetLeft + pill.offsetLeft,
        y: card.offsetTop + pill.offsetTop,
        w: pill.offsetWidth,
        h: pill.offsetHeight
      }
    ];
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookPill };
