// caps: none
// Bolts (pure): the one list of how filed notes show on Home ("note kinds"). A note's front matter says which kind
// it is; the scroll job (forgotten.js), the scroll mapper (forgotten-map.ts), the feed pictures pass
// (feed-pics-map.ts) and the tag leaning (tag-lean.ts) read this list, so a source whose notes show as their own
// kind adds one row here.
// NoteKind: { id, isIt(props), tag? (the card's label word), getLink?(props) (the watch link a tap opens),
//   getPicture?(props) (a picture that is not in the vault: its web address), pictureLooksLike? (a picture address
//   the card keeps as it is, not a vault file), isPictureCard? (a card whose picture belongs to the scroll only:
//   today's cards lend it none) }
// NOTE_KINDS in order (the first that isIt wins): photo, clip (one row per media kind of the intake table), a liked
// YouTube note (`site: youtube`), a typed YouTube link (`youtube:` alone; only where the host turns typed videos on).
// getNoteKind(props, { isTyped }) -> the kind of a note, or null; getIsPictureCard(props) -> whether the note is one
// of the picture cards. Tested in Node (test/note-kinds/note-kinds.test.js).
const { MEDIA_KINDS } = require('../intake-types/intake-types.ts');
const { getTypedVideoId, getTypedThumbnail, getTypedWatchUrl } = require('../youtube-typed-link/youtube-typed-link.ts');

type NoteProps = Record<string, any> | null | undefined;
type NoteKind = {
  id: string;
  isIt(props: NoteProps): boolean;
  tag?: string;
  getLink?(props: NoteProps): string;
  getPicture?(props: NoteProps): string;
  pictureLooksLike?: RegExp;
  isPictureCard?: true;
};

const TYPED_ID = 'youtube-typed';
const YOUTUBE_WATCH = 'https://www.youtube.com/watch?v=';
const YOUTUBE_THUMBNAIL = /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/mqdefault\.jpg$/;

const MEDIA_ROWS: NoteKind[] = MEDIA_KINDS.map((kind: string) => ({
  id: kind,
  isIt: (props: NoteProps) => !!props && props.type === kind,
  tag: kind,
  isPictureCard: true as const
}));

const YOUTUBE_ROWS: NoteKind[] = [
  {
    id: 'youtube',
    isIt: (props: NoteProps) => !!props && props.site === 'youtube' && !!props.youtube,
    tag: 'youtube',
    getLink: (props: NoteProps) =>
      String((props && props.url) || '').trim() || YOUTUBE_WATCH + String(props && props.youtube).trim(),
    isPictureCard: true
  },
  {
    id: TYPED_ID,
    isIt: (props: NoteProps) => !!getTypedVideoId(props && props.youtube),
    tag: 'youtube',
    getLink: (props: NoteProps) => getTypedWatchUrl(getTypedVideoId(props && props.youtube)),
    getPicture: (props: NoteProps) => getTypedThumbnail(getTypedVideoId(props && props.youtube)),
    pictureLooksLike: YOUTUBE_THUMBNAIL
  }
];

const NOTE_KINDS: NoteKind[] = [...MEDIA_ROWS, ...YOUTUBE_ROWS];

/** @returns the first kind the note is, null when it is a plain note (a typed video counts only with isTyped) */
function getNoteKind(props: NoteProps, { isTyped = false }: { isTyped?: boolean } = {}): NoteKind | null {
  return NOTE_KINDS.find((kind) => (isTyped || kind.id !== TYPED_ID) && kind.isIt(props)) || null;
}

/** @returns whether the note is a photo, clip or liked video (its picture belongs to the scroll's media cards only) */
const getIsPictureCard = (props: NoteProps): boolean =>
  !!(getNoteKind(props) || { isPictureCard: false }).isPictureCard;

/** @returns whether a card picture is an address a kind keeps as it is (not a file in the vault) */
const getIsKeptAddress = (pic: unknown): boolean =>
  typeof pic === 'string' && NOTE_KINDS.some((kind) => !!kind.pictureLooksLike && kind.pictureLooksLike.test(pic));

if (typeof module !== 'undefined') module.exports = { NOTE_KINDS, getNoteKind, getIsPictureCard, getIsKeptAddress };
