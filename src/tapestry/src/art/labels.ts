// caps: local-model
/*
 * Work Home optional labels, no Obsidian in it (tested in Node: test/labels.test.js). A local model (Ollama) may
 * suggest, for a card's note, a
 * motif (one id from the line-art families in art.js) and one word. It runs only in the engine tick (plugin.js
 * labelTick), one card per tick,
 * never on scroll or open, and the answer is checked before it is kept:
 *   motif: one of whLabelMotifs()          word: letters A-Z only, 1 to 12 of them
 * Anything else is thrown away (the other half of the answer may still be used). The result is cached by card id + note
 * mtime in the
 * plugin's data, so the same note version is never asked twice (a refused answer is cached as empty too). Nothing waits
 * for it: with Ollama
 * off or an answer that fails the check, the code-picked motif and the type label stay as they were.
 *  whLabelKey(id, mtime)            -> cache key
 *  whLabelValidate(reply, motifs)   -> { m, w } ('' for a half that failed)
 *  whLabelPrompt(card)              -> { system, user, schema }
 *  whCleanLabelCache(raw)           -> a clean cache (at most WH_LABEL_CACHE_MAX entries, newest kept)
 *  whLabelEntry(cache, key)         -> { m, w } or null when there is nothing to show
 *  whLabelWord(entry, mode)         -> the word as shown: 'title' (Word) or 'caps' (WORD)
 *  whCreateLabeler({ ask, now, backoffMs }) -> { step(cache, candidates) -> Promise<{ state, cache }> }
 * candidates = [{ key, card }] in the order to try. state: 'changed' (a new label to show), 'empty' (asked, nothing
 * usable),
 * 'idle' (everything is cached), 'down' (Ollama unreachable: waits backoffMs), 'waiting' (still in that wait), 'failed'
 * (one bad call).
 */

const WH_LABEL_WORD_MAX = 12;
const WH_LABEL_CACHE_MAX = 300;
const WH_LABEL_TEXT_MAX = 140; // characters of a card's text sent to the model
const WH_LABEL_MAX_FAILS = 2; // bad calls for one card before it is skipped
const WH_LABEL_BACKOFF_MINUTES = 10;
const WH_SECONDS_PER_MINUTE = 60;
const WH_MS_PER_SECOND = 1000;
const WH_LABEL_BACKOFF = WH_LABEL_BACKOFF_MINUTES * WH_SECONDS_PER_MINUTE * WH_MS_PER_SECOND;

// the motif ids the model may pick: the families in WH_MOTIF that have a small ornament (not the big construction,
// which is for fillers)
function getWhLabelMotifs() {
  const art = require('./art.ts');
  const ids = [];
  for (const k of Object.keys(art.WH_MOTIF)) {
    const file = art.WH_MOTIF[k];
    if (art.WH_ORN[file] && !ids.includes(file)) ids.push(file);
  }
  return ids;
}

const getWhLabelKey = (identifier, mtime) => String(identifier) + '@' + (Number(mtime) || 0);

function validateWhLabel(reply, motifs) {
  const result = reply && typeof reply === 'object' && !Array.isArray(reply) ? reply : {},
    list = motifs || getWhLabelMotifs();
  const match = typeof result.motif === 'string' && list.includes(result.motif.trim()) ? result.motif.trim() : '';
  const width =
    typeof result.word === 'string' && /^[A-Za-z]{1,12}$/.test(result.word.trim()) ? result.word.trim() : '';
  return { m: match, w: width };
}

function getWhLabelPrompt(card) {
  const currentCard = card || {},
    bits = [currentCard.title, currentCard.word, currentCard.text, currentCard.sub]
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.replace(/\s+/g, ' ').trim().slice(0, WH_LABEL_TEXT_MAX));
  const motifs = getWhLabelMotifs();
  return {
    system:
      'You label one card in a notes app. Answer with JSON only: {"motif": one of ' +
      motifs.map((motif) => '"' + motif + '"').join(', ') +
      ', "word": ONE English word of at most ' +
      WH_LABEL_WORD_MAX +
      " letters, letters A-Z only}. The word names the card's theme. No sentence, no punctuation.",
    user: 'Card type: ' + (currentCard.type || 'note') + '\n' + bits.join('\n'),
    schema: {
      type: 'object',
      properties: { motif: { type: 'string', enum: motifs }, word: { type: 'string' } },
      required: ['motif', 'word']
    }
  };
}

function getWhCleanLabelCache(raw) {
  const out = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const motifs = getWhLabelMotifs();
    for (const k of Object.keys(raw)) {
      const event = raw[k];
      if (!event || typeof event !== 'object') continue;
      out[k] = validateWhLabel({ motif: event.m, word: event.w }, motifs);
    }
  }
  const keys = Object.keys(out);
  if (keys.length > WH_LABEL_CACHE_MAX) for (const k of keys.slice(0, keys.length - WH_LABEL_CACHE_MAX)) delete out[k];
  return out;
}

function getWhLabelEntry(cache, key) {
  const event = cache && cache[key];
  return event && (event.m || event.w) ? event : null;
}

function getWhLabelWord(entry, mode) {
  const width = entry && entry.w ? entry.w : '';
  if (!width) return '';
  return mode === 'caps' ? width.toUpperCase() : width.charAt(0).toUpperCase() + width.slice(1).toLowerCase();
}

// the first candidate not yet cached and not failed too often
function findWhNextCandidate(card, candidates, failed) {
  return (candidates || []).find(
    (candidate) =>
      candidate && candidate.key && !card[candidate.key] && (failed[candidate.key] || 0) < WH_LABEL_MAX_FAILS
  );
}

// the cache with the new entry added, oldest entries cut past the limit
function addWhLabelEntry(card, key, entry) {
  const out = Object.assign({}, card, { [key]: entry });
  const keys = Object.keys(out);
  if (keys.length > WH_LABEL_CACHE_MAX) for (const k of keys.slice(0, keys.length - WH_LABEL_CACHE_MAX)) delete out[k];
  return out;
}

function createWhLabeler(options) {
  const ask = options.ask,
    now = options.now || (() => Date.now()),
    backoff = options.backoffMs === null || options.backoffMs === undefined ? WH_LABEL_BACKOFF : options.backoffMs,
    motifs = getWhLabelMotifs();
  let waitUntil = 0;
  const failed = {};
  return {
    async step(cache, candidates) {
      const card = cache || {};
      const next = findWhNextCandidate(card, candidates, failed);
      if (!next) return { state: 'idle', cache: card };
      if (now() < waitUntil) return { state: 'waiting', cache: card };
      let reply;
      try {
        reply = await ask(getWhLabelPrompt(next.card));
      } catch (error) {
        if (error && error.down) {
          waitUntil = now() + backoff;
          return { state: 'down', cache: card };
        }
        failed[next.key] = (failed[next.key] || 0) + 1;
        return { state: 'failed', cache: card };
      }
      const entry = validateWhLabel(reply, motifs);
      return { state: entry.m || entry.w ? 'changed' : 'empty', cache: addWhLabelEntry(card, next.key, entry) };
    }
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    WH_LABEL_WORD_MAX,
    WH_LABEL_CACHE_MAX,
    getWhLabelMotifs,
    getWhLabelKey,
    validateWhLabel,
    getWhLabelPrompt,
    getWhCleanLabelCache,
    getWhLabelEntry,
    getWhLabelWord,
    createWhLabeler
  };
