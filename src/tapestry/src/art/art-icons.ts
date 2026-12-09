// caps: none
// Tapestry (view): Work Home: the small icons and the helper that draws an svg string into a div.

const { drawSvgInto } = require('./svg-nodes.ts');

// ---------- static art (no user text in any of it) ----------
const ICON = {
  search:
    '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.6"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>',
  note:
    '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.6"><path d="M6 3h8l4 4v14H6z"></path></svg>',
  arrow:
    '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.6"><path d="M7 17L17 7M9 7h8v8"></path></svg>',
  down:
    '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.6"><path d="M6 9l6 6 6-6"></path></svg>'
};

const drawArt = (parent, svg, cls) => {
  return drawSvgInto(parent.createDiv({ cls }), svg);
};

if (typeof module !== 'undefined') module.exports = { ICON, drawArt };
