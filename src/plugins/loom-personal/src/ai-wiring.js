// caps: network, local-model
'use strict';
// Loom Personal's AI wiring: the one `ai` setting of this vault (local storage, key "loom-ai"), the model client that
// follows it (plugin.ollama keeps its name), and the small answers each choice needs: is the AI off, may filing run.
// Pure functions; plugin.js only calls them.
const { createAiSetting } = require('../../../bolts/src/ai-setting/ai-setting.ts');
const { createModel } = require('../../../bolts/src/model-provider/model-provider.ts');
const { createClaude } = require('../../../bolts/src/claude/claude.ts');
const { createOpenChat } = require('../../../bolts/src/open-chat/open-chat.ts');
const { createOllama } = require('../../../bolts/src/ollama/ollama.ts');
const { getPhoneOllama } = require('./phone.js');
const { getCanChat } = require('./can-chat.js');
const { startFirstRunOnce } = require('./first-run-wiring.js');

const AI_STORE_KEY = 'loom-ai';

/** @returns {ReturnType<typeof createAiSetting>} the vault AI setting, kept in local storage under "loom-ai" */
function getAiOf(app, parts) {
  return createAiSetting({
    load: () => app.loadLocalStorage(AI_STORE_KEY),
    save: (value) => app.saveLocalStorage(AI_STORE_KEY, value),
    hadLoomBefore: !!parts.hadLoomBefore,
    isPhone: !!parts.isPhone
  });
}

/** @returns {{ model?: string }} Ollama's settings from the AI page: the chosen chat model; empty keeps its default */
function getLocalSettings(aiSetting) {
  const { model } = aiSetting.get().local;
  return model ? { model } : {};
}

/** @returns {ReturnType<typeof createModel>} the createOllama shape, routed by the AI choice; a phone keeps its refusal
 * around Ollama */
function getModelOf(parts) {
  const { ai, request, isPhone } = parts;
  const getSettings = () => getLocalSettings(ai);
  return createModel({
    ai,
    ollama: getPhoneOllama(createOllama(request, getSettings), isPhone),
    claude: createClaude(request, () => ai.get().anthropic),
    openChat: createOpenChat(request, () => ai.get().other)
  });
}

/** @returns {object} the property descriptor for plugin.ollama: one client per plugin, built on first use */
function getModelProperty(request) {
  return {
    configurable: true,
    /** @this {any} the plugin */
    get() {
      if (!this.ollamaClient) this.ollamaClient = getModelOf({ ai: this.getAi(), request, isPhone: this.isPhone });
      return this.ollamaClient;
    }
  };
}

/** @returns {boolean} true when this plugin's client can chat on this device (no switch: Local) */
function getCanChatFor(plugin, isPhone) {
  const model = plugin && plugin.ollama;
  if (!model) return false;
  return getCanChat(typeof model.choice === 'function' ? model.choice() : 'local', isPhone);
}

/** @returns {Function | undefined} the one-shot JSON ask for the guesses; none while the client cannot chat (AI off, or
 * Local on a phone) */
function getAskModelOf(plugin, isPhone) {
  if (!getCanChatFor(plugin, isPhone)) return undefined;
  return (request) => plugin.ollama.chatJson(request);
}

/** @returns {boolean} true when filing may run: whenever the AI is not off, on a phone too */
function getIsEngineAllowed(setting) {
  return !(setting && setting.isOff());
}

/** @returns {object} methods for the plugin: getAi() (made on the spot when asked before onload, an older vault: Local)
 * and the first-load moment */
function getAiMethods() {
  return {
    /** @this {any} the plugin */
    getAi() {
      if (!this.ai) this.ai = getAiOf(this.app, { hadLoomBefore: true, isPhone: this.isPhone });
      return this.ai;
    },
    /** @this {any} the plugin: the one first-load moment; the AI default is saved first, then the first-run step */
    async settleFirstLoad(saved) {
      this.getAi().settleDefault();
      this.firstRunStarted = await startFirstRunOnce({
        settings: this.settings,
        saved,
        save: () => this.saveData(this.settings)
      });
    },
    /** @this {any} the plugin */
    canChat() {
      return getCanChat(this.getAi().get().choice, this.isPhone);
    }
  };
}

module.exports = {
  AI_STORE_KEY,
  getAiOf,
  getModelOf,
  getModelProperty,
  getCanChatFor,
  getAskModelOf,
  getIsEngineAllowed,
  getAiMethods
};
