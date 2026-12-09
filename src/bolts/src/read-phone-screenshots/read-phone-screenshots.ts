// caps: none
// The old name of the intake reader. The logic now lives in the inbox-record bolt (one record shape, one reader for
// every door: ../inbox-record/); this file keeps the names the filing bolt and its tests use, so they read as before.
// parseShotIntake = parseInboxRecord, readShotIntakes = readInbox, SHOTS_DIR = INBOX_DIR.
const record = require('../inbox-record/inbox-record.ts');
const { readInbox } = require('../inbox-record/read-inbox.ts');

if (typeof module !== 'undefined')
  module.exports = {
    SHOTS_DIR: record.INBOX_DIR,
    MEDIA_KINDS: record.MEDIA_KINDS,
    isBlankShot: record.isBlankShot,
    parseShotIntake: record.parseInboxRecord,
    readShotIntakes: readInbox,
    getShotHash: record.getShotHash,
    getParsedHash: record.getParsedHash
  };
