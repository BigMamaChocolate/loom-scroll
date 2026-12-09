// caps: none
// Tapestry (view): Home, Look 2: what the feed's zone buttons and pictures do, as acts (data on the element,
// run by the feed's one listener on the current view, home-acts.ts). The elements are drawn in home-look-rows.ts.
// Tested in Node: tapestry/test/home/home-acts-converted.test.js.

import type { HomeLookPartState } from './home-view-state';
const { fitLookSlot } = require('./home-look-refit.ts');
const { markSlotPicture } = require('./home-seat-marks.ts');
const { showPicture } = require('./home-picture-wait.ts');
const { markFadeHost } = require('./home-fade-host.ts');

/** A picture whose shorter side is under this is too small to fill a window (it would be a blur). */
const MIN_ART_PX = 120;
const OWN_ART = 'wh-l2-own-art'; // (a slot whose picture the user chose: home-card-art.ts)
const RETRIED = 'data-own-retried';

/** Whether a loaded picture is too small to stand in a window. */
const isTinyArt = (img: HTMLImageElement): boolean => Math.min(img.naturalWidth, img.naturalHeight) < MIN_ART_PX;

interface HomeLookActs extends HomeLookPartState {}
class HomeLookActs {
  // The picture failed or is too small: an Art folder picture hands its slot the next picture of the pool (home-art-
  // retry.ts); with none left, or for any other picture, the slot becomes a tonal card with its motif.
  actDropArt(args: { slot: any }, _event: unknown, img: HTMLImageElement) {
    // (a picture the user chose is theirs: never swapped for another; a failed load is tried once more, since the
    // file may only be slow, and the choice stays saved either way)
    if (args.slot.classList.contains(OWN_ART)) {
      if (img.getAttribute(RETRIED)) return this.dropOwnArt(args.slot, img);
      img.setAttribute(RETRIED, 'true');
      showPicture(img, img.getAttribute('src') || '', { shouldListen: true, isWatched: true });
      return;
    }
    if (this.replaceArt?.(img)) return;
    this.dropOwnArt(args.slot, img);
  }

  // This draw only: the saved choice is untouched, so the next draw shows the picture again. On the board only the
  // slot is placed and fitted again (home-look-refit.ts fitLookSlot); a column and the phone place the page.
  dropOwnArt(slot: any, img: HTMLImageElement) {
    img.remove();
    markFadeHost(img); // (its frame stops wearing the fade class with it)
    markSlotPicture(slot);
    slot.classList.add('wh-l2-noart');
    if (!fitLookSlot(this, slot)) this.placeLook();
  }

  // A picture that failed to load, drawn in a seat: it goes, and the seat's picture mark follows (css reads the mark).
  actRemovePicture(_args: unknown, _event: unknown, img: HTMLImageElement) {
    const seat = img.closest?.('.wh-l2-part');
    img.remove();
    markFadeHost(img); // (its frame stops wearing the fade class with it)
    markSlotPicture(seat);
  }

  // (a tiny picture the user chose is kept: they saw it and picked it)
  actDropTinyArt(args: { slot: any }, event: unknown, img: HTMLImageElement) {
    if (args.slot.classList.contains(OWN_ART)) return;
    if (isTinyArt(img)) this.actDropArt(args, event, img);
  }

  // Later, Never and Got it on a zone card close its slot for this view. On the phone the card folds shut first and the
  // cards below slide up (home-card-close.ts); the slot is closed after the fold.
  actCloseSlot(args: { name: string; how?: string }, _event?: unknown, button?: any) {
    this.plugin.tutorials?.didPutCardAway(args.how); // (Later or Never ticks the tutorial; Got it passes nothing)
    const closing = this.phoneCloseSlot?.(button),
      close = () => {
        this.lookGone.add(args.name);
        this.drawFeed();
      };
    if (closing) closing.done.then(() => this.phoneFlipAround(close));
    else close();
  }

  // Later and Never on a zone close the slot for this view; on an AI-Off tag zone (`tagged`) they edit the note first
  // (loom-later, #loom/never), so the zone is not drawn from it again (actTagAway below).
  drawZoneQuiet(acts: any, zone: string, tagged: any) {
    for (const how of ['later', 'never'])
      this.makeHomeButton(
        acts,
        { label: how === 'later' ? 'Later' : 'Never', style: 'quiet' },
        tagged && this.plugin.tagEdit
          ? { do: 'actTagAway', args: { name: zone, how, tagged } }
          : { do: 'actCloseSlot', args: { name: zone, how } }
      );
  }

  // Since you looked: Got it; a tag card of the AI-Off Home names its note, so Open note comes first.
  drawSinceActs(acts: any, since: { path?: string }) {
    if (since.path)
      this.makeHomeButton(
        acts,
        { label: 'Open note', style: 'solid' },
        { do: 'actOpenNote', args: { target: since.path } }
      );
    // (on the phone the list stops at three rows with no "See all", so a lone Got it is the row's solid button itself)
    const isSolid = !since.path && this.isPhoneHero();
    this.makeHomeButton(acts, { label: 'Got it', style: isSolid ? 'solid' : 'quiet' }, { do: 'actGotIt' });
  }

  // Later or Never on an AI-Off tag zone: the note is edited, then the slot closes as it always did.
  async actTagAway(args: { name: string; how: string; tagged: any }, _event?: unknown, button?: any) {
    await this.plugin.tagEdit(args.tagged, args.how);
    this.actCloseSlot({ name: args.name, how: args.how }, undefined, button);
  }

  actGotIt(_args?: unknown, _event?: unknown, button?: any) {
    this.plugin.markSeen();
    this.actCloseSlot({ name: 'since' }, undefined, button);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookActs, isTinyArt, MIN_ART_PX };
