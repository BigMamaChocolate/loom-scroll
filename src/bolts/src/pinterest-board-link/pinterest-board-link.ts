// caps: none
// Bolts (pure): a Pinterest board link the user pasted becomes the board's feed address.
// getBoardFeedUrl(text) -> 'https://www.pinterest.com/<user>/<board>.rss', or null when it is not a board link
// (a pin link, a profile link, pin.it and any other site give null). Accepted: with or without https://, www., a country
// domain (pinterest.co.uk), a trailing / or a ?query. No network here.
// Tested in Node (test/pinterest-board-link/pinterest-board-link.test.js).
const BOARD_LINK =
  /^(?:https?:\/\/)?(?:www\.)?pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?\/([^/?#\s]+)\/([^/?#\s]+)\/?(?:[?#].*)?$/i;
const NOT_A_USER = new Set(['pin', 'search', 'ideas', 'today', 'business', 'settings']);

function getBoardFeedUrl(text: unknown): string | null {
  const found = BOARD_LINK.exec(String(text || '').trim());
  if (!found || NOT_A_USER.has(found[1].toLowerCase())) return null;
  return 'https://www.pinterest.com/' + found[1] + '/' + found[2] + '.rss';
}

if (typeof module !== 'undefined') module.exports = { getBoardFeedUrl };
