// caps: none
'use strict';
// Can this client chat? The one rule behind every model gate of Loom Personal. Off never chats; Local (Ollama) chats on
// a PC only, since Ollama lives on the PC; Anthropic and Other chat anywhere, a phone included.
// Embeddings are a different matter (Ollama only) and are not asked here.

/** @param {unknown} choice the vault's AI choice @param {boolean} isPhone
 * @returns {boolean} true when a chat call can work for this choice on this device (unknown counts as off) */
function getCanChat(choice, isPhone) {
  if (choice === 'anthropic' || choice === 'other') return true;
  return choice === 'local' && !isPhone;
}

module.exports = { getCanChat };
