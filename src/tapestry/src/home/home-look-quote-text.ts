// caps: none
// Tapestry (view): Home: the words of the quote in a desktop card, for the one type step down in a narrow card (the 24
// px title, getQuoteSize in art/look-tokens.ts). The phone is unchanged: it gets no text, so its size stays the
// board's. getLookQuoteText(article, isPhone) -> the quote's full words, or '' (no quote, or the phone)
//   getLookTitleSize(article, role, width) -> the title size as CSS ('44px'; the phone's is always the board's)
const { getTitleSize } = require('../art/look-tokens.ts');
const { isPhoneDevice } = require('./home-constants.ts');

/** @param {{ querySelector(selector: string): any }} article the card's words element @param {boolean} isPhone
 * @returns {string} the quote's full text (kept before any cut) on the desktop, '' on the phone */
function getLookQuoteText(article: { querySelector(selector: string): any }, isPhone: boolean): string {
  const quote = isPhone ? null : article.querySelector('.wh-card-quote');
  return quote?.dataset?.full ?? quote?.textContent ?? '';
}

/** The Open loops card (the Needs you row's `ask` seat) is quiet: its title is the 24 px card title of numbers.md,
 *  not the board's 36 (2026-11-23). */
const OPEN_LOOPS_ROLE = 'ask';
const CARD_TITLE_SIZE = 24;

/** @returns {string} the card's title size as CSS ('44px'); a quote in a narrow desktop card may be one step down */
function getLookTitleSize(article: { querySelector(selector: string): any }, role: string, width: number): string {
  if (role === OPEN_LOOPS_ROLE) return CARD_TITLE_SIZE + 'px';
  return getTitleSize(role, width, getLookQuoteText(article, isPhoneDevice())) + 'px';
}

if (typeof module !== 'undefined') module.exports = { getLookQuoteText, getLookTitleSize };
