// caps: notes-read, local-model
// Shuttle (mapping): topic suggestions at intake, from the approved topic list. The same suggester serves the
// screenshot review window, Promote Scratch and the Home box; it never throws and never waits long, so with no list, no
// model, Ollama down or a slow answer it returns [] and intake goes on exactly as it did before topics existed.
// makeTopicSuggester({ askModel, getTopics, timeoutMs? }) -> async (title, text) => string[] (0-2 topics, list only)
// getParkedWithTopics(text, topics)    the parked text with a last line of #topic tags (unchanged with none)
// getTextWithTopic(text, topic)        the same with one more topic on its tag line (a chip tapped after the park)
// Tested in Node (test/home/topic-intake.test.js).
const { getTopicPrompt, getTopicPicks } = require('./topic-tags.ts');

const { withTimeLimit } = require('../../../bolts/src/with-time-limit/with-time-limit.ts');
const SUGGEST_TIMEOUT_MS = 6000;
const SUGGEST_MAX_TOKENS = 60;

type AskModel = (request: any) => Promise<any>;

function makeTopicSuggester(setup: { askModel?: AskModel; getTopics: () => string[]; timeoutMs?: number }) {
  const { askModel, getTopics, timeoutMs = SUGGEST_TIMEOUT_MS } = setup;
  return async (title: string, text: string): Promise<string[]> => {
    const topics = getTopics();
    if (!askModel || !topics.length || !String(text || '').trim()) return [];
    try {
      const request = { ...getTopicPrompt(title, text, topics), maxTokens: SUGGEST_MAX_TOKENS };
      return getTopicPicks(await withTimeLimit(askModel(request), timeoutMs), topics);
    } catch (error) {
      return []; // a suggestion that fails is just no suggestion
    }
  };
}

const getParkedWithTopics = (text: string, topics: string[]): string =>
  topics.length ? `${text}\n\n${topics.map((topic) => '#' + topic).join(' ')}` : text;

const TAG_LINE = /^(?:#[\w-]+)(?:\s+#[\w-]+)*$/;

/** The text with one more topic on its last line of #tags (a new tag line when it has none; unchanged when there). */
function getTextWithTopic(text: string, topic: string): string {
  const tag = '#' + topic;
  const lines = text.split('\n');
  const last = lines[lines.length - 1].trim();
  if (TAG_LINE.test(last)) {
    if (last.split(/\s+/).includes(tag)) return text;
    return [...lines.slice(0, -1), `${last} ${tag}`].join('\n');
  }
  return getParkedWithTopics(text, [topic]);
}

if (typeof module !== 'undefined') module.exports = { makeTopicSuggester, getParkedWithTopics, getTextWithTopic };
