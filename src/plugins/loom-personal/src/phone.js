// caps: none
// Loom Personal on a phone. Obsidian mobile has no Node (fs, path, os, child_process give null through optional(...)),
// and Ollama lives on 127.0.0.1 of a PC, so on a phone Local says one calm line and nothing throws. Filing itself
// runs on the phone (atomic-wiring.js).
// Pure: the plugin passes in what it needs (the shared kit's names), so this file is tested in Node on its own.
// Run: node dev/loom/plugins/loom-personal/test/phone.test.js
// Names start with "get" (functions that give something back) and the constant is spelled PHONE_LINE.
const PHONE_LINE = "Ollama can't run on this phone, so this isn't available here.";

function getPhoneRefusal() {
  const error = /** @type {any} */ (new Error(PHONE_LINE));
  error.down = true;
  error.who = 'ollama';
  error.onPhone = true; // its own mark: the filer says the inbox line, not "Ollama is down"
  return error;
}

// On a phone: an Ollama client that never sends a request. Only Local and embeddings land here: the model switch sends
// a cloud choice's chat to the cloud client. Questions refuse with the calm line (callers already show an error's
// message); releasing and listing loaded models answer "nothing". On a PC the real client comes back as it is.
function getPhoneOllama(real, isPhone) {
  if (!isPhone) return real;
  const getRefusal = async () => {
    throw getPhoneRefusal();
  };
  const getNothing = async () => [];
  return {
    chat: getRefusal,
    chatJson: getRefusal,
    embed: getRefusal,
    version: getRefusal,
    models: getRefusal,
    release: async () => undefined,
    releaseHeld: async () => undefined,
    releaseAndLook: async () => [],
    loaded: getNothing,
    ours: getNothing,
    missing: real.missing,
    config: real.config
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    PHONE_LINE,
    getPhoneOllama
  };
