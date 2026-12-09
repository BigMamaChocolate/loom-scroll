// caps: none
// Tapestry (view): Home: a picture of the Art folder that fails to load (a file that is not downloaded, zero bytes, not
// a picture) or is too small to stand in a window drops only itself. Its slot takes the next picture of the pool that
// no slot shows and that has not failed in this open, and only when none is left does the slot become the tonal tile
// with its symbol (rules 38 and 64). A failure is remembered for this open only (the view's own set), so the next open
// tries the picture again. A picture from outside the Art folder (a note's own) keeps the old way: it is dropped.
// getNextArt({ pool, shown, failed, from }) -> the path, or undefined for none. The mixin's replaceArt(img) swaps the
// picture in place and says whether it did. Tested in Node: tapestry/test/home/home-art-retry.test.js.
const { setPicturePosition } = require('../art/picture-position.ts');
const { showPicture } = require('./home-picture-wait.ts');
const { isRemotePicture } = require('./home-picture-source.ts');
const { getSmallerPictureLink } = require('../../../shuttle/src/home/board-art.ts');

type NextArgs = { pool: string[]; shown: Set<string>; failed: Set<string>; from: string };

/** The first picture of the pool after `from` (round the end) that no slot shows and that has not failed. */
function getNextArt({ pool, shown, failed, from }: NextArgs): string | undefined {
  const start = Math.max(0, pool.indexOf(from)) + 1;
  for (let step = 0; step < pool.length; step++) {
    const path = pool[(start + step) % pool.length];
    if (!shown.has(path) && !failed.has(path)) return path;
  }
  return undefined;
}

class HomeArtRetry {
  [member: string]: any;

  // Hand the slot of a failed or tiny Art folder picture the next picture of the pool; false when there is none (or the
  // picture is not from the Art folder), and the caller drops it.
  replaceArt(img: any): boolean {
    const path = img.getAttribute('data-pic-path'),
      pool = (this.getCardArt() as Array<{ path: string }>).map((item) => item.path);
    if (isRemotePicture(path)) return this.retryArtBoard(img, path);
    if (!path || !pool.includes(path)) return false;
    const failed: Set<string> = this.artFailed || (this.artFailed = new Set<string>());
    failed.add(path);
    const shown = new Set<string>(
      Array.from<any>(this.feedEl.querySelectorAll('img[data-pic-path]')).map((each) =>
        each.getAttribute('data-pic-path')
      )
    );
    for (let from = path; ;) {
      const next = getNextArt({ pool, shown, failed, from });
      if (!next) return false;
      const url = this.plugin.imageUrl(next);
      if (url) {
        this.swapArt(img, next, url);
        return true;
      }
      failed.add(next); // (a file the vault no longer has: the next one)
      from = next;
    }
  }

  // A board picture that fails to load: its smaller address is tried once; when that fails too (or there is none), the
  // link is dropped from the remembered list and the slot is dropped as today (false).
  retryArtBoard(img: any, path: string): boolean {
    const smaller = getSmallerPictureLink(path);
    if (smaller !== path && !img.hasAttribute('data-board-small')) {
      img.setAttribute('data-board-small', 'true');
      showPicture(img, smaller, { shouldListen: true, isWatched: true });
      return true;
    }
    this.plugin.dropBoardPicture?.(path)?.catch((error: unknown) => console.error('Home: board picture', error));
    return false;
  }

  // The same img element shows another file: its source, its recorded path and its position.
  swapArt(img: any, path: string, url: string) {
    img.setAttribute('data-pic-path', path);
    this.setPictureSource(img, path, url);
    setPicturePosition(img, path, this.plugin.settings);
  }
}

if (typeof module !== 'undefined') module.exports = { getNextArt, HomeArtRetry };
