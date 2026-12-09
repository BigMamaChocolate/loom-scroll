// caps: none
// Todo filing, which notes are open projects: a note whose type is project (or, with no type of its own, one directly
// in the Projects folder), unless its status says it is over (done, archived, closed, dropped). The same idea as the
// zones' project check, kept apart so the filer needs no zones. Pure (tested in Node:
// test/todo-filing/is-open-project.test.js).
// isOpenProject(path, frontmatter, folders?) -> bool; folders = the folder-names table's names (the Projects folder;
//   Projects when missing)
const { getFolderNames, getDirectPattern } = require('../folder-names/folder-names.ts');

const OVER = /^(done|archived|closed|dropped)$/i;
const NOTE_ENDING = /\.md$/i;

/** @param {string} path @param {any} folders @returns {boolean} the note sits directly in the Projects folder */
function isDirectlyInProjects(path, folders) {
  return getDirectPattern(getFolderNames(folders).projects, 'i').test(path) && NOTE_ENDING.test(path);
}

/** @param {string} path the note's vault path @param {Record<string, any>|null|undefined} frontmatter its properties
 * @param {any} [folders] the folder-names table's names
 * @returns {boolean} whether the note is a project that is still open */
function isOpenProject(path, frontmatter, folders) {
  const properties = frontmatter || {};
  const type = String(properties.type || '')
    .trim()
    .toLowerCase();
  const isProject = type ? type === 'project' : isDirectlyInProjects(path, folders);
  return isProject && NOTE_ENDING.test(path) && !OVER.test(String(properties.status || '').trim());
}

if (typeof module !== 'undefined') module.exports = { isOpenProject };
