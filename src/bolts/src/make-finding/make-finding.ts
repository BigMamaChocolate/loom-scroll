// caps: none
// Bolts (model): builds one finding v1 for a rules job, so every job stamps the same fields (contract: Finding v1).
// loomMakeFinding(job, { kind, subject, note, text?, data, quotes?, now }) -> Finding
//   id = job.id + ':' + loomHash(kind + '|' + subject); one source, the note the finding came from.
//   source.hash is the hash of the note text when the job read it; a job that never read the note passes no text and
//   the hash is of path and mtime.
// kit requires (dev/tools/to-modules.js)
const { loomHash } = require('../hash/hash.ts');

import type { Finding, Fresh } from '../contracts/contracts-types.ts';

interface FindingInput {
  kind: string;
  subject: string;
  note: { path: string; mtime: number };
  text?: string;
  data: Record<string, unknown>;
  quotes?: Finding['quotes'];
  now: number;
}

function makeLoomFinding(job: { id: string; fresh: Fresh }, input: FindingInput): Finding {
  const modifiedTime = input.note.mtime || 0;
  const hashedText = input.text === undefined ? input.note.path + '|' + modifiedTime : input.text;
  return {
    v: 1,
    id: job.id + ':' + loomHash(input.kind + '|' + input.subject),
    job: job.id,
    kind: input.kind,
    subject: input.subject,
    made: input.now,
    by: 'rules',
    sources: [{ path: input.note.path, hash: loomHash(hashedText), mtime: modifiedTime }],
    quotes: input.quotes || [],
    data: input.data,
    guess: false,
    fresh: job.fresh
  };
}

if (typeof module !== 'undefined') module.exports = { makeLoomFinding };
