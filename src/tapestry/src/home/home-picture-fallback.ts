// caps: none
// Tapestry (view): Home: a picture whose small copy cannot be shown shows the original file instead of an empty frame.
// A small copy can fail to load on a device that never made it (a disk copy named in a synced index but not on this
// phone, a blob that will not decode). applyPictureSource (home-picture-source.ts) writes the original url on the
// <img> as data-pic-url; when the <img> errors, toShowOriginal swaps the original in, once.
// toShowOriginal(img) -> true when the original was put in (the caller leaves the picture alone), false when the
// picture already shows the original or has none (the caller drops it as before).
// Tested in Node: tapestry/test/home/home-picture-fallback.test.js.

const { showPicture } = require('./home-picture-wait.ts');

type FallbackImg = {
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
};

/** Show the original url on an <img> that failed on its small copy. */
function toShowOriginal(img: FallbackImg | null | undefined): boolean {
  const original = img && img.getAttribute ? img.getAttribute('data-pic-url') : null;
  if (!img || !original || img.getAttribute('src') === original) return false;
  showPicture(img, original, { shouldListen: true, isWatched: true });
  return true;
}

if (typeof module !== 'undefined') module.exports = { toShowOriginal };
