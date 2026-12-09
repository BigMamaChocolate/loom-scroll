// caps: notes-read
// Runs the sort-check job over the open vault and returns the on-screen groups. Reads notes only; writes nothing.
// checkWhSortingRun(app, now, conv) -> Promise<{ needed, helpful }> (the thin Obsidian wrapper; the rules are in
// loom/jobs/sort-check.js)
// Tested on a fake app in Node (test/sorting-check-run.test.js).
const { loomJobSortCheck } = require('../../../bolts/src/sort-check/sort-check.js');
const { getWhSortingGroups } = require('./sorting-groups.ts');

/** @param {any} app @param {number} now @param {any} conv the build's conventions table (vault-conventions*.ts) */
async function checkWhSortingRun(app, now, conv) {
  const { vault, metadataCache } = app;
  const notes = vault.getMarkdownFiles().map((file) => {
    const cached = metadataCache.getFileCache(file);
    return {
      path: file.path,
      basename: file.basename,
      mtime: file.stat ? file.stat.mtime : 0,
      ctime: file.stat ? file.stat.ctime : 0,
      fm: (cached && cached.frontmatter) || {}
    };
  });
  const read = async (path) => {
    const file = vault.getAbstractFileByPath(path);
    return file ? vault.cachedRead(file) : '';
  };
  const found = await loomJobSortCheck.run({ notes, read, now, conv, signal: { stopped: false } });
  return getWhSortingGroups(found);
}

if (typeof module !== 'undefined') module.exports = { checkWhSortingRun };
