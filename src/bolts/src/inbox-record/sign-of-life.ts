// caps: none
// The sign-of-life line on Home (shown only when no review card waits): when the newest thing arrived from the phone,
// and one plain line per reason something is stuck. No count anywhere: a repeated reason is one line, and no line
// says how many. Pure; the inbox reading is file-screenshot-notes' listInboxLife.
// getSignOfLife({ names, reasons, lastStamp? }) -> { stamp, lastText, stuck }
//   names = the inbox file names seen now (their stamp is the arrival time); reasons = [{ name, reason }] of waiting
//   records; lastStamp = the newest stamp seen on an earlier look (a filed record leaves the inbox, its time stays)
//   stamp = the newest stamp ('' when none); lastText = "Last from phone: 2:05 PM", or '' when no time was ever
//   seen (the line is left out);
//   stuck = one line per distinct reason, in the order first seen
// Tested in Node (test/inbox-record/sign-of-life.test.js).
const { INBOX_FILE } = require('./inbox-record.ts');
const { getLifeWords } = require('./waiting-reasons.ts');
const { getTimeLabel } = require('../review-card/review-card.ts');

const LAST_WORDS = 'Last from phone: ';

const getStampOf = (name: string): string => {
  const found = INBOX_FILE.exec(name);
  return found ? found[1] : '';
};

function getSignOfLife(setup: { names: string[]; reasons: { name: string; reason: string }[]; lastStamp?: string }) {
  const stamps = [...setup.names.map(getStampOf), setup.lastStamp || ''].filter(Boolean);
  const stamp = stamps.sort().pop() || '';
  const stuck: string[] = [];
  for (const { reason } of setup.reasons) {
    const words = getLifeWords(reason);
    if (words && !stuck.includes(words)) stuck.push(words);
  }
  return { stamp, lastText: stamp ? LAST_WORDS + getTimeLabel(stamp) : '', stuck };
}

if (typeof module !== 'undefined') module.exports = { getSignOfLife };
