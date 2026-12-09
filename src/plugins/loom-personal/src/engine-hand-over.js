// caps: notes-write
'use strict';
// Loom Personal: the hand-over of filed notes to the note engine's raw box, with the raw box's name read from the
// settings at each use (Folders page: the Inbox folder), so a change reaches the next send without a restart.
// makeEngineHandOverOf(plugin) -> { send, takeBack } (bolts hand-notes-to-engine); it is on while the AI is not Off.
const { makeEngineHandOver } = require('../../../bolts/src/hand-notes-to-engine/hand-notes-to-engine.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');
const { getIsEngineAllowed } = require('./ai-wiring.js');

function makeEngineHandOverOf(plugin) {
  return makeEngineHandOver({
    adapter: plugin.app.vault.adapter,
    isOn: () => getIsEngineAllowed(plugin.getAi()),
    getFolder: () => getFoldersOf(plugin.settings).inboxRaw
  });
}

module.exports = { makeEngineHandOverOf };
