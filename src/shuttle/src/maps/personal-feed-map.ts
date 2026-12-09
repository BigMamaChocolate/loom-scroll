// caps: none
// Shuttle (view-model) mapper `personal-feed` (channel feed; kinds meeting, loop, thin, word, quote, project): the Home
// feed for the Personal vault, in the order of work-feed (feed-map.ts): the Todos card (the open Todo thoughts of the
// Scratch page, host.openTodos; it fills Capture in place of the filed event), open loops, resurfaced loop, thin note,
// words, pictures, the quote of the day (Dealer's card follows from the dealer mapper), all stamped with now. An event
// is a note with type: event (or meeting) and a date:; the events that have happened (loomWorkMeetings.split) feed
// the open loops. `project` is read by the picture helper, which uses a project's cover for a note that names the
// project.
// Every card also gets key = id (the decision key) and findings = [].
// kit requires (dev/tools/to-modules.js)
const { loomWorkAway } = require('./away-map.ts');
const { loomWorkMeetings } = require('./meetings-map.ts');
const { loomWorkLoops } = require('./loops-map.ts');
const { loomWorkNowZone } = require('./now-zone-map.ts');
const { loomWorkFeedLoops } = require('./feed-loops-map.ts');
const { loomWorkFeedNotes } = require('./feed-notes-map.ts');
const { loomWorkFeedPics } = require('./feed-pics-map.ts');
const { loomWorkFeedQuote } = require('./feed-quote-map.ts');
const { loomFeedTodos } = require('./feed-todos-map.ts');
const { loomFeedProjectIdea } = require('./feed-project-idea-map.ts');
const loomMapPersonalFeed = {
  id: 'personal-feed',
  caps: [],
  host: 'personal',
  channel: 'feed',
  kinds: ['meeting', 'loop', 'thin', 'word', 'quote', 'project'],
  present(findings, ctx) {
    const { now, host } = ctx;
    const decisions = ctx.decisions.all();
    const okFor = loomWorkAway.okFor(decisions, now);
    const { past } = loomWorkMeetings.split(findings, now);
    const live = loomWorkLoops.live(findings, { now, past, decisions });
    const choice = loomWorkNowZone.choose(host, now, live.resurfaced);
    // (the Capture slot holds the Todos card here, not the filed event: the Personal feed makes no event card)
    const todos = loomFeedTodos.card(host.openTodos);
    const cards = todos ? [todos] : [];
    const idea = loomFeedProjectIdea.card(host.projectIdea, host.looseTodos, ctx);
    if (idea) cards.push(idea); // (a proposal to make a project of loose todos: Needs you, a leftover card)
    cards.push(
      ...loomWorkFeedLoops.cards(live, choice.usesLoop, now),
      ...loomWorkFeedNotes.thin(findings, okFor),
      ...loomWorkFeedNotes.words(findings, okFor)
    );
    loomWorkFeedPics.add(cards, findings, host);
    const quote = loomWorkFeedQuote.card(findings, okFor, now);
    if (quote) cards.push(quote);
    return cards.map((card) => Object.assign({ key: card.id, findings: [] }, card, { stamp: now }));
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapPersonalFeed };
