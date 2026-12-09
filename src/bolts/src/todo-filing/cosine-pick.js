// caps: none
// Todo filing, best project: the project whose vector lies closest to the todo's (cosine), only when it clears the
// floor. The floor is a first guess (0.45) and the model's yes/no answer is the real gate; a low floor only costs one
// more question. Pure (tested in Node: test/todo-filing/cosine-pick.test.js).

/** @typedef {{ path: string, name: string, vector: ArrayLike<number>|null }} ProjectVector */

const MATCH_FLOOR = 0.45;

/** @param {ArrayLike<number>} first @param {ArrayLike<number>} second
 * @returns {number} the cosine of the two vectors; 0 when either is empty, all zero or the sizes differ */
function getCosine(first, second) {
  if (!first || !second || first.length !== second.length || first.length === 0) return 0;
  let dot = 0;
  let firstSquares = 0;
  let secondSquares = 0;
  for (let index = 0; index < first.length; index++) {
    dot += first[index] * second[index];
    firstSquares += first[index] * first[index];
    secondSquares += second[index] * second[index];
  }
  const length = Math.sqrt(firstSquares) * Math.sqrt(secondSquares);
  return length === 0 ? 0 : dot / length;
}

/** @param {ArrayLike<number>|null} todoVector @param {ProjectVector[]} projects @param {number} floor
 * @returns {{ path: string, name: string, score: number }|null} the closest project at or over the floor (the first
 * one on a tie), else null */
function pickBestProject(todoVector, projects, floor) {
  if (!todoVector) return null;
  let best = null;
  for (const project of projects) {
    if (!project.vector) continue;
    const score = getCosine(todoVector, project.vector);
    if (score >= floor && (!best || score > best.score)) best = { path: project.path, name: project.name, score };
  }
  return best;
}

if (typeof module !== 'undefined') module.exports = { pickBestProject, getCosine, MATCH_FLOOR };
