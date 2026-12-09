// caps: none
// Tapestry (view): Home: the start card (onboarding). One plain card in a teal part ahead of the rows: the pill
// "Start", a title, the words and one solid button. The words come from the plugin (plugin.startCard.getCard(), shuttle
// start-card-model.ts); the button goes back to it (plugin.startCard.press), which makes the example note and ends the
// card; the note then opens in Home's tab. No Later or Never, no count, no motion.
// drawStartCard(feed, isPhone): the card's row at the top of the feed, or nothing when no card shows (a build with no
//   startCard, a finished card, a vault that had Loom)
// actStartPress(): the button was pressed
// closeStartCard(): the person used the box (found, asked or parked): the card ends, the note is not made
// The methods are mixed into the Home view with the other home-* classes.
// Tested in Node: tapestry/test/home/home-start-card.test.js.
import type { HomeCardPartState } from './home-view-state';
const PRESS = () => ({ do: 'actStartPress', args: {} });

interface HomeStartCard extends HomeCardPartState {}
class HomeStartCard {
  drawStartCard(feed, isPhone: boolean) {
    const card = this.plugin.startCard?.getCard();
    if (!card) return;
    const lane = isPhone ? ' wh-ph-lane' : '';
    const section = feed.createEl('section', { cls: 'wh-l2-row wh-start-row' + lane, attr: { 'data-row': 'start' } });
    const stage = section.createDiv({ cls: 'wh-l2-stage wh-start-stage' + (isPhone ? ' wh-ph-stage' : '') });
    const size = isPhone ? ' wh-ph-part wh-ph-' + (card.isTall ? 'tall' : 'std') : '';
    const part = stage.createDiv({ cls: 'wh-l2-part wh-l2-t-teal' + size, attr: { 'data-part': 'start' } });
    const article = part.createDiv({ cls: 'wh-card wh-l2-card wh-start-card', attr: { 'data-l2': 'start' } });
    article.createDiv({ cls: 'wh-card-head' }).createSpan({ cls: 'wh-chip', text: card.tag });
    article.createDiv({ cls: isPhone ? 'wh-ph-title' : 'wh-card-title', text: card.title });
    article.createDiv({ cls: 'wh-card-text', text: card.body });
    const acts = article.createDiv({ cls: isPhone ? 'wh-ph-foot' : 'wh-actions wh-push' });
    this.makeHomeButton(acts, { label: card.solid, style: 'solid' }, PRESS());
    return article;
  }

  // The button: the plugin makes the example note and ends the card; the note opens in Home's tab (Back returns).
  async actStartPress() {
    const path = await this.plugin.startCard?.press();
    if (path) this.openFile({ path }, false);
  }

  // The box was used: the card ends for good (a failure to save is the plugin's to log; the box goes on working).
  closeStartCard() {
    this.plugin.startCard?.leave().catch((error) => console.error('Loom: the start card did not close', error));
  }
}

if (typeof module !== 'undefined') module.exports = { HomeStartCard };
