// caps: local-model
// Bolts (model) helper: the one door the daily model jobs ask through (J2). ctx.chat.json({ system, user, schema }) ->
// object is the plugin's own local chat (kit ollama.ts behind the local-only door in the Work build); the system text,
// user template and schema come from the words table (model-words.js).
// askLoomModel(ctx, jobName, values) -> object | null
//   null = no model to ask (no chat, or Ollama is off and the call threw): the job stops asking and finds nothing.
//   {} = the model answered with something that is not an object.
// kit requires (dev/tools/to-modules.js)
const { getLoomModelWords, fillLoomModelWords } = require('../model-words/model-words.js');

/**
 * @param {{ chat?: any, words?: any, say?: (text: string) => void }} ctx
 * @param {string} jobName
 * @param {Record<string, string>} values
 */
async function askLoomModel(ctx, jobName, values) {
  if (!ctx.chat || typeof ctx.chat.json !== 'function') return null;
  const entry = getLoomModelWords(ctx.words, jobName);
  if (!entry) {
    if (ctx.say) ctx.say(`${jobName}: no words entry`);
    return null;
  }
  try {
    const reply = await ctx.chat.json({
      system: entry.system,
      user: fillLoomModelWords(entry.user, values),
      schema: entry.schema
    });
    return reply && typeof reply === 'object' && !Array.isArray(reply) ? reply : {};
  } catch (error) {
    if (ctx.say) ctx.say(`${jobName}: no answer from the model (${error && error.message})`);
    return null;
  }
}

if (typeof module !== 'undefined') module.exports = { askLoomModel };
