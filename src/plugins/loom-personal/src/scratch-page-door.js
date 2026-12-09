// caps: notes-read, notes-write
// Loom Personal (S13, one way in): the door that puts a thought on the Scratch page instead of writing a note in
// the Scratch folder: the Home box park (source "home box").
//   makePageInboxDoor(plugin)   the Home box's inbox door: { add, replace, remove } over the page. The id handed back
//                               is the thought's words; replace (a topic chip) edits that thought, remove (undo) lets
//                               it go (copied to the Let go folder first, never hard-deleted).
// The stamp's facts come from the registry Loom-Pages shares (shared-page-state.ts) when it is installed. The phone
// drain's page target is shuttle/src/home/scratch-page-drain.ts.
// Test: test/home-box-methods.test.js, test/plugin.test.js
const { makeScratchPageFiles } = require('../../../shuttle/src/home/scratch-page-files.ts');
const { getSharedPageState } = require('../../../shuttle/src/home/shared-page-state.ts');
const { getThoughts } = require('../../../bolts/src/scratch-page/scratch-page.js');

const HOME_BOX_SOURCE = 'home box';
const { getScratchPageOf, getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

/** @param {string} text @returns {string} the words on one line (as the page keeps them) */
const toWords = (text) =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim();

/** @param {any} plugin @param {Date} [moment] */
function makeFiles(plugin, moment) {
  return makeScratchPageFiles({
    adapter: plugin.app.vault.adapter,
    pagePath: getScratchPageOf(plugin.settings),
    folders: getFoldersOf(plugin.settings),
    now: moment ? () => moment : undefined
  });
}

/** @returns {{ day: number, thought: number } | null} the first thought on the page with exactly these words */
function findPlace(page, words) {
  for (let day = 0; day < page.days.length; day++) {
    const found = getThoughts(page.days[day]).findIndex((thought) => toWords(thought.text) === words);
    if (found >= 0) return { day, thought: found };
  }
  return null;
}

/** @param {any} plugin the Home box's inbox door over the Scratch page */
function makePageInboxDoor(plugin) {
  const getFiles = () => makeFiles(plugin);
  const locate = async (thoughtId) => {
    const read = await getFiles().readScratchPage();
    return read.ok ? findPlace(read.page, toWords(thoughtId)) : null;
  };
  return {
    async add(text) {
      const words = toWords(text);
      if (!words) throw new Error('Write something to park first.');
      const gather = getSharedPageState().gatherScratchFacts; // (installed by Loom-Pages; none without it)
      const facts = { ...(typeof gather === 'function' ? gather(words) : {}), source: HOME_BOX_SOURCE };
      const done = await getFiles().addThought({ text: words, facts });
      if (!done.ok) throw new Error(done.error);
      return words;
    },
    async replace(thoughtId, text) {
      const place = await locate(thoughtId);
      const done = place ? await getFiles().editThought(place, text) : { ok: false };
      if (!done.ok) throw new Error('That thought is no longer on the Scratch page');
      return toWords(text); // the thought's words now: the id for the next change
    },
    async remove(thoughtId) {
      const place = await locate(thoughtId);
      if (place) await getFiles().moveThoughtToLetGo(place);
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makePageInboxDoor };
