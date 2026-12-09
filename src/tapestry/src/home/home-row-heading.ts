// caps: none
// Tapestry (view): Home, what makes each row's name a heading for a screen reader (level 2 under the page): attributes
// only, no look. Tested in Node: tapestry/test/home/home-row-heading.test.js.

const ROW_NAME = '.wh-l2-rl';

/** Gives every row name under `root` the role of a level-2 heading; a name that already has it is left as it is. */
function markRowHeadings(root: any): void {
  for (const name of root.querySelectorAll(ROW_NAME)) {
    if (name.getAttribute('role') === 'heading') continue;
    name.setAttribute('role', 'heading');
    name.setAttribute('aria-level', '2');
  }
}

if (typeof module !== 'undefined') module.exports = { markRowHeadings };
