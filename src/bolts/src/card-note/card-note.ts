// caps: none
// Bolts (pure): what the Note button of a card writes. A line `- 2026-11-08 2:05 PM — text` goes at the end of the
// `## Notes` part of the card's own note (the heading is made when it is missing); a card with no note of its own parks
// the line in a new Scratch note that links the card's source. The action is a list of writes for the commander, so it
// is one undo step (the same write shape as apply-screenshot-card-action.ts).
// getNoteStamp(date) -> "2026-11-08 2:05 PM" (12-hour time)
// getNoteLine(text, date) -> the list line, or '' when the text is empty
// getNotesAppended(body, line) -> the body with the line at the end of its Notes part
// getLastNotes(body, count = 2) -> [{ when: "6 Nov, 12:00 PM", text }] the newest stamped lines, oldest first
// applyCardNote(cmd, ctx) -> { writes, said } | { error }
//   cmd.ctx = { text, path?, source? }; ctx = { read, exists?, now }
const { getScratchStamp } = require('../scratch/scratch.js');
const { getFolderNames } = require('../folder-names/folder-names.ts');

const NOTES_HEADING = /^##[ \t]+Notes[ \t]*$/;
const ANY_HEADING = /^#{1,6}[ \t]/;
const STAMPED = /^[-*][ \t]+(\d{4})-(\d{2})-(\d{2}) (\d{1,2}:\d{2} [AP]M) — (.*)$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOON = 12;
const PAD_WIDTH = 2;
const LAST_COUNT = 2;
const SAID = 'Noted. Run "Undo last note" to take it back.';
const EMPTY_ERROR = 'There was nothing to note.';
const MISSING_ERROR = 'That note is not there any more, so nothing was added.';

const pad = (count: number): string => String(count).padStart(PAD_WIDTH, '0');
const getEol = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
const getTitle = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');
const getEditWrite = (path: string, before: string, after: string) => ({ path, before, after });

function getNoteStamp(moment: Date): string {
  const hour = moment.getHours() % NOON || NOON;
  const day = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
  return `${day} ${hour}:${pad(moment.getMinutes())} ${moment.getHours() < NOON ? 'AM' : 'PM'}`;
}

function getNoteLine(text: string, moment: Date): string {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean ? `- ${getNoteStamp(moment)} — ${clean}` : '';
}

function getNotesAppended(body: string, line: string): string {
  const eol = getEol(body);
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((each) => NOTES_HEADING.test(each));
  if (start < 0) return body.replace(/(\r?\n)*$/, '') + eol + eol + '## Notes' + eol + line + eol;
  let end = lines.findIndex((each, index) => index > start && ANY_HEADING.test(each));
  if (end < 0) end = lines.length;
  let last = end - 1; // (the line after the last one that has words: blank lines before the next heading stay)
  while (last > start && lines[last].trim() === '') last -= 1;
  lines.splice(last + 1, 0, line);
  const joined = lines.join(eol);
  return end === lines.length - 1 && !joined.endsWith(eol) ? joined + eol : joined;
}

function getLastNotes(body: string, count: number = LAST_COUNT): { when: string; text: string }[] {
  const lines = String(body || '').split(/\r?\n/);
  const start = lines.findIndex((each) => NOTES_HEADING.test(each));
  if (start < 0) return [];
  const found: { when: string; text: string }[] = [];
  for (const each of lines.slice(start + 1)) {
    if (ANY_HEADING.test(each)) break;
    const match = STAMPED.exec(each);
    if (match) found.push({ when: `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]}, ${match[4]}`, text: match[5] });
  }
  return found.slice(-count);
}

type NoteContext = {
  read: (path: string) => Promise<string | null>;
  exists?: (path: string) => Promise<boolean>;
  now: Date | number;
  folders?: Record<string, unknown>; // the vault folder names (settings); none = today's names
};

/** <scratch folder>/<stamp>-note.md, or -2, -3 ... the first name no note has. */
async function getFreeScratchPath(
  job: { folder: string; stamp: string },
  exists: (path: string) => Promise<boolean>
): Promise<string> {
  const base = `${job.folder}/${job.stamp}-note`;
  let path = base + '.md';
  for (let count = 2; await exists(path); count++) path = `${base}-${count}.md`;
  return path;
}

async function applyCardNote(cmd: { ctx?: Record<string, any> }, ctx: NoteContext) {
  const { text, path, source } = cmd.ctx || {};
  const moment = ctx.now instanceof Date ? ctx.now : new Date(ctx.now);
  const line = getNoteLine(text, moment);
  if (!line) return { error: EMPTY_ERROR };
  if (path) {
    const body = !ctx.exists || (await ctx.exists(path)) ? await ctx.read(path) : null;
    if (typeof body !== 'string') return { error: MISSING_ERROR };
    return { writes: [getEditWrite(path, body, getNotesAppended(body, line))], said: SAID };
  }
  const link = source ? `\nSource: [[${getTitle(String(source))}]]\n` : '';
  const target = await getFreeScratchPath(
    { folder: getFolderNames(ctx.folders).scratch, stamp: getScratchStamp(moment) },
    ctx.exists || (async () => false)
  );
  return { writes: [{ path: target, after: `## Notes\n${line}\n${link}` }], said: SAID };
}

if (typeof module !== 'undefined')
  module.exports = { getNoteStamp, getNoteLine, getNotesAppended, getLastNotes, applyCardNote };
