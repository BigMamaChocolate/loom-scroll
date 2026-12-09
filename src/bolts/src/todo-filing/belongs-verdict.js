// caps: none
// Todo filing, the answer: true only for a clear yes ({"belongs": true}, or the words yes / true). Anything else,
// including an answer that did not read, is no, so a todo is never filed on a guess. Pure (tested in Node:
// test/todo-filing/belongs-verdict.test.js).

/** @param {any} answer what the model's JSON answer parsed to @returns {boolean} whether the todo belongs */
function parseBelongsVerdict(answer) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return false;
  const { belongs } = answer;
  if (typeof belongs === 'boolean') return belongs;
  return typeof belongs === 'string' && /^(yes|true)$/i.test(belongs.trim());
}

if (typeof module !== 'undefined') module.exports = { parseBelongsVerdict };
