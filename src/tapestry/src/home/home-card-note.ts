// caps: none
// Tapestry (view): Home: the Note button of a card and its one-line field (feed-media-ideas.md section 6). The button
// sits in the card's button line (desktop; the phone gets it on its media card, which the mock draws). It opens one
// 44 px field inside the card above the buttons ("Add a thought…"); Enter or tapping away saves (user, 2026-11-09),
// Escape closes without saving; the saved line shows under the card at once (showCardNote, home-media-card.ts). A
// save is the `card-note` command (bolts/src/card-note/card-note.ts): a dated line under `## Notes` of the card's
// own note, or a new Scratch note when the card has none, in one undo step ("Undo last note").
// getCardNotePath(card) -> the card's own note path, or '' when it has none
// The methods are mixed into the Home view with the other home-* classes. Tested in Node:
// tapestry/test/home/home-card-note.test.js.
import type { HomeCardPartState } from './home-view-state';
const { Notice } = require('obsidian');
const { setAct } = require('./home-acts.ts');
const { getNoteScrollDelta } = require('./home-note-scroll-delta.ts');
const { startTimeout, stopTimeout } = require('../pieces/owned-timers.ts');

const NOTE_TITLE = 'Note'; // (the command's title and the undo line: a data string, not the button's label)
const NOTE_LABEL = 'Add thought';
const FIELD_CLASS = 'wh-note-field';
const CLOSE_DELAY_MS = 150;
const NOTE_KEYBOARD_WAIT_MS = 300; // (how long to wait for the phone keyboard before judging what is covered)
const NOTE_FOOT_MARGIN = 12; // (px kept between the card's button line and the keyboard)

/** Fields whose words were saved or dropped: their later blur does nothing. */
const sentFields = new WeakSet<object>();

/** The note a card is about: the one it names in `paths`, else the one its Open button opens. */
function getCardNotePath(card: any): string {
  const paths = Array.isArray(card?.paths) ? card.paths : [];
  const opens = (card?.actions || []).find((act: any) => act.path);
  return String(paths[0] || (opens && opens.path) || '');
}

interface WorkHomeCardNote extends HomeCardPartState {}
class WorkHomeCardNote {
  // The Note button, after the card's own buttons (a Look 2 slot has one button line). Not on the phone's text cards:
  // the approved mock has Note only on the media card.
  drawNoteButton(acts, card) {
    if (this.isPhoneHero()) return null;
    const button = this.makeHomeButton(
      acts,
      { label: NOTE_LABEL, style: 'quiet' },
      { do: 'actToggleNote', args: { acts, card } }
    );
    button.setAttr('aria-haspopup', 'true');
    return button;
  }

  // Opens the field above the button line (with `text` when a redraw draws it again), or closes it when it is open.
  toggleNoteField(acts, card, text = '') {
    const article = acts.parentElement;
    const old = article.querySelector('.' + FIELD_CLASS);
    if (old) {
      article.removeClass('wh-ph-noting');
      return old.remove();
    }
    const field = article.createEl('input', {
      cls: FIELD_CLASS,
      attr: { type: 'text', placeholder: 'Add a thought…', 'aria-label': 'Add a thought' }
    });
    field.value = text;
    article.insertBefore(field, acts);
    article.addClass('wh-ph-noting'); // (the card is marked while the field is open: css reads it, no :has)
    setAct(field, 'keydown', { do: 'actNoteKey', args: { card } });
    // (tapping away, or closing the phone keyboard, saves what was typed; an empty field just closes)
    setAct(field, 'blur', { do: 'actNoteBlur', args: { card } });
    this.noteOpen = { cardId: card.id, field };
    field.focus({ preventScroll: true });
    return field;
  }

  // The phone: once the keyboard is up (one visualViewport resize, or NOTE_KEYBOARD_WAIT_MS when none comes), the page
  // moves ONCE, smoothly, only if the card's foot is under the keyboard. Nothing moves before that, so the first
  // keystroke finds the field already in view and moves nothing. Cancelled when the field closes.
  liftNoteAboveKeyboard(field, foot) {
    this.cancelNoteLift();
    const view = window.visualViewport;
    let timer = 0;
    const run = () => {
      this.cancelNoteLift();
      if (!field.isConnected || !this.contentEl?.scrollBy) return;
      const bottom = view ? view.offsetTop + view.height : window.innerHeight,
        delta = getNoteScrollDelta(foot.getBoundingClientRect().bottom, bottom, NOTE_FOOT_MARGIN);
      if (delta > 0)
        this.contentEl.scrollBy({ top: delta, behavior: this.isPhoneStill && this.isPhoneStill() ? 'auto' : 'smooth' });
    };
    const cancel = () => {
      stopTimeout(this, timer);
      view?.removeEventListener?.('resize', run);
      if (this.noteLift && this.noteLift.cancel === cancel) this.noteLift = null;
    };
    this.noteLift = { cancel };
    view?.addEventListener?.('resize', run);
    timer = startTimeout(this, run, NOTE_KEYBOARD_WAIT_MS);
  }

  cancelNoteLift() {
    this.noteLift?.cancel();
  }

  // The words typed in this card's open field, or null (a card drawn again takes them back, home-media-card.ts).
  getNoteDraft(card): string | null {
    const open = this.noteOpen;
    return open && open.cardId === card.id && !sentFields.has(open.field) ? String(open.field.value) : null;
  }

  actToggleNote(args: { acts: any; card: any }) {
    this.toggleNoteField(args.acts, args.card);
  }

  // Enter saves, Escape closes (the act of the field's keydown).
  actNoteKey(args: { card: any }, event: any, field: any) {
    if (event.key === 'Enter' && field.value.trim()) this.sendNoteField(args.card, field);
    else if (event.key === 'Escape') this.closeNoteField(field);
  }

  actNoteBlur(args: { card: any }, _event: unknown, field: any) {
    if (sentFields.has(field)) return;
    if (field.value.trim()) this.sendNoteField(args.card, field);
    else startTimeout(this, () => this.closeNoteField(field), CLOSE_DELAY_MS);
  }

  // The field is done with: it goes, and its words are no draft any more (so its own blur saves nothing).
  closeNoteField(field) {
    sentFields.add(field);
    if (this.noteOpen?.field === field) this.noteOpen = null;
    this.cancelNoteLift();
    field.parentElement?.removeClass('wh-ph-noting');
    field.remove();
  }

  sendNoteField(card, field) {
    const text = field.value,
      acts = field.nextElementSibling, // (the button line: a refused save opens the field above it again)
      article = field.parentElement; // (the card it sat in: its line shows there even if the feed was redrawn since)
    this.closeNoteField(field);
    return this.saveCardNote(card, text, { article, acts });
  }

  // A refused save: the field opens again above the card's button line, holding the words.
  // It never removes a field that is open: one the user opened meanwhile keeps its words and takes these in front;
  // a card that is gone keeps the words as its draft (the next draw of the card brings them back).
  restoreNoteField(card, text, acts) {
    const open = this.noteOpen,
      field = open && open.cardId === card.id && open.field.isConnected !== false ? open.field : null;
    if (field) {
      if (!String(field.value).includes(text)) field.value = field.value ? text + ' ' + field.value : text;
      field.focus?.({ preventScroll: true });
    } else if (acts?.isConnected) this.toggleNoteField(acts, card, text);
    else this.noteOpen = { cardId: card.id, field: { value: text } };
  }

  // One command, one undo step; the notice says how to take it back. A saved line shows under its card at once.
  async saveCardNote(card, text, where: { article?: any; acts?: any } = {}) {
    const command = this.plugin.home?.channels?.command;
    if (!command) return new Notice('Home is not ready yet.');
    const path = getCardNotePath(card);
    const result = await command(card.id, 'card-note', { title: NOTE_TITLE, text, ...(path ? { path } : {}) });
    if (result.done) this.showCardNote?.(card, text, { moment: new Date(), article: where.article || null });
    else this.restoreNoteField(card, text, where.acts); // (the words are not lost)
    return new Notice(result.done ? result.said || 'Noted.' : result.error || 'That could not be saved.');
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeCardNote, getCardNotePath };
