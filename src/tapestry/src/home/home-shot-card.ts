// caps: none
// Tapestry (view): Home: drawing the "New screenshot" card. A thumbnail (picture notes only), the title, the first two
// text lines, and five buttons. Trim lines swaps the two lines for every line of the note: tap a line to mark it for
// taking out, then "Take them out" (the note keeps the rest) or "Back". No hover or motion effects.
// The methods are mixed into the Home view with the other home-* classes.
import type { HomeCardPartState } from './home-view-state';
const { Notice } = require('obsidian');
const { runWhShotAction } = require('./home-shot-action.ts');
const { setAct } = require('./home-acts.ts');
const { showPicture } = require('./home-picture-wait.ts');

/** On a phone these two stay buttons on the card; any other button goes in the "…" list. */
const PHONE_FIRST = ['shot-keep', 'shot-trim'];
/** In Look back's slot (as narrow as ~340 px) only Keep fits beside "…" on one line (law 13). */
const SLOT_FIRST = ['shot-keep'];
const SHOT_MENU_GAP = 4;

interface WorkHomeShotCard extends HomeCardPartState {}
class WorkHomeShotCard {
  // (its place is Look back's right slot, home-look-slots-low.ts; drawCard sends a `shot` card here)
  drawShotCard(row, card) {
    if (card.life) return this.drawLifeLine(row, card); // (no card waits: the sign-of-life line, home-review-card.ts)
    const isPhone = this.isPhoneHero();
    const element = row.createEl('article', {
      cls:
        'wh-card wh-shape-plain wh-size-narrow wh-tinted wh-tint-teal is-shot' +
        (isPhone ? ' wh-ph-shot' : '') +
        (card.review ? ' is-review' : '')
    });
    // (in a Look 2 slot the card has one button line, as on the phone: design laws 11-13)
    const isCompact = isPhone || !!(row.hasClass && row.hasClass('wh-l2-part'));
    const head = element.createDiv({ cls: 'wh-card-head' });
    head.createSpan({ cls: 'wh-chip', text: card.tag });
    // (phone and the review card: label, title, then the thumbnail beside the lines; elsewhere the thumbnail sits above
    // the title)
    const isRow = isPhone || !!card.review;
    if (isRow) element.createDiv({ cls: 'wh-card-title', text: card.title });
    const middle = isRow ? element.createDiv({ cls: 'wh-ph-shot-row' }) : element;
    this.drawShotThumb(middle, card);
    if (!isRow) element.createDiv({ cls: 'wh-card-title', text: card.title });
    const body = middle.createDiv({ cls: 'wh-shot-body' });
    const acts = element.createDiv({ cls: 'wh-actions wh-push' + (isCompact ? ' wh-shot-compact' : '') });
    this.drawShotPlain(body, acts, card);
    return element;
  }

  // the picture of a picture note, small, above the title (a missing file leaves no gap)
  drawShotThumb(element, card) {
    const url = this.plugin.imageUrl(card.thumb && card.thumb.path);
    if (!url && card.thumbOutside) return this.drawReviewOutsideThumb(element, card);
    if (!url) return;
    const img = element.createEl('img', { cls: 'wh-shot-thumb', attr: { alt: '' } });
    showPicture(img, url, { owner: this });
    setAct(img, 'error', { do: 'actRemove' });
  }

  // the card as it first shows: two lines and the five buttons
  drawShotPlain(body, acts, card) {
    if (card.review) return this.drawReviewPlain(body, acts, card); // (the review card's own row: home-review-card.ts)
    body.empty();
    acts.empty();
    this.closeShotMenu(acts);
    for (const line of String(card.text || '').split('\n')) body.createDiv({ cls: 'wh-card-text', text: line });
    // (phone: Keep and Trim lines stay as buttons, a Look 2 slot: Keep; every other button goes in the "…" list)
    const isCompact = acts.hasClass('wh-shot-compact');
    const first = this.isPhoneHero() ? PHONE_FIRST : SLOT_FIRST;
    const more = isCompact ? card.actions.filter((act) => !first.includes(act.id)) : [];
    for (const act of card.actions) {
      if (more.includes(act)) continue;
      this.makeHomeButton(
        acts,
        { label: act.label, style: act.style },
        { do: 'actShotButton', args: { shot: { body, acts, card }, act } }
      );
    }
    if (more.length) {
      const button = this.makeHomeButton(
        acts,
        { label: '…', style: 'line' },
        { do: 'actShotMore', args: { acts, more, shot: { body, acts, card } } }
      );
      button.setAttr('aria-label', 'More');
      button.setAttr('aria-haspopup', 'true');
      button.addClass('wh-ph-shot-more');
    }
  }

  actShotButton(args: { shot: { body; acts; card }; act: any }) {
    return this.runShotAct(args.shot, args.act);
  }

  actShotMore(args: { acts: any; more: any[]; shot: { body; acts; card } }) {
    this.toggleShotMenu(args.acts, args.more, args.shot);
  }

  // An entry of the "…" list.
  actShotMenuItem(args: { acts: any; shot: { body; acts; card }; act: any }) {
    this.closeShotMenu(args.acts);
    return this.runShotAct(args.shot, args.act);
  }

  async runShotAct(view: { body; acts; card }, act) {
    if (view.card.review) return this.runReviewAct(view, act);
    if (act.path) this.openNote(act.path);
    else if (act.id === 'shot-trim') this.drawShotTrim(view.body, view.acts, view.card);
    else await this.runShotChoice(view.card, act);
  }

  // The "…" list: on the phone the shared one (home-phone-menu.ts); in a Look 2 slot a list inside the card, right
  // 32 px; tap "…" again to close it.
  toggleShotMenu(acts, more, shot) {
    const article = acts.parentElement;
    if (this.isPhoneHero()) {
      // (the phone's list is the shared one, home-phone-menu.ts: every entry runs the act it had here)
      const entries = more.map((act) => ({
        label: act.label,
        isOn: act.isOn,
        act: { do: 'actShotMenuItem', args: { acts, shot, act } }
      }));
      return this.phoneMenuToggle(article, article.querySelector('.wh-ph-shot-more'), entries);
    }
    const open = this.closeShotMenu(acts);
    if (open) return;
    const menu = article.createDiv({ cls: 'wh-ph-shot-menu', attr: { role: 'menu' } });
    // (a desktop slot has a fixed height: the list is above the button line, inside the card)
    menu.style.bottom = article.offsetHeight - acts.offsetTop + SHOT_MENU_GAP + 'px';
    for (const act of more) {
      const item = menu.createEl('button', {
        cls: 'wh-ph-shot-item' + (act.isOn ? ' is-on' : ''),
        text: act.label,
        attr: { type: 'button', role: 'menuitem' }
      });
      setAct(item, 'click', { do: 'actShotMenuItem', args: { acts, shot, act } });
    }
  }

  // Closes the list if it is open; says whether it was.
  closeShotMenu(acts) {
    const menu =
      acts.parentElement && acts.parentElement.querySelector && acts.parentElement.querySelector('.wh-ph-shot-menu');
    if (!menu) return false;
    menu.remove();
    return true;
  }

  // A Trim line is marked for taking out, or not.
  actShotLine(args: { dropped: Set<number>; index: number }, _event: unknown, button: any) {
    const isOut = !args.dropped.has(args.index);
    if (isOut) args.dropped.add(args.index);
    else args.dropped.delete(args.index);
    button.toggleClass('is-out', isOut);
    button.setAttr('aria-pressed', String(isOut));
  }

  actShotTrimGo(args: { card: any; trim: any; dropped: Set<number>; body: any; acts: any }) {
    if (args.card.review) return this.reviewTrimmed(args); // (a review card only marks the lines out)
    return this.runShotChoice(
      args.card,
      args.trim,
      Array.from(args.dropped).sort((first, second) => first - second)
    );
  }

  actShotBack(args: { body: any; acts: any; card: any }) {
    this.drawShotPlain(args.body, args.acts, args.card);
  }

  // Trim lines: every line is a button that toggles "taken out"; the ones marked go when "Take them out" is pressed
  drawShotTrim(body, acts, card) {
    this.closeShotMenu(acts);
    body.empty();
    acts.empty();
    const dropped = new Set<number>();
    card.lines.forEach((line, index) => {
      const button = body.createEl('button', {
        cls: 'wh-shot-line',
        text: line,
        attr: { type: 'button', 'aria-pressed': 'false' }
      });
      setAct(button, 'click', { do: 'actShotLine', args: { dropped, index } });
    });
    const trim = card.actions.find((act) => act.id === 'shot-trim');
    this.makeHomeButton(
      acts,
      { label: 'Take them out', style: 'solid' },
      { do: 'actShotTrimGo', args: { card, trim, dropped, body, acts } }
    );
    this.makeHomeButton(acts, { label: 'Back', style: 'line' }, { do: 'actShotBack', args: { body, acts, card } });
  }

  // Keep / Trim / Park / Not needed: one command each; the card goes and the next screenshot shows
  async runShotChoice(card, act, drop?) {
    const plugin = this.plugin;
    const options = {
      drop,
      park: (text) => plugin.park(text),
      unpark: (parked) => plugin.unpark(parked)
    };
    // (phone: the thumbnail tucks in (Keep) and the card folds shut while the command runs: home-card-close.ts)
    const closing = this.phoneCloseStart(card, act);
    let outcome;
    try {
      outcome = await runWhShotAction(plugin.home, { card, action: act }, options);
    } catch (error) {
      closing?.cancel();
      throw error;
    }
    if (outcome.error) new Notice(outcome.error);
    if (outcome.said) new Notice(outcome.said);
    if (!outcome.gone) return closing?.cancel();
    if (closing) await closing.done;
    // (the jobs rerun first; the next screenshot is taken from the fresh feed at once, it does not wait in the "new
    // cards" pill, because it is the card the user is asking for)
    if (plugin.home && plugin.home.settle) await plugin.home.settle();
    const drawAgain = () => {
      this.hidden.add(card.id);
      this.data = plugin.getHomeNow();
      this.waiting = (this.waiting || []).filter((waitingItem) => waitingItem.type !== 'shot');
      this.drawFeed();
      this.drawWaiting();
    };
    if (closing) this.phoneFlipAround(drawAgain);
    else drawAgain();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeShotCard };
