// caps: none
// Bolts (pure): the AI-Off Home's rule per card: which of the notes that carry the card's tag feed it.
// getTagPick(notes, cardTags, atMs) -> { [cardId]: note[] } (every card present, [] when no note qualifies)
//   notes = [{ path, basename, mtime, ctime, tags (lower case, no #), fm }]; cardTags = the card -> tag table
//   (tag-cards.ts). A note tagged #loom/never or #done, or with a loom-later date ahead, is skipped (tag-skip.ts); a
//   child tag counts for its parent (project/side feeds #project).
//   Rules: decision = the next upcoming by date and time, else the newest; conflict = the newest two; the rest = the
//   newest.
// Tested in Node (test/tag-pick/tag-pick.test.js).
const { getDayOf, getIsSkipped } = require('../tag-skip/tag-skip.ts');
const { CARD_IDS } = require('../tag-cards/tag-cards.ts');

type Note = { path: string; basename: string; mtime: number; ctime: number; tags: string[]; fm: Record<string, any> };

const PAD_WIDTH = 2;
const NEWEST_COUNT: Record<string, number> = { conflict: 2 };
const UPCOMING = ['decision'];

const getHas = (note: Note, tag: string): boolean =>
  (note.tags || []).some((each) => each === tag || each.startsWith(tag + '/'));
const getByPath = (first: Note, second: Note): number =>
  first.path < second.path ? -1 : first.path > second.path ? 1 : 0;
const getNewestFirst = (first: Note, second: Note): number => second.mtime - first.mtime || getByPath(first, second);
const getText = (value: unknown): string =>
  value instanceof Date ? getDayOf(value.getTime()) : String(value ?? '').trim();
const getStartOf = (note: Note): string =>
  getText(note.fm.date) ? `${getText(note.fm.date)} ${getText(note.fm.time) || '00:00'}` : '';

function getUpcoming(list: Note[], atMs: number): Note[] {
  const now = `${getDayOf(atMs)} ${getPadded(new Date(atMs).getHours())}:${getPadded(new Date(atMs).getMinutes())}`;
  const ahead = list
    .filter((note) => getStartOf(note) >= now)
    .sort((first, second) =>
      getStartOf(first) < getStartOf(second) ? -1 : getStartOf(first) > getStartOf(second) ? 1 : 0
    );
  return ahead.length ? ahead.slice(0, 1) : list.slice().sort(getNewestFirst).slice(0, 1);
}
const getPadded = (value: number): string => String(value).padStart(PAD_WIDTH, '0');

function getTagPick(notes: Note[], cardTags: Record<string, string>, atMs: number): Record<string, Note[]> {
  const live = notes.filter((note) => !getIsSkipped(note, atMs));
  const pick: Record<string, Note[]> = {};
  for (const cardId of CARD_IDS as string[]) {
    const list = live.filter((note) => getHas(note, cardTags[cardId]));
    if (UPCOMING.includes(cardId)) pick[cardId] = getUpcoming(list, atMs);
    else pick[cardId] = list.sort(getNewestFirst).slice(0, NEWEST_COUNT[cardId] || 1);
  }
  return pick;
}

if (typeof module !== 'undefined') module.exports = { getTagPick };
