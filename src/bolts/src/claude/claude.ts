// caps: network
// Anthropic (Claude) client over plain HTTP: no SDK. createClaude(request, settings): request(url, { method, body,
// headers }) -> { status, json, text? } (Obsidian: kit kitRequest; Node tests: a fake). settings() -> { key, model }.
// Same chat / chatJson shapes as createOllama, plus models() and test(). Rules for every request: never send
// temperature or a thinking setting (current models refuse a non-default temperature), send output_config.effort 'low',
// and ask for at least 4000 max_tokens because thinking shares that budget. The system text goes in the top-level
// `system` field. A schema goes in output_config.format after getStrictSchema. There is no embeddings endpoint.
// Errors are ModelError with who === 'anthropic'; down is true only when Anthropic could not be reached.
// kit requires (dev/tools/to-modules.js)
const { getStrictSchema } = require('../strict-schema/strict-schema.ts');
const { ModelError } = require('../model-error/model-error.ts');

type ModelErrorOf = InstanceType<typeof ModelError>;

/** What the plugin's settings give the client. */
interface ClaudeSettings {
  key: string;
  model: string;
}

/** What the plugin's request function gives back (Obsidian: kit kitRequest; Node tests: a fake). */
interface ClaudeResponse {
  status: number;
  json?: any;
  text?: string;
}
type ClaudeRequest = (
  url: string,
  options: { method: string; body?: string; headers?: Record<string, string> }
) => Promise<ClaudeResponse>;

interface ClaudeMessage {
  role: string;
  content: string;
  images?: string[];
}
interface ClaudeChatAsk {
  messages: ClaudeMessage[];
  schema?: any;
  temperature?: number; // accepted so callers need no change, never sent
  maxTokens?: number;
}
interface ClaudeJsonAsk {
  system: string;
  user: string;
  schema?: any;
  temperature?: number;
  maxTokens?: number;
  salvage?: (text: string) => any;
  images?: string[];
}

const CLAUDE_URL = 'https://api.anthropic.com';
const CLAUDE_VERSION = '2026-10-21';
const CLAUDE_DEFAULT_MODEL = 'claude-sonnet-5-5';
const CLAUDE_MIN_TOKENS = 4000;
const CLAUDE_TIMEOUT_MS = 180000;
const CLAUDE_TRIES = 2;
const BASE64_HEAD_LENGTH = 16; // 16 characters = the first 12 bytes, enough to tell the four picture kinds
const DETAIL_LENGTH = 300;
const HTTP = { badRequest: 400, unauthorized: 401, payment: 402, forbidden: 403, limited: 429, overloaded: 529 };
const CLAUDE_WORDS = {
  noKey: "Add an Anthropic key in Loom's settings.",
  badKey: "The Anthropic key was not accepted. Check it in Loom's settings.",
  busy: 'Anthropic is busy or the limit was reached. Try again in a moment.',
  credit: "This month's Anthropic credit is used up.",
  unreachable: 'Anthropic could not be reached. Check the connection.',
  refused: 'The AI declined to answer this.',
  cutShort: 'The answer was cut short.',
  noEmbed: 'This AI cannot search by meaning.',
  notJson: 'The AI did not answer in the form it was asked for, twice in a row. Try again, or pick another model.'
};

function getClaudeError(message: string, status?: number, detail?: string): ModelErrorOf {
  const error = new ModelError(message, false);
  error.status = status;
  error.detail = detail;
  return error;
}

// Credit used up arrives three ways (docs: errors + rate-limits): 429 with details.error_code
// enforced_spend_limit_reached (tier cap), 400 "You have reached your specified ... API usage limits" (own limit),
// and 402 billing_error.
function getClaudeIsCreditGone(response: ClaudeResponse, detail: string): boolean {
  const body = (response.json && response.json.error) || {};
  if (response.status === HTTP.payment) return true;
  const isTierCap = body.details && body.details.error_code === 'enforced_spend_limit_reached';
  if (response.status === HTTP.limited && isTierCap) return true;
  return response.status === HTTP.badRequest && /specified (workspace )?API usage limits|credit balance/i.test(detail);
}

// the calm error for a response with status >= 400
function getClaudeBadResponse(response: ClaudeResponse): ModelErrorOf {
  const body = (response.json && response.json.error) || {};
  const detail = String(body.message || response.text || '').slice(0, DETAIL_LENGTH);
  const status = response.status;
  if (getClaudeIsCreditGone(response, detail)) return getClaudeError(CLAUDE_WORDS.credit, status, detail);
  if (status === HTTP.unauthorized || status === HTTP.forbidden)
    return getClaudeError(CLAUDE_WORDS.badKey, status, detail);
  if (status === HTTP.limited || status === HTTP.overloaded) return getClaudeError(CLAUDE_WORDS.busy, status, detail);
  return getClaudeError(
    detail ? `Anthropic answered with an error (${status}): ${detail}` : `Anthropic answered with error ${status}.`,
    status,
    detail
  );
}

// The letters the first bytes of each picture kind turn into in base64 (no decoding call needed).
// JPEG FF D8 FF = "/9j/". GIF "GIF8" = "R0lGO" then A-P. WebP "RIFF" + 4 any bytes + "WEBP" = "UklGR", g-v, 4 any,
// one of BFJNRVZdhlptx159, then "XRUJQ"; it needs all 12 bytes, so exactly 16 clean letters.
const JPEG_HEAD = /^\/9j\//;
const GIF_HEAD = /^R0lGO[A-P]/;
const WEBP_HEAD = /^UklGR[g-v][A-Za-z0-9+/]{4}[BFJNRVZdhlptx159]XRUJQ$/;
const BASE64_BLANKS = /[\t\n\f\r ]/g;
const BASE64_LETTERS = /^[A-Za-z0-9+/]*$/;
const BASE64_PADDING = /={1,2}$/;
const BASE64_QUARTER = 4;

// The head the way a base64 reader sees it: blanks dropped, up to two "=" ends dropped, or null when it is not base64.
function getClaudeHeadLetters(base64: unknown): string | null {
  if (typeof base64 !== 'string') return null;
  let letters = base64.slice(0, BASE64_HEAD_LENGTH).replace(BASE64_BLANKS, '');
  if (letters.length % BASE64_QUARTER === 0) letters = letters.replace(BASE64_PADDING, '');
  if (letters.length % BASE64_QUARTER === 1 || !BASE64_LETTERS.test(letters)) return null;
  return letters;
}

// First letters of the raw base64 -> the media type Anthropic wants (PNG, JPEG, GIF, WebP; PNG when unsure).
function getClaudeImageType(base64: unknown): string {
  const letters = getClaudeHeadLetters(base64);
  if (letters === null) return 'image/png';
  if (JPEG_HEAD.test(letters)) return 'image/jpeg';
  if (GIF_HEAD.test(letters)) return 'image/gif';
  if (WEBP_HEAD.test(letters)) return 'image/webp';
  return 'image/png';
}

// one message: plain text, or image blocks (raw base64 in) followed by the text
function getClaudeMessage(message: ClaudeMessage) {
  if (!Array.isArray(message.images) || !message.images.length) return { role: message.role, content: message.content };
  const pictures = message.images.map((base64) => ({
    type: 'image',
    source: { type: 'base64', media_type: getClaudeImageType(base64), data: base64 }
  }));
  return { role: message.role, content: [...pictures, { type: 'text', text: message.content }] };
}

// the request body: system messages go to the top-level field, the rest to messages
function getClaudeBody(model: string, ask: ClaudeChatAsk) {
  const system = ask.messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n');
  const outputConfig: any = { effort: 'low' };
  if (ask.schema) outputConfig.format = { type: 'json_schema', schema: getStrictSchema(ask.schema) };
  const body: any = {
    model,
    max_tokens: Math.max(CLAUDE_MIN_TOKENS, Number(ask.maxTokens) || 0),
    messages: ask.messages.filter((message) => message.role !== 'system').map(getClaudeMessage),
    output_config: outputConfig
  };
  if (system) body.system = system;
  return body;
}

function getClaudeConfig(settings?: () => Partial<ClaudeSettings> | undefined): ClaudeSettings {
  const given = (settings && settings()) || {};
  return { key: String(given.key || '').trim(), model: String(given.model || '').trim() || CLAUDE_DEFAULT_MODEL };
}

// the error for a call that took too long: unreachable in words, marked timedOut so the filer can count it
function getClaudeTimeout(): Error {
  const error: any = new ModelError(CLAUDE_WORDS.unreachable, true);
  error.timedOut = true;
  return error;
}

// one HTTP call with the key headers; a thrown request means Anthropic could not be reached
async function getClaudeCall(request: ClaudeRequest, call: { key: string; route: string; body?: any }): Promise<any> {
  const { key, route, body } = call;
  if (!key) throw getClaudeError(CLAUDE_WORDS.noKey);
  let timer: any, response: ClaudeResponse | undefined;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(getClaudeTimeout()), CLAUDE_TIMEOUT_MS);
  });
  try {
    response = await Promise.race([
      request(CLAUDE_URL + route, {
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': CLAUDE_VERSION }
      }),
      tooLate
    ]);
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError(CLAUDE_WORDS.unreachable, true);
  } finally {
    clearTimeout(timer);
  }
  if (!response || response.status >= HTTP.badRequest) throw getClaudeBadResponse(response || { status: 0 });
  if (response.json === undefined || response.json === null || typeof response.json !== 'object')
    throw getClaudeError('Anthropic sent an answer that could not be read.', response.status);
  return response.json;
}

// stop_reason is checked before the text is read; thinking blocks are skipped
function getClaudeText(payload: any): string {
  if (payload.stop_reason === 'refusal') throw getClaudeError(CLAUDE_WORDS.refused);
  if (payload.stop_reason === 'max_tokens') throw getClaudeError(CLAUDE_WORDS.cutShort);
  const blocks = Array.isArray(payload.content) ? payload.content : [];
  return blocks
    .filter((block: any) => block && block.type === 'text')
    .map((block: any) => String(block.text || ''))
    .join('');
}

async function getClaudeChat(request: ClaudeRequest, settings: any, ask: ClaudeChatAsk): Promise<string> {
  const config = getClaudeConfig(settings);
  const payload = await getClaudeCall(request, {
    key: config.key,
    route: '/v1/messages',
    body: getClaudeBody(config.model, ask)
  });
  return getClaudeText(payload);
}

// system + user (+ optional images) -> a parsed JSON object. Asks once more if the answer is not JSON; salvage(text)
// may rescue a broken one (same as createOllama).
async function getClaudeChatJson(request: ClaudeRequest, settings: any, ask: ClaudeJsonAsk): Promise<any> {
  const { system, user, schema, temperature, maxTokens, salvage, images } = ask;
  const userMessage: ClaudeMessage = { role: 'user', content: user };
  if (Array.isArray(images) && images.length) userMessage.images = images;
  const messages = [{ role: 'system', content: system }, userMessage];
  for (let attempt = 1; attempt <= CLAUDE_TRIES; attempt++) {
    const content = (await getClaudeChat(request, settings, { messages, schema, temperature, maxTokens })) || '';
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (error) {
      const salvaged = salvage ? salvage(content) : null;
      if (salvaged) return salvaged;
    }
  }
  throw getClaudeError(CLAUDE_WORDS.notJson);
}

// the model names for the settings dropdown
async function getClaudeModels(request: ClaudeRequest, settings: any): Promise<string[]> {
  const payload = await getClaudeCall(request, { key: getClaudeConfig(settings).key, route: '/v1/models?limit=1000' });
  return (Array.isArray(payload.data) ? payload.data : []).map((model: any) => String(model.id || '')).filter(Boolean);
}

// one tiny ask: true, or a ModelError in calm words
async function getClaudeTest(request: ClaudeRequest, settings: any): Promise<boolean> {
  await getClaudeChat(request, settings, { messages: [{ role: 'user', content: 'Reply with the word ok.' }] });
  return true;
}

function createClaude(request: ClaudeRequest, settings?: () => Partial<ClaudeSettings> | undefined) {
  return {
    chat: (ask: ClaudeChatAsk) => getClaudeChat(request, settings, ask),
    chatJson: (ask: ClaudeJsonAsk) => getClaudeChatJson(request, settings, ask),
    embed: async (): Promise<Float32Array[]> => {
      const error = new ModelError(CLAUDE_WORDS.noEmbed, false);
      error.noEmbed = true;
      throw error;
    },
    models: () => getClaudeModels(request, settings),
    test: () => getClaudeTest(request, settings),
    config: () => getClaudeConfig(settings)
  };
}

if (typeof module !== 'undefined') module.exports = { createClaude, ModelError, CLAUDE_WORDS, getClaudeImageType };
