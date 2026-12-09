// caps: none
// Bolts (model): the three kinds of error Worldkeeper tells apart: Ollama is down, something the person can fix, and a
// run that was stopped. Also two plain checks for any AI error (ModelError or OllamaError): is the chosen service
// down, and is the AI switched off.

// kit requires (dev/tools/to-modules.js)
const { AI_CHOICE_TABLE } = require('../ai-setting/ai-setting.ts');

// OllamaError is the kit's (ollama.js): e.down = could not reach Ollama at all. "e instanceof OllamaDown" still reads
// naturally:
class OllamaDown {
  static [Symbol.hasInstance](error: any) {
    return !!(error && error.who === 'ollama' && error.down);
  }
}
class Problem extends Error {} // something the person can fix; the message says how
class Stopped extends Error {
  constructor() {
    super('Stopped.');
  }
}

// every choice that has a service behind it (all but Off)
const MODEL_SERVICES = Object.values(AI_CHOICE_TABLE)
  .filter((row: any) => row.client)
  .map((row: any) => row.who);

/** @param {any} error @returns {boolean} true when the chosen AI service (Ollama, Anthropic, Other) is unreachable */
function getIsModelDown(error: any): boolean {
  return !!(error && error.down === true && MODEL_SERVICES.includes(error.who));
}

/** @param {any} error @returns {boolean} true when the error is the "AI is off" one from the model switch */
function getIsAiOff(error: any): boolean {
  return !!(error && error.who === AI_CHOICE_TABLE.off.who);
}

if (typeof module !== 'undefined') module.exports = { OllamaDown, Problem, Stopped, getIsModelDown, getIsAiOff };
