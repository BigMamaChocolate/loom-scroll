// caps: none
// no-test: one fixed value, no decision
// Tapestry (view): the Scratch page's view type id, in one place. It stays 'loom-personal-scratch-page' although
// Loom-Pages registers the view now: open tabs in saved workspaces use that id, and Home's buttons open it by id.
const VIEW_SCRATCH_PAGE = 'loom-personal-scratch-page';

if (typeof module !== 'undefined') module.exports = { VIEW_SCRATCH_PAGE };
