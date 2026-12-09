// caps: none
// Shuttle view model (ai-words): the words of the windows that used to say "Ollama" whatever the AI choice. Local keeps
// today's words; Anthropic and Other name no service (the error's own message, or a calm line); Off says the AI is off.
// Tapestry windows take these words from the plugin, so they never read the setting or a bolt themselves.
// getAiWords(choice?) -> { tagDown, tagTopicsDown, tagModel, draftHelp, freeStill(list, wait) }
// Tested in Node (test/view-models/ai-words.test.js).

type AiWords = {
  tagDown: string;
  tagTopicsDown: string;
  tagModel: string;
  draftHelp: string;
  freeStill: (models: string[], wait: string) => string;
};

const LOOK_AGAIN = 'then pick "Look again" under "…".';

const LOCAL_WORDS: AiWords = {
  tagDown: `Ollama could not be reached, so only the folder rules suggest tags. Start Ollama, ${LOOK_AGAIN}`,
  tagTopicsDown:
    'Ollama could not be reached, so this list is only the tags you already use. Edit it, then approve it; ' +
    'the folder ' +
    'rules still work without Ollama.',
  tagModel: 'Ollama',
  draftHelp: 'Is Ollama running, and are both models pulled?',
  freeStill: (models, wait) =>
    `Ollama was asked, but still shows ${models.join(' and ')} in memory. ` +
    `It frees them by itself ${wait} after they were last used.`
};

const CLOUD_WORDS: AiWords = {
  tagDown:
    'The AI could not be reached, so only the folder rules suggest tags. ' + `Check Loom's AI settings, ${LOOK_AGAIN}`,
  tagTopicsDown:
    'The AI could not be reached, so this list is only the tags you already use. Edit it, then approve it; the ' +
    'folder rules still work.',
  tagModel: 'the AI',
  draftHelp: '',
  freeStill: (models, wait) =>
    `The models were asked to leave, but ${models.join(' and ')} still show in memory. ` +
    `They free themselves ${wait} after they were last used.`
};

const OFF_WORDS: AiWords = {
  ...CLOUD_WORDS,
  tagDown: `AI is off, so only the folder rules suggest tags. Turn it on in Loom's settings, ${LOOK_AGAIN}`,
  tagTopicsDown:
    'AI is off, so this list is only the tags you already use. Edit it, then approve it; the folder rules still work.'
};

/** @returns {AiWords} the words for the vault's AI choice; no choice (an older call) is Local */
function getAiWords(choice?: string): AiWords {
  if (choice === 'anthropic' || choice === 'other') return CLOUD_WORDS;
  return choice === 'off' ? OFF_WORDS : LOCAL_WORDS;
}

/** @returns {AiWords} the words for a plugin's AI setting (`{ get() }`); no setting is Local */
function getAiWordsOf(setting?: { get: () => { choice: string } } | null): AiWords {
  return getAiWords(setting ? setting.get().choice : undefined);
}

if (typeof module !== 'undefined') module.exports = { getAiWords, getAiWordsOf };
