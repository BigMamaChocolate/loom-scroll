// caps: none
// Tapestry (view): Home, Look 2: the Recent zone card, the last notes as links (a slot of home-look-rows.ts).
// drawLookRecent(slot): the card for data.recent
// Tested in Node: tapestry/test/home/home-look-recent.test.js.
import type { HomeLookPartState } from './home-view-state';
const { setAct } = require('./home-acts.ts');

interface HomeLookRecent extends HomeLookPartState {}
class HomeLookRecent {
  drawLookRecent(slot) {
    const items = this.data.recent as Array<{ title: string; path?: string }>,
      card = this.makeLookText({ el: slot, kind: 'Recent', title: '', text: '', id: 'recent' }),
      title = card.createDiv({ cls: 'wh-card-title' }),
      text = card.createDiv({ cls: 'wh-card-text' });
    card.dataset.recent = '1'; // (the overflow guard cuts the links that do not fit: home-look-recent-fit.ts)
    items.forEach((item, index) => {
      const link = (index ? text : title).createEl('button', {
        cls: 'wh-l2-link',
        text: item.title,
        attr: { type: 'button' }
      });
      setAct(link, 'click', { do: 'actOpenNote', args: { target: item.path || item.title } });
      if (index && index < items.length - 1) text.createSpan({ cls: 'wh-l2-dot', text: ' · ' });
    });
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookRecent };
