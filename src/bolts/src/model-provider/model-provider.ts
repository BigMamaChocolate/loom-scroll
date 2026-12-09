// caps: none
// Bolts (model): the switch. createModel({ ai, ollama, claude, openChat }) returns the same shape as createOllama and
// sends each call to the client the vault's AI choice names. The choice is read from ai.get() on every call, so a
// changed setting applies at once. Off: chat, chatJson and embed throw a ModelError (who 'ai-off', down false); the
// rest answer quietly with nothing. Embeddings always stay with Ollama (the cloud clients have none).
// kit requires (dev/tools/to-modules.js)
const { ModelError } = require('../model-error/model-error.ts');
const { AI_CHOICE_TABLE } = require('../ai-setting/ai-setting.ts');

type AiChoiceName = 'off' | 'local' | 'anthropic' | 'other';
type ModelClient = Record<string, any>;
type ModelParts = {
  ai: { get: () => { choice: string } };
  ollama: ModelClient;
  claude: ModelClient;
  openChat: ModelClient;
  log?: (...words: string[]) => void; // where the unknown-choice warning goes (console.warn when not given)
};

const AI_OFF_WORDS = "AI is off. Turn it on in Loom's settings.";
const KNOWN_CHOICES = Object.keys(AI_CHOICE_TABLE);
// each distinct unknown choice is warned about once for the whole process, however many models are built
const warnedChoices = new Set<string>();

/** @returns {ModelError} the error every model call throws while the AI is off */
function getAiOffError(): InstanceType<typeof ModelError> {
  return new ModelError(AI_OFF_WORDS, false, 'ai-off');
}

/** @returns {string} the vault's choice; anything unknown counts as off (warned about once per value) */
function getChoice(parts: ModelParts): AiChoiceName {
  const stored = parts.ai.get().choice;
  if (KNOWN_CHOICES.includes(stored)) return stored as AiChoiceName;
  if (!warnedChoices.has(String(stored))) {
    warnedChoices.add(String(stored));
    (parts.log || console.warn)(`Loom: unknown AI choice "${stored}" counts as Off.`);
  }
  return 'off';
}

/** @returns {ModelClient} the client that does chat for this choice (null when off) */
function getChatClient(parts: ModelParts, choice: AiChoiceName): ModelClient | null {
  const key: 'ollama' | 'claude' | 'openChat' | null = AI_CHOICE_TABLE[choice].client;
  return key ? parts[key] : null;
}

// a chat-like call: the chosen client, or the off error
function getChatCall(parts: ModelParts, method: 'chat' | 'chatJson') {
  return async (ask: any) => {
    const client = getChatClient(parts, getChoice(parts));
    if (!client) throw getAiOffError();
    return client[method](ask);
  };
}

// an Ollama call that does nothing (answers `quiet`) while the AI is off
function getLocalCall(parts: ModelParts, method: string, quiet: () => any) {
  return async (...args: any[]) => {
    if (getChoice(parts) === 'off') return quiet();
    return parts.ollama[method](...args);
  };
}

/** @returns {object} the createOllama shape, routed by the AI choice, plus choice() and isOff() */
function createModel(parts: ModelParts) {
  const getNothing = (): undefined => undefined;
  const getEmptyList = (): string[] => [];
  return {
    chat: getChatCall(parts, 'chat'),
    chatJson: getChatCall(parts, 'chatJson'),
    embed: async (texts: string[]) => {
      if (getChoice(parts) === 'off') throw getAiOffError();
      return parts.ollama.embed(texts);
    },
    release: getLocalCall(parts, 'release', getNothing),
    releaseHeld: getLocalCall(parts, 'releaseHeld', getEmptyList),
    releaseAndLook: getLocalCall(parts, 'releaseAndLook', () => ({ asked: [], still: [] })),
    version: getLocalCall(parts, 'version', () => ''),
    loaded: getLocalCall(parts, 'loaded', getEmptyList),
    ours: getLocalCall(parts, 'ours', getEmptyList),
    models: async () => {
      const choice = getChoice(parts);
      const client = choice === 'local' ? parts.ollama : getChatClient(parts, choice);
      return client ? client.models() : [];
    },
    missing: (error: any, model: string) => (getChoice(parts) === 'off' ? error : parts.ollama.missing(error, model)),
    config: () => parts.ollama.config(),
    choice: (): AiChoiceName => getChoice(parts),
    isOff: (): boolean => getChoice(parts) === 'off'
  };
}

if (typeof module !== 'undefined') module.exports = { createModel, AI_OFF_WORDS };
