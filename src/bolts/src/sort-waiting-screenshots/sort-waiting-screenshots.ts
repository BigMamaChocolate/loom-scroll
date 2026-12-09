// caps: notes-write
// The "Sort old screenshots" batch (fix 7.3). readBatch deals the next waiting screenshots (oldest first, text cleaned,
// never one already dealt this session); applyBatchAnswers files / trashes / skips them by the answers the page
// collected, through the normal filing path (file-screenshot-notes: one undo step each; a skipped or unanswered one
// stays waiting; a trashed one is set aside, never deleted). Voice notes are not screenshots and are not dealt.
// readBatch(vault, { size, dealt: hashes }) -> shots [{ hash, body, taken, ... }]; vault = { adapter, outside? }
// applyBatchAnswers(vault, answers, session?) -> bringInShots' result;
//   answers = { [hash]: { action, kind?, tags?, name?, pick? } } (name and pick as the review window answers)
//   session = { handOver?, folders? } as bringInShots takes
// Tested in Node (test/sort-waiting-screenshots/sort-waiting-screenshots.test.js).
const { listPendingShots, bringInShots } = require('../file-screenshot-notes/file-screenshot-notes.ts');
const { SCREENSHOT_KINDS } = require('../intake-types/intake-types.ts');

type Answer = { action: string; kind?: string; tags?: string[]; name?: string; pick?: string };
type Vault = { adapter: any; outside?: any };

async function readBatch(vault: Vault, options: { size: number; dealt: string[] }): Promise<any[]> {
  const dealt = new Set(options.dealt);
  const pending = await listPendingShots(vault.adapter, vault.outside);
  return pending
    .filter((shot: any) => SCREENSHOT_KINDS.includes(shot.type) && !dealt.has(shot.hash))
    .slice(0, options.size);
}

async function applyBatchAnswers(vault: Vault, answers: Record<string, Answer>, session: any = {}) {
  const review = async (shot: any) => {
    const answer = answers[shot.hash];
    if (!answer) return { action: 'skip' };
    if (answer.action === 'file')
      return {
        action: 'file',
        body: shot.body,
        kind: answer.kind,
        tags: answer.tags,
        name: answer.name,
        pick: answer.pick
      };
    return { action: answer.action === 'trash' ? 'trash' : 'skip' };
  };
  return bringInShots(vault.adapter, vault.outside, { review, handOver: session.handOver, folders: session.folders });
}

if (typeof module !== 'undefined') module.exports = { readBatch, applyBatchAnswers };
