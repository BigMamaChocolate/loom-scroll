// caps: none
// Todo filing, which proposed todos are still loose: a proposal's todo counts while the same todo (its words and the
// time it was written) is still among the open loose Scratch todos. Pure (tested in Node:
// test/todo-filing/still-loose-todos.test.js).

/** @typedef {{ text: string, place: { identity?: { words: string, written: string|null } } }} LooseTodo */

/** @param {{ words: string, written: string|null }[]|null|undefined} proposed the proposal's todos
 * @param {LooseTodo[]} loose the loose todos now
 * @returns {LooseTodo[]} the loose todos the proposal still holds, in the proposal's order */
function getStillLooseTodos(proposed, loose) {
  const found = [];
  for (const idea of proposed || []) {
    const match = loose.find((todo) => {
      const identity = todo.place && todo.place.identity;
      return identity && identity.words === idea.words && (identity.written ?? null) === (idea.written ?? null);
    });
    if (match && !found.includes(match)) found.push(match);
  }
  return found;
}

if (typeof module !== 'undefined') module.exports = { getStillLooseTodos };
