// caps: none
// Todo filing, the project idea's group: from the loose todos' vectors, the largest set of at least three whose members
// each lie close to the set's centroid (cosine at or over the floor). The input is newest first; a tie in size goes to
// the set holding the newest todo. Greedy: each todo seeds a candidate (everything near it), and a candidate sheds its
// farthest member until all of it is near the centroid. Pure (tested in Node:
// test/todo-filing/find-todo-group.test.js).
const { getCosine } = require('./cosine-pick.js');

const GROUP_FLOOR = 0.55;
const MIN_GROUP = 3;

/** @param {ArrayLike<number>[]} vectors @returns {number[]} their centroid (the mean, per place) */
function getCentroid(vectors) {
  const centroid = new Array(vectors[0].length).fill(0);
  for (const vector of vectors) for (let place = 0; place < centroid.length; place++) centroid[place] += vector[place];
  return centroid.map((sum) => sum / vectors.length);
}

/** @param {{ id: string, vector: ArrayLike<number> }[]} members @param {number} floor
 * @returns {{ id: string, vector: ArrayLike<number> }[]} the members, the farthest from the centroid let go one at a
 * time until every one clears the floor (empty when too few are left) */
function settle(members, floor) {
  let group = members;
  while (group.length >= MIN_GROUP) {
    const centroid = getCentroid(group.map((member) => member.vector));
    const scores = group.map((member) => getCosine(member.vector, centroid));
    const lowest = Math.min(...scores);
    if (lowest >= floor) return group;
    group = group.filter((_member, place) => place !== scores.indexOf(lowest));
  }
  return [];
}

/** @param {{ id: string, vector: ArrayLike<number>|null }[]} items the loose todos, newest first
 * @param {number} [floor] @returns {string[]} the ids of the largest group of at least three, or none */
function findTodoGroup(items, floor = GROUP_FLOOR) {
  const usable = items.filter((entry) => entry.vector && entry.vector.length);
  let best = { ids: /** @type {string[]} */ ([]), newest: Infinity };
  for (const seed of usable) {
    const near = usable.filter((entry) => getCosine(entry.vector, seed.vector) >= floor);
    const members = settle(near, floor);
    const ids = members.map((member) => member.id);
    const newest = Math.min(...ids.map((one) => usable.findIndex((entry) => entry.id === one)));
    if (ids.length > best.ids.length || (ids.length === best.ids.length && ids.length && newest < best.newest))
      best = { ids, newest };
  }
  return best.ids;
}

if (typeof module !== 'undefined') module.exports = { findTodoGroup, GROUP_FLOOR, MIN_GROUP };
