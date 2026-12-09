// caps: none
// Bolts (rules): the small pure decisions the Work Assistant plugin class makes. Data in, data out; no Obsidian.

// A project's cover property ("[[atlas.svg]]", "![[atlas.png|300]]" or a plain path) as the link to look up; null when
// there is none.
function getWhCoverLink(raw) {
  if (typeof raw !== 'string') return null;
  const link = raw
    .replace(/^!?\[\[/, '')
    .replace(/\]\]$/, '')
    .split('|')[0]
    .trim();
  if (!link || /^[a-z]+:\/\//i.test(link)) return null; // nothing is fetched from the internet
  return link;
}

// "It's done" on an open loop: the note text with the loop's line ticked ("- [ ]" to "- [x]"), or null when the line is
// no longer there.
function getWhTickLoopText(text, loop) {
  const i = text.indexOf(loop.raw);
  if (i < 0) return null;
  return text.slice(0, i) + loop.raw.replace('[ ]', '[x]') + text.slice(i + loop.raw.length);
}

// The line a tick put back as it was.
function getWhUntickLoopText(text, loop) {
  return text.replace(loop.raw.replace('[ ]', '[x]'), () => loop.raw);
}

// The art folder's images as [{ path, label }], by path; none while no folder is set. `files` are [{ path, basename }].
// The folder matches in any case (Windows and a phone do not agree on it) and its subfolders count.
function getWhArtList(files, folder, isImagePath) {
  if (!folder) return [];
  const prefix = (folder + '/').toLowerCase();
  return files
    .filter((file) => file.path.toLowerCase().startsWith(prefix) && isImagePath(file.path))
    .sort((left, right) => (left.path < right.path ? -1 : 1))
    .map((file) => ({ path: file.path, label: file.basename || file.path.slice(file.path.lastIndexOf('/') + 1) }));
}

const RANK = { word: 0, imageOnly: 1, rest: 2 };
const getLabelRank = (card: { type?: string; [field: string]: unknown }): number =>
  card.type === 'word' ? RANK.word : card.imageOnly ? RANK.imageOnly : RANK.rest;

// Which cards the label engine asks about, in order: words first, then picture-only cards, then the rest.
// `skip(card)` says a card is never labelled; `keyOf(card)` is its cache key (id + note mtime).
function getWhLabelCandidates(cards, keyOf, skip) {
  const out = [],
    seen = new Set();
  for (const card of cards) {
    if (skip(card) || seen.has(card.id)) continue;
    seen.add(card.id);
    out.push({ key: keyOf(card), card: card, rank: getLabelRank(card) });
  }
  return out.sort((left, right) => left.rank - right.rank);
}

if (typeof module !== 'undefined')
  module.exports = { getWhCoverLink, getWhTickLoopText, getWhUntickLoopText, getWhArtList, getWhLabelCandidates };
