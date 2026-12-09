// caps: none
// Shuttle (view-model): action `tag-away`: It's done, Later and Never on an AI-Off Home tag card (a card with `tagged`)
// edit the note's tags and front matter instead of writing a decision (done: the card's tag off, #done on; later:
// `loom-later` = tomorrow; never: #loom/never on). The view hands in host.tagEdit(tagged, how) -> Promise<boolean>.
// The card is hidden at once; the edit makes the note's cards come again without it. Registry: actions.ts.
// Tested in Node: shuttle/test/actions/tag-away.test.js.
const tagAway = {
  id: 'tag-away',
  run: async (card: any, act: any, host: any): Promise<Record<string, any>> =>
    host && host.tagEdit && (await host.tagEdit(card.tagged, act.id)) ? { gone: true } : {}
};

if (typeof module !== 'undefined') module.exports = { tagAway };
