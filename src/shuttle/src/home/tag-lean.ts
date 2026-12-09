// caps: none
// Shuttle: the card style each tag family leans towards on the phone feed. A LEANING, not a rule: content decides when
// the leaning cannot be met (no picture, no short text), and the fallback is always the normal card, never an empty
// frame. The table is data: edit TAG_FAMILIES to move a tag. Tags are matched lower case, without #, singular or
// plural,
// and a nested tag ("music/songs") by each of its parts.
//   getTagLean(tags) -> 'media' | 'full' | 'textbox' | 'normal': the first tag with a family decides.
//   isOwnPictureOnly(tags): a media family card shows only its own picture, never pool art (user, 2026-11-09:
//   "is this the picture for the song? no").
//   getCardLean({ tags, isQuote, hasOwnPicture, hasPoolArt, textLength }) -> the style the card is drawn in.
// Pure: no Obsidian, no DOM. Tested in Node: shuttle/test/home/tag-lean.test.js.

const { NOTE_KINDS } = require('../../../bolts/src/note-kinds/note-kinds.ts');

type Lean = 'media' | 'full' | 'textbox' | 'normal';

/** The families: media card (own picture inset), full body art, textbox (quotes, ideas). Anything else is normal. */
const TAG_FAMILIES: Record<Exclude<Lean, 'normal'>, string[]> = {
  media: [
    'song',
    'music',
    'album',
    'video',
    'video-game',
    'videogame',
    'game',
    'film',
    'movie',
    'show',
    'tv',
    'podcast',
    // (the label word of every note kind that opens a link, a liked or typed YouTube video: note-kinds.ts)
    ...Array.from(
      new Set<string>(NOTE_KINDS.filter((kind: any) => kind.getLink && kind.tag).map((kind: any) => kind.tag))
    )
  ],
  full: ['memory', 'photo', 'place', 'art', 'philosophy', 'travel'],
  textbox: ['quote', 'idea', 'thought']
};
/** A textbox-family note with a body longer than this is a normal card (a textbox holds a short thought). */
const TEXTBOX_MAX_CHARS = 400;

const getSingular = (word: string): string => word.replace(/s$/, '');
const getParts = (tag: string): string[] => {
  const clean = tag.trim().replace(/^#/, '').toLowerCase();
  return [clean, ...clean.split('/')].map(getSingular);
};

function getFamilyOf(tag: string): Lean | null {
  const parts = getParts(tag);
  for (const family of Object.keys(TAG_FAMILIES) as Array<keyof typeof TAG_FAMILIES>)
    if (TAG_FAMILIES[family].some((word) => parts.includes(word))) return family;
  return null;
}

function getTagLean(tags: readonly string[]): Lean {
  for (const tag of tags || []) {
    const family = typeof tag === 'string' ? getFamilyOf(tag) : null;
    if (family) return family;
  }
  return 'normal';
}

const isOwnPictureOnly = (tags: readonly string[]): boolean => getTagLean(tags) === 'media';

type LeanInput = {
  tags: readonly string[];
  isQuote?: boolean;
  hasOwnPicture?: boolean;
  hasPoolArt?: boolean;
  textLength?: number;
};

/** The style for one card: the tag family's leaning when the content can meet it, else the normal card. */
function getCardLean({ tags, isQuote, hasOwnPicture, hasPoolArt, textLength }: LeanInput): Lean {
  if (isQuote) return 'textbox';
  const lean = getTagLean(tags);
  if (lean === 'media') return hasOwnPicture ? 'media' : 'normal';
  if (lean === 'full') return hasOwnPicture || hasPoolArt ? 'full' : 'normal';
  if (lean === 'textbox') return (textLength || 0) <= TEXTBOX_MAX_CHARS ? 'textbox' : 'normal';
  // (a plain card with pool art was dealt it as its tide's one full art card: home-tides-art-slots.ts)
  return hasPoolArt ? 'full' : 'normal';
}

if (typeof module !== 'undefined') module.exports = { getTagLean, isOwnPictureOnly, getCardLean, TAG_FAMILIES };
