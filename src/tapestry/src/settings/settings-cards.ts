// caps: none
// Tapestry (view): the Cards page of the Personal settings, as the approved mock: one hint line, the list of card types
// (drag handle, name, colour dot, show switch; card-rows-view.ts). Colour, show and order are saved to the same feed
// fields as ever (feed.colour, feed.hidden, feed.order). A colour pick or a show switch saves through the tab (which
// draws the page again); a move is saved in place, so the dragged row settles and keeps its focus.
// The tab keeps `cardsOpenId` (the row whose colour choices are open) and `cardsFocusKey` (where the focus goes next).
// Tested in Node: tapestry/test/settings/settings-cards.test.js.
const {
  WH_FEED_TYPES,
  WH_TONES,
  getWhFeedChanged,
  getWhDefaultSettings
} = require('../../../shuttle/src/look/look.ts');
const { getCardRows, getFeedWithColour, getFeedWithShown, getFeedWithOrder } = require('./card-rows.ts');
const { drawCardRows } = require('./card-rows-view.ts');
const { drawHint, drawButtons } = require('./page-controls.ts');

const HINT = 'Drag to reorder. Dot = colour. Switch = show.';
const BACK_TO_MOMENT = 'Back to moment order';
const DEFAULT_ORDER: string[] = WH_FEED_TYPES.map((type) => type.id);

class WorkSettingsCards {
  [member: string]: any;

  /** The hint, the list and, only after a change, the way back to the moment order. */
  drawCardsList(main) {
    const feed = this.plugin.settings.feed;
    drawHint(main, HINT);
    drawCardRows(main, {
      rows: getCardRows(feed, WH_FEED_TYPES),
      tones: WH_TONES,
      openId: this.cardsOpenId || null,
      focusKey: this.cardsFocusKey || null,
      drawSwitch: ({ row, isOn, label, key, onClick }) => this.switchBtn(row, { isOn, label, key, onClick }),
      onOpen: (cardId) => this.openCardColour(cardId),
      onClose: () => this.closeCardColour(),
      onColour: (cardId, colour) => this.pickCardColour(cardId, colour),
      onShow: (cardId, isShown) => this.saveFeed(getFeedWithShown(feed, cardId, isShown)),
      onOrder: (order) => this.saveCardOrder(order)
    });
    this.cardsFocusKey = null;
    if (!getWhFeedChanged(feed)) return;
    // (the mock has no such button; the function stays reachable, and shows only when something has been changed)
    drawButtons(main, [
      { label: BACK_TO_MOMENT, key: 'reset', onClick: () => this.saveFeed(getWhDefaultSettings().feed) }
    ]);
  }

  openCardColour(cardId: string) {
    const current = getCardRows(this.plugin.settings.feed, WH_FEED_TYPES).find((row) => row.id === cardId);
    this.cardsOpenId = cardId;
    this.cardsFocusKey = 'card-col-' + cardId + '-' + (current ? current.colour : 'usual');
    this.render();
  }

  closeCardColour() {
    const openId = this.cardsOpenId;
    this.cardsOpenId = null;
    this.cardsFocusKey = openId ? 'card-dot-' + openId : null;
    this.render();
  }

  pickCardColour(cardId: string, colour: string) {
    this.cardsOpenId = null;
    this.cardsFocusKey = 'card-dot-' + cardId;
    return this.saveFeed(getFeedWithColour(this.plugin.settings.feed, cardId, colour));
  }

  saveFeed(feed) {
    return this.save({ feed });
  }

  // A move: saved in place; the list was already moved by the drag.
  saveCardOrder(order: string[]) {
    this.plugin.settings.feed = getFeedWithOrder(this.plugin.settings.feed, order, DEFAULT_ORDER);
    return this.plugin.saveSettings();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkSettingsCards };
