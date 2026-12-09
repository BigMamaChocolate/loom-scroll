// caps: none
// "Since you last looked" (from Worldkeeper): what came in after the last look, and the totals by outcome.
// recapSince(recent, lastSeen, outcomes) -> { fresh, tot }: recent = newest first [{ when (ISO), items: [{ outcome }]
// }],
// lastSeen = ISO or '' (then everything is fresh), outcomes = the outcomes to count (default added / held / idea).

/** One visit's worth of changes: when it happened (ISO) and what each item came to. */
interface RecentEntry {
  when: string;
  source?: string;
  items?: Array<{ outcome: string }>;
}

/** The plugin's saved recap data. */
interface RecapState {
  recent?: RecentEntry[];
  lastSeen?: string;
}

interface RecapWords {
  title: string;
  caughtUp: string;
  counts?: boolean;
  outcomes?: string[];
  line(tot: Record<string, number>, fresh: RecentEntry[]): string;
  held?(tot: Record<string, number>): string;
}

function getRecapSince(
  recent: RecentEntry[] | undefined,
  lastSeen: string,
  outcomes?: string[]
): { fresh: RecentEntry[]; tot: Record<string, number> } {
  const fresh = (recent || []).filter((entry) => !lastSeen || entry.when > lastSeen);
  const tot: Record<string, number> = {};
  for (const outcome of outcomes || ['added', 'held', 'idea']) tot[outcome] = 0;
  for (const entry of fresh)
    for (const item of entry.items || []) if (tot[item.outcome] !== undefined) tot[item.outcome]++;
  return { fresh, tot };
}

// ---- the feature (contract: dev\docs\kit-feature-contract.md) ----
// createRecap(needs) -> { id, moments, look, offer, act, undo }. Moment: open. Model-free; it reads, it never writes
// notes.
//   needs.state { get() -> { recent, lastSeen }, save() } needs.words { title, caughtUp, counts: bool, line(tot, fresh)
//   -> string, held(tot) -> string|'' }
// offer('open') -> [] when nothing is new (the plugin may draw its own quiet line from look()); else one card with
// lines.
// act 'caught' = "Caught up": lastSeen moves to the newest look; one undo step puts the old mark back.
// words.counts false (work words): the lines say what happened in plain words with no numbers.
function createRecap(needs: {
  id?: string;
  now?: () => number;
  state: { get(): RecapState | undefined; save(): Promise<unknown> };
  words: RecapWords;
}) {
  const recordId = needs.id || 'recap';
  const words = needs.words || ({} as RecapWords);
  const now = needs.now || (() => Date.now()); // ms, like every other feature; it makes its own ISO mark
  const look = () => {
    const state = needs.state.get() || {};
    const recap = getRecapSince(state.recent, state.lastSeen || '', words.outcomes);
    return {
      fresh: recap.fresh,
      tot: recap.tot,
      seen: state.lastSeen || '',
      any: !!(state.recent && state.recent.length)
    };
  };
  function offer(moment: string) {
    if (moment !== 'open') return [];
    const looked = look();
    if (!looked.fresh.length) return [];
    const lines = [words.line(looked.tot, looked.fresh)];
    const held = words.held ? words.held(looked.tot) : '';
    if (held) lines.push(held);
    return [
      {
        key: recordId + ':' + looked.fresh[0].when,
        source: recordId,
        title: words.title,
        lines,
        data: { held: !!held, newest: looked.fresh[0].when, last: looked.fresh[0].source },
        actions: [{ id: 'caught', label: words.caughtUp, primary: true }]
      }
    ];
  }
  async function act(card: unknown, actionId: string, context?: { rec?: (op: { kind: string; was: string }) => void }) {
    if (actionId !== 'caught') return { done: false };
    const state = needs.state.get()!;
    const rec = (context && context.rec) || (() => {});
    rec({ kind: 'seen', was: state.lastSeen || '' });
    state.lastSeen = new Date(now()).toISOString();
    await needs.state.save();
    return { done: true };
  }
  async function undo(operation: { kind: string; was: string } | null | undefined) {
    if (operation && operation.kind === 'seen') {
      needs.state.get()!.lastSeen = operation.was;
      await needs.state.save();
    }
  }
  return { id: recordId, moments: ['open'], look, offer, act, undo };
}

if (typeof module !== 'undefined') module.exports = { createRecap, getRecapSince };
