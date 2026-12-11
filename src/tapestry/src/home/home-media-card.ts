// caps: none
// Tapestry (view): Home: the phone's media card (decision D9; the approved mocks design-pack/intake/media-card.html
// and youtube-likes.html are the spec). A tide card with a picture is ONE card in a plain tide: the picture on top at
// the card's full width and its own ratio (never taller than 4:5, cut at the foot), then the title (or nothing), a mute
// 13 px date line ("Taken 14 June 2024", "Liked ..."), the last two `## Notes` lines, and one button line: a solid Note
// button (opens the 44 px field inside the card, home-card-note.ts) and "…" (a list in the card's flow: Open note,
// Later, Never). A tap on the title or a plain picture opens the note. On desktop a liked video is this card too, in
// the taller two-up row (home-tides-thumb.ts). Nothing sits on the picture. A tap on the picture of a clip plays its
// mp4 right there (controls shown, never autoplay); a tap on a liked video's picture plays it in the card (a
// youtube-nocookie embed, home-youtube-player.ts; "Open the video" in the "…" list opens YouTube). No hover or motion.
// Keep is not here: only a screenshot that still waits has it, and waiting screenshots are not in the scroll.
// The methods are mixed into the Home view with the other home-* classes (drawLookPart calls drawMediaOrSource).
// Tested in Node: tapestry/test/home/home-media-card.test.js.
import type { HomeFreedPartState } from './home-view-state';
const { getMediaHeldRatio, getMediaBoxRatio } = require('./home-media-size.ts');
const { setAct } = require('./home-acts.ts');
const { markPhonePicture } = require('./home-seat-marks.ts');
const { getPlayerPlan, getEmbedUrl, makePlayerKeeper, watchOutOfView } = require('./home-youtube-player.ts');
const { playWithObsidian, setPicRatio, getPicRatio, getRatioCopy } = require('./home-youtube-markdown.ts');
const { startTimeout } = require('../pieces/owned-timers.ts');
const { getNoteWhen } = require('./home-note-when.ts');

const BOX_RATIO_VAR = '--wh-ph-media-ratio'; // (css: --tp-ph-media-ratio, renamed by the build)
const NOTES_SHOWN = 2; // (the last two ## Notes lines)
// (the main button adds a note; the picture and the title open it; user, 2026-11-08)
const MEDIA_MAIN = { id: 'note', label: 'Add thought' };
const MEDIA_MENU = [
  { id: 'open', label: 'Open note' },
  { id: 'later', label: 'Later' },
  { id: 'never', label: 'Never' }
];
// (a liked video's "…" list: the tap plays it in the card)
const MEDIA_WATCH = { id: 'watch', label: 'Open the video' };
const TAP_LABELS = { play: 'Play the clip', watch: 'Play the video', open: 'Open the note' };

/** The text part of a media card (or of the card holding this element) when it is still on the page, else null. */
function getMediaBodyOnPage(element: any): any {
  if (!element?.isConnected) return null;
  if (element.classList?.contains('wh-ph-media-body')) return element;
  return element.querySelector?.('.wh-ph-media-body') || null;
}

/** The notes with the new line last; unchanged when the last line already is this text (a refresh read it back). */
function addCardNote(notes: { when: string; text: string }[], text: string, moment: Date) {
  const line = String(text).replace(/\s+/g, ' ').trim();
  if (notes.length && notes[notes.length - 1].text === line) return notes;
  return [...notes, { when: getNoteWhen(moment), text: line }];
}

/** The "…" list of a card: a liked video also has Open the video (YouTube itself), after Open note. */
function getMediaMenu(card: { pic?: { href?: string } }) {
  if (!card?.pic?.href) return MEDIA_MENU;
  return [MEDIA_MENU[0], MEDIA_WATCH, ...MEDIA_MENU.slice(1)];
}

/** What a tap on the picture does: a clip plays, a liked video plays in the card, any other picture opens the note. */
function getMediaTap(pic: { video?: string; href?: string }): 'play' | 'watch' | 'open' {
  if (pic.video) return 'play';
  return pic.href ? 'watch' : 'open';
}

// The pictures that failed to load in this launch, per plugin (a new Home view starts with an empty hidden set, so
// without this the same broken pictures would fail and redraw the feed on every open). Key: path@mtime.
const failedPictures = new WeakMap<object, Set<string>>();
const NO_PLUGIN = {};

/** The failed-picture set of this plugin's launch. */
function getFailedPictures(plugin: any): Set<string> {
  const owner = plugin && typeof plugin === 'object' ? plugin : NO_PLUGIN;
  let failed = failedPictures.get(owner);
  if (!failed) failedPictures.set(owner, (failed = new Set()));
  return failed;
}

/** A card's picture identity: path@mtime (the card id when it carries no path). */
function getPictureKey(card: { id?: string; pic?: { path?: string; mtime?: number } }): string {
  const pic = card?.pic;
  return pic?.path ? pic.path + '@' + (pic.mtime ?? '') : String(card?.id ?? '');
}

/** True when this card's picture already failed to load in this launch (the feed plan leaves the card out). */
function isKnownFailedPicture(plugin: any, card: { id?: string; pic?: { path?: string; mtime?: number } }): boolean {
  return !!card?.pic?.path && getFailedPictures(plugin).has(getPictureKey(card));
}

interface WorkHomeMediaCard extends HomeFreedPartState {}
class WorkHomeMediaCard {
  // A slot's content: the media card when its part says so (home-tides-rows.ts), else what drawLookSource draws.
  drawMediaOrSource(slot, part) {
    const card = part.isMedia ? this.lookCards.get(part.source.cardId) : null;
    // (a media card is shown only when its media can be shown: one whose picture has no address leaves the page, it is
    // never drawn as a grey plain card; the user, 2026-11-23)
    if (card && isKnownFailedPicture(this.plugin, card)) this.dropMediaCard(card.id);
    else if (card && this.plugin.imageUrl(card.pic?.path)) this.drawMediaCard(slot, card);
    else if (card) this.dropMediaCard(card.id);
    else if (part.source.kind === 'add-project')
      this.drawLookAddProject(slot); // (the dotted card: home-look-empty.ts)
    else this.drawLookSource(slot, part);
  }

  // The card in its slot: picture, words, notes, buttons.
  drawMediaCard(slot, card) {
    // (a card drawn again while its player runs: the player goes, the thumbnail is drawn below)
    if (this.mediaPlayers?.current?.cardId === card.id) this.stopMediaPlayer();
    const article = slot.createEl('article', { cls: 'wh-ph-media', attr: { 'data-l2': 'media' } });
    slot.addClass('wh-ph-has-media'); // (the slot is marked: css reads it, no :has)
    this.cardEls.set(card.id, article);
    this.markCardOpenable?.(article, card);
    this.drawMediaPicture(article, card);
    const body = article.createDiv({ cls: 'wh-ph-media-body' });
    if (card.title) {
      const title = body.createEl('button', { cls: 'wh-card-title', text: card.title, attr: { type: 'button' } });
      setAct(title, 'click', { do: 'actOpenMediaNote', args: { card } });
    }
    if (card.date) body.createDiv({ cls: 'wh-card-from', text: card.date });
    this.drawMediaNotes(body, card);
    const acts = body.createDiv({ cls: 'wh-actions' });
    this.makeHomeButton(
      acts,
      { label: MEDIA_MAIN.label, style: 'solid' },
      { do: 'actToggleMediaNote', args: { acts, card } }
    );
    const more = this.makeHomeButton(
      acts,
      { label: '…', style: 'line' },
      { do: 'actToggleMediaMenu', args: { acts, card } }
    );
    more.setAttr('aria-label', 'More');
    more.setAttr('aria-haspopup', 'true');
    // (drawn again while its Note field was open: the field comes back with the words typed so far)
    const draft = this.getNoteDraft?.(card);
    if (draft !== null && draft !== undefined) this.toggleNoteField(acts, card, draft);
    return article;
  }

  // The card's last two `## Notes` lines, as a list (before the button line when there is one).
  drawMediaNotes(body, card) {
    const notes = (card.notes || []).slice(-NOTES_SHOWN);
    if (!notes.length) return null;
    const list = body.createEl('ul', { cls: 'wh-ph-notes' });
    for (const note of notes) {
      const item = list.createEl('li', { cls: 'wh-ph-note', text: note.text });
      item.createSpan({ cls: 'wh-ph-note-when', text: note.when });
    }
    // (the phone's mute line, the date, sits directly under the notes: the template's slot order)
    const date = this.isPhoneHero() ? body.querySelector(':scope > .wh-card-from') : null,
      acts = date || body.querySelector(':scope > .wh-actions');
    if (acts) body.insertBefore(list, acts);
    return list;
  }

  // A note just saved (home-card-note.ts): its line shows under the card now, not at the next refresh. The line goes on
  // the card the next draw uses (lookCards) and on the media card on screen: the one the feed holds for this id, else
  // the one the note was typed in (the feed may have drawn the card again while the note was being written).
  showCardNote(card, text: string, from: { moment: Date; article?: any }) {
    const known = this.lookCards?.get(card.id) || card;
    const notes = addCardNote(known.notes || [], text, from.moment);
    known.notes = notes;
    Object.assign(card, { notes });
    const body = [this.cardEls?.get(card.id), from.article].map(getMediaBodyOnPage).find(Boolean);
    if (!body) return;
    body.querySelector(':scope > .wh-ph-notes')?.remove();
    this.drawMediaNotes(body, known);
  }

  // The picture at its own ratio, a tap target: a clip plays, a liked video plays in the card, any other opens it.
  drawMediaPicture(article, card) {
    const pic = card.pic || {},
      url = this.plugin.imageUrl(pic.path);
    if (!url) return;
    const tap = getMediaTap(pic);
    const holder = article.createEl('button', {
      cls: 'wh-ph-media-tap',
      attr: { type: 'button', 'aria-label': TAP_LABELS[tap] }
    });
    const img = holder.createEl('img', { cls: 'wh-ph-media-pic', attr: { alt: '' } });
    // (the space is final from the first draw; a picture of another shape is cropped to it, nothing moves on arrival)
    setPicRatio(img, String(getMediaHeldRatio(pic.ratio)));
    // (the phone's picture box: 16:9, or squarer; its height is capped by css: home-phone-card.css)
    holder.style.setProperty(BOX_RATIO_VAR, String(getMediaBoxRatio(pic.ratio)));
    this.setPictureSource(img, pic.path, url);
    setAct(img, 'load', { do: 'actMediaLoaded', args: { card } });
    setAct(img, 'error', { do: 'actMediaPicFailed', args: { holder, card } });
    setAct(holder, 'click', { do: 'actMediaTap', args: { tap, card, img, pic } });
  }

  // The picture could not load (its small copy fell back to the original first): the card leaves, on the phone and the
  // desktop alike, and the feed is drawn again without it so the row closes up and its seat goes to the next card. A
  // media card is shown only when its media can be shown: never an empty frame, a grey plain card or a type post in its
  // place (the user, 2026-11-23: "if you can't show a media card, don't show the card").
  actMediaPicFailed(args: { holder: any; card: { id: string; pic?: { path?: string } } }) {
    if (args.card) getFailedPictures(this.plugin).add(getPictureKey(args.card));
    this.dropMediaCard(args.card?.id);
  }

  // The card leaves the page for this open (the view's own hidden set, as for a put-away that is not kept), and the
  // feed is drawn again once, after the draw that is running (several pictures failing together draw it once).
  dropMediaCard(cardId?: string) {
    if (!cardId || this.hidden?.has(cardId)) return;
    this.hidden.add(cardId);
    if (this.mediaDropTimer) return;
    this.mediaDropTimer = startTimeout(
      this,
      () => {
        this.mediaDropTimer = undefined;
        if (this.rest?.isConnected) this.drawFeed();
      },
      0
    );
  }

  // The picture is loaded: it keeps the ratio it was drawn at (cropped to it, never the card resized). On the board and
  // the narrow column nothing is placed again: the space is final from the first draw. On the phone only this one card
  // is placed again (never the whole feed: that was 100 to 300 ms, and it froze the scroll each time a picture
  // arrived); if the card has no slot to place, nothing is done.
  actMediaLoaded(args: { card?: { id: string } }) {
    if (this.layout !== 'phone' || !this.placePhoneOne || !args?.card) return;
    const item = this.findCardSlot(args.card);
    if (item) this.placePhoneOne(item);
  }

  actMediaTap(args: { tap: string; card: any; img: any; pic: any }, _event: unknown, holder: any) {
    if (args.tap === 'open') this.openMediaNote(args.card);
    else this.runMediaTap(holder, args);
  }

  actOpenMediaNote(args: { card: any }) {
    this.openMediaNote(args.card);
  }

  actToggleMediaNote(args: { acts: any; card: any }) {
    this.toggleMediaNote(args.acts, args.card);
  }

  actToggleMediaMenu(args: { acts: any; card: any }, _event?: unknown, button?: any) {
    this.toggleMediaMenu(args.acts, args.card, button);
  }

  // An entry of the "…" list.
  actMediaMenuItem(args: { acts: any; card: any; entry: any }) {
    this.closeMediaMenu(args.acts);
    if (args.entry.id === 'open') this.openMediaNote(args.card);
    else if (args.entry.id === 'watch') window.open(args.card.pic?.href);
    else this.runCardAction(args.card, { id: args.entry.id });
  }

  // A clip plays in the card on this tap (never before); a liked video plays in the card (playYoutube).
  runMediaTap(holder, { img, pic, card }) {
    const url = pic.video ? this.plugin.imageUrl(pic.video) : '';
    if (url) {
      const video = holder.createEl('video', {
        cls: 'wh-ph-media-pic',
        attr: { src: url, controls: '', playsinline: '', preload: 'metadata', poster: img.getAttribute('src') }
      });
      setPicRatio(video, getRatioCopy(getPicRatio(img)));
      img.replaceWith(video);
      // (the tap target gives way to the player's own controls)
      const part = holder.closest?.('.wh-l2-part');
      holder.replaceWith(...Array.from<any>(holder.childNodes));
      markPhonePicture(part); // (no tap or inset is left in the card: css reads the mark, not :has)
      // (the tap is the user's go-ahead; a browser that still refuses leaves the controls to press)
      void video.play?.()?.catch?.((error) => console.debug('Home: the clip did not start by itself', error));
      this.plugin.tutorials?.didPlayVideo(); // (a tutorial's "Tap a video's picture to play it" ticks)
    } else if (pic.href) this.playYoutube(holder, { img, pic, card });
  }

  // A liked video plays in the card: the thumbnail's tap target gives way to an embed of the same size. One player at a
  // time; it goes (and the thumbnail returns) when the card leaves the screen, is drawn again or the page closes.
  playYoutube(holder, { img, pic, card }) {
    const plan = getPlayerPlan(location.protocol, navigator.userAgent, pic.href);
    if (plan === 'open') {
      window.open(pic.href); // (not a link the embed can play: YouTube or the browser has it)
      return;
    }
    this.plugin.tutorials?.didPlayVideo(); // (a tutorial's "Tap a video's picture to play it" ticks)
    const player = holder.parentElement.createDiv({ cls: 'wh-ph-media-hold' });
    player.style.setProperty(BOX_RATIO_VAR, holder.style.getPropertyValue(BOX_RATIO_VAR) || '1.7778'); // (the same box)
    const frame = plan === 'iframe' ? this.makeEmbedFrame(player, { img, pic, card }) : null,
      host = plan === 'markdown' ? this.makeEmbedHost() : null;
    holder.replaceWith(player);
    const entry = {
      cardId: card.id,
      release: () => undefined,
      stop: () => {
        entry.release();
        frame?.remove();
        if (host) this.removeChild(host);
        player.replaceWith(holder); // (the thumbnail is still in the holder)
      }
    };
    this.getMediaPlayers().play(entry);
    entry.release = watchOutOfView(player, () => this.getMediaPlayers().stop(entry));
    if (host) void this.playYoutubeInObsidian(player, { img, pic, host, entry });
  }

  // iOS: the component Obsidian's embed renderer hangs its parts on; a child of this view, taken away with the player.
  makeEmbedHost() {
    const { Component } = require('obsidian'),
      host = new Component();
    this.addChild(host);
    return host;
  }

  // The plugin's own embed (youtube-nocookie) in the player box, sized as the thumbnail.
  makeEmbedFrame(player, { img, pic, card }) {
    const frame = player.createEl('iframe', {
      cls: 'wh-ph-media-pic',
      attr: {
        src: getEmbedUrl(pic.href),
        title: card.title || 'Video',
        allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
        allowfullscreen: '',
        referrerpolicy: 'strict-origin-when-cross-origin'
      }
    });
    setPicRatio(frame, getRatioCopy(getPicRatio(img)));
    Object.assign(frame.style, { border: '0' });
    return frame;
  }

  // iOS: Obsidian renders the embed itself (a plugin iframe gets YouTube Error 153 there). If it fails, the thumbnail
  // returns and YouTube opens, as before.
  async playYoutubeInObsidian(player, { img, pic, host, entry }) {
    const { MarkdownRenderer } = require('obsidian');
    await playWithObsidian({
      renderer: MarkdownRenderer,
      app: this.plugin.app,
      box: player,
      component: host,
      href: pic.href,
      ratio: getRatioCopy(getPicRatio(img)),
      onFail: () => {
        if (this.getMediaPlayers().current !== entry) return; // (the card has left the screen meanwhile)
        this.getMediaPlayers().stop(entry);
        window.open(pic.href);
      }
    });
  }

  getMediaPlayers() {
    if (!this.mediaPlayers) this.mediaPlayers = makePlayerKeeper();
    return this.mediaPlayers;
  }

  // The player in a card goes and its thumbnail returns (the page closes or draws again).
  stopMediaPlayer() {
    this.mediaPlayers?.stopAll();
  }

  // The Note button: the field opens inside the card above the buttons; the card's foot comes up above the keyboard.
  toggleMediaNote(acts, card) {
    this.closeMediaMenu(acts);
    const field = this.toggleNoteField(acts, card);
    if (!field) return;
    // (the phone waits for its keyboard and moves once, smoothly; the desktop keeps its direct move)
    if (this.isPhoneHero()) this.liftNoteAboveKeyboard(field, acts);
    else acts.parentElement?.scrollIntoView?.({ block: 'end' });
  }

  // The "…" list in the card's flow under the button line: the card grows, nothing is covered. Tap again to close.
  toggleMediaMenu(acts, card, button?) {
    if (this.isPhoneHero()) {
      // (the phone's list is the shared one, home-phone-menu.ts: a list in the card, over what is under it; the "..."
      // button sits in the post's header, so the card, not the words' body, is the list's host)
      const entries = getMediaMenu(card).map((entry) => ({
        label: entry.label,
        act: { do: 'actMediaMenuItem', args: { acts, card, entry } }
      }));
      const host = button?.closest?.('.wh-ph-media') || acts.parentElement;
      return this.phoneMenuToggle(host, button || acts.lastElementChild, entries);
    }
    if (this.closeMediaMenu(acts)) return;
    const body = acts.parentElement,
      menu = body.createDiv({ cls: 'wh-ph-shot-menu', attr: { role: 'menu' } });
    for (const entry of getMediaMenu(card)) {
      const item = menu.createEl('button', {
        cls: 'wh-ph-shot-item',
        text: entry.label,
        attr: { type: 'button', role: 'menuitem' }
      });
      setAct(item, 'click', { do: 'actMediaMenuItem', args: { acts, card, entry } });
    }
    this.placeLook();
    menu.scrollIntoView?.({ block: 'nearest' });
  }

  // The picture (not a clip or a video), the title and Open note: the card's note opens.
  openMediaNote(card) {
    this.openNote(card.paths?.[0] || card.actions?.find((act) => act.path)?.path);
  }

  closeMediaMenu(acts): boolean {
    const menu = acts.parentElement?.querySelector?.(':scope > .wh-ph-shot-menu');
    if (!menu) return false;
    menu.remove();
    return true;
  }
}

if (typeof module !== 'undefined')
  module.exports = {
    WorkHomeMediaCard,
    isKnownFailedPicture,
    addCardNote,
    getMediaTap,
    getMediaMenu,
    MEDIA_MAIN,
    MEDIA_MENU
  };
