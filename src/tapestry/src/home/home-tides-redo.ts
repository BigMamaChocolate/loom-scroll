// caps: none
/* eslint-disable local/function-verb-name, no-param-reassign --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view; a row entry
   (tideSections) is the record of its own row: redoing it updates it. */
// Tapestry (view): Home: one tide's rows drawn again where they stand (scroll speed-up). A phone Motif card whose words
// are cut by its shape lays its tide's rows taller (home-tides.ts tideFitMotifs); that used to redraw the whole feed.
// tideRedo(tide) plans the rows again, keeps every section, and empties and refills only that tide's awake rows (a
// sleeping one just takes its new plan). False when the new plan has other rows than the old one (then the caller
// draws the feed). Tested in Node: tapestry/test/home/home-tides-redo.test.js.

class HomeTidesRedo {
  [member: string]: any;

  tideRedo(tide: number): boolean {
    const { cards, rows } = this.tidePlan(this.tideDrawnW === undefined ? this.tideWidth() : this.tideDrawnW),
      prefix = `tide${tide}-`,
      fresh = rows.filter((row) => row.key.startsWith(prefix)),
      entries = [...this.tideSections.values()].filter((entry) => entry.key.startsWith(prefix));
    if (!fresh.length || fresh.length !== entries.length || !fresh.every((row) => this.tideSections.has(row.key)))
      return false;
    for (const card of cards) if (!this.lookCards.has(card.id)) this.tideKnow(card);
    const byKey = new Map(fresh.map((row) => [row.key, row]));
    this.tideRows = (this.tideRows || []).map((row) => byKey.get(row.key) || row);
    const redone = [];
    for (const entry of entries) {
      entry.row = byKey.get(entry.key);
      this.tideMarks?.delete(entry.key);
      if (!entry.isAwake) continue;
      this.tideEmptyRow(entry);
      this.tideFillRow(entry);
      redone.push(...entry.items);
    }
    this.tidePlaceNew(redone);
    this.tideMark();
    return true;
  }

  // An awake row's stage emptied: its slots leave the page's lists (cardEls too), as a sleeping row's do.
  tideEmptyRow(entry) {
    entry.stage.empty();
    for (const item of entry.items) {
      const cardId = item.part.source.kind === 'card' ? item.part.source.cardId : undefined;
      if (cardId !== undefined && this.cardEls) this.cardEls.delete(cardId);
    }
    entry.items = [];
    entry.isAwake = false;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTidesRedo };
