// caps: none
// no-test: forwards the bolt's own functions and data with no logic; the bolt's own test covers them
// Shuttle view model (provided-values): what the cards need from the kit-provided bolt, defined here so Tapestry never
// requires a bolt.
const bolt = require('../../../bolts/src/kit-provided/kit-provided.js');

// The cards get the bolt's own functions, not copies that forward to them.
module.exports = {
  kitProvide: bolt.kitProvide,
  kitProvided: bolt.kitProvided
};
