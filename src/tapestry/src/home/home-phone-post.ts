// caps: none
/* eslint-disable local/function-verb-name, no-param-reassign --
   every method of this mixin starts with `phonePost`, so no name collides with another slice of the Home view. */
// Tapestry (view): Home, the phone's card as a post (spec tag-accounts-posts.md, 2026-11-09). Every phone card gets ONE
// header row in place of the label pill: the account name at the left (the display face in ochre; Inter when it has a
// digit) and the card's own "..." button at the right (moved up from the button row, same act; no date anywhere in the
// header, none moved elsewhere). No avatar of any kind. A card with a picture is a PHOTO post: its picture sits
// inset in its own frame (16 px corners, css) right under the header, and under the picture a calm tonal tile, so the
// frame is never blank when the picture is missing or fails. A card without is a TYPE post: the words are the media.
// An art part (a wordless picture tile, a picture-only card) is not a post and is left alone; so is the "One note or
// two?" card, whose two full-width rows have no room for an inset picture (its picture stays behind it). One small
// move (css, home-phone-post.css): the name rolls slot-style when a card's account changes on a redraw. The "..." and
// the picture have no motion. Phone only. The decisions are pure: home-phone-post-rules.ts.
// Tested in Node: tapestry/test/home/home-phone-post.test.js.
const { getPartKey } = require('./home-flip.ts');
const { getPhoneLean, FULL_LABELS } = require('./home-phone-lean-rules.ts');
const { rollLine } = require('./home-roll-view.ts');
const { getHeaderModel, getHeaderPadRight, getNameRoll } = require('./home-phone-post-rules.ts');
const MORE_BUTTON =
  ':scope > .wh-actions > button[aria-haspopup], :scope > .wh-ph-media-body > .wh-actions > button[aria-haspopup]';

const own = (parent: any, selector: string): any => parent.querySelector(':scope > ' + selector);
const NO_INSET_LISTS = ['twonotes'];

type Kind = { isMedia: boolean; isShot: boolean; isFree?: boolean };

class HomePhonePost {
  [member: string]: any;

  // The header row and the picture's inset, once per drawn card (called from phoneCardBuild, before the slots).
  phonePostBuild(item: any, article: any, kind: Kind) {
    if (item.part?.source?.kind === 'tile') return; // (an art part is no post)
    const head = own(article, '.wh-card-head'),
      model = this.phonePostModel(item, head);
    article.classList.add('wh-ph-post');
    const header = this.phonePostHeader(item, article, { model, kind });
    this.phonePostTrim(head, model);
    const isPhoto = this.phonePostPicture(item, article, { header, kind });
    article.classList.add(isPhoto ? 'wh-ph-photo' : 'wh-ph-type');
    if (isPhoto) article.dataset.phPhoto = '1';
  }

  // The picture of a post: inset under the header (true then), except for a list card, the screenshot card (it keeps
  // its own thumbnail row) and a full body card, whose picture stays behind its words; the leaning's look is set here.
  phonePostPicture(item: any, article: any, { header, kind }: { header: any; kind: Kind }) {
    const isList = NO_INSET_LISTS.includes(this.phoneRowsSpec?.(item)?.kind),
      lean = this.phonePostLean(item.part),
      isFull = !!lean?.isFullBleed && item.el.classList.contains('wh-l2-arted');
    this.phonePostStyle(item.el, { article, lean, isFull });
    return !isList && !kind.isShot && !isFull && this.phonePostInset(item, article, { header, kind });
  }

  // The style the card's tags lean to (home-phone-lean-rules.ts); null for a card that is not a note of the scroll.
  phonePostLean(part: any) {
    const card = this.lookCards && part?.source ? this.lookCards.get(part.source.cardId) : null;
    if (card && card.type === 'forgotten') return getPhoneLean(card);
    return this.phonePostLeanOnArt(part, card);
  }

  // Look back and Thin notes, drawn from a card or empty (a slot with only its label): the spare picture behind the
  // card is their picture.
  phonePostLeanOnArt(part: any, card: any) {
    const pic = part?.art ? this.lookCards.get(part.art.cardId)?.pic : undefined;
    if (card) return ['recap', 'thin'].includes(card.type) ? getPhoneLean({ ...card, pic }) : null;
    const label = part?.source?.kind === 'empty' ? part.source.label : '';
    return FULL_LABELS.includes(label) ? getPhoneLean({ label, pic }) : null;
  }

  // Whether a card's own or stand-in picture is drawn at all: a note of the scroll by its leaning, any other card as
  // before (a song, video or film card shows its own picture or none).
  phonePostArtShown(card: any): boolean {
    return card.type === 'forgotten' && this.layout === 'phone' ? getPhoneLean(card).isArtShown : !card.ownPictureOnly;
  }

  // The leaning's look: a full body card is marked (its picture stays behind the words), a text box card takes the
  // bright text box tone of the Runner Motif.
  phonePostStyle(part: any, { article, lean, isFull }: { article: any; lean: any; isFull: boolean }) {
    if (isFull) article.classList.add('wh-ph-full');
    if (!lean?.isTextBox) return;
    part.classList.remove('wh-l2-t-s2');
    part.classList.add('wh-l2-t-stone');
    article.classList.add('wh-ph-textbox');
  }

  // What the header says for this slot: its data card's account, else its pill's kind name.
  phonePostModel(item: any, head: any) {
    const source = item.part?.source,
      card = this.lookCards && source ? this.lookCards.get(source.cardId) : null,
      chip = (head?.querySelector('.wh-chip')?.textContent || '').trim();
    return getHeaderModel({ card, chip });
  }

  // A kind label's details fold into the mute line.
  phonePostTrim(head: any, model: any) {
    if (model.fold && head) this.phonePostFold(head, model.fold);
  }

  // The rest of a kind label ("one note or two?") joins the front of the card's "From ..." line, which folds into the
  // card's one mute line.
  phonePostFold(head: any, rest: string) {
    const from = head.querySelector('.wh-card-from') || head.createSpan({ cls: 'wh-card-from' });
    from.textContent = from.textContent ? rest + ' · ' + from.textContent : rest;
  }

  // The row: the name (it rolls when it changed since this card was last drawn); the "..." joins it later.
  phonePostHeader(item: any, article: any, { model, kind }: { model: any; kind: Kind }) {
    const header = article.createDiv({ cls: 'wh-ph-post-head' + (model.isPlain ? ' wh-ph-plain' : '') }),
      name = header.createDiv({ cls: 'wh-ph-post-name', text: model.name });
    article.insertBefore(header, article.firstChild);
    const pad = getHeaderPadRight({
      role: item.el.classList.contains('wh-ph-lower') ? 'lower' : '',
      isPair: !!kind.isFree
    });
    if (pad) header.style.paddingRight = pad + 'px';
    const key = getPartKey(item),
      names = this.phonePostNames || (this.phonePostNames = new Map<string, string>()),
      was = getNameRoll(names.get(key), model.name);
    names.set(key, model.name);
    if (was !== null) rollLine(name, model.name, was);
    return header;
  }

  // The card's "..." button moves from its button row up to the right end of the header (once the card is built): the
  // same element, so its act, its label and its list are unchanged. A row it leaves empty goes.
  phonePostMoveMore(article: any) {
    const header = own(article, '.wh-ph-post-head'),
      more = header && article.querySelector(MORE_BUTTON);
    if (!more) return;
    const row = more.parentElement;
    header.append(more);
    if (!row.children.length) row.remove();
  }

  // A card with a picture: its frame moves into the card under the header and wears the tonal tile; true then.
  phonePostInset(item: any, article: any, { header, kind }: { header: any; kind: Kind }) {
    const part = item.el;
    let frame: any = null;
    if (kind.isMedia) {
      frame = own(article, '.wh-ph-media-tap') || own(article, '.wh-ph-media-hold');
      if (!frame) return false; // (a media card with no picture of its own is text only: no empty frame)
    } else if (part.classList.contains('wh-l2-arted')) frame = own(part, '.wh-pic-frame');
    if (!frame) return false;
    article.insertBefore(frame, header.nextSibling);
    frame.classList.add('wh-ph-inset');
    frame.prepend(frame.createDiv({ cls: 'wh-ph-tile', attr: { 'aria-hidden': 'true' } })); // (under the picture)
    return true;
  }

  // A media picture that failed to load: its whole frame goes (tile too) and the card is a type post.
  phonePostNoPicture(holder: any) {
    const article = holder.closest?.('.wh-ph-post');
    holder.remove();
    if (!article) return;
    article.classList.remove('wh-ph-photo');
    article.classList.add('wh-ph-type');
    delete article.dataset.phPhoto;
  }
}

if (typeof module !== 'undefined') module.exports = { HomePhonePost };
