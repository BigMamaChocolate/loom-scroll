// caps: none
// Shuttle (view-model) mapper `forgotten` (channel tide; kind forgotten): the scroll past today, which never ends. Each
// tide is three cards (Tapestry draws one across, then two side by side); it returns 3 x ctx.host.tideCount cards. Once
// every note has had its turn today it deals the notes again, round after round, the one shown longest ago first; only
// a vault with no note to show gives fewer (then the view ends the scroll).
// ctx.host: { tideCount, tides, resolveImage, isPhone, shuffleSeed, sessionDrawn } (shuffleSeed: text the host makes
// once per open of Home, never saved or synced: every shuffle below uses it, so each open (and each device) deals the
// notes in a new order, the same order for the whole open; sessionDrawn: the paths this open has drawn, the only ones
// pinned at the front, so a new open pins nothing from the last; no shuffleSeed: the day seed, as before.
// tides = the memory in tides-memory.ts: lastShown, today, day;
// resolveImage(link, notePath) = the vault path of an image a note embeds, null when it is not there: it turns the
// finding's pic link into the card's pic { path, note }, which is what the scroll draws; no host lookup, no pic;
// isPhone: the phone deals its picture notes into the plain (even) tides, media-deal.ts). Every tide, on both, then
// gets a picture while the vault has one (getPictureInEveryTide; the user, 2026-11-08). A media card also carries
// `date` ("Taken 14 June 2024" / "Liked ..."), `notes` (the last two ## Notes lines) and, on its pic, `href` (a
// liked video's watch link: a tap opens YouTube) or `video` (a clip's mp4: a tap plays it).
// A round (getForgottenOrder, below): the notes this open has drawn first, in drawn order, so a redraw keeps each
// tide's cards; then the notes not shown today: never shown first, dealt round-robin by folder, then the shown-before
// ones by the calendar day of lastShown (the older day first, shuffled inside a day; forgotten-shuffle.ts); then the
// notes put off today (Later), the one put off first first. Ties and the deal are seeded by the open's shuffle seed.
// Each next round is its own shuffle of the notes (seed + round), dealt the same way, and the note that ended a round
// does not start the next (getFreshDeal). Without a shuffle seed (a caller that has none) the seed is today's date, the
// shown-before notes go strictly oldest lastShown first and the next round is that order again (getForgottenDeal).
// A note dealt again has its round in its
// card id (forgotten:<path>:2), so every card on the page is its own and nothing already drawn moves.
// Put-away keys (Never, done; card.key = the note path) are dropped here, before the count is cut, so a tide stays
// three cards. A note whose tag the user muted (host.tagAccounts, tag-accounts.ts) is left out the same way. Later is
// not a decision: the home wire writes lastShown = now (tides-memory getTidesLater).
// kit requires (dev/tools/to-modules.js)
const { loomWorkAway } = require('./away-map.ts');
const { getScrollLabel } = require('./scroll-label.ts');
const { ktDay } = require('../../../bolts/src/text/text.ts');
const { getIsKeptAddress } = require('../../../bolts/src/note-kinds/note-kinds.ts');
const { getMediaDateLine, getMediaDeal, getPictureInEveryTideWithin } = require('./media-deal.ts');
const { isTagShown } = require('../home/tag-accounts.ts');
const { getSeeded, getByRank, getShuffledByDay, getNextRound, getWithoutRepeat } = require('./forgotten-shuffle.ts');

const TIDE_SIZE = 3;
const LOOKAHEAD = 2; // (the first deal: the cards asked for, this many times over, rounded up to whole chunks)
const DEAL_CHUNK = 30; // (ten tides: one more tide on the scroll then costs no new picture lookup)

/** Never-shown findings dealt one per folder in turn; folder order and order inside a folder are seeded. */
function getDealtByFolder(findings: any[], seed: string): any[] {
  const rank = getSeeded(seed);
  const byFolder = new Map<string, any[]>();
  for (const found of findings) {
    const folder = found.data.folder;
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder)!.push(found);
  }
  const byPath = getByRank(rank);
  const queues = [...byFolder.keys()]
    .sort(getByRank(rank))
    .map((folder) => byFolder.get(folder)!.sort((first, second) => byPath(first.data.path, second.data.path)));
  const dealt: any[] = [];
  for (let round = 0; dealt.length < findings.length; round++)
    for (const queue of queues) if (queue[round]) dealt.push(queue[round]);
  return dealt;
}

/**
 * One round of the deal: every finding that may be shown, once, in the order the scroll shows them.
 * @param findings forgotten findings, put-away ones already left out
 * @param tides { lastShown, today } from the memory
 * @param fresh { seed, pinned, now }: the open's shuffle seed (empty: the day seed and the strict oldest-first order,
 *   as before), the paths pinned at the front in drawn order (getPinnedPaths), and now (ms; its local day is the line
 *   between "shown today" and "shown before")
 */
function getForgottenOrder(findings: any[], tides: any, fresh: { seed: string; pinned: string[]; now: number }): any[] {
  const lastShown = (tides && tides.lastShown) || {};
  const { now } = fresh;
  const seed = fresh.seed || ktDay(new Date(now));
  const drawnToday = new Set<string>(getDrawnTodayPaths(tides, now));
  const pinnedSet = new Set<string>(fresh.pinned);
  const dayStart = new Date(now).setHours(0, 0, 0, 0);
  const byPath = new Map(findings.map((found) => [found.data.path, found]));
  const pinned = fresh.pinned.map((path) => byPath.get(path)).filter(Boolean);
  const isShownToday = (found) => {
    const shown = lastShown[found.data.path];
    return !!shown && Date.parse(shown) >= dayStart;
  };
  // (drawn today by an earlier open, not pinned now: dealt like any shown-before note; only Later puts a note off)
  const isPutOff = (found) => isShownToday(found) && !drawnToday.has(found.data.path);
  const rest = [...byPath.values()].filter((found) => !pinnedSet.has(found.data.path));
  const due = rest.filter((found) => !isPutOff(found));
  const neverShown = due.filter((found) => !lastShown[found.data.path]);
  const tieBreak = getByRank(getSeeded(seed));
  const getOldestShownFirst = (first, second) => {
    const gap = Date.parse(lastShown[first.data.path]) - Date.parse(lastShown[second.data.path]);
    return gap || tieBreak(first.data.path, second.data.path);
  };
  const shownBefore = due.filter((found) => lastShown[found.data.path]);
  const shownBeforeOrdered = fresh.seed
    ? getShuffledByDay(shownBefore, lastShown, seed)
    : shownBefore.sort(getOldestShownFirst);
  // (shown today but no longer in today's list: put off with Later, so it waits at the back of the round)
  const putOff = rest.filter(isPutOff).sort(getOldestShownFirst);
  return pinned.concat(getDealtByFolder(neverShown, seed), shownBeforeOrdered, putOff);
}

/** The paths drawn today, in drawn order ([] for a list kept for another day, before the wire's day check has run). */
const getDrawnTodayPaths = (tides: any, now: number): string[] =>
  tides && tides.day === ktDay(new Date(now)) && Array.isArray(tides.today) ? tides.today : [];

/**
 * The paths that keep the front places: the tides drawn today; with a session list (host.sessionDrawn: what this open
 * has drawn, in drawn order) only those, so a new open of Home pins nothing from the last one.
 */
function getPinnedPaths(tides: any, now: number, sessionDrawn?: string[]): string[] {
  const today = getDrawnTodayPaths(tides, now);
  if (!Array.isArray(sessionDrawn)) return today;
  // (in the order this open drew them; one put off with Later is out of today's list and so out of the front)
  const inToday = new Set<string>(today);
  return sessionDrawn.filter((path) => inToday.has(path));
}

/**
 * The notes for `wanted` cards: a round, then the same round again as often as it takes. A round is the order the
 * notes are shown in, so the one shown longest ago comes first each time; a vault with no note to show gives none.
 * @returns each card's finding and its round (1 the first time through the notes)
 */
function getForgottenDeal(order: any[], wanted: number): Array<{ found: any; round: number }> {
  if (!order.length) return [];
  return Array.from({ length: wanted }, (_none, position) => ({
    found: order[position % order.length],
    round: Math.floor(position / order.length) + 1
  }));
}

/**
 * The seeded deal: the first round as ordered, then each next round as its own shuffle (getRound(round, the path that
 * ended the round before)), until `wanted` cards. Same cards and rounds as getForgottenDeal otherwise.
 */
function getFreshDeal(
  first: any[],
  wanted: number,
  getRound: (round: number, previousLast: string) => any[]
): Array<{ found: any; round: number }> {
  const dealt: Array<{ found: any; round: number }> = [];
  let current = first;
  for (let round = 1; current.length && dealt.length < wanted; round++) {
    for (const found of current) dealt.push({ found, round });
    if (dealt.length < wanted) current = getRound(round + 1, current[current.length - 1].data.path);
  }
  return dealt.slice(0, wanted);
}

/** A card's id: its note, and from the second round on the round too (a path never holds ":"), so each is its own. */
const getForgottenId = (path: string, round: number): string => 'forgotten:' + path + (round > 1 ? ':' + round : '');

/** How many leading findings of the order are tides already drawn today (they keep their places). */
function getDrawnCount(order: any[], pinned: string[]): number {
  const drawn = new Set<string>(pinned);
  let count = 0;
  while (count < order.length && drawn.has(order[count].data.path)) count++;
  return count;
}

type ImageResolver = (link: string, from: string) => string | null;

/** The finding with its picture as the scroll draws it: pic is { path, note } once the host finds it, else null. */
// (a finding's picture as the host found it, kept with the finding: a refresh or an appended tide asks the host only
// about findings it has not seen; a changed note makes a new finding, so its link is looked up again)
const SHOWN_PICS = new WeakMap<object, { resolveImage: ImageResolver; shown: any }>();

function getWithResolvedPic(found: any, resolveImage?: ImageResolver) {
  const kept = SHOWN_PICS.get(found);
  if (resolveImage && kept && kept.resolveImage === resolveImage) return kept.shown;
  const shown = getResolvedPic(found, resolveImage);
  if (resolveImage) SHOWN_PICS.set(found, { resolveImage, shown });
  return shown;
}

function getResolvedPic(found: any, resolveImage?: ImageResolver) {
  const { path, pic, video } = found.data;
  // (a typed-link video's thumbnail is a web address on i.ytimg.com, not a vault file: it is kept as it is)
  const isThumbnail = getIsKeptAddress(pic);
  const file = isThumbnail ? pic : pic && resolveImage ? resolveImage(pic, path) : null;
  // a clip's mp4: the card can play it on a tap (never by itself)
  const videoFile = file && video && resolveImage ? resolveImage(video, path) : null;
  const shown = file
    ? {
        path: file,
        note: path,
        ...(videoFile ? { video: videoFile } : {}),
        ...(found.data.watch ? { href: found.data.watch } : {})
      }
    : null;
  return { ...found, data: { ...found.data, pic: shown } };
}

/** The words under a note card's headline: its own line; a note with no other words says so (never the headline). */
function getCardBody(noteData: any): string {
  if (noteData.line) return noteData.line;
  if (noteData.isMediaNote) return '';
  return 'Nothing else written in this note yet.';
}

function getForgottenCard(found: any, now: number, round: number) {
  const { path, folder, title, pic, tags, notes } = found.data;
  return {
    id: getForgottenId(path, round),
    key: path,
    type: 'forgotten',
    moment: 'other',
    source: 'Notes · forgotten',
    tag: getScrollLabel(tags, folder, title), // (from the note's tags, never the title's words: scroll-label.ts)
    title,
    text: getCardBody(found.data),
    pic,
    ...(getMediaDateLine(found.data) ? { date: getMediaDateLine(found.data) } : {}),
    ...(Array.isArray(notes) && notes.length ? { notes } : {}),
    paths: [path],
    findings: [found.id],
    actions: [
      { id: 'open', label: 'Open note', path },
      { id: 'later', label: 'Later' },
      { id: 'never', label: 'Never' }
    ],
    stamp: now
  };
}

const loomMapForgotten = {
  id: 'forgotten',
  caps: [],
  host: 'personal',
  channel: 'tide',
  kinds: ['forgotten'],
  present(findings, ctx) {
    const host = ctx.host || {};
    const wanted = TIDE_SIZE * Math.max(0, Number(host.tideCount) || 0);
    if (!wanted) return [];
    const okFor = loomWorkAway.okFor(ctx.decisions.all(), ctx.now);
    // (a tag the user muted keeps its notes out of the tide scroll, the Look back place; before the order and the cut)
    // (a media note — a liked video or song, a typed video link, a photo, a clip — is a card only when its picture is
    // there: no picture, no card; the user, 2026-11-23. The lookup is kept per finding, so this costs one per note.)
    const shown = findings.filter(
      (found) =>
        okFor(found.data.path) &&
        isTagShown(found.data.tags, host.tagAccounts, 'back') &&
        (!found.data.isMediaNote || !!getWithResolvedPic(found, host.resolveImage).data.pic)
    );
    // (the open's shuffle seed, made by the host once per open; none: the day seed and the same round again and again)
    const seed = host.shuffleSeed ? String(host.shuffleSeed) : '';
    const pinned = getPinnedPaths(host.tides, ctx.now, seed ? host.sessionDrawn : undefined);
    const ordered = getForgottenOrder(shown, host.tides, { seed, pinned, now: ctx.now });
    const isMedia = (found) => !!found.data.pic;
    const kept = getDrawnCount(ordered, pinned);
    const getDealt = (round: any[], keptFront: number) =>
      getMediaDeal(round, { isPhone: !!host.isPhone, kept: keptFront, isMedia });
    const order = getDealt(ordered, kept);
    // (a later round is its own shuffle of the notes, dealt the same way; none seeded: the first round again)
    const getRound = (round: number, previousLast: string) =>
      getWithoutRepeat(getDealt(getNextRound(ordered, seed, round), 0), previousLast, isMedia);
    if (!order.length) return [];
    // (a later round is shuffled once, however often the deal is lengthened below)
    const roundsKept = new Map<number, any[]>();
    const getRoundKept = (round: number, previousLast: string) => {
      if (!roundsKept.has(round)) roundsKept.set(round, getRound(round, previousLast));
      return roundsKept.get(round)!;
    };
    // (the deal is a round past what is asked, so the last tide also finds a picture after it and keeps it once drawn;
    // but it is dealt and its pictures looked up only as far as the shown tides need: the cards asked for times
    // LOOKAHEAD (in whole chunks), doubling while a tide has no picture yet and the rest of its round could still
    // hold one. The cards are the same as dealing the whole round past.)
    const total = wanted + order.length;
    let limit = Math.min(total, Math.ceil((wanted * LOOKAHEAD) / DEAL_CHUNK) * DEAL_CHUNK);
    for (;;) {
      const dealtFound = seed ? getFreshDeal(order, limit, getRoundKept) : getForgottenDeal(order, limit);
      const dealt = dealtFound.map(({ found, round }) => ({
        found: getWithResolvedPic(found, host.resolveImage),
        round
      }));
      // (every tide shows a picture while its round has one left; a link whose image is missing is no picture)
      const { items, isStarved } = getPictureInEveryTideWithin(
        dealt,
        {
          kept,
          isMedia: (item) => !!item.found.data.pic,
          canPull: (tideFirst, item) => item.round === tideFirst.round
        },
        wanted
      );
      if (!isStarved || limit >= total || dealtFound.length < limit)
        return items.slice(0, wanted).map(({ found, round }) => getForgottenCard(found, ctx.now, round));
      limit = Math.min(total, limit * LOOKAHEAD);
    }
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapForgotten };
