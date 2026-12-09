// caps: none
// Bolt: Home's feed cards from the notes' own words, no Obsidian in it
// (tested in Node: test/zones/zones-cards.test.js).
// Each builder takes the shared build state (zones.js buildHomeZones: notes, scan, past events, away checks, now) and
// pushes the cards it can honestly offer onto `feed`; a card with nothing to say is left out.
const { isSourceNote } = require('../source-note/source-note.js');
const { getFromLine, getTitleOfNote } = require('../text/note-names.ts');
const {
  getPlain,
  getClip,
  getSpokenDate,
  getIsMeeting,
  getMeetDate,
  getIsProject,
  getProjectKey,
  getWordOf,
  getHash,
  getQuoteLines
} = require('./zones-text.js');

/** A filed event's recap is cut to this many characters. */
const FILED_CHARS = 200;
/** Open loops: the newest plain ones shown. */
const PLAIN_LOOPS = 2;
/** Thin notes: how many of the newest notes are looked at, and how many lines of their own count as thin. */
const THIN_POOL = 60;
const THIN_MAX_LINES = 2;
/** Word cards: how many notes are looked at, how many cards at most, and the meaning's length. */
const WORD_POOL = 30;
const WORD_CARDS = 2;
const WORD_MEAN_CHARS = 90;
/** Quotes: how many recent notes are read for #quote lines, and the id's text length. */
const QUOTE_POOL = 40;
const QUOTE_ID_CHARS = 40;

// "2026-10-14 Launch sync" -> "Launch sync"
const getEventTitle = (basename) => getPlain(basename.replace(/^\d{4}-\d{2}-\d{2}\s+/, ''));
// the day an event happened, as a person says it
const getEventDay = (note, now) => getSpokenDate(new Date(getMeetDate(note) + 'T12:00:00').getTime(), now);

// An event, filed: the latest event that has happened and has words of its own
async function getFiledCard(build, feed) {
  const { past, scan, now, away } = build;
  const filed = past[0];
  if (!filed) return;
  const said = (await scan(filed)).recap || '';
  const card = {
    id: 'meet:' + filed.path,
    type: 'meeting',
    moment: 'changed',
    shape: 'plain',
    size: 'wide',
    tone: 'shell',
    source: 'Events',
    tag: 'Events · filed',
    from: getFromLine(getPlain(filed.basename), now),
    title: getEventTitle(filed.basename),
    text: said ? getClip(said, FILED_CHARS) : '',
    sub: 'Event on ' + getEventDay(filed, now) + '.',
    actions: [{ id: 'open', label: 'Open note', style: 'solid', path: filed.path }],
    paths: [filed.path]
  };
  if (away(card)) feed.push(card);
}

// Open loops: the two newest plain ones; the first thing YOU said in an event ("Me: ...") becomes a Verbal card
function getLoopCards(build, feed, plainLoops) {
  let isVerbalDone = false;
  for (const loop of plainLoops.sort((left, right) => left.ageDays - right.ageDays).slice(0, PLAIN_LOOPS)) {
    const said = !isVerbalDone && getIsMeeting(loop.note) ? /^(?:me|i)\s*:\s*(.+)$/i.exec(loop.line.text) : null;
    if (said) isVerbalDone = true;
    feed.push(said ? getVerbalCard(loop, said[1].trim(), build.now) : getLoopCard(loop, build.now));
  }
}
// the promise bubble of the Needs you row: something you said you would do
function getVerbalCard(loop, body, now) {
  return {
    id: loop.key,
    type: 'verbal',
    moment: 'loop',
    shape: 'teal',
    size: 'narrow',
    source: 'Open loops',
    tag: 'Verbal',
    from: 'You said it in ' + getEventTitle(loop.note.basename) + ', ' + getEventDay(loop.note, now),
    quote: body.charAt(0).toUpperCase() + body.slice(1) + (/[.!?]$/.test(body) ? '' : '.'),
    loop: { path: loop.note.path, raw: loop.line.raw },
    paths: [loop.note.path],
    actions: [
      { id: 'done', label: "It's sent", style: 'solid' },
      { id: 'open', label: 'Open note', style: 'line', path: loop.note.path }
    ]
  };
}
function getLoopCard(loop, now) {
  return {
    id: loop.key,
    type: 'loop',
    moment: 'loop',
    shape: 'plain',
    size: 'wide',
    source: 'Open loops',
    from: getFromLine(getPlain(loop.note.basename), now),
    quote: loop.line.text,
    sub: 'Still unchecked in that note.',
    loop: { path: loop.note.path, raw: loop.line.raw },
    paths: [loop.note.path],
    actions: [
      { id: 'open', label: 'Open note', style: 'solid', path: loop.note.path },
      { id: 'done', label: "It's done", style: 'line' }
    ]
  };
}

// One resurfaced loop (an old unchecked line), not the one Now already shows
function getResurfacedCard(build, feed, loops) {
  const { resurfacedList, usedLoop } = loops;
  const loop = resurfacedList.find((resurfaced) => resurfaced.key !== usedLoop.key);
  if (!loop) return;
  feed.push({
    id: loop.key,
    type: 'resurfaced',
    moment: 'loop',
    shape: 'teal',
    size: 'narrow',
    source: 'Open loops',
    tag: 'Open loops · resurfaced',
    quote: loop.line.text,
    sub: 'From the note of ' + getEventDay(loop.note, build.now) + '. Still open?',
    loop: { path: loop.note.path, raw: loop.line.raw },
    paths: [loop.note.path],
    actions: [
      { id: 'keep', label: 'Still open', style: 'solid' },
      { id: 'done', label: "It's done", style: 'line' }
    ]
  });
}

// A thin note: a note outside events, Inbox and Attachments with one or two lines of its own
async function getThinCard(build, feed) {
  const { scan, away } = build;
  const thinPool = build.notes
    .filter((note) => !isSourceNote(note))
    .filter(
      (note) => !getIsMeeting(note) && !/^(Inbox|Attachments)(\/|$)/.test(note.path) && !/^README$/i.test(note.basename)
    )
    .sort((left, right) => right.mtime - left.mtime)
    .slice(0, THIN_POOL);
  for (const note of thinPool) {
    const { bodyLines } = await scan(note);
    if (bodyLines < 1 || bodyLines > THIN_MAX_LINES) continue;
    const card = {
      id: 'thin:' + note.path,
      type: 'thin',
      moment: 'other',
      shape: 'arch',
      size: 'narrow',
      source: 'Thin notes',
      tag: 'Thin notes · wants more',
      title: getTitleOfNote(getPlain(note.basename), (await scan(note)).first),
      sub: "It's short so far. Add what you know while it's fresh?",
      actions: [{ id: 'open', label: 'Add to it', style: 'paper', path: note.path }],
      paths: [note.path]
    };
    if (away(card)) {
      feed.push(card);
      return;
    }
  }
}

// which kind of word card a note can give: a project's theme, a decision, a learning note, or '' (none)
function getWordKind(note) {
  const type = note.fm ? String(note.fm.type || '').toLowerCase() : '';
  if (getIsProject(note) && note.fm.theme) return 'theme';
  if (type === 'decision' || /(^|\/)Decisions?\//i.test(note.path)) return 'decision';
  if (type === 'learning' || /(^|\/)Learning\//i.test(note.path)) return 'learning';
  return '';
}
// the big word of a word card
function getCardWord(note, kind, scanned) {
  if (kind === 'theme') return getWordOf(note.fm.theme) || getPlain(note.fm.theme);
  return getWordOf(kind === 'decision' ? scanned.heading || note.basename : note.basename);
}
// the line under the word: the note's first line when it says more than the word, else a theme's own line
function getWordMeaning(note, { kind, scanned, word }) {
  if (scanned.first && getPlain(scanned.first).toLowerCase() !== word.toLowerCase()) return scanned.first;
  return kind === 'theme' ? 'The theme of ' + note.basename + '.' : '';
}

// Word cards: one big word from a project's `theme:`, a decision note's first heading, or a learning note's title; at
// most two, newest notes first
async function getWordCards(build, feed) {
  const { notes, scan, away } = build;
  const wordSeen = new Set();
  let cards = 0;
  const pool = notes
    .filter(getWordKind)
    .sort((left, right) => right.mtime - left.mtime)
    .slice(0, WORD_POOL);
  for (const note of pool) {
    if (cards >= WORD_CARDS) return;
    const kind = getWordKind(note),
      scanned = await scan(note);
    const word = getCardWord(note, kind, scanned),
      mean = getWordMeaning(note, { kind, scanned, word });
    if (!word || !mean || wordSeen.has(word.toLowerCase())) continue;
    wordSeen.add(word.toLowerCase());
    const card = getWordCard(note, { kind, word, mean });
    if (away(card)) {
      cards++;
      feed.push(card);
    }
  }
}
function getWordCard(note, { kind, word, mean }) {
  return {
    id: 'word:' + note.path,
    type: 'word',
    kind: 'word',
    moment: 'other',
    shape: 'plain',
    size: 'wide',
    source: 'Words',
    tag: 'Word · ' + kind,
    word,
    text: getClip(mean, WORD_MEAN_CHARS),
    actions: [{ id: 'open', label: 'Open note', style: 'line', path: note.path }],
    paths: [note.path]
  };
}

// Pictures: the images a card's own notes embed, then the cover of its project (a path in the vault, never a url; the
// page links it)
async function getPictureCards(build, feed) {
  const { ctx, notes } = build;
  if (!ctx.resolveImage && !ctx.coverPath) return;
  const covered = notes.filter((note) => getIsProject(note) && note.fm.cover);
  for (const card of feed) {
    const pics = [],
      have = new Set();
    const add = (path, note, label) => {
      if (path && !have.has(path)) {
        have.add(path);
        pics.push({ path, note, label });
      }
    };
    await addEmbeddedPics(build, card, add);
    addCoverPics(build, { card, covered }, add);
    if (pics.length) card.pics = pics;
  }
}
// the images a card's notes embed, in order
async function addEmbeddedPics(build, card, add) {
  const { ctx, byPath, scan } = build;
  if (!ctx.resolveImage) return;
  for (const path of card.paths || []) {
    const note = byPath.get(path);
    if (!note) continue;
    for (const link of (await scan(note)).images) add(ctx.resolveImage(link, note.path), note.path, note.basename);
  }
}
// the cover of each card note's project (the note itself when it is a project with a cover)
function addCoverPics(build, { card, covered }, add) {
  const { ctx, byPath } = build;
  if (!ctx.coverPath) return;
  for (const path of card.paths || []) {
    const note = byPath.get(path);
    if (!note) continue;
    const key = note.fm && note.fm.project ? getProjectKey(note.fm.project) : '';
    const project = covered.includes(note)
      ? note
      : key
        ? covered.find((coveredNote) => coveredNote.basename.toLowerCase() === key)
        : null;
    if (project) add(ctx.coverPath(project), project.path, project.basename);
  }
}

// the quotes the notes hold: every line of a Quotes note (or one in Attachments/Quotes), and #quote lines in the
// newest other notes
async function getAllQuotes(ctx, notes) {
  const quotes = [];
  const isWhole = (note) => /^quotes?$/i.test(note.basename) || /^Attachments\/Quotes?\//i.test(note.path);
  const recent = notes
    .filter((note) => !isWhole(note))
    .sort((left, right) => right.mtime - left.mtime)
    .slice(0, QUOTE_POOL);
  for (const quoteNote of notes.filter(isWhole).concat(recent)) {
    let text = '';
    try {
      text = await ctx.read(quoteNote.path);
    } catch (error) {
      continue;
    }
    for (const query of getQuoteLines(text, isWhole(quoteNote)))
      quotes.push(
        Object.assign({ path: quoteNote.path }, query, {
          id: 'quote:' + quoteNote.path + '|' + query.text.slice(0, QUOTE_ID_CHARS)
        })
      );
  }
  return quotes;
}

// A quote: one a day, the same all day
async function getQuoteCard(build, feed) {
  const { ctx, notes, today, awayOk } = build;
  const quoteLive = (await getAllQuotes(ctx, notes)).filter((quote) => awayOk(quote.id));
  if (!quoteLive.length) return;
  const query = quoteLive[getHash(today) % quoteLive.length];
  feed.push({
    id: query.id,
    type: 'quote',
    moment: 'other',
    shape: 'plain',
    size: 'wide',
    source: 'Quotes',
    tag: 'Quote',
    quote: query.text,
    by: query.author,
    from: (query.author ? query.author + ' · ' : '') + 'from your notes',
    actions: [{ id: 'open', label: 'Open note', style: 'line', path: query.path }],
    paths: [query.path]
  });
}

if (typeof module !== 'undefined')
  module.exports = {
    getFiledCard,
    getLoopCards,
    getResurfacedCard,
    getThinCard,
    getWordCards,
    getPictureCards,
    getQuoteCard
  };
