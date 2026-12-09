// caps: none
/*
 * Home's real zones and feed cards, no Obsidian in it (tested in Node: test/zones.test.js).
 * The plugin hands over plain data about the vault's notes; this turns it into what the page draws. A zone or card with
 * nothing honest to offer is null / left out, so the page collapses it (never "nothing here"). Words are plain: no
 * counts, no "overdue".
 * notes = [{ path, basename, folder, mtime, ctime, fm }] read(path) -> text lastOpen = [path] newest first now = ms
 * Cards come from the notes' own words only: event notes (type: meeting, date:), their unchecked "- [ ]" lines, short
 * notes. No model is used here. The kit's createRecap (since-last-look.js, a global in the built plugin) decides
 * "Since you last looked". The note helpers live in zones-text.js and the feed cards in zones-cards.js; this file
 * passes their names on, so every caller keeps one door.
 */

const { createRecap } = require('../since-last-look/since-last-look.ts');
const {
  DAY_MS,
  getPlain,
  getClip,
  getIsoDate,
  getSpokenDate,
  getClock,
  showTime,
  getNewNames,
  getImages,
  scanNote,
  getIsMeeting,
  getMeetDate,
  getIsProject,
  getProjectKey,
  getTimeOf,
  getWordOf,
  getHash,
  getQuoteLines,
  getFolderOf
} = require('./zones-text.js');
const {
  getFiledCard,
  getLoopCards,
  getResurfacedCard,
  getThinCard,
  getWordCards,
  getPictureCards,
  getQuoteCard
} = require('./zones-cards.js');

// an unchecked line in an event note this old is shown as "resurfaced", not as a plain open loop
const RESURFACE_DAYS = 30;
const LOOK_BACK_DAYS = 7; // with no "Got it" yet, "Since you last looked" reaches back this far
/** How many past events are read for open loops. */
const LOOP_EVENTS = 40;
/** Recent: at most this many notes. */
const RECENT_SIZE = 4;
/** Since you last looked: at most this many changed notes. */
const SINCE_NOTES = 30;
/** Now: a note touched within this many days is "where you left off". */
const LEFT_OFF_DAYS = 2;
/** Next event: the lengths of its three lines, and at most three lines. */
const EVENT_LINE_CHARS = { lastTime: 110, stillOpen: 90, planned: 100 };
const EVENT_LINES = 3;
/** The project shelf: at most this many projects. */
const SHELF_SIZE = 8;

const HOME_WORDS = {
  recap: {
    id: 'recap',
    title: 'Since you last looked',
    caughtUp: 'Got it',
    counts: false,
    outcomes: ['added', 'changed']
  }
};

// the day an event happened, as a person says it
const getEventDay = (note, now) => getSpokenDate(new Date(getMeetDate(note) + 'T12:00:00').getTime(), now);

// open loops: unchecked lines in event notes that have happened, split into old (resurfaced) and plain ones
async function getLoopsZone(build) {
  const { today, awayOk, scan, past } = build;
  const loops = [];
  const todayMs = new Date(today + 'T00:00:00').getTime();
  for (const note of past.slice(0, LOOP_EVENTS)) {
    const scanned = await scan(note);
    const ageDays = Math.floor((todayMs - new Date(getMeetDate(note) + 'T00:00:00').getTime()) / DAY_MS);
    for (const loop of scanned.loops)
      loops.push({ note, line: loop, ageDays, key: 'loop:' + note.path + '|' + loop.text });
  }
  const liveLoops = loops.filter((loop) => awayOk(loop.key));
  const resurfacedList = liveLoops
    .filter((liveLoop) => liveLoop.ageDays >= RESURFACE_DAYS)
    .sort((left, right) => right.ageDays - left.ageDays);
  const plainLoops = liveLoops.filter((liveLoop) => liveLoop.ageDays < RESURFACE_DAYS);
  return { resurfacedList, plainLoops };
}

// Recent: the last notes opened
function getRecentZone(build) {
  const { ctx, now, byPath } = build;
  const recent = [];
  for (const path of ctx.lastOpen || []) {
    const note = byPath.get(path);
    if (note && recent.length < RECENT_SIZE)
      recent.push({ title: note.basename, when: getSpokenDate(note.mtime, now), path: note.path });
  }
  return recent;
}

// Since you last looked: the kit's createRecap over the notes that were added or changed after the last "Got it"
function getSinceZone(build) {
  const { ctx, now, notes } = build;
  const cutoff = ctx.seen || new Date(now - LOOK_BACK_DAYS * DAY_MS).toISOString();
  const events = notes
    .filter((note) => note.mtime && new Date(note.mtime).toISOString() > cutoff)
    .sort((left, right) => right.mtime - left.mtime)
    .slice(0, SINCE_NOTES)
    .map((note) => ({
      when: new Date(note.mtime).toISOString(),
      source: note.path,
      items: [
        {
          outcome: note.ctime && new Date(note.ctime).toISOString() > cutoff ? 'added' : 'changed',
          name: note.basename
        }
      ]
    }));
  const recapState = { recent: events, lastSeen: ctx.seen || cutoff };
  const words = Object.assign({}, HOME_WORDS.recap, {
    line: (_total, fresh) => getNewNames(fresh, 'added', 'New: ') || getNewNames(fresh, 'changed', 'Changed: '),
    held: () => (getNewNames(events, 'added', 'x') ? getNewNames(events, 'changed', 'Changed: ') : '')
  });
  const recap = createRecap({
    state: { get: () => recapState, save: async () => {} },
    words,
    now: () => now
  });
  const sinceCard = recap.offer('open')[0] || null;
  return { sinceCard, recapState, recap };
}

// Now: where you left off (a note touched in the last two days), else the oldest resurfaced loop, else the last note
// opened
function getNowZone(build, resurfacedList) {
  const { ctx, now, byPath } = build;
  const leftOff = (ctx.lastOpen || []).map((path) => byPath.get(path)).find(Boolean);
  const usedLoop = { key: null };
  let nowZone = null;
  if (leftOff && now - leftOff.mtime < LEFT_OFF_DAYS * DAY_MS) {
    const when = getSpokenDate(leftOff.mtime, now).toLowerCase() + ' at ' + showTime(getClock(leftOff.mtime));
    nowZone = getLeftOffZone(leftOff, when);
  } else if (resurfacedList.length) {
    const loop = resurfacedList[0];
    usedLoop.key = loop.key;
    nowZone = {
      label: 'Now · still open?',
      text: loop.line.text,
      when: 'From the note of ' + getEventDay(loop.note, now),
      path: loop.note.path
    };
  } else if (leftOff) nowZone = getLeftOffZone(leftOff, getSpokenDate(leftOff.mtime, now).toLowerCase());
  return { nowZone, usedLoop };
}
function getLeftOffZone(note, when) {
  return {
    label: 'Now · where you left off',
    text: note.basename + '. You stopped here.',
    when: 'Last touched ' + when,
    path: note.path
  };
}

// the event before `next` in the same project, if any
function getPreviousEvent(past, next) {
  const key = getProjectKey(next.fm.project);
  return past.find(
    (note) =>
      note.path !== next.path &&
      getMeetDate(note) < getMeetDate(next) &&
      note.fm.project &&
      getProjectKey(note.fm.project) &&
      getProjectKey(note.fm.project) === key
  );
}

// Next event: three calm lines from event notes only
async function getEventZone(build) {
  const { now, today, scan, past, upcoming } = build;
  const next = upcoming[0];
  if (!next) return null;
  const scannedNext = await scan(next);
  const prev = getPreviousEvent(past, next);
  const lines = [];
  if (prev) {
    const scannedPrev = await scan(prev);
    if (scannedPrev.recap) lines.push('Last time: ' + getClip(scannedPrev.recap, EVENT_LINE_CHARS.lastTime));
    if (scannedPrev.loops.length)
      lines.push('Still open from then: ' + getClip(scannedPrev.loops[0].text, EVENT_LINE_CHARS.stillOpen));
  }
  if (scannedNext.agenda) lines.push('Planned: ' + getClip(scannedNext.agenda, EVENT_LINE_CHARS.planned));
  const dayWord = getMeetDate(next) === today ? '' : getEventDay(next, now) + ' · ';
  return {
    label: 'Next event · ' + dayWord + (next.fm.time ? showTime(next.fm.time) : getMeetDate(next)),
    title: getPlain(next.basename.replace(/^\d{4}-\d{2}-\d{2}\s+/, '')),
    lines: lines.slice(0, EVENT_LINES),
    path: next.path
  };
}

// Project shelf: project notes; a cover: property gives the picture, no cover gives a plain tile
function getShelfZone(build) {
  const { ctx, notes } = build;
  const tones = ['accent', 'paper', 'panel', 'stone', 'teal'];
  return notes
    .filter(getIsProject)
    .sort((left, right) => right.mtime - left.mtime)
    .slice(0, SHELF_SIZE)
    .map((note, index) => ({
      name: note.basename,
      tone: tones[index % tones.length],
      path: note.path,
      img: ctx.coverUrl ? ctx.coverUrl(note) : null
    }));
}

// the event notes, split into the ones that have happened (newest first) and the ones still to come (soonest first).
// An event dated today with a time earlier than now has happened; with no time it stays upcoming.
function getEventsSplit(notes, now, today) {
  const meetings = notes.filter(getIsMeeting).sort((left, right) => (getMeetDate(left) < getMeetDate(right) ? 1 : -1));
  const clockNow = getClock(now);
  const getHappened = (note) =>
    getMeetDate(note) < today ||
    (getMeetDate(note) === today && !!getTimeOf(note.fm.time) && getTimeOf(note.fm.time) < clockNow);
  const getWhen = (note) => getMeetDate(note) + getTimeOf(note.fm.time);
  const upcoming = meetings
    .filter((note) => !getHappened(note))
    .sort((left, right) => (getWhen(left) < getWhen(right) ? -1 : 1));
  return { past: meetings.filter(getHappened), upcoming };
}

// ---------- the build ----------
// ctx = { notes, read, lastOpen, now, seen (ISO or ''), away: { key: ms | 'never' }, coverUrl(note) -> url|null, extra:
// [card] (cards the plugin feeds itself) }
// -> { now, meeting, since, recent, shelf, feed, recapState } ; since = the kit card or null
async function buildHomeZones(ctx) {
  const now = ctx.now,
    today = getIsoDate(now),
    notes = ctx.notes || [];
  const byPath = new Map(notes.map((note) => [note.path, note]));
  const getAwayOk = (key) => {
    const until = (ctx.away || {})[key];
    return !(until === 'never' || (typeof until === 'number' && until > now));
  };
  // read the notes that can say something (events, and short notes), once each
  const scans = new Map();
  const scan = async (note) => {
    if (!scans.has(note.path)) scans.set(note.path, scanNote(await ctx.read(note.path)));
    return scans.get(note.path);
  };
  const { past, upcoming } = getEventsSplit(notes, now, today);
  const getAway = (card) => getAwayOk(card.id);
  const build = { ctx, now, today, notes, byPath, awayOk: getAwayOk, away: getAway, scan, past, upcoming };

  const { resurfacedList, plainLoops } = await getLoopsZone(build);
  const recent = getRecentZone(build);
  const { sinceCard, recapState, recap } = getSinceZone(build);
  const { nowZone, usedLoop } = getNowZone(build, resurfacedList);
  const meeting = await getEventZone(build);
  const shelf = getShelfZone(build);
  const feed = await getFeedCards(build, { plainLoops, resurfacedList, usedLoop });
  return { now: nowZone, meeting, since: sinceCard, recent, shelf, feed, recapState, recap };
}

// ---------- feed cards ----------
async function getFeedCards(build, loops) {
  const feed = [];
  await getFiledCard(build, feed);
  getLoopCards(build, feed, loops.plainLoops);
  getResurfacedCard(build, feed, loops);
  await getThinCard(build, feed);
  await getWordCards(build, feed);
  await getPictureCards(build, feed);
  await getQuoteCard(build, feed);
  for (const card of build.ctx.extra || []) if (card && build.away(card)) feed.push(Object.assign({ paths: [] }, card));
  // when this version of the card was built (the page compares by id and paths, see fresh.js)
  return feed.map((card) => Object.assign(card, { stamp: build.now }));
}

if (typeof module !== 'undefined')
  module.exports = {
    DAY_MS,
    RESURFACE_DAYS,
    LOOK_BACK_DAYS,
    getPlain,
    getSpokenDate,
    getNewNames,
    scanNote,
    getImages,
    getWordOf,
    getQuoteLines,
    buildHomeZones,
    getIsMeeting,
    getIsProject,
    getProjectKey,
    getTimeOf,
    showTime,
    getClip,
    getIsoDate,
    getClock,
    getFolderOf,
    getHash,
    getMeetDate,
    HOME_WORDS
  };
