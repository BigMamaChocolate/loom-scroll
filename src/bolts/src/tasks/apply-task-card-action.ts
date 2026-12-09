// caps: none
// Bolts (pure): what the Done button of a "Next task" card writes. The action is a list of writes for the commander, so
// it is one undo step.
// applyTaskAction(cmd, ctx) -> { writes } | { error }   ctx = { findings, read, folders? } (the saved folder names)
//   task-done  a task line: its "- [ ]" becomes "- [x]"; a task note: `status: done` in its properties (a Tucker pouch
//              note also moves to its Done folder, in the same write)
// getTaskLineTicked(text, raw) -> the text with the first line that is exactly `raw` ticked, or null when no such line
// is there (it changed, or it is already ticked)
// getTaskNoteDone(text) -> the text with `status: done` in its front matter, or null when the note has none
const { getFolderNames } = require('../folder-names/folder-names.ts');

const TASK_DONE = 'task-done';
const UNCHECKED = /^(\s*[-*]\s+)\[ \]/;
const FRONT_MATTER = /^(---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/;
const STATUS_LINE = /^status:.*$/m;

/** The same write shape as apply-screenshot-card-action.ts: the note must still hold `before`. */
const getEditWrite = (path: string, before: string, after: string) => ({ path, before, after });

/** @param {string} text @param {string} raw the line as the job saw it, trimmed */
function getTaskLineTicked(text: string, raw: string): string | null {
  const lines = text.split('\n'); // (a CRLF note keeps its \r at the end of each line)
  const index = lines.findIndex((line) => line.trim() === raw && UNCHECKED.test(line));
  if (index < 0) return null;
  lines[index] = lines[index].replace(UNCHECKED, '$1[x]');
  return lines.join('\n');
}

/** @param {string} text a note that starts with its properties */
function getTaskNoteDone(text: string): string | null {
  const found = FRONT_MATTER.exec(text);
  if (!found) return null;
  const [whole, opening, properties, closing] = found;
  const lineEnd = opening.endsWith('\r\n') ? '\r\n' : '\n';
  const next = STATUS_LINE.test(properties)
    ? properties.replace(STATUS_LINE, 'status: done')
    : properties + lineEnd + 'status: done';
  return opening + next + closing + text.slice(whole.length);
}

/** Tucker's own Done also files the note in its Done folder (capture-store.js); a note already there stays. The
 * folders are the saved names (Tucker and Tucker/Done by default). */
function getTuckerDonePath(path: string, folders: unknown): string | null {
  const names = getFolderNames(folders as any);
  const tucker = names.tucker + '/';
  const done = names.tuckerDone + '/';
  return path.startsWith(tucker) && !path.startsWith(done) ? done + path.slice(path.lastIndexOf('/') + 1) : null;
}

const getChangedError = (isLine: boolean): { error: string } => ({
  error: isLine
    ? 'That line has changed in its note, so nothing was ticked.'
    : 'That note has changed, so nothing was marked done.'
});

type TaskCommand = { actionId: string };
type TaskContext = {
  findings: { data: Record<string, any> }[];
  read: (path: string) => Promise<string>;
  folders?: unknown;
};

async function applyTaskAction(cmd: TaskCommand, ctx: TaskContext) {
  const finding = ctx.findings[0];
  if (!finding) return { error: 'That task is not there any more.' };
  if (cmd.actionId !== TASK_DONE) return { error: 'nothing can do that action' };
  const { path, raw } = finding.data;
  const isLine = finding.data.as === 'line';
  const text = String((await ctx.read(path)) || '');
  const after = isLine ? getTaskLineTicked(text, raw) : getTaskNoteDone(text);
  if (after === null) return getChangedError(isLine);
  const moveTo = isLine ? null : getTuckerDonePath(path, ctx.folders);
  return { writes: [moveTo ? { ...getEditWrite(path, text, after), moveTo } : getEditWrite(path, text, after)] };
}

if (typeof module !== 'undefined') module.exports = { applyTaskAction, getTaskLineTicked, getTaskNoteDone };
