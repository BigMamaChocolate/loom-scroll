// caps: none
// Tapestry (view): Loom Personal settings: a page redrawn in place (a palette tapped, a switch flipped) keeps the
// reader's place. The page is emptied and drawn again; on a phone that can drop the scroll position of the page or of
// whatever scrolls around it (the settings window), and the tapped button's row ends up off screen: the page looks as
// if the choices were gone. holdScroll(page) remembers the position of the page and of every box around it; the
// function it returns puts them back and, given the tapped button, brings it back into view if it is not.
// Tested in Node: tapestry/test/settings/settings-scroll-keep.test.js.

type Scroller = { scrollTop: number; parentElement: Scroller | null };
type Tapped = {
  getBoundingClientRect: () => { top: number; bottom: number };
  scrollIntoView?: (options: { block: 'nearest' }) => void;
};

/** The height of the screen the page is read on (a test hands in its own). */
const getScreenHeight = (): number => (typeof window === 'undefined' ? 0 : window.innerHeight);

/** @param page the settings page (it is emptied and drawn again after this)
 *  @param options stop: the box the walk up ends at (the document body); getViewport: the screen's height
 *  @returns restore(tapped): puts every scroll position back, then shows `tapped` if it is off screen */
function holdScroll(
  page: Scroller,
  { stop = null, getViewport = getScreenHeight }: { stop?: Scroller | null; getViewport?: () => number } = {}
): (tapped?: Tapped | null) => void {
  const kept: Array<{ box: Scroller; top: number }> = [];
  for (let box: Scroller | null = page; box && box !== stop; box = box.parentElement) {
    if (box.scrollTop) kept.push({ box, top: box.scrollTop });
  }
  return (tapped) => {
    for (const { box, top } of kept) box.scrollTop = top;
    if (!tapped || !tapped.scrollIntoView) return;
    const rect = tapped.getBoundingClientRect();
    const height = getViewport();
    const isOff = rect.bottom < 0 || (height > 0 && rect.top > height);
    if (isOff) tapped.scrollIntoView({ block: 'nearest' });
  };
}

if (typeof module !== 'undefined') module.exports = { holdScroll };
