// caps: none
// kit requires (dev/tools/to-modules.js)
const { getProjectKey } = require('../../../bolts/src/zones/zones.js');
const { getIsPictureCard } = require('../../../bolts/src/note-kinds/note-kinds.ts');
// Shuttle (view-model) helper: the pictures pass of the Work Home feed (zones.js 286-302). A card gets `pics` [{ path,
// note, label }]:
// first the images its own notes embed (a finding's data.images, links resolved by host.resolveImage), then the cover
// of its project
// (host.coverPath). Paths in the vault only. No pass at all unless the host can resolve images or covers. A photo,
// clip or liked video note lends no embedded picture (those belong to the scroll's media cards only).
const loomWorkFeedPics = {
  add(cards, findings, host) {
    if (!host.resolveImage && !host.coverPath) return;
    const state = {
      host,
      linksOf: loomWorkFeedPics.linksByPath(findings),
      covered: findings.filter((found) => found.kind === 'project' && found.data.cover)
    };
    for (const card of cards) {
      const pics = loomWorkFeedPics.picsFor(card, state);
      if (pics.length) card.pics = pics;
    }
  },
  linksByPath(findings) {
    const linksOf = new Map();
    for (const found of findings) {
      const path = found.sources[0] && found.sources[0].path;
      if (found.data.images && !linksOf.has(path)) linksOf.set(path, found.data.images);
    }
    return linksOf;
  },
  picsFor(card, state) {
    const pics = [];
    const have = new Set();
    const add = (path, note, label) => {
      if (!path || have.has(path)) return;
      have.add(path);
      pics.push({ path, note, label });
    };
    for (const path of card.paths || []) loomWorkFeedPics.embedded(path, state, add);
    for (const path of card.paths || []) loomWorkFeedPics.cover(path, state, add);
    return pics;
  },
  // (a photo, clip or liked video lends no picture: media pictures belong to the scroll only; user, 2026-11-08)
  isMedia(note) {
    return getIsPictureCard(note && note.fm); // (the kinds table: note-kinds.ts)
  },
  embedded(path, state, add) {
    const note = state.host.noteMeta(path);
    if (!note || !state.host.resolveImage || loomWorkFeedPics.isMedia(note)) return;
    for (const link of state.linksOf.get(path) || [])
      add(state.host.resolveImage(link, note.path), note.path, note.basename);
  },
  cover(path, state, add) {
    const note = state.host.noteMeta(path);
    const key = note && note.fm && note.fm.project ? getProjectKey(note.fm.project) : '';
    const own = state.covered.find((found) => found.subject === path);
    const project = own || (key ? state.covered.find((found) => found.data.name.toLowerCase() === key) : null);
    if (!note || !project || !state.host.coverPath) return;
    const projectNote = state.host.noteMeta(project.subject);
    add(state.host.coverPath(projectNote), projectNote.path, projectNote.basename);
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkFeedPics };
