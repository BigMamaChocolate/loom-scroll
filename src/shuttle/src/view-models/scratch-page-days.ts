// caps: none
// Shuttle (view model): what the read-only Scratch page shows, worked out from the page's days and today's date. It
// only puts the Scratch page bolts together (day headings, month folds, keep rules, fade, day finder, visible
// stamp); none of their rules are repeated here. Loom-Pages asks for its own stamp (getPagesDaysView): its closing
// words and the reason the stamp holds, where this view's other users show the time alone. Output: open days (newest
// on top, Today always first), then one closed fold per older month. A thought has its words cut into plain and
// day-marked parts, its sub-bullets as a tree, the stamp line as parts (the kept words apart, so the view can colour
// them), the "because" reason and how faded it is. No counts.
// Pure (tested in Node: test/view-models/scratch-page-days.test.js).
const { getThoughts } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { getDayHeading } = require('../../../bolts/src/scratch-page/day-heading.js');
const { groupDays } = require('../../../bolts/src/scratch-page/month-folds.js');
const { getKeepReason } = require('../../../bolts/src/scratch-page/keep-rules.js');
const { getRepeatedTexts, normalizeThoughtText } = require('../../../bolts/src/scratch-page/repeated-thoughts.js');
const { makeNamesDay } = require('../../../bolts/src/scratch-page/names-day.js');
const { findDayInText } = require('../../../bolts/src/scratch-page/find-day-in-text.js');
const { getFadeLevel } = require('../../../bolts/src/scratch-page/thought-fade.js');
const { getDaysBetween } = require('../../../bolts/src/scratch-page/iso-date.js');
const { getVisibleStamp, getProjectName } = require('../../../bolts/src/scratch-page/stamp-context.js');
const { splitStamp } = require('../../../bolts/src/scratch-page/scratch-stamp.js');
const { TODO_TAG } = require('../../../bolts/src/scratch-page/scratch-label.js');
const { getLineMarks } = require('../../../bolts/src/scratch-page/line-marks.js');

type Point = { text: string; depth: number };
type Branch = { text: string; children: Branch[] };
type TextPart = { text: string; isDay: boolean };
// link: the project a filed line went to (Loom-Pages only): its name ends the text, its note's path opens
type StampPart = { text: string; isKept: boolean; link?: { name: string; path: string } };
// what getScratchPageView is asked for; isPages: the Loom-Pages stamp words
type Ask = { page: any; today: string; justTicked: Set<string>; isPages: boolean };
// the day and the thought (thoughts only) on the page when it was drawn, and who the thought is (the time it was
// written and its words as drawn), so a change finds it again even when the page moved on
type Place = { day: number; thought: number; identity: { written: string | null; words: string } };
type ThoughtView = {
  text: string; // the words as written (what editing starts from)
  place: Place | null; // where the thought sits on the page; null when it is not on it
  parts: TextPart[];
  because: string;
  stamp: StampPart[];
  isSent: boolean; // the stamp says it was sent on (the dot shows the glyph)
  label: string | null; // the tag of its label (idea, todo, ...), or null
  isTodo: boolean; // the label is Todo (the dot is a box)
  isDone: boolean; // a Todo that is ticked
  children: Branch[];
  isFaded: boolean;
  fade: number; // 0 (full ink) to 1, in quarter steps (thought-fade.js)
};
type DayView = { heading: string; isFaded: boolean; fade: number; thoughts: ThoughtView[] };
type FoldView = { label: string; days: DayView[] };
type PageView = { days: DayView[]; folds: FoldView[] };

const STAMP_SEPARATOR = ' · ';
const MOST_DAY_MARKS = 6; // a thought naming more days than this is not cut further
const BECAUSE_START = /^because\s+/i;

/** @returns the sub-bullets (everything under the top point) as a tree */
function getBranches(points: Point[]): Branch[] {
  const roots: Branch[] = [];
  const path: Branch[] = [];
  for (const point of points.slice(1)) {
    // (a thought swiped in on the phone keeps its stamp as hidden text on its line: it is not shown as words)
    const branch = { text: splitStamp(point.text).text.trim(), children: [] };
    const level = point.depth - 1; // the first sub-bullets (depth 1) are the roots
    const parent = path[level - 1];
    (parent ? parent.children : roots).push(branch);
    path.length = level;
    path[level] = branch;
  }
  return roots;
}

/** @returns the words cut into plain parts and the day words the day finder marks (the finder is asked again on the
 * text after each mark, so "3 Dec ... the 28th" marks both); Loom-Pages draws no colour on a day word (one plain
 * part) */
function getTextParts(text: string, writtenDay: string, isPages: boolean): TextPart[] {
  if (isPages) return text ? [{ text, isDay: false }] : [];
  const parts: TextPart[] = [];
  let rest = text;
  for (let marks = 0; rest && marks < MOST_DAY_MARKS; marks++) {
    const found = findDayInText(rest, writtenDay);
    if (!found) break;
    if (found.match.start > 0) parts.push({ text: rest.slice(0, found.match.start), isDay: false });
    parts.push({ text: rest.slice(found.match.start, found.match.end), isDay: true });
    rest = rest.slice(found.match.end);
  }
  if (rest) parts.push({ text: rest, isDay: false });
  return parts;
}

/** @returns how a thought's stamp is worded: the time alone (what I was doing stays saved in the stamp, hidden),
 * except on Loom-Pages, which shows that reason unless the line has gone somewhere or answers a letter */
function getStampStyle(thought: any, isPages: boolean): Record<'timeOnly' | 'isPagesWords', boolean> {
  const stamp = thought.stamp || {};
  const isTimeOnly = !isPages || Boolean(stamp.sentOn || stamp.filedTo || getLineMarks(thought).answers);
  return { timeOnly: isTimeOnly, isPagesWords: isPages };
}

/** @returns the visible stamp line as parts: the kept words (and nothing else) are marked as kept; Loom-Pages shows
 * none (its page marks a kept line with the rosette, not with words) */
function getStampParts(thought: any, keepReason: string | null, isPages: boolean): StampPart[] {
  const { stamp } = thought;
  if (!stamp) return [];
  const { sentOn, filedTo, ...unsent } = stamp;
  const style = getStampStyle(thought, isPages);
  const plain = getVisibleStamp(unsent, style);
  const withKept = getVisibleStamp(unsent, { ...style, keepReason });
  const kept = withKept.length > plain.length && !isPages ? withKept.slice(plain.length + STAMP_SEPARATOR.length) : '';
  // (the closing words of a thought that has gone somewhere)
  const sent = sentOn || filedTo ? getVisibleStamp(stamp, style).slice(plain.length + STAMP_SEPARATOR.length) : '';
  const parts: StampPart[] = [{ text: plain, isKept: false }];
  if (kept) parts.push({ text: kept, isKept: true });
  const link = isPages && filedTo ? { name: getProjectName(filedTo), path: filedTo } : null;
  if (sent) parts.push({ text: sent, isKept: false, ...(link && { link }) });
  return parts;
}

/** @returns the reason words after a thought, "because it was ..." (a "because" typed in front is not doubled) */
function getBecause(stamp: any): string {
  const reason = stamp && typeof stamp.because === 'string' ? stamp.because.trim() : '';
  return reason ? `because ${reason.replace(BECAUSE_START, '')}` : '';
}

/** @returns each thought of the page -> where it sits (the day and the thought on the page) */
function getPlaces(days: any[]): Map<any, Place> {
  const places = new Map<any, Place>();
  days.forEach((day: any, dayIndex: number) =>
    getThoughts(day).forEach((thought: any, thoughtIndex: number) =>
      places.set(thought, {
        day: dayIndex,
        thought: thoughtIndex,
        identity: { written: (thought.stamp && thought.stamp.written) || null, words: thought.text }
      })
    )
  );
  return places;
}

/** @returns the keep reason of a thought on these days (null when it is untouched) */
function makeGetReason(days: any[]): (thought: any) => string | null {
  const repeated = getRepeatedTexts(days);
  const namesDay = makeNamesDay(days);
  return (thought: any) =>
    getKeepReason(thought, {
      editedAt: (thought.stamp && thought.stamp.editedAt) || null,
      isRepeated: repeated.has(normalizeThoughtText(thought.text)),
      namesDay: namesDay(thought)
    });
}

/** @returns who a thought is for the "just ticked" list: the time it was written and its words (a thought waiting on
 * the phone has no place yet: its capture file) */
function getTickKey(thought: { place?: Place | null; capture?: { path: string } | null }): string {
  if (thought.place) return `${thought.place.identity.written || ''}|${thought.place.identity.words}`;
  return thought.capture ? `capture|${thought.capture.path}` : '';
}

/** @returns true when a ticked Todo has left the page (one ticked a moment ago, in justTicked, stays so a mis-tap can
 * be undone) */
function hasLeft(thought: { isTodo: boolean; isDone: boolean; place?: any; capture?: any }, justTicked: Set<string>) {
  return thought.isTodo && thought.isDone && !justTicked.has(getTickKey(thought));
}

/**
 * @param ask page: what readPage gives (days, each with items; the thoughts have text, stamp and points)
 * @param today the local day, 'YYYY-MM-DD'
 * @param justTicked the keys (getTickKey) of the Todos ticked a moment ago: these stay shown, ticked
 * @returns the open days and the month folds, ready to draw (a ticked Todo is left out, with its sub-bullets)
 */
function buildView({ page, today, justTicked, isPages }: Ask): PageView {
  const days = page.days || [];
  const places = getPlaces(days);
  const getReason = makeGetReason(days);

  const getThoughtView = (thought: any, date: string): ThoughtView => {
    const reason = getReason(thought);
    const written = (thought.stamp && thought.stamp.written) || date;
    const level = getFadeLevel(getDaysBetween(date, today), reason !== null);
    return {
      text: thought.text,
      place: places.get(thought) || null,
      parts: getTextParts(thought.text, written, isPages),
      because: getBecause(thought.stamp),
      stamp: getStampParts(thought, reason, isPages),
      // (a Todo filed into a project is drawn like a sent thought: the halo mark, no box to tick)
      isSent: Boolean(thought.stamp && (thought.stamp.sentOn || thought.stamp.filedTo)),
      label: thought.label || null,
      isTodo: thought.label === TODO_TAG && !(thought.stamp && thought.stamp.filedTo),
      isDone: thought.done === true,
      children: getBranches(thought.points || []),
      isFaded: level > 0,
      fade: level
    };
  };
  const getDayView = (date: string, thoughts: any[]): DayView => {
    const views = thoughts.map((thought) => getThoughtView(thought, date)).filter((view) => !hasLeft(view, justTicked));
    const isFaded = views.length > 0 && views.every((view) => view.isFaded);
    return {
      heading: getDayHeading(date, today),
      isFaded,
      fade: isFaded ? Math.min(...views.map((view) => view.fade)) : 0,
      thoughts: views
    };
  };

  const grouped = groupDays(days, today, (thought: any) => getReason(thought) !== null);
  // (a past day whose thoughts all left has no heading; Today always shows)
  const hasThoughts = (day: any) => day.thoughts.length > 0;
  const open = grouped.open
    .map((day: any) => ({ had: hasThoughts(day), view: getDayView(day.date, day.thoughts), date: day.date }))
    .filter((day: any) => day.date === today || !day.had || day.view.thoughts.length > 0)
    .map((day: any) => day.view);
  if (!grouped.open.some((day: any) => day.date === today)) open.unshift(getDayView(today, []));
  const folds = grouped.folds.map((fold: any) => {
    const byDay: DayView[] = [];
    const dates: string[] = [];
    for (const each of fold.thoughts) {
      if (dates[dates.length - 1] !== each.date) {
        dates.push(each.date);
        byDay.push({ heading: getDayHeading(each.date, today), isFaded: false, fade: 0, thoughts: [] });
      }
      const view = getThoughtView(each.thought, each.date);
      if (!hasLeft(view, justTicked)) byDay[byDay.length - 1].thoughts.push(view);
    }
    return { label: fold.label, days: byDay.filter((day) => day.thoughts.length > 0) };
  });
  return { days: open, folds: folds.filter((fold) => fold.days.length > 0) };
}

/** @returns the page's open days and month folds (buildView), stamps worded as the time alone */
function getScratchPageView(page: any, today: string, justTicked: Set<string> = new Set()): PageView {
  return buildView({ page, today, justTicked, isPages: false });
}

/** @returns the same view with the Loom-Pages stamps */
function getPagesDaysView(page: any, today: string, justTicked: Set<string> = new Set()): PageView {
  return buildView({ page, today, justTicked, isPages: true });
}

if (typeof module !== 'undefined')
  module.exports = { getScratchPageView, getPagesDaysView, getPlaces, makeGetReason, getTickKey, hasLeft };
