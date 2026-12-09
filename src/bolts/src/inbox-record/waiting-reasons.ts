// caps: none
// Why an inbox record waits, as data. One reason per waiting record; the sign-of-life line (a later step) shows them.
// REASONS = { noPicture, badDate, unknownKind, offline, noStamp, arriving, unreadable } (the values are plain slugs)
// getLifeWords(reason) -> the short line the sign-of-life line shows for a stuck reason (sign-of-life.ts)
// Tested in Node (test/inbox-record/waiting-reasons.test.js).
const REASONS = {
  noPicture: 'no-picture',
  badDate: 'bad-date',
  unknownKind: 'unknown-kind',
  offline: 'offline',
  noStamp: 'no-stamp',
  arriving: 'still-arriving',
  unreadable: 'unreadable'
};

// The sign-of-life line's words (Home, no review card waiting): one short line per reason, no number, no full stop.
const LIFE_WORDS: Record<string, string> = {
  [REASONS.noPicture]: 'A screenshot is waiting for its picture',
  [REASONS.badDate]: 'Something from the phone has a date Loom cannot read',
  [REASONS.unknownKind]: 'Something from the phone is a kind Loom does not know',
  [REASONS.offline]: 'Something is waiting for the internet',
  [REASONS.noStamp]: 'Something from the phone has no date stamp',
  [REASONS.arriving]: 'Something is still arriving from the phone',
  [REASONS.unreadable]: 'Something from the phone is not downloaded yet'
};

/** The line for a stuck reason ('' for a reason it does not know). */
const getLifeWords = (reason: string): string => LIFE_WORDS[reason] || '';

/** One waiting record with its one reason. */
const makeWaiting = (name: string, reason: string): { name: string; reason: string } => ({ name, reason });

if (typeof module !== 'undefined') module.exports = { REASONS, getLifeWords, makeWaiting };
