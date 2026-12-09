// caps: none
// Bolts (pure): the likes that wait for review. The plugin keeps this state in a file of its own in the plugin's folder
// (one per device; never in a note, never in data.json); nothing becomes a note until it is filed. Pure functions on a
// plain state object.
// makeState() / readState(saved) -> { pending: like[], letGo: id[] }  (missing parts are made)
// addPending(state, { likes, source, knownIds }) -> state with the new likes added; skips ids already waiting, let go
//   or in knownIds
// getBatch(state, { source, dealt, size }) -> the next likes of that source ('new' | 'old') not dealt yet
// settle(state, answers) -> state; answers = { [id]: { action: 'file' | 'out' | 'skip' } }: file leaves the list, out
//   (Let go) leaves it and is remembered so the like never returns, skip stays
// mergeStates(state, older) -> state with an older list added in: add-only (a waiting like leaves only if the older
//   list let it go); merging the same list twice is the same as once
// Tested in Node (test/youtube-pending/youtube-pending.test.js).
type Source = 'new' | 'old';
interface PendingLike {
  id: string;
  source: Source;
  [key: string]: any;
}
interface LikesState {
  pending: PendingLike[];
  letGo: string[];
}

const makeState = (): LikesState => ({ pending: [], letGo: [] });

function readState(saved: any): LikesState {
  const state = makeState();
  if (!saved || typeof saved !== 'object') return state;
  return {
    pending: Array.isArray(saved.pending) ? saved.pending : state.pending,
    letGo: Array.isArray(saved.letGo) ? saved.letGo : state.letGo
  };
}

function addPending(state: LikesState, add: { likes: any[]; source: Source; knownIds: string[] }): LikesState {
  const { likes, source, knownIds } = add;
  const taken = new Set<string>([...state.pending.map((like) => like.id), ...state.letGo, ...knownIds]);
  const added: PendingLike[] = [];
  for (const like of likes) {
    if (taken.has(like.id)) continue;
    taken.add(like.id);
    added.push({ ...like, source });
  }
  return { ...state, pending: [...state.pending, ...added] };
}

function getBatch(state: LikesState, ask: { source: Source; dealt: string[]; size: number }): PendingLike[] {
  const { source, dealt, size } = ask;
  const skip = new Set(dealt);
  return state.pending.filter((like) => like.source === source && !skip.has(like.id)).slice(0, size);
}

function settle(state: LikesState, answers: Record<string, { action: string }>): LikesState {
  const letGo = [...state.letGo];
  const pending = state.pending.filter((like) => {
    const action = answers[like.id] && answers[like.id].action;
    if (action === 'out') letGo.push(like.id);
    return action !== 'file' && action !== 'out';
  });
  return { ...state, pending, letGo };
}

function mergeStates(state: LikesState, older: any): LikesState {
  const other = readState(older);
  const letGo = [...new Set([...state.letGo, ...other.letGo])];
  const isLetGo = new Set(letGo);
  const waiting = new Set(state.pending.map((like) => like.id));
  const added = other.pending.filter((like) => like && !waiting.has(like.id));
  return { ...state, letGo, pending: [...state.pending, ...added].filter((like) => !isLetGo.has(like.id)) };
}

if (typeof module !== 'undefined') module.exports = { makeState, readState, addPending, getBatch, settle, mergeStates };
