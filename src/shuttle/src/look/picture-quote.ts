// caps: none
// Shuttle (view-model): a picture's overlay quote for the Home cards. Tapestry may not use Bolts directly, so the
// Bolts helpers come through here (tested in Node: test/look/picture-quote.test.js). The names Home uses stay.
const { pickNoteLine, getLineKey } = require('../../../bolts/src/text/pick-note-line.ts');

if (typeof module !== 'undefined') module.exports = { pickWhNoteLine: pickNoteLine, getWhNorm: getLineKey };
