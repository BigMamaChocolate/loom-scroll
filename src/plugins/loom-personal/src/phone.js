// caps: none
// Loom Personal on a phone. Obsidian mobile has no Node (fs, path, os, child_process give null through optional(...)),
// and Ollama lives on 127.0.0.1 of a PC, so on a phone Local says one calm line and nothing throws. Filing itself
// runs on the phone (atomic-wiring.js). The stand-in itself is the shared bolt, also used by Worldkeeper.
// Run: node dev/loom/plugins/loom-personal/test/phone.test.js
'use strict';
const { PHONE_LINE, getPhoneOllama } = require('../../../bolts/src/phone-ollama/phone-ollama.js');

if (typeof module !== 'undefined') module.exports = { PHONE_LINE, getPhoneOllama };
