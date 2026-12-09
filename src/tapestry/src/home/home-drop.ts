// caps: none
// Tapestry (view): Home: what sits under the box (find results, an answer, Parked) and the buttons.
import type { HomeDropState } from './home-view-state';
const { Notice } = require('obsidian');
const { startTimeout, stopTimeout } = require('../pieces/owned-timers.ts');
const { drawArt, ICON } = require('../art/art-icons.ts');
const { GUESS_ART } = require('../art/art-line.ts');
const { getPhoneResultRows } = require('./home-hero-state.ts');
const { getPhoneKeptRows } = require('./home-ask-off.ts');
const { setAct } = require('./home-acts.ts');
const { syncHeroDrop, markDropAnswer, clearDropIn } = require('./home-hero-marks.ts');
const { drawOverflowDots, OVERFLOW_LABEL } = require('./home-overflow-dots-icon.ts');

/** How long (ms) the drop keeps showing while the box folds away. */
const WH_DROP_CLOSE_MS = 340;
/** An answer longer than this (characters) is set smaller. */
const WH_LONG_ANSWER_CHARS = 150;
/** How long (ms) the Parked card stays before it goes on its own. */
const WH_PARKED_SHOW_MS = 6000;

// (the shared fields and the other parts' methods come from home-view-state.ts)
interface WorkHomeDrop extends HomeDropState {}
class WorkHomeDrop {
  // ---------- under the box: find results, an answer, or "Parked." ----------
  drawDrop() {
    this.drawDropRows();
    syncHeroDrop(this.root); // (the css reads the drop's open state and row counts off the root, not off the tree)
  }

  drawDropRows() {
    const element = this.dropIn,
      drop = this.box.drop;
    this.tagFilterResults?.(!!drop); // (the phone's topic list and these results share the place under the pill)
    stopTimeout(this, this.dropTimer);
    stopTimeout(this, this.parkedTimer);
    this.setLive(this.getLiveWords(drop));
    if (!drop || drop.kind !== 'find') this.phoneRowsShown = null; // (the list is gone: its rows enter again next time)
    if (!drop) {
      // close smoothly: keep what is showing until the box has folded away
      this.dropEl.addClass('is-empty');
      this.dropTimer = startTimeout(this, () => clearDropIn(element), WH_DROP_CLOSE_MS);
      return;
    }
    clearDropIn(element);
    this.dropEl.removeClass('is-empty');
    if (drop.kind === 'find')
      return this.phoneHero ? this.drawPhoneFind(element, drop.hits) : this.drawFind(element, drop.hits);
    if (drop.kind === 'ask') return this.drawAnswer(element, drop.answer);
    if (drop.kind === 'capture') return this.drawParked(element, drop.parked, drop.topics);
    if (drop.kind.startsWith('points')) return this.drawPointsDrop(element, drop);
    if (drop.kind === 'working' || drop.kind === 'trouble') return this.drawNote(element, drop);
  }

  // What the one live region says for this drop: "Parked." or the looking line; nothing for the rest.
  getLiveWords(drop) {
    if (drop && drop.kind === 'capture') return 'Parked.';
    if (drop && drop.kind === 'working') return drop.say + '…';
    return '';
  }

  // The live region is made once, with the box (drawLiveRegion), so a screen reader is already listening when the words
  // change. The same words are left alone.
  setLive(words) {
    if (this.liveEl && this.liveEl.textContent !== words) this.liveEl.textContent = words;
  }

  // One quiet line under the box: what Ask is doing, or why it could not. (The looking line is spoken by the live
  // region; a trouble line is its own live region.)
  drawNote(element, payload) {
    const box = element.createEl('section', {
      cls: 'wh-results',
      attr:
        payload.kind === 'trouble'
          ? { 'aria-label': this.plugin.boxWords.noteLabel, 'aria-live': 'polite' }
          : { 'aria-label': this.plugin.boxWords.noteLabel }
    });
    box.createDiv({ cls: 'wh-label', text: this.plugin.boxWords.noteLabel });
    box.createDiv({ cls: 'wh-results-none', text: payload.kind === 'working' ? payload.say + '…' : payload.message });
  }

  // In Park mode the desktop draws the phone's rows: the matches, then the "Park it" row (Enter parks, so no pick).
  // In Find it draws the matches (or the no-match line), then the phone's other rows: "Ask your notes" when an AI is
  // chosen, and "Park it"; a click runs that row, Enter, Tab, Up and Down keep their meaning.
  drawFind(element, hits) {
    const isPark = this.getBoxMode() === 'capture';
    const box = element.createEl('section', { cls: 'wh-results', attr: { 'aria-label': 'Find' } });
    if (!isPark) box.createDiv({ cls: 'wh-label', text: 'Find · titles' }); // (the phone's Park rows have no header)
    if (!hits.length && !isPark) {
      box.createDiv({ cls: 'wh-results-none', text: this.plugin.boxWords.noMatch });
      this.drawFindRows(box);
      return;
    }
    const list = box.createDiv({ cls: 'wh-results-list', attr: { role: isPark ? 'list' : 'listbox' } });
    hits.forEach((hit, index) => {
      const row = list.createEl('button', {
        cls: 'wh-row' + (index === this.box.pick && !isPark ? ' is-picked' : ''),
        attr: isPark
          ? { type: 'button' }
          : { type: 'button', role: 'option', 'aria-selected': index === this.box.pick ? 'true' : 'false' }
      });
      drawArt(row, ICON.note, 'wh-row-icon');
      row.createSpan({ cls: 'wh-row-title', text: hit.basename });
      const dir = hit.path.includes('/') ? hit.path.slice(0, hit.path.lastIndexOf('/')) : '';
      row.createSpan({ cls: 'wh-row-when', text: dir });
      row.addEventListener('click', (event) => {
        this.closeStartCard();
        this.openFile(hit, event.ctrlKey || event.metaKey);
      });
    });
    if (isPark) {
      // Home's guess (no mode picked with Tab) keeps Ask reachable by click when an AI is chosen.
      if (!this.plugin.noAsk && !this.box.mode) this.drawFindRow(list, this.plugin.boxWords.askRow, 'ask');
      this.drawFindRow(list, 'Park it', 'capture');
      return;
    }
    this.drawFindRows(box);
    box.createDiv({ cls: 'wh-results-keys', text: 'Up and Down pick · Enter opens · Ctrl+Enter opens in a new tab' });
  }

  // The rows under the Find matches: "Ask your notes" (only when an AI is chosen), then "Park it".
  drawFindRows(box) {
    const list = box.createDiv({ cls: 'wh-results-list', attr: { role: 'list' } });
    if (!this.plugin.noAsk) this.drawFindRow(list, this.plugin.boxWords.askRow, 'ask');
    this.drawFindRow(list, 'Park it', 'capture');
  }

  // One row under the matches: its label, the typed words, and a click that runs that row.
  drawFindRow(list, label, mode) {
    const row = list.createEl('button', { cls: 'wh-row', attr: { type: 'button' } });
    row.createSpan({ cls: 'wh-row-title', text: label });
    row.createSpan({ cls: 'wh-row-when', text: this.box.text.trim() });
    row.addEventListener('click', () => this.runPhoneRow(mode));
  }

  // The phone's results (mobile-design.md "Pinned search"): up to 4 matches that fit above the keyboard, then Ask and
  // Park, 48 px rows; each slides in 14 px with a clip, 45 ms after the one before (the css reads --i). A row that was
  // already on screen in the same place (the list is drawn again as another letter is typed) does not enter again.
  drawPhoneFind(element, hits) {
    const box = element.createEl('section', { cls: 'wh-ph-results', attr: { 'aria-label': 'Results' } });
    const { matches } = getPhoneResultRows(hits.length, this.getPhoneRoom(), getPhoneKeptRows(this.plugin.noAsk));
    const text = this.box.text.trim();
    const before = this.phoneRowsShown || [],
      shown = [];
    this.phoneRowsShown = shown;
    const makeRow = (index, label, sub) => {
      const row = box.createEl('button', { cls: 'wh-ph-row', attr: { type: 'button' } });
      row.style.setProperty('--i', String(index));
      const key = index + '|' + label;
      shown.push(key);
      if (before[index] === key) row.style.setProperty('animation', 'none');
      row.createSpan({ cls: 'wh-ph-row-title', text: label });
      if (sub) row.createSpan({ cls: 'wh-ph-row-sub', text: sub });
      return row;
    };
    hits.slice(0, matches).forEach((hit, index) => {
      const dir = hit.path.includes('/') ? hit.path.slice(0, hit.path.lastIndexOf('/')) : '';
      const row = makeRow(index, hit.basename, dir);
      row.addEventListener('click', (event) => this.openPhoneHit(hit, event.ctrlKey || event.metaKey));
    });
    let parkIndex = matches;
    if (!this.plugin.noAsk) {
      const ask = makeRow(matches, this.plugin.boxWords.askRow, text);
      ask.addEventListener('click', () => this.runPhoneRow('ask'));
      parkIndex++;
    }
    const park = makeRow(parkIndex, 'Park it', text);
    park.addEventListener('click', () => this.runPhoneRow('capture'));
  }

  drawAnswer(element, first) {
    markDropAnswer(element); // (the box is marked: css reads it, no :has)
    const sec = element.createEl('section', {
      cls: 'wh-answer' + (first.guess ? '' : ' is-solo'),
      attr: { 'aria-label': 'Answer' }
    });
    const main = sec.createDiv({ cls: 'wh-answer-main' });
    main.createDiv({ cls: 'wh-label wh-label-accent', text: first.grounded ? 'Answer · from your notes' : 'Answer' });
    main.createDiv({
      cls: 'wh-answer-text' + (first.text.length > WH_LONG_ANSWER_CHARS ? ' is-long' : ''),
      text: first.text
    });
    if (first.checks && first.checks.length)
      main.createDiv({ cls: 'wh-answer-check', text: 'Worth checking against the quotes: ' + first.checks.join(', ') });
    const questions = main.createDiv({ cls: 'wh-answer-quotes' });
    for (const quote of first.quotes || []) {
      const fig = questions.createEl('figure', { cls: 'wh-answer-quote' });
      fig.createSpan({ cls: 'wh-answer-mark', text: '“', attr: { 'aria-hidden': 'true' } });
      const body = fig.createDiv();
      body.createEl('blockquote', { text: quote.text });
      const cap = body.createEl('figcaption').createEl('button', { cls: 'wh-source', attr: { type: 'button' } });
      drawArt(cap, ICON.note, 'wh-source-icon');
      cap.createSpan({ text: quote.where });
      cap.addEventListener('click', () => this.openFile({ path: quote.path }));
    }
    const acts = main.createDiv({ cls: 'wh-actions' });
    if ((first.quotes || []).length)
      this.makeHomeButton(acts, { label: 'Open source', style: 'ink' }, () =>
        this.openFile({ path: first.quotes[0].path })
      );
    this.makeHomeButton(acts, { label: 'Clear', style: 'line-ink' }, () => {
      this.clear();
      this.input.focus();
    });
    if (first.guess) {
      const group = sec.createDiv({ cls: 'wh-answer-guess' });
      drawArt(group, GUESS_ART, 'wh-guess-art-wrap');
      group.createDiv({ cls: 'wh-label', text: 'Best guess · not in your notes' });
      group.createDiv({ cls: 'wh-answer-guess-text', text: first.guess });
      group.createDiv({ cls: 'wh-answer-guess-sub', text: 'Labelled as a guess because no note says it.' });
    }
  }

  drawParked(element, part, topics = []) {
    const sec = element.createEl('section', {
      cls: 'wh-parked',
      attr: { 'aria-label': 'Parked' }
    });
    const close = sec.createEl('button', {
      cls: 'wh-parked-close',
      text: '×',
      attr: { type: 'button', 'aria-label': 'Close' }
    });
    // closes only the card; the note stays parked
    close.addEventListener('click', () => {
      stopTimeout(this, this.parkedTimer);
      this.box.setDrop(null);
      this.drawDrop();
    });
    sec.createSpan({ cls: 'wh-parked-text', text: 'Parked.' });
    this.makeHomeButton(sec, { label: 'Undo', style: 'line' }, () => this.undoPark(part));
    sec.createSpan({
      cls: 'wh-parked-where',
      text: this.plugin.boxWords.getParkedLine(part)
    });
    if (topics.length) this.drawParkChips(sec, topics);
    // the card goes on its own; a finger or pointer on it holds it
    const drop = this.box.drop;
    const startTimer = () => {
      stopTimeout(this, this.parkedTimer);
      this.parkedTimer = startTimeout(
        this,
        () => {
          if (this.box.drop !== drop) return;
          this.box.setDrop(null);
          this.drawDrop();
        },
        WH_PARKED_SHOW_MS
      );
    };
    const holdTimer = () => stopTimeout(this, this.parkedTimer);
    sec.addEventListener('pointerenter', holdTimer);
    sec.addEventListener('pointerdown', holdTimer);
    sec.addEventListener('pointerleave', startTimer);
    startTimer();
  }

  // One listener for the page: a tap outside the Parked card sends it away.
  registerParkedDismiss() {
    if (this.hasParkedDismiss) return;
    this.hasParkedDismiss = true;
    this.registerDomEvent(document, 'pointerdown', (event) => {
      if (this.box.drop?.kind !== 'capture' || this.dropEl?.contains(event.target as Node)) return;
      this.box.setDrop(null);
      this.drawDrop();
    });
  }

  // Suggested topics, offered after the park saved: the first is the solid chip, the second the outline chip, the
  // rest sit under "…". A tap writes that #tag into the parked note; ignoring them costs nothing.
  drawParkChips(sec, topics) {
    const [first, second, ...rest] = topics;
    const row = sec.createDiv({ cls: 'wh-parked-chips' });
    const makeChip = (parent, topic, style) =>
      this.makeHomeButton(parent, { label: topic, style }, () => this.addParkChip(topic));
    makeChip(row, first, 'solid');
    if (second) makeChip(row, second, 'line');
    if (!rest.length) return;
    let list = null;
    this.makeHomeButton(row, { label: '…', style: 'line' }, () => {
      if (list) {
        list.remove();
        list = null;
        return;
      }
      list = sec.createDiv({ cls: 'wh-parked-more' });
      for (const topic of rest) makeChip(list, topic, 'line');
    });
  }

  // After a park: asks the plugin for topics (it may take a while or give none) and shows them as chips if this park is
  // still what sits under the box. Nothing waits on it.
  async offerParkTopics(drop, text) {
    if (!this.plugin.suggestParkTopics) return;
    let topics = [];
    try {
      topics = await this.plugin.suggestParkTopics(text);
    } catch (error) {
      return; // no suggestion is no chips
    }
    if (this.box.drop !== drop || !topics.length) return;
    Object.assign(drop, { topics });
    this.drawDrop();
  }

  // A tapped chip: its tag goes into the parked note; the chip goes; Tucker having picked the note up already is said.
  async addParkChip(topic) {
    const drop = this.box.drop;
    if (!drop || drop.kind !== 'capture') return;
    try {
      const updated = await this.plugin.addParkTopic(drop.parked, topic);
      if (!updated) new Notice('Tucker has already picked that up, so it is in his hands now.');
      Object.assign(drop, {
        parked: updated || drop.parked,
        topics: updated ? drop.topics.filter((one) => one !== topic) : []
      });
    } catch (error) {
      new Notice('Could not add that topic: ' + (error && error.message ? error.message : error));
      return;
    }
    if (this.box.drop === drop) this.drawDrop();
  }

  // Undo removes the file and puts the words back in the box. If Tucker had already picked it up, say so and leave it
  // alone.
  async undoPark(part) {
    let isGone = false;
    try {
      isGone = await this.plugin.unpark(part);
    } catch (error) {
      new Notice('Could not take that back: ' + (error && error.message ? error.message : error));
      return;
    }
    if (!isGone) {
      new Notice('Tucker has already picked that up, so it is in his hands now.');
      return;
    }
    this.input.value = part.text;
    this.box.setText(part.text);
    this.box.setMode(null);
    this.box.setDrop(null);
    this.onType();
    this.input.focus();
  }

  /** A Home button: look = { label, style } (style is the wh-btn- variant). In the feed `press` is an act
   *  ({ do, args }: data, run by the feed's one listener, home-acts.ts); under the hero it may be a function. */
  makeHomeButton(parent, look, press) {
    const isOverflow = look.label === '…';
    const element = parent.createEl('button', {
      cls: 'wh-btn wh-btn-' + look.style,
      text: isOverflow ? undefined : look.label,
      attr: isOverflow ? { type: 'button', 'aria-label': OVERFLOW_LABEL } : { type: 'button' }
    });
    if (isOverflow) drawOverflowDots(element);
    if (typeof press === 'function') element.addEventListener('click', press);
    else setAct(element, 'click', press);
    return element;
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeDrop };
