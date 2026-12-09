// caps: none
// Bolts (model): the one error every AI client throws (Anthropic, "Other", and the switch's AI-off error). `who` says
// which service ('anthropic', 'other', 'ai-off'); `down` is true only when the service could not be reached at all;
// `noEmbed` is true when the service has no embeddings.

// the flags keep the names callers already read (down, noEmbed, like OllamaError.down), so they are typed through an
// alias instead of the boolean-name rule
type YesNo = boolean;

// kit requires (dev/tools/to-modules.js)
const { AI_CHOICE_TABLE } = require('../ai-setting/ai-setting.ts');

class ModelError extends Error {
  down: YesNo; // true only when the service could not be reached
  who: string;
  status?: number;
  detail?: string;
  noEmbed: YesNo = false;
  timedOut: YesNo = false; // true when the request was given up on after the time limit (it may still be billed)
  constructor(message: string, isDown?: boolean, who?: string) {
    super(message);
    this.down = !!isDown;
    this.who = who || AI_CHOICE_TABLE.anthropic.who;
  }
}

if (typeof module !== 'undefined') module.exports = { ModelError };
