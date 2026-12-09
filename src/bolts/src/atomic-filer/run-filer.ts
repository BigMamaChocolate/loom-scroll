// caps: none
// Bolts (thin wrapper over the vault adapter and the chosen AI): the filer, the `process` and `preview` jobs of
// dev/engine/zk.py (Pipeline.run_once) for typed notes on any device. A run: sync the notes index, scan the inbox
// folders, and per file: claim it (rename, so another device leaves it), skip a content already filed, integrate it
// (integrate-file), and on a failure move it to `<inbox>/_failed/` with a `.error.txt`. The AI Off: nothing runs,
// the one Off line comes back. An unreachable AI stops the run and leaves every file in its inbox for next time.
// createFiler({ adapter, trash, index, chatJson, embed, settings, dir, deviceId, now, isOn? })
//   adapter: Obsidian's vault adapter (exists, read, write, list, stat, mkdir, rename); trash(path): Obsidian's
//   trash (app.vault.trash, so a filed note can be taken back); index: createAtomicIndex; chatJson, embed: the
//   chosen AI's; settings: { inboxFolders, parkFolder?, notesFolder, sourcesFolder, mdSettleSeconds, topK?,
//   mergeStyle?, floors };
//   dir: the plugin folder for the progress file; now(): ms; isOn(): false while the AI is Off
// filer.run() / filer.preview() -> { status: 'done' | 'off' | 'phone' | 'down' | 'error', message, isDry, lines,
//   files }
//   files: [{ name, status: 'filed' | 'skipped' | 'failed' | 'waits', placements, error? }]
// Tested in Node (test/atomic-filer/run-filer.test.js, integrate-file.test.js).
const { scanInbox } = require('./inbox-scan.ts');
const { makeClaimPath, getClaimState } = require('./inbox-claim.ts');
const { createFilerState } = require('./filer-state.ts');
const { readInboxFile } = require('./read-inbox-file.ts');
const { readTakenNames } = require('./take-names.ts');
const { placeInboxFile } = require('./integrate-file.ts');
const { failFile, restoreFile } = require('./fail-file.ts');
const { createTimeoutCount, TIMEOUT_LIMIT } = require('./count-timeouts.ts');
const { formatPlacement, formatFailure } = require('./preview-lines.ts');
const { FILING_NEEDS_AI_WORDS, PHONE_INBOX_WORDS, isOffError, isPhoneError, isDownError } = require('./off-words.ts');

const TIMEOUT_GIVE_UP_WORDS = `The AI did not answer in time ${TIMEOUT_LIMIT} times, so Loom stopped asking.`;
const MS_PER_SECOND = 1000;
const DEFAULT_SETTLE_SECONDS = 300;

/** Renames the file to a claim name; null when it is gone or another device got there first. */
async function makeClaim(file: any, context: any): Promise<string | null> {
  const { deviceId } = context;
  const now: number = context.now();
  if (file.claim && getClaimState(file.claim, deviceId, now) === 'mine') return file.path;
  const target = makeClaimPath(file.original, deviceId, now);
  try {
    await context.adapter.rename(file.path, target);
    return target;
  } catch (error) {
    return null;
  }
}

/** Which stop an error means: the AI is Off, this is a phone holding Local, or the AI could not be reached. */
function getStopOf(error: any): string {
  if (isOffError(error)) return 'off';
  return isPhoneError(error) ? 'phone' : 'down';
}

/**
 * A timed-out call may still be billed, so each timeout is counted for its file; the third one gives up on the file.
 * @returns the error to fail the file with, or null while the file may be tried again
 */
function getGiveUpError(error: any, file: any, context: any): Error | null {
  if (!error || error.timedOut !== true || context.isDry) return null;
  if (context.timeouts.add(file.original) < TIMEOUT_LIMIT) return null;
  return new Error(`${TIMEOUT_GIVE_UP_WORDS} (${error.message})`);
}

/** An Off or unreachable AI gives the file back and stops the run; any other error moves the file to _failed. */
async function handleFailure(error: any, files: { file: any; current: any }, context: any): Promise<any> {
  const { file, current } = files;
  const { adapter, isDry } = context;
  const giveUp = getGiveUpError(error, file, context);
  const failure = giveUp || error;
  if (isOffError(error) || (isDownError(error) && !giveUp)) {
    if (!isDry) await restoreFile(adapter, current.path, file.original);
    return { name: file.name, status: 'waits', placements: [], stop: getStopOf(error) };
  }
  context.timeouts.clear(file.original);
  if (!isDry) {
    await failFile(adapter, { path: current.path, original: file.original }, { error: failure, now: context.now() });
  }
  return { name: file.name, status: 'failed', placements: [], error: (failure && failure.message) || String(failure) };
}

async function runFile(file: any, context: any): Promise<any> {
  const { adapter, isDry, state } = context;
  const current = { ...file };
  if (!isDry) {
    const claimed = await makeClaim(file, context);
    if (!claimed) return { name: file.name, status: 'waits', placements: [] };
    current.path = claimed;
  }
  try {
    const content = await readInboxFile(adapter, current.path);
    const rec = state.get(content.hash);
    if (rec && rec.status === 'done') {
      if (!isDry) await context.trash(current.path);
      return { name: file.name, status: 'skipped', placements: [] };
    }
    const placements = await placeInboxFile(current, content, context);
    context.timeouts.clear(file.original);
    return { name: file.name, status: isDry ? 'preview' : 'filed', placements };
  } catch (error) {
    return handleFailure(error, { file, current }, context);
  }
}

function getFileLines(outcome: any): string[] {
  if (outcome.status === 'failed') return [formatFailure(outcome.name, outcome.error)];
  if (outcome.status !== 'filed' && outcome.status !== 'preview') return [];
  const count = outcome.placements.length;
  const header = `${outcome.name.replace(/\.md$/, '')}: ${count} ${count === 1 ? 'note' : 'notes'}`;
  return [header, ...outcome.placements.flatMap((placement: any) => formatPlacement(placement))];
}

async function runOnce(options: any, isDry: boolean) {
  const { adapter, settings } = options;
  const state = createFilerState(adapter, options.dir);
  await state.load();
  try {
    await options.index.sync();
  } catch (error) {
    return { status: 'error', message: (error && error.message) || String(error), isDry, lines: [], files: [] };
  }
  const folders = [settings.notesFolder, settings.sourcesFolder];
  const takenNames = await readTakenNames(adapter, folders);
  const settleMs = (settings.mdSettleSeconds ?? DEFAULT_SETTLE_SECONDS) * MS_PER_SECOND;
  const waiting = await scanInbox(adapter, settings.inboxFolders, {
    now: options.now(),
    settleMs,
    deviceId: options.deviceId,
    parkFolder: settings.parkFolder
  });
  const context = { ...options, isDry, state, takenNames };
  const files: any[] = [];
  const lines: string[] = [];
  let status = 'done';
  for (const file of waiting) {
    const outcome = await runFile(file, context);
    files.push(outcome);
    lines.push(...getFileLines(outcome));
    if (outcome.stop) {
      status = outcome.stop;
      break;
    }
  }
  const message = { off: FILING_NEEDS_AI_WORDS, phone: PHONE_INBOX_WORDS }[status as string] || '';
  return { status, message, isDry, lines, files };
}

function createFiler(given: any) {
  // `timeouts` is given by the plugin so the count outlives one run (it makes a new filer for every run)
  const options = { ...given, timeouts: given.timeouts || createTimeoutCount() };
  const run = async (isDry: boolean) => {
    if (options.isOn && !options.isOn()) {
      return { status: 'off', message: FILING_NEEDS_AI_WORDS, isDry, lines: [], files: [] };
    }
    return runOnce(options, isDry);
  };
  return { run: () => run(false), preview: () => run(true) };
}

if (typeof module !== 'undefined') module.exports = { createFiler };
