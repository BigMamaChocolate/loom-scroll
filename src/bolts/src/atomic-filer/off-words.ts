// caps: none
// Bolts (pure): the filer's one Off line, and how it tells the AI-off error and an unreachable AI from any other
// error. With the AI Off nothing runs and this line is what the board and the commands say.
// FILING_WAITS_WORDS, FILING_NEEDS_AI_WORDS, PHONE_INBOX_WORDS (approved words); isOffError(error);
// isPhoneError(error); isDownError(error)
// Tested in Node (test/atomic-filer/off-words.test.js).

const FILING_WAITS_WORDS = "Filing waits until an AI is chosen in Loom's settings.";

const FILING_NEEDS_AI_WORDS = 'Filing needs an AI. Nothing was changed.';
const PHONE_INBOX_WORDS = 'Notes stay in the inbox on this device. They are filed where the AI runs.';

/** @returns {boolean} true for the error a phone holding the Ollama (Local) choice gives: no AI runs on the phone */
function isPhoneError(error: any): boolean {
  return Boolean(error) && error.onPhone === true;
}

/** @returns {boolean} true for the error the model-provider throws while the AI is Off */
function isOffError(error: any): boolean {
  return Boolean(error) && error.who === 'ai-off';
}

/** @returns {boolean} true when the chosen AI could not be reached at all (the files stay for next time) */
function isDownError(error: any): boolean {
  return Boolean(error) && error.down === true && error.who !== 'ai-off';
}

if (typeof module !== 'undefined')
  module.exports = {
    FILING_WAITS_WORDS,
    FILING_NEEDS_AI_WORDS,
    PHONE_INBOX_WORDS,
    isOffError,
    isPhoneError,
    isDownError
  };
