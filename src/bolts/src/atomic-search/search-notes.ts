// caps: none
// Bolts (thin wrapper over the notes index): Search with the engine, in the plugin. Ports find_notes and the `ask`
// job of dev/engine/zk.py / zk_server.py. The index answers with vectors when it can and words when it cannot; the
// floor is ask_floor for vectors and its own floor for words. When the best hit is at or above the floor the answer
// is "strong" and lists only hits at or above it; otherwise it lists the nearest three. The answer has the shape of
// /api/ask, so markZkHits and engine-search.ts draw it unchanged.
// searchNotes({ index, question, vault: { name, path }, settings, limit? })
//   -> { strong, floor, scale, hits: [{ vault, vault_path, rel, title, similarity, snippet, uri }] }
//   settings: askFloor (vectors), wordAskFloor (words); the index is synced first, so a note typed by hand is found
// Tested in Node (test/atomic-search/search-notes.test.js).
const { getSnippet } = require('./note-snippet.ts');
const { getTuningDefaults } = require('../atomic-maintenance/tuning-settings.ts');
const { getStem } = require('../atomic-place/decide-place.ts');

const DEFAULT_LIMIT = 8;
const WEAK_SHOWN = 3;
const SIMILARITY_PLACES = 1000;

type Vault = { name: string; path: string };

/** @returns {number} the setting when it is a real number, else the default */
function getFloorOf(settings: Record<string, unknown>, key: string): number {
  const value = settings[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : (getTuningDefaults()[key] as number);
}

/** The link that opens a note of this vault; no path on the disk, so it works on a phone. */
function getNoteUri(vault: Vault, rel: string): string {
  const file = rel.replace(/\.md$/i, '');
  return `obsidian://open?vault=${encodeURIComponent(vault.name)}&file=${encodeURIComponent(file)}`;
}

function makeHit(hit: { rel: string; score: number }, context: { vault: Vault; index: any }) {
  return {
    vault: context.vault.name,
    vault_path: context.vault.path,
    rel: hit.rel,
    title: getStem(hit.rel),
    similarity: Math.round(hit.score * SIMILARITY_PLACES) / SIMILARITY_PLACES,
    snippet: getSnippet(context.index.shown(hit.rel)),
    uri: getNoteUri(context.vault, hit.rel)
  };
}

async function searchNotes(options: {
  index: any;
  question: string;
  vault: Vault;
  settings: Record<string, unknown>;
  limit?: number;
}) {
  const question = String(options.question || '').trim();
  if (!question) throw new Error('Type a question.');
  const { index, vault } = options;
  await index.sync();
  const found: Array<{ rel: string; score: number; scale: string }> = await index.search(
    question,
    options.limit || DEFAULT_LIMIT
  );
  const scale = found.length ? found[0].scale : index.scale();
  const floor = getFloorOf(options.settings || {}, scale === 'words' ? 'wordAskFloor' : 'askFloor');
  const isStrong = found.length > 0 && found[0].score >= floor;
  const shown = isStrong ? found.filter((hit) => hit.score >= floor) : found.slice(0, WEAK_SHOWN);
  return { strong: isStrong, floor, scale, hits: shown.map((hit) => makeHit(hit, { vault, index })) };
}

if (typeof module !== 'undefined') module.exports = { searchNotes };
