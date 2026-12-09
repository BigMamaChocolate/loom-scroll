// caps: notes-read
// Bolts (rules) job `shot-notes` (kind shot; subject: the note path): a note with `type: screenshot` or `type: voice`
// (a dictated note, filed into Voice\) and `status: new` that is not in a Let go folder; also about five with
// `status: backlog` (old ones, oldest first).
// data: { title, lines, kept, taken, images?, backlog?, voice?, kind?, made?, people? }.
// title = the note's name without its date; lines = the non-blank lines under "## Text"; images = the picture the note
// embeds (only for kept: picture; a voice note has none), named the way the picture helper wants (a link it can
// resolve); voice = true for a voice note; kind = the note's kind; made = true when the note says it already made its
// notes (a made: line, see file-screenshot-notes); people = for a person not yet made: the paths of the People notes
// its name matches (Keep updates the one, or says two match).
// getShotLines(text) -> the text lines; getShotPicture(text) -> the first ![[embed]] or ''.
// Read-only: the buttons are in apply-screenshot-card-action.ts (this job's apply).
// kit requires (dev/tools/to-modules.js)
import type { Job, NoteMeta } from '../contracts/contracts-types.ts';

const { getFolderNames, getFolderPattern, LET_GO_STATUS } = require('../folder-names/folder-names.ts');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { applyShotAction } = require('../apply-screenshot-card-action/apply-screenshot-card-action.ts');
const {
  getPersonEntries,
  getPeopleMatching,
  getTitleGuess
} = require('../make-notes-from-kind/make-notes-from-kind.ts');

const TEXT_HEADING = '## Text';
const EMBED = /!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}\s+/;
const LET_GO_FOLDER = /(^|\/)Let go\//;
const SHOT_TYPES = ['screenshot', 'voice'];
const VOICE_TYPE = 'voice';
const BACKLOG_SHOWN = 5;

/** @param {string} text @returns {string[]} the non-blank lines under the "## Text" heading */
function getShotLines(text: string): string[] {
  const all = String(text || '').split(/\r?\n/);
  const start = all.findIndex((line) => line.trim() === TEXT_HEADING);
  if (start < 0) return [];
  return all.slice(start + 1).filter((line) => line.trim() !== '');
}

/** @param {string} text @returns {string} the vault path inside the first ![[ ]] embed, or '' */
function getShotPicture(text: string): string {
  const found = EMBED.exec(String(text || ''));
  return found ? found[1].trim() : '';
}

/** True when the note was let go: it carries the let-go mark, or sits in a Let go folder (any folder named Let go, or
 * the saved Screenshots or Scratch one). */
function getIsLetGo(note: NoteMeta, conv?: any): boolean {
  const path = note.path;
  const names = getFolderNames(conv && conv.folders);
  return (
    (!!note.fm && note.fm.status === LET_GO_STATUS) ||
    LET_GO_FOLDER.test(path) ||
    getFolderPattern(names.screenshotsLetGo).test(path) ||
    getFolderPattern(names.scratchLetGo).test(path)
  );
}
const getIsShotWithStatus = (note: NoteMeta, status: string, conv?: any): boolean =>
  !!note.fm && SHOT_TYPES.includes(String(note.fm.type)) && note.fm.status === status && !getIsLetGo(note, conv);
const getIsNewShot = (note: NoteMeta, conv?: any): boolean => getIsShotWithStatus(note, 'new', conv);
const getIsBacklogShot = (note: NoteMeta, conv?: any): boolean => getIsShotWithStatus(note, 'backlog', conv);

/** True when the note says it already made its notes (made: ["[[..]]"], or one link written as text). */
function getIsMade(note: NoteMeta): boolean {
  const made = note.fm.made;
  return Array.isArray(made) ? made.length > 0 : String(made || '').trim() !== '';
}

/** What Keep needs of a kinded note: its kind, whether it made its notes, and (a person) who its name matches. */
function getKindFields(note: NoteMeta, lines: string[], getPeople: () => any[]): Record<string, unknown> {
  if (!note.fm.kind) return {};
  const fields: Record<string, unknown> = { kind: String(note.fm.kind) };
  if (getIsMade(note)) fields.made = true;
  else if (fields.kind === 'person') {
    const name = getTitleGuess('person', lines.join('\n'));
    fields.people = getPeopleMatching(name, getPeople()).map((match: { path: string }) => match.path);
  }
  return fields;
}

/** The new shares (newest first) and about five old ones (oldest screenshot first: the notes are named by date). */
function getShotPool(notes: NoteMeta[], cap: number, conv?: any): NoteMeta[] {
  const fresh = notes
    .filter((note) => getIsNewShot(note, conv))
    .sort((first, second) => second.mtime - first.mtime)
    .slice(0, cap - BACKLOG_SHOWN);
  const old = notes
    .filter((note) => getIsBacklogShot(note, conv))
    .sort((first, second) => (first.path < second.path ? -1 : first.path > second.path ? 1 : 0))
    .slice(0, BACKLOG_SHOWN);
  return [...fresh, ...old];
}

const loomJobShotNotes: Job = {
  id: 'shot-notes',
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['shot'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 20,
  caps: ['notes-read'],
  reads: (note, conv) => getIsNewShot(note, conv) || getIsBacklogShot(note, conv),
  apply: applyShotAction,
  async run(ctx) {
    const pool = getShotPool(ctx.notes, loomJobShotNotes.cap, ctx.conv);
    const found = [];
    let people: any[] | undefined; // the People notes, read from the note list once and only if a person needs them
    const getPeople = () => (people = people || getPersonEntries(ctx.notes, ctx.conv));
    for (const note of pool) {
      const text = await ctx.read(note.path);
      const picture = note.fm.kept === 'picture' ? getShotPicture(text) : '';
      const lines = getShotLines(text);
      const shotData: Record<string, unknown> = {
        title: note.basename.replace(DATE_PREFIX, ''),
        lines,
        kept: note.fm.kept || 'all',
        taken: note.fm.taken || '',
        ...getKindFields(note, lines, getPeople)
      };
      if (picture) shotData.images = [picture];
      if (getIsBacklogShot(note, ctx.conv)) shotData.backlog = true;
      if (note.fm.type === VOICE_TYPE) shotData.voice = true;
      const input = { kind: 'shot', subject: note.path, note, text, data: shotData, now: ctx.now };
      found.push(makeLoomFinding(loomJobShotNotes, input));
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobShotNotes, getShotLines, getShotPicture, BACKLOG_SHOWN };
