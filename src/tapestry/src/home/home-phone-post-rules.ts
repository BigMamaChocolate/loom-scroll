// caps: none
// Tapestry (view): Home, the phone post's pure decisions (design laws, phone page; spec tag-accounts-posts.md,
// 2026-11-09). Every phone card has one header row in place of the label pill: the account name on the left and the
// card's bare "..." at the right (no date, no avatar, no ring, no symbol: the user, 2026-11-09 and 2026-11-11). A card
// whose note has an account (shuttle/src/home/home-accounts.ts stamps `card.account`) shows that account's name; every
// other card shows its KIND name (the pill's text up to " · ": "Events · Filed" is the name "Events"; when the card has
// a date of its own the rest folds into the card's one mute line, else it is not drawn). A name with a digit is drawn
// in Inter (Cinzel's 1 reads as I). A header must sit 28 px clear of every curve (phone: headers keep clear of
// curves): the lower piece of the horn keeps its right side back, and a group of Motif parts whose safe room is
// narrower than the header needs is drawn as plain posts (the plain-box layout that always passes). Pure: no Obsidian,
// no DOM. getHeaderModel({ card, chip }) -> { name, isPlain, isKind, fold }
//   getKindName({ chip, card }), getHeaderPadRight({ role, isPair }), isHeaderHeld(width),
//   getNameRoll(before, name) -> the old name when the name rolls, else null
// Tested in Node: tapestry/test/home/home-phone-post-rules.test.js.

/** The least width the header needs: a short name (about 100) and the "..." (about 44), with room between. */
const HEADER_MIN_W = 190;
/** How far the lower piece of the horn keeps the header back from its right edge: the corner there is a curve of 120
 *  centred 120 px in, and 28 px clear of it at the header's top line is 93 px in; 32 are the card's padding. */
const HORN_LOWER_PAD = 62;
const KIND_FALLBACK = 'Note';
const KIND_SPLIT = ' · ';

type Account = { tag?: string; name: string; isPlain?: boolean };
type Card = { account?: Account; when?: string; tag?: string; source?: string } | null | undefined;
type Model = { name: string; isPlain: boolean; isKind: boolean; fold: string };

const hasDigit = (text: string): boolean => /\d/.test(text);

/** The name of a card's kind: the pill's text, else the card's tag, else its source, else "Note". */
function getKindName({ chip, card }: { chip?: string; card?: Card }): string {
  return (chip || '').trim() || (card && card.tag) || (card && card.source) || KIND_FALLBACK;
}

/** What the header row shows for a card. */
function getHeaderModel({ card, chip }: { card?: Card; chip?: string }): Model {
  if (card && card.account)
    return { name: card.account.name, isPlain: !!card.account.isPlain, isKind: false, fold: '' };
  const [name, ...more] = getKindName({ chip, card }).split(KIND_SPLIT),
    rest = more.join(KIND_SPLIT);
  return { name, isPlain: hasDigit(name), isKind: true, fold: card && card.when ? rest : '' };
}

/** The right padding a header needs to stay clear of a curve: only the lower piece of the horn has one. */
function getHeaderPadRight({ role, isPair }: { role: string; isPair: boolean }): number {
  return isPair && role === 'lower' ? HORN_LOWER_PAD : 0;
}

/** Whether a part's safe room (px wide) holds the header row; unknown room is left to the other rules. */
function isHeaderHeld(width: number | undefined): boolean {
  return width === undefined || width >= HEADER_MIN_W;
}

/** The name the card showed before, when the name now is another one (the header rolls); else null. */
function getNameRoll(before: string | undefined, name: string): string | null {
  return before !== undefined && before !== name ? before : null;
}

if (typeof module !== 'undefined')
  module.exports = { HEADER_MIN_W, getHeaderModel, getKindName, getHeaderPadRight, isHeaderHeld, getNameRoll };
