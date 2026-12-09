// caps: none
// Tapestry (view): Home: the review card's buttons. The card is the New screenshot card (home-shot-card.ts draws its
// title, thumbnail and lines); this mixin draws what is review's own: the guess as one body line, ONE button row (File
// it, Not now, "…") and the "…" list with its sub-lists (Change kind, Change topics), and runs each through
// plugin.review (src/review-card-wiring.js). What the user changed (kind, topics, trimmed lines) is kept per card in
// this.reviewEdits until File it; nothing reaches the feed before that. No motion, no counts. Also draws the
// sign-of-life line (drawLifeLine) that takes the card's seat when none waits.
// The methods are mixed into the Home view with the other home-* classes.
// Tested in Node: tapestry/test/home/home-review-card.test.js.
import type { HomeCardPartState } from './home-view-state';
const { Notice } = require('obsidian');
const { getAct, setAct } = require('./home-acts.ts');
const { showPicture } = require('./home-picture-wait.ts');

const BACK_LABEL = '‹ ';
const SHOWN_LINES = 2;

interface WorkHomeReviewCard extends HomeCardPartState {}
class WorkHomeReviewCard {
  // What the user changed on this card so far: { kind, topics, lines } (undefined fields: as the card came).
  reviewEditOf(card) {
    this.reviewEdits = this.reviewEdits || new Map();
    if (!this.reviewEdits.has(card.id)) this.reviewEdits.set(card.id, {});
    return this.reviewEdits.get(card.id);
  }

  // The card with the user's changes laid over it: the kind, topics and lines File it will use.
  reviewChoiceOf(card) {
    const edit = this.reviewEditOf(card);
    return {
      kind: edit.kind !== undefined ? edit.kind : card.reviewGuess.kind,
      topics: edit.topics !== undefined ? edit.topics : card.reviewGuess.topics,
      lines: edit.lines !== undefined ? edit.lines : card.lines,
      isChanged: !!edit.isChanged
    };
  }

  // The sign-of-life line, in the review card's seat when no card waits: a dot and "Last from phone: 2:05 PM", one line
  // more (the same dot) for each reason something is stuck. No button, no number, no motion.
  drawLifeLine(row, card) {
    const root = row.createDiv({ cls: 'wh-life-line' });
    const makeLine = (text, extra = '') => {
      const line = root.createDiv({ cls: 'wh-life' + extra });
      line.createEl('i');
      line.createSpan({ text });
    };
    if (card.lastText) makeLine(card.lastText);
    for (const text of card.stuck || []) makeLine(text, ' is-stuck');
    return root;
  }

  // The lines, the one guess line and the one button row (File it, Not now, "…").
  drawReviewPlain(body, acts, card) {
    acts.empty();
    this.reviewCloseList(acts.parentElement);
    this.reviewDrawBody(body, card);
    const view = { body, acts, card };
    for (const act of card.actions)
      this.makeHomeButton(acts, { label: act.label, style: act.style }, { do: 'actReviewButton', args: { view, act } });
    // (the one "…": the shared list; the Look layer also fills it with a button it has to hold)
    Object.assign(acts.parentElement, { reviewView: view });
    const args = { host: acts.parentElement, entries: this.reviewEntries(view, card.menu), button: null as any };
    const more = this.makeHomeButton(acts, { label: '…', style: 'line' }, { do: 'actReviewMore', args });
    if (!this.isPhoneHero()) {
      more.addClass('wh-row-more'); // (the phone keeps its own foot: "…" at the right)
      acts.addClass('wh-has-more'); // (css: the row that holds the "...")
    }
    more.addClass('wh-ph-shot-more');
    more.setAttr('aria-label', 'More');
    more.setAttr('aria-haspopup', 'true');
    args.button = more;
  }

  // The lines and the guess line (the button row is left as it is: a kind or topic pick changes only these).
  reviewDrawBody(body, card) {
    body.empty();
    const choice = this.reviewChoiceOf(card);
    const skip = this.reviewEditOf(card).lines === undefined ? card.reviewSkip || 0 : 0;
    for (const line of choice.lines.slice(skip, skip + SHOWN_LINES))
      body.createDiv({ cls: 'wh-card-text', text: line });
    body.createDiv({ cls: 'wh-card-text wh-review-guess', text: this.plugin.review.getLine(card, choice) });
  }

  // A review row too narrow for File it, Not now and "…" together gives up Not now first: it heads the "…" list
  // (the Look layer calls this before it measures, so File it keeps its place at the right).
  reviewHoldNotNow(article, push) {
    const row = Array.from<any>(push.querySelectorAll(':scope > button.wh-btn')),
      loud = row.filter((button) => !button.classList.contains('wh-row-more')),
      notNow = loud.find((button) => button.classList.contains('wh-btn-line')),
      gap = parseFloat(getComputedStyle(push).columnGap) || 0,
      need = row.reduce((sum, button) => sum + button.offsetWidth, 0) + gap * (row.length - 1);
    if (!notNow || need <= push.clientWidth) return;
    this.holdLookButtons({ article, push, buttons: loud, held: [loud.indexOf(notNow)] });
    const entries = getAct(push.querySelector(':scope > .wh-row-more'), 'click')?.args?.entries;
    if (entries && entries.length > 1) entries.unshift(entries.pop());
  }

  // Rows for the list: each runs the review act it stands for (isOn marks the kind or topic in use).
  reviewEntries(view, rows) {
    return rows.map((row) => ({
      label: row.label,
      isOn: row.isOn,
      act: { do: 'actReviewButton', args: { view, act: row } }
    }));
  }

  actReviewButton(args: { view: any; act: any }) {
    return this.runReviewAct(args.view, args.act);
  }

  // One tap on a button or an entry of the "…" list (or a sub-list).
  async runReviewAct(view, act) {
    const card = view.card;
    const handler = {
      'review-file': () => this.reviewFile(view),
      'review-notnow': () => this.reviewHide(card, (review) => review.snooze(card.id)),
      'review-pause': () => this.reviewHide(card, (review) => review.pause()),
      'review-never': () => this.reviewHide(card, (review) => review.never(card.paths[0])),
      'review-letgo': () => this.reviewLeave(card, (review) => review.letGo(card)),
      'review-park': () =>
        this.reviewLeave(card, (review) => review.park({ ...card, lines: this.reviewChoiceOf(card).lines })),
      'review-trim': () => this.drawShotTrim(view.body, view.acts, { ...card, lines: this.reviewChoiceOf(card).lines }),
      'review-kind': () => this.reviewOpenList(view, 'Change kind', this.reviewKindRows(card)),
      'review-topics': () => this.reviewOpenList(view, 'Change topics', this.reviewTopicRows(card)),
      'review-main': () => this.reviewShowList(view, card.menu),
      'review-set-kind': () => this.reviewSetKind(view, act.value),
      'review-set-topic': () => this.reviewSetTopic(view, act.value)
    }[act.id];
    if (act.path) return this.openNote(act.path);
    if (handler) return handler();
    return undefined;
  }

  // File it (or Add topic): the kind, topics and lines as they stand now go to the filing.
  async reviewFile(view) {
    const card = view.card;
    const result = await this.plugin.review.file(card, this.reviewChoiceOf(card));
    if (result.needsTopics) return this.reviewOpenList(view, 'Change topics', this.reviewTopicRows(card));
    if (!result.done) {
      if (result.error || result.said) new Notice(result.error || result.said);
      return undefined;
    }
    return this.reviewDrawAgain(card);
  }

  // Not now / Pause / Don't ask again: the card goes (nothing is lost), the next one shows.
  async reviewHide(card, run) {
    await run(this.plugin.review);
    return this.reviewDrawAgain(card);
  }

  // Not needed / Park in Tucker: the intake is set aside (never deleted), the next one shows.
  async reviewLeave(card, run) {
    const result = await run(this.plugin.review);
    if (!result.done && (result.error || result.said)) return new Notice(result.error || result.said);
    return this.reviewDrawAgain(card);
  }

  // The card is gone from the feed's data: the page is drawn again from what the channels offer now.
  reviewDrawAgain(card) {
    this.reviewEdits?.delete(card.id);
    this.hidden.add(card.id);
    this.data = this.plugin.getHomeNow();
    this.waiting = (this.waiting || []).filter((waitingItem) => waitingItem.type !== 'shot');
    this.drawFeed();
    this.drawWaiting();
  }

  // The rows of the "Change kind" sub-list: a way back, then every kind (the one in use is marked).
  reviewKindRows(card) {
    const current = this.reviewChoiceOf(card).kind;
    return card.reviewKinds.map((one) => ({
      id: 'review-set-kind',
      label: one.label,
      value: one.kind,
      isOn: one.kind === current
    }));
  }

  // The rows of "Change topics": the approved topics (each marked when picked); tap to pick or put back.
  reviewTopicRows(card) {
    const picked = this.reviewChoiceOf(card).topics;
    const topics = this.plugin.review.getTopics();
    if (!topics.length) return [{ id: 'review-main', label: 'No topics set up yet' }];
    return topics.map((topic) => ({
      id: 'review-set-topic',
      label: topic,
      value: topic,
      isOn: picked.includes(topic)
    }));
  }

  // The picture of a screenshot in the outside inbox: read through the plugin, drawn when it is there.
  async drawReviewOutsideThumb(element, card) {
    const url = await this.plugin.review.getPictureUrl(card);
    if (!url || !element.isConnected) return;
    const img = element.createEl('img', { cls: 'wh-shot-thumb', attr: { alt: '' } });
    showPicture(img, url, { owner: this });
    element.prepend(img);
  }

  // A sub-list takes the "…" list's place: its first row goes back to the main list.
  reviewOpenList(view, title, rows) {
    this.reviewShowList(view, [{ id: 'review-main', label: BACK_LABEL + title }, ...rows]);
  }

  // The "…" button: the list opens inside the card, or closes when it is open.
  actReviewMore(args: { host: any; entries: any[] }) {
    const view = args.host.reviewView;
    if (this.reviewCloseList(args.host)) return;
    this.reviewRenderList(args.host, args.entries, view);
  }

  // A tap on a row: the list closes, then the row's own act runs.
  actReviewItem(args: { host: any; entry: any }) {
    this.reviewCloseList(args.host);
    const method = this[args.entry.act.do];
    return typeof method === 'function' ? method.call(this, args.entry.act.args) : undefined;
  }

  // Closes the card's list (the lines come back); true when one was open.
  reviewCloseList(host) {
    const open = Array.from<any>(host.children).filter(
      (child) => child.classList?.contains('wh-review-list') || child.classes?.has('wh-review-list')
    );
    for (const list of open) list.remove();
    host.removeClass?.('is-listing');
    return open.length > 0;
  }

  // The list sits inside the card, above the button row, and the lines step aside while it is open; a long one scrolls.
  reviewRenderList(host, entries, view) {
    const list = host.createDiv({ cls: 'wh-review-list', attr: { role: 'menu' } });
    for (const entry of entries) {
      const item = list.createEl('button', {
        cls: 'wh-review-item' + (entry.isOn ? ' is-on' : '') + (entry.label.startsWith(BACK_LABEL) ? ' is-back' : ''),
        text: entry.label,
        attr: { type: 'button', role: 'menuitem' }
      });
      setAct(item, 'click', { do: 'actReviewItem', args: { host, entry } });
    }
    host.addClass('is-listing');
    if (view && view.acts.before) view.acts.before(list);
  }

  // Opens a list in the card: the main one (the entries the "…" holds, any held button included) or a sub-list.
  reviewShowList(view, rows) {
    const host = view.acts.parentElement;
    const more = view.acts.querySelector('.wh-ph-shot-more');
    if (!more) return;
    const held = getAct(more, 'click')?.args?.entries;
    this.reviewCloseList(host);
    this.reviewRenderList(host, rows === view.card.menu && held ? held : this.reviewEntries(view, rows), view);
  }

  reviewSetKind(view, kind) {
    Object.assign(this.reviewEditOf(view.card), { kind, isChanged: true });
    this.reviewDrawBody(view.body, view.card);
  }

  // Picking a topic keeps the list open so more than one can be picked.
  reviewSetTopic(view, topic) {
    const edit = this.reviewEditOf(view.card);
    const picked = this.reviewChoiceOf(view.card).topics;
    Object.assign(edit, {
      topics: picked.includes(topic) ? picked.filter((one) => one !== topic) : [...picked, topic],
      isChanged: true
    });
    this.reviewDrawBody(view.body, view.card);
    this.reviewOpenList(view, 'Change topics', this.reviewTopicRows(view.card));
  }

  // Trim lines on a review card only marks the lines out; File it files what is left.
  reviewTrimmed(args: { card: any; dropped: Set<number>; body: any; acts: any }) {
    const lines = this.reviewChoiceOf(args.card).lines.filter((_line, index) => !args.dropped.has(index));
    if (!lines.length) return new Notice('Keep at least one line.');
    Object.assign(this.reviewEditOf(args.card), { lines, isChanged: true });
    return this.drawReviewPlain(args.body, args.acts, args.card);
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeReviewCard };
