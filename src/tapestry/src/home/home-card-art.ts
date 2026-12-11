// caps: notes-read
// Tapestry (view): Home, Look 2: one card's own picture, place and glyph, set right on the card (user, 2026-11-07:
// "click some setting button on an image card, and drag and position it right in the card, vs guessing in the settings
// menu"). A slot with a picture or a glyph gets a small ⚙ button (shown on hover), placed by its shape
// (home-card-art-spot.ts); so does the hero's picture window. It opens an edit layer over that card: drag the picture
// to place it, the wheel or − / + to zoom, "Picture…" to choose which image goes there, a glyph list (cards only),
// "Automatic" to clear the card, "Done" to save (Escape cancels). A card saves in settings.cardArt by slot id
// (shuttle/src/look/card-art.ts); the hero saves its own picture (img, ownImage) and that picture's placement.
// Tested in Node: tapestry/test/home/home-card-art.test.js.
import type { HomeCardPartState, HomeCardArtDraft as Draft } from './home-view-state';
const { getCardLabelBoxes } = require('./home-card-label-box.ts');
const {
  getCardArtKey,
  getCardArtLegacyId,
  getCardArtOf,
  getCardArtWith,
  getCardArtWithout,
  getDraggedPoint,
  getDraggedGlyph
} = require('../../../shuttle/src/look/card-art.ts');
const { setGlyphPlace } = require('./home-look-glyph.ts');
const { syncPartClip } = require('./home-look-part-clip.ts');
const { drawOverflowDots } = require('./home-overflow-dots-icon.ts');
const { setPicturePosition } = require('../art/picture-position.ts');
const { markSlotPicture } = require('./home-seat-marks.ts');
const { markHeroPicture } = require('./home-hero-marks.ts');
const { LOOK_SYMBOL_NAMES } = require('../art/look-symbols.ts');
const { getPlacementsWith } = require('../../../shuttle/src/look/picture-placement.ts');
const { getArtButtonSpot, hasCardArt } = require('./home-card-art-spot.ts');
const { setAct } = require('./home-acts.ts');

const ZOOM_MIN = 100;
const ZOOM_MAX = 300;
const ZOOM_STEP = 10;
const MIDDLE = 50;
const ART_KEY = 'card'; // (setPicturePosition reads a placements map; the card's own point goes in under this key)
const HERO_ID = 'hero';

/** A card's picture edit opens or ends: the card (slot), the page root and, for the hero, its pin carry the mark the
 * css reads (it used to be :has(.tp-l2-editing) on the page and on the pin). */
function markCardEditing(root, slot, edit: { isHero: boolean; isOn: boolean }): void {
  slot.toggleClass('wh-l2-editing', edit.isOn);
  syncPartClip(slot); // (the seat's cut is lifted while its picture is edited: home-look-part-clip.ts)
  root?.toggleClass('wh-art-editing', edit.isOn);
  if (edit.isHero) slot.parentElement?.toggleClass('wh-hero-editing', edit.isOn);
}
const PICTURE_IMGS = '.wh-pic-img, .wh-own-img'; // (a slot's picture, or the hero's own picture)
const GLYPH_GRAB = 12; // (px round the glyph's lines that still grab the glyph, not the picture)

interface WorkHomeCardArt extends HomeCardPartState {}
class WorkHomeCardArt {
  /** The card's own picture and place, drawn over the automatic ones, and its ⚙ (called after the slot is drawn). */
  applyCardArt(slot, part) {
    this.drawCardArtButton(slot, part);
    const entry = this.getPartArt(part);
    if (entry.path) this.setCardPicture(slot, entry.path);
    slot.toggleClass('wh-l2-own-art', !!entry.path);
    const img = slot.querySelector('.wh-pic-img');
    if (img && entry.x !== undefined) this.setCardPoint(img, entry);
    markSlotPicture(slot); // (the slot's picture, drawn or not: css reads the mark, not :has)
  }

  /** @returns the key this slot's choice is saved under: the note its card holds (so the choice follows the card), else
   *  the slot id (a today tile, the hero) */
  getArtKeyOf(part): string {
    const cardId = part.source && part.source.cardId,
      card = cardId && this.lookCards ? this.lookCards.get(cardId) : null;
    return getCardArtKey(part.id, card);
  }

  /** @returns what is set on this slot's card (the open edit's draft, else the saved settings; {} when nothing) */
  getPartArt(part) {
    return this.getLiveCardArt(this.getArtKeyOf(part), getCardArtLegacyId(part.id));
  }

  /** @returns what is set on this card: the open edit's draft for the card being edited, else the saved settings
   *  (legacyId: the old slot id to read when the key has nothing yet) */
  getLiveCardArt(cardId: string, legacyId = '') {
    const draft: Draft | null = this.cardArtDraft;
    if (draft && draft.id === cardId) return draft.entry;
    return getCardArtOf(this.plugin.settings.cardArt, cardId, legacyId);
  }

  // The chosen picture: the slot's own img gets the new file, or a slot with none gets a picture frame of its own.
  setCardPicture(slot, path: string) {
    const url = this.plugin.imageUrl(path);
    if (!url) return;
    let img = slot.querySelector('.wh-pic-img');
    if (!img) {
      const frame = slot.createDiv({ cls: 'wh-pic-frame' });
      slot.prepend(frame);
      img = frame.createEl('img', { cls: 'wh-pic-img', attr: { alt: '' } });
      slot.addClass('wh-l2-arted');
    }
    if (img.getAttribute('data-source') !== path) {
      img.setAttribute('data-source', path);
      this.setPictureSource(img, path, url);
    }
    slot.removeClass('wh-l2-noart');
    markSlotPicture(slot);
  }

  /** @returns the slot's drawn glyph (not the lead picture's frame), or null */
  getCardGlyphEl(slot) {
    return slot.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)');
  }

  /** True when the pointer is on the glyph's lines (with a margin to grab thin ones), or the card has no picture
   *  to move. */
  isOnGlyph(slot, event): boolean {
    const glyph = this.getCardGlyphEl(slot);
    if (!glyph) return false;
    if (!slot.querySelector(PICTURE_IMGS)) return true;
    const shapes = glyph.querySelectorAll('path, circle, ellipse, line, polyline, polygon, rect, text');
    return Array.from<Element>(shapes).some((shape) => {
      const box = shape.getBoundingClientRect();
      return (
        event.clientX >= box.left - GLYPH_GRAB &&
        event.clientX <= box.right + GLYPH_GRAB &&
        event.clientY >= box.top - GLYPH_GRAB &&
        event.clientY <= box.bottom + GLYPH_GRAB
      );
    });
  }

  setCardPoint(img, entry) {
    const point = { x: entry.x ?? MIDDLE, y: entry.y ?? MIDDLE, zoom: entry.zoom };
    setPicturePosition(img, ART_KEY, { picturePlacement: { [ART_KEY]: point } });
  }

  /** The ⚙ button on the slot (hover shows it; the keyboard reaches it); placeCardArtButtons puts it in its spot. */
  drawCardArtButton(slot, part) {
    this.makeArtButton(slot, 'Picture and glyph for this card', {
      do: 'actOpenCardArt',
      args: { slot, part }
    });
  }

  // The act of a card's ⋯ button. (The click stops here: the card under it has an act of its own.)
  actOpenCardArt(args: { slot: any; part: any }, event: any) {
    event.preventDefault();
    event.stopPropagation();
    this.openCardArt(args.slot, args.part);
  }

  /** The hero's ⚙ sits on the hero itself (the picture window is hidden on the landing): it folds the hero so the
   *  picture shows, then opens the edit layer on the picture window. Called once the hero is drawn. */
  drawHeroArtButton(win) {
    const pin = win && win.parentElement;
    if (!pin) return;
    this.makeArtButton(pin, 'Picture for the top of Home', () => {
      // (as the scroll cue: at the very top the hero would unfold again, so the page goes to the feed under it)
      if (this.scrollToFeed) this.scrollToFeed();
      this.openCardArt(win, { id: HERO_ID });
    }).addClass('wh-hero-artbtn');
  }

  // `open` is an act in the feed (a kept feed stays clickable); the hero's button (not kept) may pass a function.
  makeArtButton(host, label: string, open: (() => void) | { do: string; args?: any }) {
    const button = host.createEl('button', {
      cls: 'wh-l2-artbtn',
      attr: { type: 'button', 'aria-label': label, title: label }
    });
    drawOverflowDots(button); // (three dots, not a gear: user, 2026-11-08)
    if (typeof open !== 'function') {
      setAct(button, 'click', open);
      return button;
    }
    const onClick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      open();
    };
    if (this.registerDomEvent) this.registerDomEvent(button, 'click', onClick);
    else button.addEventListener('click', onClick);
    return button;
  }

  /** After the slots are placed: a ⚙ only on a slot with a picture, a glyph or a saved choice, and in the spot its
   *  shape leaves free (the neighbours laid over it count). The phone and the narrow column skip the neighbours. */
  placeCardArtButtons(todayRows: { key: string; parts: any[] }[], isFlow = false, items = this.lookParts || []) {
    // (the scroll's rows too: without their places their ⋯ fell back to the top left)
    const rows = [...todayRows, ...(this.tideRows || [])];
    for (const item of items) {
      const { el, part } = item,
        button = el.querySelector(':scope > .wh-l2-artbtn');
      if (!button) continue;
      const hasArt = hasCardArt({
        hasPicture: !!el.querySelector('.wh-pic-img'),
        symbol: el.querySelector(':scope > .wh-l2-sym:not(.wh-l2-frame)') ? 'drawn' : '',
        entry: getCardArtOf(this.plugin.settings.cardArt, this.getArtKeyOf(part), getCardArtLegacyId(part.id))
      });
      el.toggleClass('wh-l2-artable', hasArt);
      const placed = rows.find((row) => row.key === item.row)?.parts.find((candidate) => candidate.id === part.id);
      if (!hasArt || !placed) continue;
      const shape = { w: el.offsetWidth, h: el.offsetHeight, r: placed.r, clip: placed.clip, bite: placed.bite };
      const blocked = isFlow ? [] : [...this.getCardArtNeighbours(item), ...getCardLabelBoxes(el)];
      const spot = getArtButtonSpot(shape, blocked, { isRightOnly: this.isPhoneHero() }); // phone: ⋯ on the right
      button.style.left = spot.x + 'px';
      button.style.top = spot.y + 'px';
    }
    this.placeSamplePills(items); // (each "Sample" stamp in the first free top corner: home-look-pill.ts)
  }

  // The later PLACED slots of the same stage (they paint over this one), in this slot's own px, taken from where the
  // slots really are on the page. A slot not placed yet (the tides place their slots a stage at a time; placing sets
  // its left) sits at the same top left as this one: three of them said they lay over a wide quiet tile, and its gate
  // was moved 117 px sideways for them. (A slot in the one-column flow has no left and nothing laid over it.)
  getCardArtNeighbours(item) {
    const own = item.el,
      index = this.lookParts.indexOf(item),
      frame = own.getBoundingClientRect(),
      scale = frame.width / own.offsetWidth || 1;
    return this.lookParts
      .filter((other, position) => position > index && other.stage === item.stage && other.el.style.left !== '')
      .map((other) => {
        const box = other.el.getBoundingClientRect();
        return {
          x: (box.left - frame.left) / scale,
          y: (box.top - frame.top) / scale,
          w: other.el.offsetWidth,
          h: other.el.offsetHeight
        };
      });
  }

  openCardArt(slot, part) {
    const old: Draft | null = this.cardArtDraft;
    if (old) {
      // (one card at a time: the other card's edit is dropped unsaved)
      markCardEditing(this.root, old.slot, { isHero: old.isHero, isOn: false });
      old.slot.querySelector('.wh-l2-artedit')?.remove();
    }
    const isHero = part.id === HERO_ID;
    const key = this.getArtKeyOf(part),
      legacyId = getCardArtLegacyId(part.id);
    const entry = isHero ? this.getHeroArt() : { ...getCardArtOf(this.plugin.settings.cardArt, key, legacyId) };
    this.cardArtDraft = { id: key, legacyId, slot, part, entry, isHero };
    markCardEditing(this.root, slot, { isHero, isOn: true });
    const layer = slot.createDiv({ cls: 'wh-l2-artedit', attr: { tabindex: '0', role: 'application' } });
    layer.setAttribute(
      'aria-label',
      part.id === HERO_ID
        ? 'Drag to place the picture. Wheel to zoom. Escape to cancel.'
        : 'Drag the picture, or the glyph, to place it. Wheel to zoom. Escape to cancel.'
    );
    this.bindCardDrag(layer, slot);
    this.drawCardArtBar(layer);
    layer.focus({ preventScroll: true });
  }

  // Drag the picture with the pointer; the wheel zooms; Escape cancels, Enter saves.
  bindCardDrag(layer, slot) {
    let start = null;
    layer.addEventListener('pointerdown', (event) => {
      if (event.target.closest && event.target.closest('.wh-l2-artbar')) return;
      event.preventDefault();
      const entry = this.cardArtDraft.entry;
      // (on the glyph: the glyph moves; anywhere else: the picture)
      const isGlyph = !this.cardArtDraft.isHero && this.isOnGlyph(slot, event);
      start = {
        x: event.clientX,
        y: event.clientY,
        isGlyph,
        point: { x: entry.x ?? MIDDLE, y: entry.y ?? MIDDLE },
        glyph: { gx: entry.gx ?? 0, gy: entry.gy ?? 0 }
      };
      if (layer.setPointerCapture && event.pointerId !== undefined) layer.setPointerCapture(event.pointerId);
      layer.addClass('is-dragging');
    });
    layer.addEventListener('pointermove', (event) => {
      if (!start) return;
      const box = slot.getBoundingClientRect();
      const move = { dx: event.clientX - start.x, dy: event.clientY - start.y };
      const size = { width: box.width, height: box.height };
      if (start.isGlyph) this.updateGlyphDraft(getDraggedGlyph(start.glyph, move, size));
      else this.updateCardDraft(getDraggedPoint(start.point, move, size));
    });
    // (the pointer shows which one a drag would move)
    layer.addEventListener('pointermove', (event) => {
      if (!start) layer.toggleClass('is-on-glyph', !this.cardArtDraft?.isHero && this.isOnGlyph(slot, event));
    });
    const stop = () => {
      start = null;
      layer.removeClass('is-dragging');
    };
    layer.addEventListener('pointerup', stop);
    layer.addEventListener('pointercancel', stop);
    layer.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.setCardZoom(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
    });
    layer.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeCardArt(false);
      else if (event.key === 'Enter' && event.target === layer) void this.closeCardArt(true);
    });
  }

  drawCardArtBar(layer) {
    const toolbar = layer.createDiv({ cls: 'wh-l2-artbar' });
    const add = (text, run, cls = '') => {
      const button = toolbar.createEl('button', { cls: 'wh-l2-artbar-btn ' + cls, text, attr: { type: 'button' } });
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        run();
      });
      return button;
    };
    add('Picture…', () => this.chooseCardPicture());
    if (!this.cardArtDraft.isHero) this.drawGlyphList(toolbar); // (the hero has no glyph)
    add('−', () => this.setCardZoom(-ZOOM_STEP), 'wh-l2-artbar-zoom');
    add('+', () => this.setCardZoom(ZOOM_STEP), 'wh-l2-artbar-zoom');
    add('Automatic', () => this.resetCardArt());
    add('Cancel', () => this.closeCardArt(false));
    add('Done', () => void this.closeCardArt(true), 'mod-cta');
  }

  drawGlyphList(toolbar) {
    const list = toolbar.createEl('select', { cls: 'wh-l2-artbar-glyph', attr: { 'aria-label': 'Glyph' } });
    const choices = [
      ['', 'Glyph: automatic'],
      ['none', 'No glyph']
    ].concat(LOOK_SYMBOL_NAMES.map((name) => [name, 'Glyph: ' + name]));
    for (const [value, text] of choices) list.createEl('option', { text, attr: { value } });
    list.value = this.cardArtDraft.entry.glyph || '';
    list.addEventListener('pointerdown', (event) => event.stopPropagation());
    list.addEventListener('change', () => {
      const draft = this.cardArtDraft;
      if (list.value) draft.entry.glyph = list.value;
      else delete draft.entry.glyph;
      this.drawCardLines();
    });
  }

  // The image picker (the vault's images as a grid): the chosen file shows in the card at once.
  chooseCardPicture() {
    const { WhImagePicker } = require('../settings/image-picker.ts');
    new WhImagePicker(this.app, (file) => {
      const draft = this.cardArtDraft;
      if (!draft) return;
      draft.entry.path = file.path;
      if (draft.isHero) this.setHeroPicture(file.path);
      else {
        this.setCardPicture(draft.slot, file.path);
        draft.slot.addClass('wh-l2-own-art');
      }
      this.updateCardDraft({});
    }).open();
  }

  updateCardDraft(point: { x?: number; y?: number }) {
    const draft: Draft = this.cardArtDraft;
    if (!draft) return;
    Object.assign(draft.entry, point);
    const img = draft.slot.querySelector(PICTURE_IMGS);
    if (img) this.setCardPoint(img, draft.entry);
  }

  updateGlyphDraft(offset: { gx: number; gy: number }) {
    const draft: Draft = this.cardArtDraft;
    if (!draft) return;
    Object.assign(draft.entry, offset);
    const glyph = this.getCardGlyphEl(draft.slot);
    if (glyph) setGlyphPlace(glyph, draft.entry);
  }

  // ---------- the hero ----------
  /** The hero's picture as a draft: its own image (when it has one) and that image's saved place. */
  getHeroArt() {
    const settings = this.plugin.settings,
      path = settings.img === 'own' ? settings.ownImage : '';
    if (!path) return {};
    const point = (settings.picturePlacement || {})[path] || {};
    return { path, ...point };
  }

  // The chosen picture shows in the hero window at once (the draft's place on it).
  setHeroPicture(path: string) {
    const url = this.plugin.imageUrl(path);
    if (!url || !this.artLayer) return;
    this.artLayer.empty();
    this.drawOwnImage(this.artLayer, url, path);
    markHeroPicture(this.artLayer);
  }

  async saveHeroArt(entry: Record<string, any>) {
    const settings = this.plugin.settings;
    if (entry.path) {
      settings.img = 'own';
      settings.ownImage = entry.path;
      if (entry.x !== undefined)
        settings.picturePlacement = getPlacementsWith(settings.picturePlacement, entry.path, {
          x: entry.x,
          y: entry.y ?? MIDDLE,
          zoom: entry.zoom
        });
    }
    await this.plugin.saveSettings();
  }

  // "Automatic" on the hero: back to the palette's plain colour (the picture's place is kept for its return).
  async resetHeroArt() {
    this.plugin.settings.img = 'plain';
    await this.plugin.saveSettings();
  }

  // The hero's edit is over: its layer goes and the picture is painted again from settings.
  endHeroEdit(slot) {
    markCardEditing(this.root, slot, { isHero: true, isOn: false });
    slot.querySelector('.wh-l2-artedit')?.remove();
    if (this.applyLook) this.applyLook();
  }

  setCardZoom(step: number) {
    const draft: Draft = this.cardArtDraft;
    if (!draft) return;
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (draft.entry.zoom || ZOOM_MIN) + step));
    draft.entry.zoom = zoom;
    this.updateCardDraft({ x: draft.entry.x ?? MIDDLE, y: draft.entry.y ?? MIDDLE });
  }

  drawCardLines() {
    if (this.placeLook) this.placeLook();
  }

  async resetCardArt() {
    const draft: Draft = this.cardArtDraft;
    if (!draft) return;
    this.cardArtDraft = null;
    if (draft.isHero) {
      await this.resetHeroArt();
      this.endHeroEdit(draft.slot);
      return;
    }
    let map = getCardArtWithout(this.plugin.settings.cardArt, draft.id);
    if (draft.legacyId) map = getCardArtWithout(map, draft.legacyId); // (the old slot choice too: it would return)
    this.plugin.settings.cardArt = map;
    await this.plugin.saveSettings();
    markCardEditing(this.root, draft.slot, { isHero: false, isOn: false });
    this.drawFeed();
  }

  /** @param isSave true: keep the draft in settings; false: drop it. Either way the feed is drawn again. */
  async closeCardArt(isSave: boolean) {
    const draft: Draft = this.cardArtDraft;
    if (!draft) return;
    this.cardArtDraft = null;
    if (draft.isHero) {
      if (isSave) await this.saveHeroArt(draft.entry);
      this.endHeroEdit(draft.slot);
      return;
    }
    if (isSave) {
      const patch = {
        path: undefined,
        glyph: undefined,
        x: undefined,
        y: undefined,
        zoom: undefined,
        gx: undefined,
        gy: undefined,
        ...draft.entry
      };
      this.plugin.settings.cardArt = getCardArtWith(this.plugin.settings.cardArt, draft.id, patch);
      await this.plugin.saveSettings();
    }
    markCardEditing(this.root, draft.slot, { isHero: false, isOn: false });
    this.drawFeed();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeCardArt, markCardEditing };
