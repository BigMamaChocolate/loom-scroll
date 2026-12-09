// caps: none
// Tapestry (view): Home, the desktop card's one button row. A card keeps its first (solid) button, at most one outline
// button and a round "..." button; everything else it had (Add thought, Later, Never, Ask now, ...) waits in the shared
// "..." list (home-phone-menu.ts) and runs exactly as its button ran. A card with two buttons or fewer is left alone.
// The rule is pure and lives in home-desktop-row-rules.ts. Not for the phone (its rows are home-phone-card.ts) and not
// for the person circle (drawPersonMore, home-cards.ts).
// Tested in Node: tapestry/test/home/home-desktop-row.test.js.
import type { HomeCardPartState } from './home-view-state';
const { getAct } = require('./home-acts.ts');
const { getDesktopRowSplit } = require('./home-desktop-row-rules.ts');
const { getOwnNoteButtons } = require('./home-card-click-rules.ts');

const QUIET_STYLES = ['wh-btn-quiet', 'wh-btn-plain'];
const LOUD_LOOKS = ['wh-btn-solid', 'wh-btn-paper', 'wh-btn-ink', 'wh-btn-on-accent', 'wh-btn-line', 'wh-btn-line-ink'];

type Entry = { label: string; act: { do: string; args?: unknown } };

const isQuietButton = (button: any): boolean => QUIET_STYLES.some((name) => button.classList.contains(name));

/** A button takes the look of its place in the row: the solid one or the outline one (the css has both already). */
function setButtonLook(button: any, look: 'solid' | 'line') {
  for (const name of LOUD_LOOKS) button.classList.remove(name);
  button.classList.add('wh-btn-' + look);
}

interface WorkHomeDesktopRow extends HomeCardPartState {}
class WorkHomeDesktopRow {
  // Removes the card's own-note buttons from the row and returns them as list entries (their acts unchanged).
  takeOwnNoteEntries(article: any, card: any): Entry[] {
    const buttons = Array.from<any>(article.querySelectorAll('.wh-actions button.wh-btn')),
      acts = buttons.map((button) => getAct(button, 'click')),
      found = getOwnNoteButtons(
        card,
        acts.map((act) => ({ id: act?.args?.act?.id, path: act?.args?.act?.path }))
      );
    const entries = found.map((index) => ({ label: buttons[index].textContent || '', act: acts[index] })) as Entry[];
    for (const index of found) buttons[index].remove();
    return entries;
  }

  // `article` is the card, `acts` its button line. Every button of the card is counted, the quiet pair and the round
  // card's quiet row included.
  drawDesktopRow(article: any, acts: any, card?: any) {
    // (a button that only opens the note a click on the card opens leaves the row, first in the list)
    const own = card ? this.takeOwnNoteEntries(article, card) : [];
    const buttons = Array.from<any>(article.querySelectorAll('.wh-actions button.wh-btn'));
    const { main, alt, menu } = getDesktopRowSplit(
      buttons.map((button) => ({ isQuiet: isQuietButton(button), chars: (button.textContent || '').length })),
      own.length > 0
    );
    if (main >= 0) {
      setButtonLook(buttons[main], 'solid');
      if (alt >= 0 && !isQuietButton(buttons[alt])) setButtonLook(buttons[alt], 'line');
    }
    if (!menu.length && !own.length) return;
    const entries = own.concat(
      menu
        .map((index) => ({ label: buttons[index].textContent || '', act: getAct(buttons[index], 'click') }))
        .filter((entry) => !!entry.act) as Entry[]
    );
    for (const index of menu) buttons[index].remove();
    for (const empty of Array.from<any>(article.querySelectorAll('.wh-quiet-pair, .wh-quiet-row')))
      if (!empty.querySelector('button')) empty.remove();
    if (!entries.length) return;
    const args = { host: article, entries, button: null as any },
      more = this.makeHomeButton(acts, { label: '…', style: 'line' }, { do: 'actPhoneMenuToggle', args });
    more.classList.add('wh-row-more');
    acts.classList.add('wh-has-more'); // (css: the row that holds the "...")
    more.setAttr('aria-label', 'More');
    more.setAttr('aria-haspopup', 'true');
    args.button = more;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeDesktopRow };
