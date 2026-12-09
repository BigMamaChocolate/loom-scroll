// caps: notes-write
// Tapestry (view): Home: the Todos card of the Personal build (the Capture slot of Needs you). A kind label, at most
// three open todos of the Scratch page (newest first), each a line with a ring to tick, and a quiet "Open Scratch"
// button. No count, no title, no Later or Never, no hover, no motion. drawCard sends a `todos` card here.
// drawTodosCard(slot, card): the card in the slot (card.todos = [{ text, place }] from the feed mapper)
// actTickTodo({ card, place }): marks that thought done on the Scratch page (through its files and its write queue),
//   the line leaves, and the feed's Todos card is swapped for the fresh one (the next open todo moves up; none left:
//   the card goes and the slot is empty like any other)
// The methods are mixed into the Home view with the other home-* classes.
// Tested in Node: tapestry/test/home/home-todos-card.test.js.
import type { HomeCardPartState } from './home-view-state';
const { drawParts } = require('./card-parts.ts');
const { getPartsOf, getFieldsOf } = require('./card-type-looks.ts');
const { makeScratchPageFiles } = require('../../../shuttle/src/home/scratch-page-files.ts');
const { getCleanScratchLabels, getLabelTags } = require('../../../shuttle/src/look/scratch-labels-settings.ts');

const { getScratchPageOf, getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const ROW_CLASS = 'wh-todos-row';

interface HomeTodosCard extends HomeCardPartState {}
class HomeTodosCard {
  // The card: plain panel, the kind label, the lines, then the quiet button (the Look 2 css gives it the panel tone).
  drawTodosCard(slot, card) {
    slot.addClass('wh-has-todos'); // (the slot is marked: css reads it, no :has)
    const article = slot.createEl('article', { cls: 'wh-card wh-shape-plain wh-size-narrow wh-todos-card' });
    // (the label and the ring lines are the card's parts; a card with no tag still wears the kind label)
    const headed = card.tag ? card : { ...card, tag: 'Todos' };
    const context = { lab: null, isContra: false, isQuote: false, fields: getFieldsOf('todos') };
    drawParts({ view: this, element: article, card: headed, context }, getPartsOf('todos'));
    // (its own line, not the .wh-actions row: the button rows' hide and short-label rules would turn "Open Scratch"
    // into "Open" or into a "..." entry; the card's one quiet link keeps its words)
    const acts = article.createDiv({ cls: 'wh-todos-acts' });
    this.makeHomeButton(acts, { label: 'Open Scratch', style: 'quiet' }, { do: 'actOpenScratchPage' });
    return article;
  }

  // The Scratch page's files, as its own view makes them (the label names decide which tags read as labels).
  getScratchFiles() {
    const settings = this.plugin.settings || {};
    return makeScratchPageFiles({
      adapter: this.app.vault.adapter,
      pagePath: getScratchPageOf(settings),
      folders: getFoldersOf(settings),
      labelTags: getLabelTags(getCleanScratchLabels(settings.scratchLabels))
    });
  }

  // The ring: the thought is ticked on the page, then the card is drawn again from the fresh page. A tick the page
  // refuses (the thought moved) still redraws, so the card tells the truth.
  async actTickTodo(args: { card: any; place: any }, _event?: unknown, element?: any) {
    element?.closest?.('.' + ROW_CLASS)?.remove?.(); // (the line leaves at once; the redraw follows)
    try {
      await this.getScratchFiles().setThoughtDone(args.place, true);
    } finally {
      const home = this.plugin.home;
      if (home && home.refreshTodos) await home.refreshTodos();
      await this.showNextCard(args.card);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTodosCard };
