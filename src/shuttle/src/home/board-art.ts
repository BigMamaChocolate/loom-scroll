// caps: none
// Shuttle: the Pinterest board art, one door for Tapestry (a view may not reach Bolts itself). It hands on three pure
// bolts: getCardArtPool (which pictures a card draws from: its tag's board, an "Any card" board, the Art folder, none),
// getSmallerPictureLink (the 236x address tried once when a 736x picture fails) and getBoardStatusLine (the status
// line under a board in settings). Tested in Node: test/home/board-art.test.js.
const { getCardArtPool } = require('../../../bolts/src/card-art-pool/card-art-pool.ts');
const { getSmallerPictureLink } = require('../../../bolts/src/pinterest-picture-size/pinterest-picture-size.ts');
const { getBoardStatusLine } = require('../../../bolts/src/pinterest-board-status/pinterest-board-status.ts');

if (typeof module !== 'undefined') module.exports = { getCardArtPool, getSmallerPictureLink, getBoardStatusLine };
