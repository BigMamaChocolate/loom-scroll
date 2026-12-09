// caps: none
// Todo filing, reading the model's project name: a usable name (1 to 4 words, no character a file name cannot have),
// or null (then no proposal this run). Pure (tested in Node: test/todo-filing/project-name-verdict.test.js).

const MOST_WORDS = 4;
const ILLEGAL = /[\\/:*?"<>|#^[\]]|[\u0000-\u001f]/;

/** @param {any} answer the model's JSON (an object or its text) @returns {string|null} the name, or null */
function parseProjectName(answer) {
  let parsed = answer;
  if (typeof answer === 'string') {
    try {
      parsed = JSON.parse(answer);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed.name !== 'string') return null;
  const name = parsed.name.replace(/\s+/g, ' ').trim();
  if (!name || /^\.+$/.test(name) || ILLEGAL.test(name)) return null;
  return name.split(' ').length > MOST_WORDS ? null : name;
}

if (typeof module !== 'undefined') module.exports = { parseProjectName };
