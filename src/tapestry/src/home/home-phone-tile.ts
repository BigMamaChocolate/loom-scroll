// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `phoneTile`, so no name collides with another slice of the Home view. */
// Tapestry (view): Home, the phone's wordless Motif parts. A part of a Runner Motif with no card normally shows a tonal
// tile with a line symbol; on the phone it takes a tonal picture of the Art pool instead (home-tides-motif.ts gives it
// `art`; the symbol tile stays only when the pool is empty). This slice draws that picture into the slot, the same way
// a card on art gets its picture. Tested in Node: tapestry/test/home/home-tides-tile-art.test.js.

class HomePhoneTile {
  [member: string]: any;

  // The slot's picture, once: a tile part with art and no frame yet.
  phoneTilePicture(item: any) {
    const { el, part } = item;
    if (!part || !part.source || part.source.kind !== 'tile' || !part.art || el.querySelector('.wh-pic-frame')) return;
    this.drawLookArt(el, part.art.cardId);
    for (const img of Array.from<HTMLImageElement>(el.querySelectorAll('.wh-pic-img'))) this.watchLookArt?.(el, img);
  }
}

if (typeof module !== 'undefined') module.exports = { HomePhoneTile };
