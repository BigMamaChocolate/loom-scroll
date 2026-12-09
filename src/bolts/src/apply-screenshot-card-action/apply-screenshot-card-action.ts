// caps: none
// Bolts (pure): what the buttons of a "New screenshot" card write. Every action is a list of writes for the
// commander, so each is one undo step.
// applyShotAction(cmd, ctx) -> { writes, said? } | { error }   ctx = { findings, read, exists? }
//   shot-keep   status: kept; a note of the kind event, person, project or to-do that has not made its notes (no
//               made: line) also makes them in the same command (keep-kind-notes.ts) and gets a made: line;
//               a note that was waiting as backlog and has a kind the engine gets (or none) also hands its text to the
//               note engine as a new file in InboxRaw (keep-engine-copy.ts), in the same command
//   shot-trim   cmd.ctx.drop = the line numbers (0 = first text line) to take out; the note keeps the rest, status kept
//               (and its notes are made from the lines left, like Keep)
//   shot-park   status: parked (the text itself goes to Tucker from the card, through the hub door)
//   shot-letgo  the note, and its picture if it has one, move to Screenshots\Let go\ (never deleted)
// getShotWithStatus(text, status) -> text with the status line changed
// getShotWithMade(text, links) -> text with the made: line (the notes this screenshot became) set
// getShotWithoutLines(text, drop) -> text without those lines of the "## Text" part
const { getKindWrites } = require('./keep-kind-notes.ts');
const { getEngineCopyWrite } = require('./keep-engine-copy.ts');
const { getFolderNames, LET_GO_STATUS } = require('../folder-names/folder-names.ts');

const TEXT_HEADING = '## Text';
const STATUS_LINE = /^status:.*$/m;
const MADE_LINE = /^made:.*$/m;
const FRONTMATTER_END = /^---\s*$/m;
const FRONTMATTER_RULES = /^---[ \t]*$/gm;
const CLOSING_RULE = 2;

type ApplyContext = {
  read: (path: string) => Promise<string>;
  exists?: (path: string) => Promise<any>;
  folders?: Record<string, unknown>; // the vault folder names (settings); none = today's names
};

const getFileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** @param {string} text @param {string} status */
function getShotWithStatus(text: string, status: string): string {
  const line = `status: ${status}`;
  if (STATUS_LINE.test(text)) return text.replace(STATUS_LINE, line);
  return text.replace(FRONTMATTER_END, (match, offset: number) => (offset === 0 ? match : `${line}\n${match}`));
}

/** @param {string} text @param {string[]} links the "[[...]]" of the notes this screenshot became */
function getShotWithMade(text: string, links: string[]): string {
  const line = `made: [${links.map((link) => `"${link}"`).join(', ')}]`;
  if (MADE_LINE.test(text)) return text.replace(MADE_LINE, line);
  let seen = 0;
  return text.replace(FRONTMATTER_RULES, (match) => (++seen === CLOSING_RULE ? `${line}\n${match}` : match));
}

/** @param {string} text @param {number[]} drop line numbers under "## Text", counting only non-blank lines */
function getShotWithoutLines(text: string, drop: number[]): string {
  const all = text.split('\n');
  const start = all.findIndex((line) => line.trim() === TEXT_HEADING);
  if (start < 0) return text;
  let counted = -1;
  const kept = all.filter((line, index) => {
    if (index <= start || line.trim() === '') return true;
    counted += 1;
    return !drop.includes(counted);
  });
  return kept.join('\n');
}

const getEditWrite = (path: string, before: string, after: string) => ({ path, before, after });

/** The note moves and gets the let-go mark (status), so it stays let go wherever the folders point later; when it
 * embeds a picture, its link is changed to where the picture is moved to (same step). */
function getLetGoWrites(job: { path: string; text: string; finding: any }, letGoFolder: string) {
  const { path, text, finding } = job;
  const noteMove: any = { path, moveTo: `${letGoFolder}/${getFileName(path)}` };
  noteMove.before = text;
  noteMove.after = getShotWithStatus(text, LET_GO_STATUS);
  const picture = ((finding.data && finding.data.images) || [])[0];
  if (!picture) return [noteMove];
  const pictureTo = `${letGoFolder}/${getFileName(picture)}`;
  noteMove.after = noteMove.after.split(picture).join(pictureTo);
  return [noteMove, { path: picture, moveTo: pictureTo }];
}

const getLinesOf = (finding: any): string[] => (finding.data && finding.data.lines) || [];

/** The kept text and the lines it keeps once the dropped ones are out, or an error when the choice cannot be kept. */
function getTrimmed(finding: any, text: string, drop: unknown) {
  const lines = getLinesOf(finding);
  const dropped: number[] = Array.isArray(drop) ? drop.filter((each) => Number.isInteger(each)) : [];
  if (!dropped.length) return { error: 'Tap the lines to take out first.' };
  if (dropped.length >= lines.length) return { error: 'Keep at least one line.' };
  const kept = getShotWithStatus(getShotWithoutLines(text, dropped), 'kept');
  return { kept, lines: lines.filter((_, index) => !dropped.includes(index)) };
}

/** Keep (or Trim): the note is kept; a kinded note that has not made its notes makes them in the same command. */
async function getKeepOutcome(job: { finding: any; text: string; kept: string; lines: string[] }, ctx: ApplyContext) {
  const { finding, text, kept, lines } = job;
  const extra = await getKindWrites({ finding, lines }, ctx);
  const after = extra.links.length ? getShotWithMade(kept, extra.links) : kept;
  const copy = await getEngineCopyWrite({ finding, lines }, ctx);
  const outcome: { writes: any[]; said?: string } = {
    writes: [getEditWrite(finding.subject, text, after), ...extra.writes, ...copy]
  };
  if (extra.said) outcome.said = extra.said;
  return outcome;
}

/**
 * @param {{ actionId: string, ctx?: any }} cmd
 * @param {{ findings: any[], read: (path: string) => Promise<string>, exists?: (path: string) => Promise<any> }} ctx
 */
async function applyShotAction(cmd, ctx) {
  const finding = ctx.findings[0];
  if (!finding) return { error: 'That screenshot is not there any more.' };
  const path = finding.subject;
  const text = await ctx.read(path);
  if (cmd.actionId === 'shot-letgo')
    return { writes: getLetGoWrites({ path, text, finding }, getFolderNames(ctx.folders).screenshotsLetGo) };
  if (cmd.actionId === 'shot-park') return { writes: [getEditWrite(path, text, getShotWithStatus(text, 'parked'))] };
  if (cmd.actionId === 'shot-keep') {
    const kept = getShotWithStatus(text, 'kept');
    return getKeepOutcome({ finding, text, kept, lines: getLinesOf(finding) }, ctx);
  }
  if (cmd.actionId === 'shot-trim') {
    const trimmed = getTrimmed(finding, text, cmd.ctx && cmd.ctx.drop);
    return trimmed.error ? { error: trimmed.error } : getKeepOutcome({ finding, text, ...trimmed } as any, ctx);
  }
  return { error: 'nothing can do that action' };
}

if (typeof module !== 'undefined')
  module.exports = { applyShotAction, getShotWithStatus, getShotWithMade, getShotWithoutLines };
