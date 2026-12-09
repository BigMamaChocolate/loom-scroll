// caps: notes-read
// Tapestry (view): Home: the box (typing, Enter, find, ask, park) and opening notes.
import type { HomeInputState } from './home-view-state';
const { Notice } = require('obsidian');
const { getWhGreeting, getWhGuess, findWh } = require('./home-model.ts');
const { DAYS, MONTHS } = require('./home-constants.ts');
const { getHeroClock } = require('./home-hero-state.ts');
const { getBoxGuess, getBoxNextMode, getBoxPlaceholder, getBoxAria } = require('./home-ask-off.ts');
const { getScrollBehavior } = require('./home-hero-phone.ts');
const { findShellNotes } = require('../pieces/one-thing-shell.ts');
const { drawGreetingWord, splitGoodWord } = require('./home-greeting-word.ts');

/** Find shows at most this many title matches under the box. */
const WH_FIND_MAX = 6;
/** The note list is kept this long (ms), so typing does not rebuild it each key. */
const WH_FILES_KEEP_MS = 2000;

// (the shared fields and the other parts' methods come from home-view-state.ts)
interface WorkHomeInput extends HomeInputState {}
class WorkHomeInput {
  tick() {
    const date = new Date();
    if (!this.hourEl) return;
    // the disc on the Motion board: 2:41 / PM / Wed · 21 Oct (12-hour with AM/PM), the greeting on two lines
    const clock = getHeroClock(date, DAYS, MONTHS);
    if (this.phoneHero)
      this.drawPhoneTime(clock); // (the phone's digits roll: home-hero-phone.ts)
    else {
      this.hourEl.setText(clock.time);
      this.minEl.setText(clock.period);
      this.dayEl.setText(clock.dayLine);
    }
    const greeting = getWhGreeting(date);
    if (this.phoneHero) {
      this.drawPhoneGreeting(greeting); // (the phone's slots: home-hero-phone.ts)
      return;
    }
    const [first, second] = greeting.split(' ');
    const secondWord = second.charAt(0).toUpperCase() + second.slice(1);
    // (the same words are left alone: a redraw would cut a running motion short)
    if (this.greetEl.textContent === first + secondWord) return;
    this.greetEl.empty();
    this.greetFirst = first; // (the opening reads it: home-opening-view.ts)
    if (first.toUpperCase() === 'GOOD')
      drawGreetingWord(this.greetEl, {
        cls: 'wh-wm-word1',
        parts: splitGoodWord(first),
        marks: ['L', 'm'] // (the desktop greeting is in mixed case, so is its wordmark)
      });
    else this.greetEl.createSpan({ cls: 'wh-wm-word wh-wm-word1', text: first });
    this.greetEl.createEl('br');
    this.greetEl.createSpan({ cls: 'wh-wm-word2', text: secondWord });
  }

  // The mode is worked out once per key (onType keeps it in keyMode while the key is handled); outside a key it follows
  // the words as they are.
  getBoxMode() {
    return this.keyMode || this.getFreshMode();
  }

  getFreshMode() {
    return this.box.mode || getBoxGuess(getWhGuess(this.box.text, this.getNoteFiles()), this.plugin.noAsk);
  }

  syncBox() {
    const mode = this.getBoxMode();
    this.input.setAttr('placeholder', getBoxPlaceholder(mode, this.plugin.boxWords));
    this.input.setAttr('aria-label', getBoxAria(mode, this.plugin.boxWords));
    this.input.parentElement?.classList.toggle('has-text', !!this.box.text); // (shows the box's clear button)
  }

  // The AI choice changed while Home is open: every box field (the hero's and the pinned one) reads the plugin's words
  // again (placeholder, hidden label), the one in use also its aria label. An Ask mode that has no place now is let go.
  syncBoxWords() {
    const words = this.plugin.boxWords;
    if (this.plugin.noAsk && this.box.mode === 'ask') this.box.setMode(null);
    const fields = [this.input, this.heroBoxParts?.input, this.pinBoxParts?.input].filter(Boolean);
    for (const field of new Set(fields)) {
      if (field !== this.input) field.setAttr('placeholder', getBoxPlaceholder('find', words));
      const label = field.parentElement?.querySelector?.('label.wh-sr');
      if (label) label.textContent = words.label;
    }
    this.syncBox();
  }

  // Typing: the hint follows the guess; in Find, the title matches drop under the box as you type.
  onType() {
    this.keyMode = this.getFreshMode();
    try {
      this.drawTyped();
    } finally {
      this.keyMode = null;
    }
  }

  drawTyped() {
    this.syncBox();
    const mode = this.getBoxMode(),
      text = this.box.text.trim();
    // (the phone lists matches + Ask + Park whatever the words look like: Ask and Park are rows; the desktop in Park
    // mode lists the matches and the Park row)
    if ((mode === 'find' || mode === 'capture' || this.phoneHero) && text) {
      this.box.setDrop({
        kind: 'find',
        hits: findShellNotes(this.getNoteFiles(), text, WH_FIND_MAX)
      });
      this.drawDrop();
      if (this.phoneHero) this.scrollFieldToTop();
      this.upgradeFind(text);
    } else {
      if (!text && this.askRun) this.askRun.stopped = true;
      // the bullet editor stays open while the box is emptied or typed in
      if (this.box.drop && this.box.drop.kind !== 'points' && (this.box.drop.kind === 'find' || !text))
        this.box.setDrop(null);
      this.drawDrop();
    }
  }

  // Titles show at once; full-text hits (Omnisearch, when it is on) join them a moment later if the line has not
  // changed.
  async upgradeFind(text) {
    if (!this.getOmnisearch()) return;
    const hits = await this.findNotes(text);
    if (
      this.box.text.trim() !== text ||
      this.getBoxMode() !== 'find' ||
      !this.box.drop ||
      this.box.drop.kind !== 'find'
    )
      return;
    this.box.drop.hits = hits;
    this.box.setPick(Math.min(this.box.pick, Math.max(0, hits.length - 1)));
    this.drawDrop();
  }

  // With words in the box Tab switches the mode (an empty box lets Tab move on), Esc clears, Up and Down pick a match
  // (or Down opens the page), Enter sends.
  onKey(event) {
    if (event.key === 'Tab' && !event.shiftKey && this.box.text.trim()) {
      event.preventDefault();
      this.box.setMode(getBoxNextMode(this.getBoxMode(), this.plugin.noAsk));
      this.onType();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.clear();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') this.onArrowKey(event);
    else if (event.key === 'Enter') {
      event.preventDefault();
      this.sendBox(event.ctrlKey || event.metaKey);
    }
  }

  // Up and Down move the pick through the find matches; with none, Down opens the rest of the page.
  onArrowKey(event) {
    const hits = this.box.drop && this.box.drop.kind === 'find' ? this.box.drop.hits : [];
    if (hits.length) {
      event.preventDefault();
      this.box.setPick((this.box.pick + (event.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
      this.drawDrop();
    } else if (event.key === 'ArrowDown' && this.first) {
      event.preventDefault();
      this.reveal();
    }
  }

  // The phone's rows: a match opens and clears the field; Ask and Park send the words in that mode.
  openPhoneHit(hit, newTab) {
    this.closeStartCard();
    this.openFile(hit, newTab);
    this.clear();
  }

  runPhoneRow(mode) {
    this.box.setMode(mode);
    return this.sendBox(false);
  }

  clear() {
    if (this.askRun) this.askRun.stopped = true;
    this.box.reset();
    this.input.value = '';
    this.syncBox();
    this.drawDrop();
  }

  async sendBox(newTab) {
    const text = this.box.text.trim();
    if (!text) return;
    this.reveal();
    this.closeStartCard(); // (the start card ends once the box is used)
    const mode = this.getBoxMode();
    if (mode === 'find') {
      const hits = await this.findNotes(text);
      if (hits.length) {
        this.openFile(hits[Math.min(this.box.pick, hits.length - 1)], newTab);
        if (this.phoneHero) this.clear();
      } else {
        this.box.setDrop({ kind: 'find', hits: [] });
        this.drawDrop();
      }
    } else if (mode === 'ask') {
      await this.ask(text);
    } else {
      try {
        const parked = await this.plugin.park(text);
        this.box.setDrop({ kind: 'capture', parked, topics: [] });
        this.input.value = '';
        this.box.setText('');
        this.box.setMode(null);
        this.syncBox();
        this.offerParkTopics(this.box.drop, text); // (the park is saved; topic chips may follow, nothing waits on them)
      } catch (error) {
        this.box.setDrop({
          kind: 'trouble',
          message: 'Could not park that: ' + (error && error.message ? error.message : error)
        });
      }
      this.drawDrop();
    }
  }

  // Ask your notes: the kit's createAsk over this vault's notes (plugin.askNotes). A newer question, Esc or Clear
  // drops an answer still on its way.
  async ask(text) {
    if (this.askRun) this.askRun.stopped = true;
    const run = (this.askRun = { stopped: false });
    const getLive = () => this.askRun === run && !run.stopped;
    this.box.setDrop({ kind: 'working', say: 'Looking through your notes' });
    this.drawDrop();
    try {
      const answer = await this.plugin.askNotes(text, {
        signal: run,
        say: (match) => {
          if (getLive()) {
            this.box.setDrop({ kind: 'working', say: match });
            this.drawDrop();
          }
        }
      });
      if (!getLive()) return;
      this.box.setDrop({ kind: 'ask', answer });
    } catch (error) {
      if (!getLive()) return;
      this.box.setDrop({
        kind: 'trouble',
        message: error && error.message ? error.message : 'Something went wrong while asking.'
      });
    }
    this.drawDrop();
  }

  // The vault's notes as the kit wants them: { path, basename, aliases, file }. Kept for a second, so typing does not
  // rebuild it each key.
  getNoteFiles() {
    const now = Date.now();
    if (this.filesAt && now - this.filesAt < WH_FILES_KEEP_MS && this.filesList) return this.filesList;
    const cache = this.app.metadataCache;
    this.filesList = this.app.vault.getMarkdownFiles().map((item) => {
      const frontmatter = cache && cache.getFileCache ? (cache.getFileCache(item) || {}).frontmatter : null;
      const alias = frontmatter && (frontmatter.aliases || frontmatter.alias);
      const aliases = Array.isArray(alias) ? alias : alias ? [alias] : [];
      return { path: item.path, basename: item.basename, aliases, file: item };
    });
    this.filesAt = now;
    return this.filesList;
  }

  getOmnisearch() {
    const part = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins.omnisearch;
    return part && part.api && typeof part.api.search === 'function' ? part.api : null;
  }

  findNotes(query) {
    const api = this.getOmnisearch();
    return findWh(this.getNoteFiles(), query, { max: 6, search: api ? (text) => api.search(text) : null });
  }

  // The tab a note opens in: Home's own (ItemView.leaf), so the note replaces Home and Back returns to the feed.
  // Never getLeaf(false): that takes Obsidian's active leaf, which on a phone need not be the Home tab that was tapped,
  // so the note landed in another tab or a new one and Back had nothing to return to (user, 2026-11-08).
  getNoteLeaf(newTab) {
    return newTab || !this.leaf ? this.app.workspace.getLeaf(newTab ? 'tab' : false) : this.leaf;
  }

  // A hit from the title list carries its file; a full-text hit only has a path.
  openFile(hit, newTab) {
    const file = hit.file || this.app.vault.getAbstractFileByPath(hit.path);
    if (file) this.getNoteLeaf(newTab).openFile(file);
  }

  // A card names a note by path (real cards) or by title (the harness mock); open it if the vault has one.
  openNote(name) {
    const abstractFileByPath =
      this.app.vault.getAbstractFileByPath(name) || this.app.metadataCache.getFirstLinkpathDest(name, '');
    if (abstractFileByPath) this.getNoteLeaf(false).openFile(abstractFileByPath);
    else new Notice(`There is no note called "${name}" in this vault.`);
  }

  // The second note of "Open both": it opens in a split beside the note just opened.
  openNoteBeside(name) {
    const file = this.app.vault.getAbstractFileByPath(name);
    if (file) this.app.workspace.getLeaf('split').openFile(file);
  }

  // A card button that is not built yet says so, calmly (nothing about steps or mock cards).
  showLaterNotice(what) {
    new Notice(`${what} is not ready yet.`);
  }

  // A card button's question (Explain a bit more): it goes in the box as if it had been typed, and Ask runs. The answer
  // drops under the box, so the page goes up to it (the phone's pinned field already shows it where the page is).
  async askFromCard(question) {
    if (this.plugin.noAsk) return; // (AI Off: nothing reaches here, and nothing is run if it did)
    this.box.setText(question);
    this.box.setMode('ask');
    this.input.value = question;
    this.syncBox();
    if (this.phoneHero) this.scrollFieldToTop();
    else this.contentEl.scrollTo({ top: 0, behavior: getScrollBehavior(this) });
    await this.ask(question);
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeInput };
