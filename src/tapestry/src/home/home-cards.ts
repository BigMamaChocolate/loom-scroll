// caps: none
// Tapestry (view): Home: drawing one card (picture, word, text card), putting one away, and the end card.
const { TFile, Notice } = require('obsidian');
const { runAction } = require('../../../shuttle/src/actions/actions.ts');
const { getWhArtFrill } = require('../art/art.ts');
const { startTimeout, stopTimeout } = require('../pieces/owned-timers.ts');
const { getWhIsPicture } = require('../art/images.ts');
const { setPicturePosition } = require('../art/picture-position.ts');
const { getWhLabelWord } = require('../art/labels.ts');
const { pickWhNoteLine, getWhNorm } = require('../../../shuttle/src/look/picture-quote.ts');
const { getWhTitleWithDate } = require('../../../shuttle/src/look/home-note-names.ts');
const { drawArt } = require('../art/art-icons.ts');
const { LEARN_ART } = require('../art/art-line.ts');
const { setAct, getAct } = require('./home-acts.ts');
const { getAwayWordToTell } = require('./home-tutorial-away.ts');
const { getPictureAlt } = require('./home-picture-alt.ts');
const { getShouldOpenNote, getCardOpenPath } = require('./home-card-click-rules.ts');
const {
  getTypesWith,
  getDrawerOf,
  getPartsOf,
  getCardClassOf,
  getFieldsOf,
  getFieldOf
} = require('./card-type-looks.ts');
const { drawParts } = require('./card-parts.ts');

/** What a click on one of these (or inside one) is for itself, not for the card's note. */
const OWN_CLICK_TARGETS = 'button, a, input, textarea, select, iframe, video, [contenteditable], [role="menu"]';
const { isClosingOutcome } = require('./home-close-kind.ts');
const { getClosingSettled, getOutcomeOrCancel, finishClosing, savePutAway } = require('./home-close-settle.ts');
const { getHeadWords } = require('./home-label-words.ts');
const { fitLookSlot } = require('./home-look-refit.ts');

/** How long a picture's note read may take before its card goes without a line (it must not hold back the others). */
const WH_QUOTE_READ_BOUND_MS = 3000;

// the overlay on a picture: a line, and under it the note title (or the attribution); its frame wears wh-has-quote
// (the q element puts the marks on, so a line that comes with its own marks has them taken off; a line that comes as
// "the saying" - Author gives the saying to the q and the author to the credit line)
const OWN_MARKS = /^["“”]+|["“”]+$/g;
const SAYING_BY = /^["“]([^"“”]+)["”]\s*[—–-]\s*(.+)$/;
function addPicQuote(frame, line, credit) {
  const holder = frame.createDiv({ cls: 'wh-pic-quote' });
  frame.addClass('wh-has-quote');
  const [, saying = String(line).replace(OWN_MARKS, ''), byline = credit] = SAYING_BY.exec(String(line)) ?? [];
  holder.createEl('q', { text: saying });
  // (a date-led name reads as the title, then the short date)
  if (byline) holder.createSpan({ text: getWhTitleWithDate(byline, Date.now()) });
}

/** A line from the note is cut to this many characters (at a word) before it sits on a picture. */
const WH_NOTE_LINE_CHARS = 90;
/** A word card's word may use this share of the card's width. */
const WH_WORD_ROOM = 0.62;
/** The word's starting size (px) when the page gives none, the smallest it shrinks to, and each shrink step. */
const WH_WORD_START_PX = 44;
const WH_WORD_MIN_PX = 15;
const WH_WORD_STEP_PX = 2;
/** At most this many shrink steps. */
const WH_WORD_MAX_STEPS = 40;
/** The frill ring sits this far (px) outside the word. */
const WH_WORD_RING_PAD = 16;
/** Shapes and types whose quote line goes without quote marks (the round cards, loops, resurfaced notes). */
const WH_BARE_QUOTE_SHAPES = new Set(['circle', 'swept']);
const WH_BARE_QUOTE_TYPES = new Set(getTypesWith('bareQuote'));
/** Card types with a Not now of their own (a put-away until tomorrow), so no Later beside it. */
const CARD_TYPES_WITH_NOT_NOW = ['sort', 'handme'];

/** The class list of a card's article: its shape, size, word or quote look, and tint. */
function getWhCardClass(card) {
  const parts = [`wh-card wh-shape-${card.shape} wh-size-${card.size}`];
  if (card.type === 'project-idea') parts.push('wh-project-idea-card');
  const recordClass = getCardClassOf(card.type);
  if (recordClass) parts.push(recordClass);
  if (card.type === 'quote') parts.push('wh-quote-card');
  if (card.tone) parts.push(`wh-tinted wh-tint-${card.tone}`);
  return parts.join(' ');
}

/** A card's quote line: quoted, except on the round cards, loops and resurfaced notes (as the mock). */
function getWhQuoteText(card) {
  return WH_BARE_QUOTE_SHAPES.has(card.shape) || WH_BARE_QUOTE_TYPES.has(card.type) ? card.quote : `“${card.quote}”`;
}

type BodyCall = { view: any; element: any; card: any; isContra: boolean; isQuote: boolean };
/** The lines of a card's body, in the order they are drawn (the quote of the Verbal promise and the Thin note is
 *  quoted, the Open loops line and the round cards are not, as the mock). */
const BODY_DRAWERS: Record<string, (call: BodyCall) => unknown> = {
  quote: ({ element, card, isQuote }) => {
    if (card.quote) element.createDiv({ cls: 'wh-card-quote', text: getWhQuoteText(card) });
    if (isQuote && card.from) element.createDiv({ cls: 'wh-quote-by', text: card.from });
  },
  pair: ({ view, element, card, isContra }) => card.quotes && !isContra && view.drawQuotePair(element, card.quotes),
  list: ({ view, element, card }) => view.drawCardList(element, card.list), // (draws nothing for an empty list)
  text: ({ element, card }) => card.text && element.createDiv({ cls: 'wh-card-text', text: card.text }),
  sub: ({ element, card, isContra }) =>
    card.sub && !isContra && element.createDiv({ cls: 'wh-card-sub', text: card.sub })
};

/** The plugin's hands a card button's action may use. tagEdit is there while the AI is Off (tag cards). */
function makeActionHost(plugin: any) {
  return {
    command: plugin.home?.channels?.command,
    tickLoop: (loop) => plugin.tickLoop(loop),
    tagEdit: plugin.tagEdit ? (tagged, how) => plugin.tagEdit(tagged, how) : undefined,
    dealerAct: (dealer, actionId) => plugin.dealerAct(dealer, actionId),
    makeProject: () => plugin.projectIdeaMaker?.make(), // (Yes on the Project idea card)
    askJob: plugin.home?.askJob,
    getAskableJobOf: plugin.home?.getAskableJobOf
  };
}

class WorkHomeCards {
  [member: string]: any;

  // A picture card, or a card with only a title shown as its image: the image fills it, an edge strip holds the label
  // and the number.
  // No body and no buttons; a click opens the note the image came from (the image itself for an art folder picture).
  drawPicture(row, card) {
    const element = row.createEl('article', { cls: `wh-card wh-pic wh-size-narrow wh-pic-${card.tone || 'coral'}` });
    const url = this.plugin.imageUrl(card.pic && card.pic.path);
    const frame = element.createDiv({ cls: 'wh-pic-frame' });
    if (url) {
      const img = frame.createEl('img', { cls: 'wh-pic-img', attr: { alt: getPictureAlt(card) } });
      this.setPictureSource(img, card.pic.path, url);
      setPicturePosition(img, card.pic.path, this.plugin.settings);
      setAct(img, 'error', { do: 'actRemovePicture' });
    }
    this.drawPicQuote(frame, card);
    // (a picture card takes its text card's word)
    const lab = this.plugin.labelFor && this.plugin.labelFor(card, this.planById && this.planById.get(card.for));
    if (lab) element.dataset.label = (lab.m || '') + '/' + (lab.w || '');
    element.setAttr('role', 'button');
    element.setAttr('tabindex', '0');
    const open = { target: (card.pic && (card.pic.note || card.pic.path)) || '' };
    setAct(element, 'click', { do: 'actOpenNote', args: open });
    setAct(element, 'keydown', { do: 'actKeyOpenNote', args: open });
    return element;
  }

  // No caption bands, no side rails, no label on a picture (option C): nothing sits on a picture except a quote-style
  // overlay, and its line is the title of the note the picture came from (never a file name). A text card may hand its
  // picture a line of its own (picLine). (as in the approved mock: a line in italic serif, the note title dim under
  // it; no usable line, no overlay) D2d: a line read from the source note itself (never a line a card within two sets
  // already shows) arrives a moment after the card is drawn
  drawPicQuote(frame, card) {
    const given = card.picLine;
    if (given && given.line) return addPicQuote(frame, given.line, given.by);
    const note = String((card.pic && card.pic.note) || ''),
      title = /\.md$/i.test(note) ? note.replace(/^.*\//, '').replace(/\.md$/i, '') : '';
    const app = this.plugin.app,
      file = title && app && app.vault && app.vault.getAbstractFileByPath(note);
    if (!(file && file instanceof TFile)) return;
    // (the lines are handed out in the order the cards were drawn, not the order their reads come back: each card takes
    // its place in the draw's queue now, and a card's line is picked once every card drawn before it has been settled.
    // The first card never waits on a later one)
    const queue = this.quoteQueueFor();
    const slot = { frame, title, text: '', settled: false };
    queue.push(slot);
    let timer = null;
    const settle = (text) => {
      if (slot.settled) return; // (a read that answers after its bound is ignored)
      slot.text = text;
      slot.settled = true;
      if (timer !== null) stopTimeout(this, timer);
      this.flushQuoteQueue(queue);
    };
    // (a read that has not answered within the bound settles as no line, so it cannot hold back the cards after it)
    const giveUp = () => {
      console.debug(`Home: the note read for a picture quote did not answer in ${WH_QUOTE_READ_BOUND_MS} ms`, note);
      settle('');
    };
    timer = startTimeout(this, giveUp, WH_QUOTE_READ_BOUND_MS);
    app.vault
      .cachedRead(file)
      .then((text) => settle(text))
      .catch(() => settle('')); // (the note could not be read: the picture simply shows no line)
  }

  // The queue of this draw's picture lines: one per draw (its set of shown lines, or else its list of parts, both made
  // anew by each draw), so a new draw starts a new queue.
  quoteQueueFor() {
    const key = this.quoteShown || this.lookParts || this;
    const queues = this.quoteQueues || (this.quoteQueues = new WeakMap());
    let queue = queues.get(key);
    if (!queue) queues.set(key, (queue = []));
    return queue;
  }

  flushQuoteQueue(queue) {
    while (queue.length && queue[0].settled) {
      const { frame, title, text } = queue.shift();
      if (!text) continue;
      try {
        this.drawNoteLine(frame, text, title);
      } catch {
        /* a card that cannot take its line must not hold back the cards after it */
      }
    }
  }

  drawNoteLine(frame, text, title) {
    const element = frame.parentElement;
    if (
      !element.isConnected ||
      frame.querySelector('.wh-pic-quote') ||
      element.matches('.wh-slot-arch, .wh-slot-archTop')
    )
      return; // (an arch carries no overlay: it must not use up a line)
    const raw = pickWhNoteLine(text, this.quoteShown);
    if (!raw) return;
    if (this.quoteShown) this.quoteShown.add(getWhNorm(raw));
    const line = raw.length > WH_NOTE_LINE_CHARS ? raw.slice(0, WH_NOTE_LINE_CHARS).replace(/\s+\S*$/, '') + '…' : raw;
    addPicQuote(frame, line, title);
    // (the line came late, after the card was placed and fitted without it: the card is fitted again with it, so the
    // quote is cut to the card and the words and the glyph keep 20 px clear of it; where the slot cannot be fitted
    // alone, a glyph that fitted before keeps 20 px clear of it too)
    // (the picture's own box is not the slot: the slot is the part round it)
    const slot = element.closest('.wh-l2-part') || element;
    if (!fitLookSlot(this, slot)) this.keepGlyphsClear?.((this.lookParts || []).filter((item) => item.el === slot));
  }

  // A word card's frame: a frilled ring (a row of small half circles) drawn round the word (never through it), sized to
  // the word. The word shrinks to fit the card first.
  paintWord(node) {
    const frame = node.querySelector('.wh-word-frame'),
      element = node.querySelector('.wh-word-t');
    if (!frame || !element) return;
    const old = frame.querySelector(':scope > .wh-word-ring');
    if (old) old.remove();
    frame.style.removeProperty('font-size');
    if (!node.clientWidth) return;
    const room = node.clientWidth * WH_WORD_ROOM;
    let size = parseFloat(getComputedStyle(frame).fontSize) || WH_WORD_START_PX;
    for (let guard = 0; frame.offsetWidth > room && size > WH_WORD_MIN_PX && guard < WH_WORD_MAX_STEPS; guard++) {
      size -= WH_WORD_STEP_PX;
      frame.style.fontSize = size + 'px';
    }
    if (frame.offsetWidth > room || !frame.offsetHeight) return; // it still does not fit: no ring, the word stays whole
    const ring = getWhArtFrill(frame.offsetWidth + WH_WORD_RING_PAD, frame.offsetHeight + WH_WORD_RING_PAD);
    drawArt(frame, ring, 'wh-word-ring');
  }

  drawCard(row, collection) {
    if (getWhIsPicture(collection) || collection.imageOnly) return this.drawPicture(row, collection);
    const drawer = getDrawerOf(collection.type); // (drawShotCard: home-shot-card.ts; drawTodosCard: home-todos-card.ts)
    if (drawer) return this[drawer](row, collection);
    // no aria-label: Obsidian turns it into a hover tooltip
    const element = row.createEl('article', { cls: getWhCardClass(collection) });
    const lab = this.markCardLabel(element, collection);
    if (collection.id === 'learn') drawArt(element, LEARN_ART, 'wh-learn-art-wrap');
    // Bold, as the mock: chip, a serif title (the question), one sub line, three buttons (no quote boxes); a
    // contradiction without a question keeps its quote boxes
    const isContra = collection.type === 'contra' && !!(collection.question || collection.title);
    // the quote card: chip, the saying in the italic serif, its author under it, Open note + Later (no Never)
    const isQuote = collection.type === 'quote';
    const context = { lab, isContra, isQuote, fields: getFieldsOf(collection.type) };
    drawParts({ view: this, element, card: collection, context }, getPartsOf(collection.type));
    this.markCardOpenable(element, collection);
    return element;
  }

  // Desktop: one button row, the extras wait under "..." (the person circle has room for one button only).
  drawOneRow(element, acts, collection) {
    if (this.isPhoneHero()) return;
    if (collection.type === 'person') this.drawPersonMore(element, acts, collection);
    // (the Settings sample-card drawer mixes in no row split: its sample keeps all its buttons)
    else if (typeof this.drawDesktopRow === 'function') this.drawDesktopRow(element, acts, collection);
  }

  // A card that has one note to open opens it on a click in its body (the buttons, fields and players keep their own
  // acts, which are nearer the click); the cursor is a pointer on the desktop only (css).
  markCardOpenable(article, card) {
    if (!getCardOpenPath(card)) return;
    article.classList.add('wh-openable');
    setAct(article, 'click', { do: 'actCardOpen', args: { card } });
    setAct(article, 'pointerdown', { do: 'actCardDown' });
  }

  actCardDown(_args: unknown, event: any) {
    this.cardDown = { x: event.clientX || 0, y: event.clientY || 0 };
  }

  actCardOpen(args: { card: any }, event: any, article?: any) {
    const down = this.cardDown,
      own = event.target?.closest?.(OWN_CLICK_TARGETS),
      selection = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null,
      path = getCardOpenPath(args.card);
    this.cardDown = null;
    const movedPx = down ? Math.hypot((event.clientX || 0) - down.x, (event.clientY || 0) - down.y) : 0;
    if (
      getShouldOpenNote({
        path,
        isInteractive: !!own && (!article || article.contains(own)),
        hasSelection: !!selection && String(selection).length > 0,
        movedPx
      })
    )
      this.openNote(path);
  }

  // Ask now: only on a card whose job wakes on asked; it reruns that one job (the ask-now entry of the action registry)
  drawAskNow(acts, collection) {
    if (this.plugin.noAsk) return; // (AI Off: no "Ask now" button on any card)
    const home = this.plugin.home;
    if (!home || !home.getAskableJobOf || !home.getAskableJobOf(collection)) return;
    const button = this.makeHomeButton(
      acts,
      { label: this.plugin.boxWords.askNow, style: 'quiet' },
      { do: 'actRunCard', args: { card: collection, act: { id: 'ask-now' } } }
    );
    if (button && button.setAttr) button.setAttr('data-ask', 'now'); // (the check finds the button by this)
  }

  // a checked suggestion from the local model, or null (Ollama off, no answer yet): then nothing differs
  markCardLabel(element, collection) {
    const lab = this.plugin.labelFor && this.plugin.labelFor(collection);
    if (lab) element.setAttribute('data-label', (lab.m || '') + '/' + (lab.w || ''));
    return lab;
  }

  // the chip, and the "from" line beside it when the card shows one
  drawCardHead(element, collection, showFrom) {
    const head = element.createDiv({ cls: 'wh-card-head' });
    // (a scroll card with no useful tag has an empty tag on purpose: no chip, not the source line)
    const chip = collection.type === 'forgotten' ? collection.tag : collection.tag || collection.source;
    // (a label names the kind and never says the title again; a "from" line naming the title's note is left out)
    const words = getHeadWords({ tag: chip, from: collection.from, title: collection.title });
    if (chip && words.tag) head.createSpan({ cls: 'wh-chip', text: words.tag });
    if (showFrom && words.from) head.createSpan({ cls: 'wh-card-from', text: words.from });
  }

  // Later and Never (the board's Contradictions card has both; the quote card has no Never; the sort card and the Next
  // task card have no Later, it would do what their Not now does)
  drawQuietButtons(element, acts, collection) {
    const quiet =
      collection.shape === 'circle'
        ? element.createDiv({ cls: 'wh-actions wh-quiet-row' })
        : acts.createDiv({ cls: 'wh-quiet-pair' });
    const putLater = { do: 'actRunCard', args: { card: collection, act: { id: 'later' } } },
      putNever = { do: 'actRunCard', args: { card: collection, act: { id: 'never' } } };
    if (!CARD_TYPES_WITH_NOT_NOW.includes(collection.type))
      this.makeHomeButton(quiet, { label: 'Later', style: 'quiet' }, putLater);
    if (collection.type !== 'quote') this.makeHomeButton(quiet, { label: 'Never', style: 'quiet' }, putNever);
  }

  // The person circle has room for one button: Open stays, and Add thought, Later and Never wait under "..." (the
  // phone card's list, home-phone-menu.ts), so nothing of the card falls outside the circle's safe square and every
  // button stays one tap away.
  drawPersonMore(element, acts, card?) {
    // (an Open that opens what a click on the circle opens leaves the row and heads the list)
    const own = card && this.takeOwnNoteEntries ? this.takeOwnNoteEntries(element, card) : [],
      rest = Array.from<any>(element.querySelectorAll('button.wh-btn')).slice(own.length ? 0 : 1),
      entries = own.concat(
        rest
          .map((button) => ({ label: button.textContent || '', act: getAct(button, 'click') }))
          .filter((entry) => !!entry.act)
      );
    for (const button of rest) button.remove();
    for (const quiet of Array.from<any>(element.querySelectorAll('.wh-quiet-row'))) quiet.remove();
    if (!entries.length) return;
    const args = { host: element, entries, button: null as any },
      more = this.makeHomeButton(acts, { label: '…', style: 'line' }, { do: 'actPhoneMenuToggle', args });
    more.classList.add('wh-person-more');
    more.setAttr('aria-label', 'More');
    more.setAttr('aria-haspopup', 'true');
    args.button = more;
  }

  // the word of a word card, or the title of a contradiction or plain card
  drawCardTitle(element, collection, { isContra }) {
    if (isContra) this.drawContraTitle(element, collection);
    else if (collection.title) element.createDiv({ cls: 'wh-card-title', text: collection.title });
  }

  // one big word in the italic serif, its meaning beside it
  drawWordTitle(element, collection, { lab, fields }) {
    const word = (lab && lab.w ? getWhLabelWord(lab, 'title') : '') || getFieldOf(collection, fields);
    element.setAttribute('data-word', word);
    const wordRow = element.createDiv({ cls: 'wh-word-row' });
    wordRow.createDiv({ cls: 'wh-word-frame' }).createSpan({ cls: 'wh-word-t', text: word });
    wordRow.createDiv({ cls: 'wh-card-text wh-word-mean', text: collection.text });
  }

  // (the question is a Bold-only field: Calm keeps its chip line and two quote boxes)
  drawContraTitle(element, collection) {
    const question = collection.question || collection.title;
    element.createDiv({ cls: 'wh-card-title wh-contra-title', text: question || collection.from || '' });
    if (!question || !collection.from) return;
    const sub = /[.!?]$/.test(collection.from) ? collection.from : collection.from + '.';
    element.createDiv({ cls: 'wh-card-sub', text: sub });
  }

  // a card's numbered list; a learning card whose note has no lines yet has none, so no empty list is drawn
  drawCardList(element, list) {
    if (!list || !list.length) return;
    const orderedList = element.createEl('ol', { cls: 'wh-card-list' });
    for (const entry of list) orderedList.createEl('li', { text: entry });
  }

  // the body of a card, or one part of it when `part` names one: the quote (and its author), the two quotes of a clash,
  // the list, the text or the sub line
  drawCardBody(element, card, flags: { isContra: boolean; isQuote: boolean; part?: string }) {
    const call = { view: this, element, card, isContra: flags.isContra, isQuote: flags.isQuote };
    for (const name of Object.keys(BODY_DRAWERS)) if (!flags.part || flags.part === name) BODY_DRAWERS[name](call);
  }

  // the two quotes of a clash, side by side, each with where it came from
  drawQuotePair(element, quotes) {
    const pair = element.createDiv({ cls: 'wh-pair' });
    for (const quote of quotes) {
      const figure = pair.createEl('figure', { cls: 'wh-pair-quote' });
      figure.createEl('blockquote', { text: `“${quote.text}”` });
      figure.createEl('figcaption', { text: quote.where });
    }
  }

  // every button runs its entry of the action registry (shuttle/src/actions); the view applies the outcome
  drawCardAction(acts, collection, act) {
    this.makeHomeButton(
      acts,
      { label: act.label, style: act.style },
      { do: 'actRunCard', args: { card: collection, act } }
    );
  }

  // The act of every card button: its entry of the action registry runs on the current view.
  actRunCard(args: { card: any; act: any }, _event?: unknown, button?: any) {
    return this.runCardAction(args.card, args.act, button);
  }

  async runCardAction(collection, act, button?) {
    const host = makeActionHost(this.plugin);
    this.lastAway = null; // (any other step now sits after the put-away, so Undo would reach the wrong one)
    this.lastAwayNext = null;
    // (phone: the card folds shut while the act runs; the act's own redraw waits for the fold, the cards below slide
    // up, and a failed act, or one that puts nothing away, brings the card back: home-card-close.ts, home-card-flip.ts)
    const closing = this.phoneCloseStart?.(collection, act, button),
      settled = closing && getClosingSettled(closing); // (a view that closes mid-fold still lets the decision be saved)
    const outcome = await getOutcomeOrCancel(closing, () => runAction(collection, act, host));
    this.plugin.tutorials?.didPutCardAway(getAwayWordToTell(act, outcome)); // (Later or Never, any card, ticks it)
    await finishClosing(closing, settled, {
      isClosing: isClosingOutcome(outcome),
      isOpen: () => this.rest !== null, // (a closed view has no cards to slide)
      apply: () => this.applyActionOutcome(collection, outcome),
      flip: (draw) => this.phoneFlipAround(draw)
    });
  }

  // open, put away (done is a plain put away), hide (the command did the work), tell, show the next card at once (the
  // Next task card), ask the card's question in the box (Explain a bit more), or say it is not built yet
  applyActionOutcome(collection, outcome) {
    if (outcome.open) this.openNote(outcome.open);
    if (outcome.openAlso) this.openNoteBeside(outcome.openAlso); // (Open both: the second note beside the first)
    if (outcome.error) new Notice(outcome.error);
    if (outcome.said) new Notice(outcome.said);
    if (outcome.ask) this.askFromCard(outcome.ask);
    if (outcome.soon) this.showLaterNotice(`"${outcome.soon}"`);
    if (outcome.away) this.putAway(collection, outcome.away === 'done' ? undefined : outcome.away, !!outcome.next);
    else if (outcome.gone) {
      this.hidden.add(collection.id);
      this.drawFeed();
    } else if (outcome.next) return this.showNextCard(collection); // (a promise: the cards slide when it is drawn)
    return undefined;
  }

  // how: "later" = back tomorrow, "never" = not again, "keep" = ask again in two weeks; no how = it is done. All go to
  // Loom's decisions. isNextWanted: the next card of its kind shows at once once the put-away is done
  // (home-next-card.ts).
  putAway(card, how?, isNextWanted?) {
    this.hidden.add(card.id);
    this.lastAway = card.id;
    this.lastAwayKey = card.key;
    this.lastAwayNext = isNextWanted ? card : null;
    this.plugin.tutorials?.didPutCardAway(how); // (Later or Never ticks a tutorial's to-do)
    if (this.plugin.home) savePutAway(this, card, { how, isNextWanted, notify: (words) => new Notice(words) });
    if (this.rest !== null) this.drawFeed();
  }

  // The one Undo: the last put-away comes back (the decision is undone through Loom's undoLast).
  async undoLastAway() {
    const cardId = this.lastAway;
    if (!cardId || !this.plugin.home) return { done: false };
    const nextCard = this.lastAwayNext;
    this.lastAway = null;
    this.lastAwayNext = null;
    const result = await this.plugin.home.undoLast(this.lastAwayKey);
    if (result && result.done === false) {
      new Notice('Nothing to undo any more.');
      return result;
    }
    this.hidden.delete(cardId);
    if (nextCard) await this.showNextCard(nextCard);
    else this.drawFeed();
    return result;
  }

  // The Undo button sits at the top of the feed while there is a put-away to take back.
  drawUndo() {
    const feed = this.feedEl;
    if (!feed || !feed.createDiv) return;
    const old = feed.querySelector && feed.querySelector(':scope > .wh-undo-row');
    if (old) old.remove();
    if (!this.lastAway) return;
    const row = feed.createDiv({ cls: 'wh-actions wh-undo-row' });
    if (feed.firstChild && feed.firstChild !== row && feed.insertBefore) feed.insertBefore(row, feed.firstChild);
    this.makeHomeButton(row, { label: 'Undo', style: 'quiet' }, { do: 'undoLastAway' });
  }

  drawEnd(rest) {
    const end = rest.createDiv({ cls: 'wh-end' });
    end.createDiv({ cls: 'wh-end-title', text: "That's everything for now." });
    end.createDiv({ cls: 'wh-end-sub', text: 'New cards come as your notes change.' });
    this.makeHomeButton(end, { label: 'Back to the top', style: 'plain' }, { do: 'actBackToTop' });
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeCards, WH_BARE_QUOTE_TYPES };
