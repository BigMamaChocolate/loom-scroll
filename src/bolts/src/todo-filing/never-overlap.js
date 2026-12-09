// caps: none
// Todo filing, the Never memory: a group that shares at least half of its todos with a group the user said Never to is
// not proposed. Todos compare by their words, case and spacing aside. Pure (tested in Node:
// test/todo-filing/never-overlap.test.js).

const HALF = 0.5;

/** @param {string} words @returns {string} the words in one form to compare */
const toKey = (words) => String(words).replace(/\s+/g, ' ').trim().toLowerCase();

/** @param {string[]} group the todos' words of a candidate group @param {string[][]} neverGroups the words of each
 * group the user turned down @returns {boolean} whether the candidate shares at least half its todos with one */
function isMostlyNeverd(group, neverGroups) {
  if (!group.length) return false;
  const keys = group.map(toKey);
  return neverGroups.some((never) => {
    const known = new Set(never.map(toKey));
    return keys.filter((key) => known.has(key)).length >= keys.length * HALF;
  });
}

if (typeof module !== 'undefined') module.exports = { isMostlyNeverd };
