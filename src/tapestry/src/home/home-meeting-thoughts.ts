// caps: none
// Tapestry (view): Home: the Next event card's body text when it carries dated thoughts (thoughts of the Scratch page
// that name today, calendar-zone-map.ts). The body stays ONE block of lines joined by dots, as an event card already
// draws it; a thought's line is a text link (the same link the Recent card uses) that opens the Scratch page. Words
// only: no stamp, no pill, no new row. Mixed into the Home view with the other home-* classes.
// makeMeetingCard(slot, meeting, text): the Next event card (makeLookText); text = the lines joined (no thought)
// drawMeetingText(card, meeting): the body block, lines joined by " · "; the first meeting.thoughts.length lines open
//   the Scratch page
// actOpenScratchPage(): shows the Scratch page in a tab of its own (an open one is reused)
// Tested in Node: tapestry/test/home/home-meeting-thoughts.test.js.
import type { HomeRestPartState } from './home-view-state';
const { setAct } = require('./home-acts.ts');
const { openPanelLeaf } = require('../views/panel-leaf.ts');
const { drawNextEventRows } = require('./home-next-event-rows.ts');
// (only the id: Home does not load the view)
const { VIEW_SCRATCH_PAGE } = require('../views/scratch-page-view-type.ts');

const SEPARATOR = ' · ';

interface HomeMeetingThoughts extends HomeRestPartState {}
class HomeMeetingThoughts {
  // The Next event card: the usual text card; with dated thoughts its body is drawn again with the thought links.
  makeMeetingCard(slot, meeting, text) {
    const hasThoughts = !!(meeting.thoughts && meeting.thoughts.length);
    const card = this.makeLookText({
      el: slot,
      kind: meeting.label,
      title: meeting.title,
      text: hasThoughts ? '' : text,
      id: 'next'
    });
    if (hasThoughts) this.drawMeetingText(card, meeting);
    drawNextEventRows(card, meeting.events); // (the events that follow, under the detail: home-next-event-rows.ts)
    return card;
  }

  drawMeetingText(card, meeting) {
    const body = card.createDiv({ cls: 'wh-card-text' }),
      thoughtCount = (meeting.thoughts || []).length;
    (meeting.lines || []).forEach((line, index) => {
      if (index) body.createSpan({ text: SEPARATOR });
      if (index >= thoughtCount) {
        body.createSpan({ text: line });
        return;
      }
      const link = body.createEl('button', { cls: 'wh-l2-link', text: line, attr: { type: 'button' } });
      setAct(link, 'click', { do: 'actOpenScratchPage' });
    });
  }

  actOpenScratchPage() {
    return openPanelLeaf(this.app.workspace, VIEW_SCRATCH_PAGE, true);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeMeetingThoughts, VIEW_SCRATCH_PAGE };
