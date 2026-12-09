// caps: notes-read, notes-write, engine
// Shuttle view model (text-format): what the cards need from the text bolt, defined here so Tapestry never requires a
// bolt.
const bolt = require('../../../bolts/src/text/text.ts');

// The cards get the bolt's own functions, not copies that forward to them.
module.exports = {
  getKitChanged: bolt.getKitChanged,
  kitMix: bolt.kitMix,
  ktBase: bolt.ktBase,
  ktDay: bolt.ktDay,
  getKtHash: bolt.getKtHash,
  getKtMmss: bolt.getKtMmss,
  getKtNameKey: bolt.getKtNameKey,
  getKtPad: bolt.getKtPad,
  getKtPlural: bolt.getKtPlural,
  getKtSafeTitle: bolt.getKtSafeTitle,
  getKtSamePath: bolt.getKtSamePath,
  getKtSameText: bolt.getKtSameText,
  getKtSourceLabel: bolt.getKtSourceLabel,
  ktSquash: bolt.ktSquash,
  trimKtSlashes: bolt.trimKtSlashes,
  getKtUniqueName: bolt.getKtUniqueName,
  getKtWhen: bolt.getKtWhen
};
