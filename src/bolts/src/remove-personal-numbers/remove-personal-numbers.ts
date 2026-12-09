// caps: none
// Takes sensitive numbers out of screenshot text before a note is written. Each one becomes [removed]:
// passwords ("password: x", "pw x", "passcode 4829"), SSNs (123-45-6789, or 9 digits after an SSN label), passports
// (labelled), card numbers (13-19 digits with spaces or dashes that pass the Luhn check), and bank / account / routing
// numbers, sort codes and IBANs (labelled). Dates, times, phone numbers and prices are left alone.
// removePii(text) -> text with the sensitive parts replaced
const REMOVED = '[removed]';
const CARD_MIN_DIGITS = 13;
const CARD_MAX_DIGITS = 19;
const DECIMAL = 10;
/** What a digit counts as when Luhn doubles it (digits over 4 give a two-digit number whose digits are added). */
const DOUBLED_DIGIT_VALUE = [...'0246813579'].map(Number);
const MIN_ACCOUNT_DIGITS = 6;

// Each rule keeps the label (group 1) and replaces the value (group 2).
const SEPARATED_PASSWORD = /\b((?:password|passcode|passwd|pwd|pw)\s*(?:[:=-]|\bis\b)\s*)(\S+)/gi;
const BARE_PW = /\b(pw\s+)(?![:=-]|is\b)(\S+)/gi;
const BARE_PASSWORD_WITH_DIGITS = /\b((?:password|passcode|passwd|pwd)\s+)(?=\S*\d)(\S+)/gi;
const SSN_LABEL =
  /\b((?:ssn|ss#|social\s+security(?:\s+(?:number|no\.?|#))?)\s*[:#=]?\s*)(\d{3}[ -]?\d{2}[ -]?\d{4}\b)/gi;
const SSN_DASHED = /\b()(\d{3}-\d{2}-\d{4})\b/g;
const PASSPORT = /\b(passport(?:\s+(?:number|no\.?|#))?\s*[:#=]?\s*)((?=[A-Z0-9]*\d)[A-Z0-9]{6,9})\b/gi;
const ACCOUNT_LABEL =
  /\b((?:(?:bank\s+)?account|acct|a\/c|routing|sort\s*code)(?:\s+(?:number|no\.?|#))?\s*[:#=]?\s*(?:is\s+)?)(\d+(?:[ -]\d+)*)/gi;
const IBAN = /\b(iban\s*[:#=]?\s*)([A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){3,8})\b/gi;
const CARD_CANDIDATE = /\b\d(?:[ -]?\d){12,18}\b/g;

const keepLabel = (_whole: string, label: string) => label + REMOVED;

/** Does this run of digits pass the Luhn check (what real card numbers do)? */
function isLuhnValid(digits: string): boolean {
  let sum = 0;
  let isDoubled = false;
  for (let index = digits.length - 1; index >= 0; index--) {
    const digit = Number(digits[index]);
    sum += isDoubled ? DOUBLED_DIGIT_VALUE[digit] : digit;
    isDoubled = !isDoubled;
  }
  return sum % DECIMAL === 0;
}

function removeCards(text: string): string {
  return text.replace(CARD_CANDIDATE, (candidate) => {
    const digits = candidate.replace(/\D/g, '');
    const isCardLength = digits.length >= CARD_MIN_DIGITS && digits.length <= CARD_MAX_DIGITS;
    return isCardLength && isLuhnValid(digits) ? REMOVED : candidate;
  });
}

function removeAccounts(text: string): string {
  return text.replace(ACCOUNT_LABEL, (whole, label, value) =>
    value.replace(/\D/g, '').length >= MIN_ACCOUNT_DIGITS ? label + REMOVED : whole
  );
}

function removePii(text: unknown): string {
  if (typeof text !== 'string') return '';
  const withoutLabelled = [
    SEPARATED_PASSWORD,
    BARE_PW,
    BARE_PASSWORD_WITH_DIGITS,
    SSN_LABEL,
    SSN_DASHED,
    PASSPORT,
    IBAN
  ].reduce((current, rule) => current.replace(rule, keepLabel), text);
  return removeCards(removeAccounts(withoutLabelled));
}

if (typeof module !== 'undefined') module.exports = { REMOVED, removePii, isLuhnValid };
