// caps: notes-read, notes-write, local-model
// Bolts (model) job `clip-summary` (kind clip-summary; subject: the clipping's path): the Obsidian Web Clipper's notes
// in the clips folder (setting clips.folder, default "Clippings") become a heavily summarized "## Summary" of at most
// 10 lines, through the wire's one chat door (nothing leaves the PC). The transcript is never kept:
//   - a YouTube clipping (source youtube.com/watch?v=ID or youtu.be/ID) whose video has a liked-video note
//     (youtube: <id>) puts the lines under "## Summary" in that note and goes to Obsidian's trash (recoverable);
//   - a YouTube clipping with no liked-video note, and any other clipping, gets "## Summary" at the top of its own
//     body (after the properties) and is kept.
// Every put-away is one undo step ("Clip summary": the video note's edit, the trashed clipping's text). A clipping
// that has a Summary of its own, or a stamp in the store (this job's findings, one per summarized clipping, no text in
// them), is skipped, so an undo does not bring the summary back. A clipping the model answered with no lines is
// stamped too (data.lines 0, the hash of its text, the AI choice) and is skipped until its text or the AI choice
// changes (no paid call twice for the same words). No chat, or Ollama off: nothing is written or trashed and the
// clipping waits for the next wake.
// The stamps are the job's findings; no mapper reads them, so no card shows.
// Wakes: day-started (the start run too), asked, and, for a path inside the clips folder only,
// note-changed and note-renamed (noteWake, which the waker honours for this model job). Prompt: the words table
// (model-words.js).
// kit requires (dev/tools/to-modules.js)
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { loomHash } = require('../hash/hash.ts');
const { askLoomModel } = require('../model-ask/model-ask.js');
const { getNoteFolder } = require('../youtube-link-note/youtube-link-note.ts');
const { getVideoId } = require('../clip-video-id/clip-video-id.ts');
const { getSummaryLines } = require('../clip-summary-lines/clip-summary-lines.ts');
const { getClipExcerpt } = require('../clip-excerpt/clip-excerpt.ts');
const { getVideoNotePath } = require('../clip-video-match/clip-video-match.ts');
const { getHasSummary, getSummaryAtEnd, getSummaryAtTop } = require('../clip-summary-section/clip-summary-section.ts');
const { getFrontMatter, getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

import type { Finding, Job } from '../contracts/contracts-types.ts';

const DEFAULT_FOLDER = 'Clippings';
const UNDO_LABEL = 'Clip summary';
const MAX_PER_RUN = 20;
const MAX_STAMPS = 500;
// (empty-reply stamps have their own room, so they never push out the stamps of real summaries)
const MAX_EMPTY_STAMPS = 100;
const MAX_EMPTY_AIS = 8; // (the AI choices that answered one clipping empty)
const UNKNOWN_AI = 'unknown';
const EXCERPT_REACH = 12000;
const FENCE_STYLE = 'clip';
const SOURCE_LINE = /^source:[ \t]*["']?([^"'\r\n]*?)["']?[ \t]*$/m;

interface VideoNote {
  path: string;
  text: string;
}

/** What filing one clipping needs: the job's context, the clipping (a note meta), its text and the summary lines. */
interface Filing {
  ctx: any;
  clip: any;
  text: string;
  lines: string[];
}

/** The clips folder (no slashes at the ends). */
function getClipsFolder(conv: any): string {
  const folder = conv && conv.clips && typeof conv.clips.folder === 'string' ? conv.clips.folder : '';
  return folder.replace(/^\/+|\/+$/g, '').trim() || DEFAULT_FOLDER;
}

/** True for a note inside the clips folder. */
const getIsClip = (path: string, conv: any): boolean =>
  path.startsWith(getClipsFolder(conv) + '/') && /\.md$/i.test(path);

/** The clipping's source url ('' when it has none). */
function getSourceOf(text: string): string {
  const front = getFrontMatter(text, FENCE_STYLE);
  const found = front ? SOURCE_LINE.exec(front.block) : null;
  return found ? found[1] : '';
}

/** The body of a note after its properties. */
const getBodyOf = (text: string): string => getBodyAfterFrontMatter(text, FENCE_STYLE);

/** True for a clipping with words to summarize and no Summary of its own yet. */
const getIsWaiting = (text: unknown): boolean =>
  typeof text === 'string' && !getHasSummary(text) && !!getBodyOf(text).trim();

/** The folder the liked-video notes are in: the YouTube notes folder the conventions carry (today's name without). */
const getVideoFolder = (conv: any): string => getNoteFolder(conv && conv.folders);

/** The liked-video notes, read. */
async function readVideoNotes(ctx: any): Promise<VideoNote[]> {
  const folder = getVideoFolder(ctx.conv);
  const notes = ctx.notes.filter((note: any) => note.path.startsWith(folder + '/'));
  return Promise.all(notes.map(async (note: any) => ({ path: note.path, text: String(await ctx.read(note.path)) })));
}

/**
 * Writes the lines where the clipping belongs, as one undo step. Returns the path of the liked-video note the lines
 * went to, null when they stayed on the clipping.
 */
async function putSummary(filing: Filing, getVideoNotes: () => Promise<VideoNote[]>): Promise<string | null> {
  const { ctx, clip, text, lines } = filing;
  const videoId = getVideoId(getSourceOf(text));
  const videoPath = videoId ? getVideoNotePath(videoId, await getVideoNotes()) : null;
  await ctx.undo.run(UNDO_LABEL, async () => {
    if (!videoPath) {
      const after = getSummaryAtTop(text, lines);
      await ctx.io.write(clip.path, after);
      ctx.undo.rec({ kind: 'edit', path: clip.path, old: text, after });
      return;
    }
    const before = await ctx.io.read(videoPath);
    const after = getSummaryAtEnd(before, lines);
    if (after !== before) {
      await ctx.io.write(videoPath, after);
      ctx.undo.rec({ kind: 'edit', path: videoPath, old: before, after });
    }
    await ctx.io.trash(clip.path);
    ctx.undo.rec({ kind: 'trash', path: clip.path, old: text });
  });
  return videoPath;
}

/** The stamp that says this clipping has been summarized (no text of it is kept). */
function makeStamp(filing: Filing, target: string): Finding {
  const { ctx, clip, text, lines } = filing;
  const base = makeLoomFinding(loomJobClipSummary, {
    kind: 'clip-summary',
    subject: clip.path,
    note: clip,
    text,
    data: { lines: lines.length, target, ai: getAiChoice(ctx), ais: [getAiChoice(ctx)] },
    now: ctx.now
  });
  return { ...base, by: 'model' };
}

/** The AI choice the job is asking through (the chat handle tells it); one fixed word when the handle does not. */
const getAiChoice = (ctx: any): string =>
  ctx.chat && typeof ctx.chat.choice === 'function' ? String(ctx.chat.choice()) : UNKNOWN_AI;

/** The stamps an earlier run kept. */
const getPriorStamps = (ctx: any): Finding[] =>
  ((ctx.prior && ctx.prior.findings) || []).filter((found: Finding) => found.kind === 'clip-summary');

/** True for a stamp of a clipping that got an empty reply. */
const getIsEmptyStamp = (found: Finding): boolean => found.data && found.data.lines === 0;

/** The AI choices that answered this empty stamp's clipping with nothing (an older stamp kept one, or none). */
const getEmptyAis = (empty: Finding): string[] =>
  Array.isArray(empty.data.ais) ? empty.data.ais : empty.data.ai ? [String(empty.data.ai)] : [];

/** True when the stamp was made for this very text. */
const getIsStampOfText = (empty: Finding, text: string): boolean =>
  empty.sources.length > 0 && empty.sources[0].hash === loomHash(text);

/** True when the clipping's text is still the one an empty reply was given for, and that AI choice already gave it. */
const getIsEmptyAsked = (empty: Finding | undefined, ctx: any, text: string): boolean =>
  !!empty && getIsStampOfText(empty, text) && getEmptyAis(empty).includes(getAiChoice(ctx));

/** The same empty stamp, with one more AI choice that answered it empty. */
const getStampWithAi = (empty: Finding, choice: string): Finding => {
  const ais = [...getEmptyAis(empty).filter((one) => one !== choice), choice].slice(-MAX_EMPTY_AIS);
  return { ...empty, data: { ...empty.data, ai: choice, ais } };
};

/**
 * An old empty stamp names no AI; it counts as asked by the AI in use at first sight (it is not asked again, so an
 * upgrade does not send every old empty clipping to a paid AI). Null when the stamp needs no such mark.
 */
const getAdoptedEmpty = (empty: Finding | undefined, ctx: any, text: string): Finding | null =>
  empty && getIsStampOfText(empty, text) && !getEmptyAis(empty).length ? getStampWithAi(empty, getAiChoice(ctx)) : null;

/** An empty stamp for the same text keeps the AI choices that already answered it empty. */
const getWithEarlierAis = (stamp: Finding, earlier: Finding | undefined, filing: Filing): Finding => {
  const { ctx, text } = filing;
  if (!getIsEmptyStamp(stamp) || !earlier || !getIsStampOfText(earlier, text)) return stamp;
  const merged = { ...stamp, data: { ...stamp.data, ais: getEmptyAis(earlier) } };
  return getStampWithAi(merged, getAiChoice(ctx));
};

/** The stamps to keep: the newest real ones and, apart from them, the newest empty ones. */
const getKeptWithinCaps = (stamps: Finding[]): Finding[] => [
  ...stamps.filter((found) => !getIsEmptyStamp(found)).slice(-MAX_STAMPS),
  ...stamps.filter(getIsEmptyStamp).slice(-MAX_EMPTY_STAMPS)
];

/** The clippings not yet stamped, newest first. */
const getWaitingClips = (ctx: any, stamped: Set<string>): any[] =>
  ctx.notes
    .filter((note: any) => getIsClip(note.path, ctx.conv) && !stamped.has(note.path))
    .sort((first: any, second: any) => second.mtime - first.mtime);

/** What the model gave back: its lines, and whether it answered with a summary at all (an empty one included). */
interface Answer {
  lines: string[];
  hasSummary: boolean;
}

/** The model's answer for a clipping; null when there is no model to ask. */
async function askForLines(ctx: any, clip: any, text: string): Promise<Answer | null> {
  const reply = await askLoomModel(ctx, 'clip-summary', {
    title: clip.basename,
    text: getClipExcerpt(getBodyOf(text).trim(), EXCERPT_REACH)
  });
  return reply === null
    ? null
    : { lines: getSummaryLines(reply.summary), hasSummary: typeof reply.summary === 'string' };
}

/** The stamp once the lines are filed; null when filing failed (the clipping is tried again on the next wake). */
async function getFiledStamp(filing: Filing, getVideoNotes: () => Promise<VideoNote[]>): Promise<Finding | null> {
  try {
    const target = (await putSummary(filing, getVideoNotes)) || filing.clip.path;
    return makeStamp(filing, target);
  } catch (error) {
    filing.ctx.say(`clip-summary: could not file the summary of ${filing.clip.path} (${error && error.message})`);
    return null;
  }
}

/**
 * The stamp for the model's answer: the filed one for lines, a lines-0 one for an empty summary (so it is not paid for
 * again), null for an answer that is no summary at all (it is tried again) or a filing that failed.
 */
async function getAnswerStamp(
  filing: Filing,
  answer: Answer,
  getVideoNotes: () => Promise<VideoNote[]>
): Promise<Finding | null> {
  if (answer.lines.length) return getFiledStamp(filing, getVideoNotes);
  return answer.hasSummary ? makeStamp(filing, filing.clip.path) : null;
}

/** Adds the stamp as the only one of its clipping (an empty stamp is replaced once the clipping changed). */
function keepOneStamp(kept: Finding[], stamp: Finding): void {
  const older = kept.findIndex((found) => found.subject === stamp.subject);
  if (older >= 0) kept.splice(older, 1);
  kept.push(stamp);
}

const loomJobClipSummary: Job = {
  id: 'clip-summary',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['clip-summary'],
  wakes: ['day-started', 'asked', 'note-changed', 'note-renamed'],
  cap: MAX_STAMPS + MAX_EMPTY_STAMPS,
  caps: ['notes-read', 'notes-write', 'local-model'],
  // (the liked-video notes are read to find the one a clipping belongs to)
  reads: (note, conv) => getIsClip(note.path, conv) || note.path.startsWith(getVideoFolder(conv) + '/'),
  async run(ctx) {
    const kept = getPriorStamps(ctx);
    if (!ctx.chat || !ctx.io || !ctx.undo) return kept;
    const empties = new Map(kept.filter(getIsEmptyStamp).map((found) => [found.subject, found] as [string, Finding]));
    const stamped = new Set(kept.filter((found) => !getIsEmptyStamp(found)).map((found) => found.subject));
    let videoNotes: Promise<VideoNote[]> | undefined;
    const getVideoNotes = () => (videoNotes = videoNotes || readVideoNotes(ctx));
    let asked = 0;
    for (const clip of getWaitingClips(ctx, stamped)) {
      const text = await ctx.read(clip.path);
      if (!getIsWaiting(text)) continue;
      const adopted = getAdoptedEmpty(empties.get(clip.path), ctx, text);
      if (adopted) keepOneStamp(kept, adopted);
      if (adopted || getIsEmptyAsked(empties.get(clip.path), ctx, text)) continue;
      if (asked++ >= MAX_PER_RUN) break;
      const answer = await askForLines(ctx, clip, text);
      if (answer === null) break; // (Ollama is off: the clipping waits for the next wake)
      const filing = { ctx, clip, text, lines: answer.lines };
      const stamp = await getAnswerStamp(filing, answer, getVideoNotes);
      if (stamp) keepOneStamp(kept, getWithEarlierAis(stamp, empties.get(clip.path), filing));
    }
    return getKeptWithinCaps(kept);
  },
  // (a note event wakes this model job only for a path inside the clips folder: waker.ts)
  noteWake: (path, conv) => getIsClip(path, conv)
};

if (typeof module !== 'undefined') module.exports = { loomJobClipSummary };
