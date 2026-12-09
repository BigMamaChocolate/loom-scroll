// caps: none
// Tapestry (view): Home, the phone's row label that only repeats its card. After the cards are shaped, a row whose
// label text equals the label of its card(s) gets `wh-ph-head-same` on its head; the css hides the label and its
// subtext, and the css hides the whole head with them.
// The decision is pure: home-phone-row-label-rules.ts.
// Tested in Node: tapestry/test/home/home-phone-row-label.test.js.
import type { HomePhonePartState } from './home-view-state';
const { isRowLabelRepeated } = require('./home-phone-row-label-rules.ts');
const { isRowVoid } = require('./home-phone-empty-rules.ts');
const { startTimeout } = require('../pieces/owned-timers.ts');

const SAME = 'wh-ph-head-same';
const VOID = 'wh-ph-head-void';
const RECHECK_MS = 700;

interface HomePhoneRowLabel extends HomePhonePartState {}
class HomePhoneRowLabel {
  // Every row of the phone feed checked again (cheap: a handful of rows); safe to call as often as cards are placed.
  tidyPhoneRowLabels() {
    if (!this.feedEl || !this.feedEl.querySelectorAll) return;
    let hasVoid = false;
    for (const lane of Array.from<any>(this.feedEl.querySelectorAll('.wh-ph-lane'))) {
      const head = lane.querySelector(':scope > .wh-ph-head'),
        label = head && head.querySelector('.wh-l2-rl');
      if (!label) continue;
      const parts = Array.from<any>(lane.querySelectorAll('.wh-ph-part')),
        cards = parts.map((part) => this.getPhoneRowCardLabel(part));
      head.classList.toggle(SAME, isRowLabelRepeated(label.textContent || '', cards));
      // (a row whose every part is drawn at zero height has nothing for its label to sit over; a part with nothing
      // drawn yet, a sleeping tide row's, counts as not void: -1)
      const heights = parts.map((part) => (part.firstElementChild ? part.offsetHeight || 0 : -1));
      const isVoid = parts.length > 0 && isRowVoid(heights);
      head.classList.toggle(VOID, isVoid);
      hasVoid = hasVoid || isVoid;
    }
    // (a zero height may only be a moment before the layout settled: look again once, later, so no label stays hidden
    // over a row that has since filled)
    if (hasVoid && !this.phoneRowRecheck && typeof setTimeout === 'function') {
      this.phoneRowRecheck = startTimeout(
        this,
        () => {
          this.phoneRowRecheck = null;
          this.tidyPhoneRowLabels();
        },
        RECHECK_MS
      );
    }
  }

  // The label a card shows: the post's name, else its pill.
  getPhoneRowCardLabel(part: any): string {
    const name = part.querySelector('.wh-ph-post-name') || part.querySelector('.wh-card-head .wh-chip');
    return name ? name.textContent || '' : '';
  }
}

if (typeof module !== 'undefined') module.exports = { HomePhoneRowLabel };
