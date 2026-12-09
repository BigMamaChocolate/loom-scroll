// caps: none
// Shuttle: tags as accounts on the feed's cards (Personal build only). After the mappers ran, every card of the feed
// and the tide scroll that has a note (paths[0]) gets
//   account: { tag, name, isPlain } (tag-accounts.ts getAccount; absent when the note has no account)
//   when: the header date, "Nov 9" (the card's own date line when it has one, else the note's modified time)
// and a card whose note's tags are muted, or Look back only where it is not the look back, is dropped:
// the feed uses place 'feed'; the tide scroll and a screenshot card (the Look back row) use place 'back'.
//   getAccountedCards(channel, cards, host) -> cards. host = { tagAccounts, noteTags(path), noteMeta(path), now? }.
//   With no tagAccounts or no noteTags (the Work build) the very same cards come back. Cards given are never changed.
// Other channels (zones, shelf) are left alone. Tested in Node: shuttle/test/home/home-accounts.test.js.
const { getAccount, isTagShown, getShortDate, MONTHS } = require('./tag-accounts.ts');
const { isOwnPictureOnly } = require('./tag-lean.ts');

const CARD_CHANNELS = ['feed', 'tide'];
const BACK_TYPES = ['shot'];
const DATE_LINE = /(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})/;

/** The day a card's own date line ("Taken 14 June 2024") names, in ms; 0 when it names none. */
function getDateLineMs(line: unknown): number {
  const found = DATE_LINE.exec(typeof line === 'string' ? line : '');
  const month = found ? MONTHS.findIndex((each) => each.toLowerCase() === found[2].toLowerCase()) : -1;
  return found && month >= 0 ? new Date(Number(found[3]), month, Number(found[1])).getTime() : 0;
}

const getPlaceOf = (channel: string, card: any): 'feed' | 'back' =>
  channel === 'tide' || BACK_TYPES.includes(card.type) ? 'back' : 'feed';

function getAccountedCard(card: any, tags: string[], args: { host: any; table: any; nowMs: number }) {
  const meta = args.host.noteMeta ? args.host.noteMeta(card.paths[0]) : null;
  const when = getShortDate(getDateLineMs(card.date) || (meta ? meta.mtime : 0), args.nowMs);
  // (a tag card is the person's own tag at the card's own name, as on the desktop: it is not an account)
  const account = card.tagged ? null : getAccount(tags, args.table);
  // (a song, video or film card shows its own picture or none: never a stand-in from the Art folder, tag-lean.ts)
  const own = isOwnPictureOnly(tags) ? { ownPictureOnly: true } : {};
  // (leanTags: the note's tags, for the phone's card style: tapestry home-phone-lean-rules.ts)
  // (a quote card says so here, for the feed and the tide scroll alike: with the tag table on, a quote finding only
  // comes from a note marked quote in its front matter, never from body text, so the readers' text box look is theirs)
  const quote = card.type === 'quote' ? { isQuote: true } : {};
  return { ...card, ...(account ? { account } : {}), ...(when ? { when } : {}), ...own, ...quote, leanTags: tags };
}

function getAccountedCards(channel: string, cards: any[], host: any): any[] {
  if (!host || !host.tagAccounts || !host.noteTags || !CARD_CHANNELS.includes(channel)) return cards;
  const args = { host, table: host.tagAccounts, nowMs: Number(host.now) || Date.now() };
  const result: any[] = [];
  for (const card of cards) {
    const path = card.paths && card.paths[0];
    if (!path) {
      result.push(card);
      continue;
    }
    const tags = host.noteTags(path);
    if (isTagShown(tags, args.table, getPlaceOf(channel, card))) result.push(getAccountedCard(card, tags, args));
  }
  return result;
}

if (typeof module !== 'undefined') module.exports = { getAccountedCards };
