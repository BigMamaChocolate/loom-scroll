// caps: none
// Tapestry (view): Home, the slow glyph motion's gate (the motion itself is css: home-glyph-motion.css). A Look symbol
// (.wh-l2-sym-gate ... -venn; never the thin rings or the lead picture's frame) gets wh-gm when motion is allowed, and
// wh-gm-view while it is on screen (one IntersectionObserver for the view, on the glyph's svg: the holder has no size),
// so it runs only where it is seen. A glyph is there from the first paint and starts at once, on the phone as on the
// desktop (the phone's draw-in is gone). No motion (reduced motion, Obsidian's setting) or no IntersectionObserver:
// nothing is added. The css pauses the motion while a card's edit is open.
// Tested in Node: tapestry/test/home/home-glyph-motion.test.js.
const { LOOK_SYMBOL_NAMES } = require('../art/look-symbols.ts');

// (the eight Look symbols, and the round card's orbit rings, which are not in that list)
const GLYPHS = [...LOOK_SYMBOL_NAMES, 'orbit'].map((name: string) => `.wh-l2-sym-${name}`).join(', ');

/** What the observer watches for a glyph: its svg (the holder has no size of its own), else the holder. */
const getWatched = (glyph: any): any => glyph.querySelector?.('svg') || glyph;

class HomeGlyphMotion {
  [member: string]: any;

  // True when glyphs may move: not reduced motion (the system's, Obsidian's or the page's) and a browser that can watch
  // for a glyph coming into view.
  isGlyphMotionOn(): boolean {
    return typeof IntersectionObserver !== 'undefined' && !(this.isPhoneStill && this.isPhoneStill());
  }

  // Every Look symbol inside this element (or the element itself) is watched. Safe to call again for the same glyphs: a
  // glyph drawn again is a new holder.
  scanGlyphMotion(root: any) {
    if (!root || !this.isGlyphMotionOn()) return;
    const found: any[] = Array.from(root.querySelectorAll?.(GLYPHS) || []);
    if (root.matches?.(GLYPHS)) found.push(root);
    for (const glyph of found) if (!glyph.classList.contains('wh-l2-frame')) this.startGlyphMotion(glyph);
  }

  startGlyphMotion(glyph: any) {
    glyph.classList.add('wh-gm');
    this.getGlyphMotionObserver().observe(getWatched(glyph));
  }

  // The one observer of the view: a glyph on screen runs, one off screen waits.
  getGlyphMotionObserver() {
    if (this.glyphMotionSeen) return this.glyphMotionSeen;
    this.glyphMotionSeen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          entry.target.closest?.('.wh-l2-sym')?.classList.toggle('wh-gm-view', entry.isIntersecting);
      },
      { root: this.contentEl || null }
    );
    return this.glyphMotionSeen;
  }

  // The view closes (or its page is cleared): no observer outlives it.
  stopGlyphMotion() {
    this.glyphMotionSeen?.disconnect();
    this.glyphMotionSeen = null;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeGlyphMotion };
