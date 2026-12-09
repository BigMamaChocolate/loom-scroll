// caps: none
// Bolts (pure): Keep on a screenshot that waited as backlog hands its text to the note engine, because filing gave an
// old one no copy. A new file in Inbox/Raw as a write of the Keep command (one undo step), named like File it names it
// (-2, -3 when taken). Kinds that get no copy: engine-handover-kinds.ts. A note filed as new already had its copy.
// getEngineCopyWrite({ finding, lines }, ctx) -> Promise<write[]>   (none, or one { path, after })
const { getIsEngineKind, getEngineCopyName } = require('../engine-handover-kinds/engine-handover-kinds.ts');

const { getFolderNames } = require('../folder-names/folder-names.ts');

const FIRST_COPY = 2;

type CopyContext = { exists?: (path: string) => Promise<any>; folders?: Record<string, unknown> };

async function getFreeRawPath(job: { box: string; name: string }, exists?: CopyContext['exists']): Promise<string> {
  const { box, name } = job;
  const stem = name.replace(/\.md$/, '');
  let path = `${box}/${name}`;
  for (let attempt = FIRST_COPY; exists && (await exists(path)); attempt++) path = `${box}/${stem}-${attempt}.md`;
  return path;
}

async function getEngineCopyWrite(job: { finding: any; lines: string[] }, ctx: CopyContext) {
  const shot = job.finding.data || {};
  if (!shot.backlog || !getIsEngineKind(shot.kind) || !job.lines.length) return [];
  const box = getFolderNames(ctx.folders).inboxRaw;
  const path = await getFreeRawPath({ box, name: getEngineCopyName(shot.taken, !!shot.voice) }, ctx.exists);
  return [{ path, after: job.lines.join('\n') + '\n' }];
}

if (typeof module !== 'undefined') module.exports = { getEngineCopyWrite };
