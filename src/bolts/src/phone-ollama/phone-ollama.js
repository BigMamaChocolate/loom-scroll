// caps: none
'use strict';
// Bolts (model): the Ollama stand-in for a phone. Obsidian mobile has no Node and Ollama lives on 127.0.0.1 of a PC,
// so on a phone the Ollama client is replaced by one that never sends a request: questions refuse with one calm line
// (callers already show an error's message); releasing and listing loaded models answer "nothing". On a PC the real
// client comes back as it is. Shared by Loom Personal and Worldkeeper.
// getPhoneOllama(real, isPhone) -> the client to put under the model switch
// Tested in Node (test/phone-ollama/phone-ollama.test.js).
const PHONE_LINE = "Ollama can't run on this phone, so this isn't available here.";

/** @returns {Error} the calm refusal: down, from Ollama, marked as the phone's own */
function getPhoneRefusal() {
  const error = /** @type {any} */ (new Error(PHONE_LINE));
  error.down = true;
  error.who = 'ollama';
  error.onPhone = true; // its own mark: the filer says the inbox line, not "Ollama is down"
  return error;
}

/**
 * @param {any} real the PC's Ollama client
 * @param {boolean} isPhone
 * @returns {any} on a phone a client that never sends a request; else the real one
 */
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

if (typeof module !== 'undefined') module.exports = { PHONE_LINE, getPhoneOllama };
