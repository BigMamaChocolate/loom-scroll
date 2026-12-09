// caps: none
// The Clippings folder as a source: the folder is read where Home reads it, so there is nothing to start (null).
const { SOURCE_PAGE } = require('../../../../tapestry/src/settings/sources-clips-page.ts');

const CLIPS_SOURCE = { id: 'clips', start: () => null, page: SOURCE_PAGE };

if (typeof module !== 'undefined') module.exports = { CLIPS_SOURCE };
