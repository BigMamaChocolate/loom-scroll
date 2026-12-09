// caps: network
// Chat client for "Other" AI: any service that speaks the OpenAI chat format (OpenAI, OpenRouter, LM Studio, ...).
// createOpenChat(request, settings): request(url, { method, body?, headers? }) -> { status, json, text? } (Obsidian:
// kit kitRequest; Node tests: a fake). settings() gives { address, key, model }. Same method names and shapes as
// createOllama for chat / chatJson, plus models() and test(). embed always refuses (no embeddings from this client).
// Errors are OpenChatError with who === 'other'; e.down = the service could not be reached at all.
// kit requires (dev/tools/to-modules.js)
const { getStrictSchema } = require('../strict-schema/strict-schema.ts');
const { ModelError } = require('../model-error/model-error.ts');

interface OpenChatSettings {
  address: string;
  key: string;
  model: string;
}
interface OpenChatResponse {
  status: number;
  json?: any;
  text?: string;
}
type OpenChatRequest = (
  url: string,
  options: { method: string; body?: string; headers?: Record<string, string> }
) => Promise<OpenChatResponse>;
interface OpenChatMessage {
  role: string;
  content: string;
  images?: string[]; // raw base64, no data: prefix
}
interface OpenChatAsk {
  messages: OpenChatMessage[];
  schema?: any;
  temperature?: number;
  maxTokens?: number;
}
interface OpenChatJsonAsk {
  system: string;
  user: string;
  schema?: any;
  temperature?: number;
  maxTokens?: number;
  salvage?: (text: string) => any;
  images?: string[];
}
interface OpenChatState {
  request: OpenChatRequest;
  config: () => OpenChatSettings;
  learned: OpenChatLearned;
}

// what one client has learned about its service; each fallback is remembered after it worked (or the 400 named it)
class OpenChatLearned {
  canSendTemperature = true;
  canSendMaxTokens = true;
  formatLevel = 0; // index into OPEN_CHAT_FORMATS
  dropTemperature() {
    this.canSendTemperature = false;
  }
  dropMaxTokens() {
    this.canSendMaxTokens = false;
  }
  rememberFormat(level: number) {
    this.formatLevel = level;
  }
}

const OPEN_CHAT_FORMATS = ['json_schema', 'json_object', 'none'];
const OPEN_CHAT_TIMEOUT_MS = 240000;
const DETAIL_LIMIT = 300;
const MAX_ATTEMPTS = 6;
const JSON_ATTEMPTS = 2;
const STATUS = { badRequest: 400, unauthorized: 401, paymentRequired: 402, forbidden: 403, busy: 429, server: 500 };
const OPEN_CHAT_WORDS = {
  noAddress: "Add the AI service address in Loom's settings.",
  key: "The AI service key was not accepted. Check it in Loom's settings.",
  busy: 'The AI service is busy or the limit was reached. Try again in a moment.',
  credit: "The AI service's credit is used up.",
  network: 'The AI service could not be reached. Check the connection.',
  slow: 'The AI service took too long to answer.',
  problem: 'The AI service had a problem. Try again in a moment.',
  empty: 'The AI service gave an empty answer.',
  pictures: 'This AI cannot read pictures.',
  noEmbed: 'This AI cannot search by meaning.',
  notJson: 'The AI did not answer in the form it was asked for, twice in a row. Another model may help.'
};

// the shared ModelError with who 'other'; down = could not be reached at all
class OpenChatError extends ModelError {
  constructor(message: string, isDown?: boolean) {
    super(message, isDown, 'other');
  }
}

// ---- addresses ----------------------------------------------------------------------------------------------------

function getOpenChatBase(address: string): string {
  return String(address || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/, '');
}
function getOpenChatChatUrl(address: string): string {
  const trimmed = String(address || '')
    .trim()
    .replace(/\/+$/, '');
  return /\/chat\/completions$/.test(trimmed) ? trimmed : `${trimmed}/chat/completions`;
}
function getOpenChatHeaders(config: OpenChatSettings): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.key) headers.Authorization = `Bearer ${config.key}`;
  return headers;
}

// ---- request body -------------------------------------------------------------------------------------------------

function getOpenChatMediaType(base64: string): string {
  if (base64.startsWith('iVBOR')) return 'image/png';
  if (base64.startsWith('R0lG')) return 'image/gif';
  if (base64.startsWith('UklGR')) return 'image/webp';
  return 'image/jpeg';
}
function getOpenChatMessage(message: OpenChatMessage, extraSystem: string) {
  const text = message.role === 'system' && extraSystem ? `${message.content}\n${extraSystem}` : message.content;
  if (!message.images || !message.images.length) return { role: message.role, content: text };
  const parts: any[] = [{ type: 'text', text }];
  for (const image of message.images) {
    parts.push({ type: 'image_url', image_url: { url: `data:${getOpenChatMediaType(image)};base64,${image}` } });
  }
  return { role: message.role, content: parts };
}
// a service without strict schemas gets the shape in words instead
function getOpenChatShapeHint(schema: any, format: string): string {
  if (!schema || format === 'json_schema') return '';
  return `Answer only with JSON that fits this schema: ${JSON.stringify(schema)}`;
}
function getOpenChatPayload(state: OpenChatState, ask: OpenChatAsk, format: string) {
  const { messages, schema, temperature, maxTokens } = ask;
  const hint = getOpenChatShapeHint(schema, format);
  const payload: any = {
    model: state.config().model,
    messages: messages.map((message) => getOpenChatMessage(message, hint)),
    stream: false
  };
  if (typeof temperature === 'number' && state.learned.canSendTemperature) payload.temperature = temperature;
  if (maxTokens && state.learned.canSendMaxTokens) payload.max_tokens = maxTokens;
  if (schema && format === 'json_schema') {
    payload.response_format = {
      type: 'json_schema',
      json_schema: { name: 'answer', schema: getStrictSchema(schema), strict: true }
    };
  } else if (schema && format === 'json_object') {
    payload.response_format = { type: 'json_object' };
  }
  return payload;
}

// ---- sending and errors -------------------------------------------------------------------------------------------

function getOpenChatDetail(response: OpenChatResponse): string {
  const error = response.json && response.json.error;
  const detail = (error && (error.message || (typeof error === 'string' ? error : ''))) || response.text || '';
  return String(detail).slice(0, DETAIL_LIMIT);
}
// the error for an answer with status >= 400
function getOpenChatBadResponse(response: OpenChatResponse): OpenChatError {
  const detail = getOpenChatDetail(response);
  const status = response.status;
  let words = `The AI service answered with an error (${status})${detail ? `: ${detail}` : '.'}`;
  if (status === STATUS.unauthorized || status === STATUS.forbidden) words = OPEN_CHAT_WORDS.key;
  else if (status === STATUS.paymentRequired || /quota|billing|credit|insufficient/i.test(detail))
    words = OPEN_CHAT_WORDS.credit;
  else if (status === STATUS.busy) words = OPEN_CHAT_WORDS.busy;
  else if (status >= STATUS.server) words = OPEN_CHAT_WORDS.problem;
  const error = new OpenChatError(words, false);
  error.status = status;
  error.detail = detail;
  return error;
}
async function getOpenChatSend(
  state: OpenChatState,
  url: string,
  init: { method: string; body?: any }
): Promise<OpenChatResponse> {
  let timer: any;
  const tooLate = new Promise<never>((resolve, reject) => {
    timer = setTimeout(() => reject(new OpenChatError(OPEN_CHAT_WORDS.slow, false)), OPEN_CHAT_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      state.request(url, {
        method: init.method,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        headers: getOpenChatHeaders(state.config())
      }),
      tooLate
    ]);
  } catch (error) {
    if (error instanceof OpenChatError) throw error;
    throw new OpenChatError(OPEN_CHAT_WORDS.network, true);
  } finally {
    clearTimeout(timer);
  }
}

// ---- chat ---------------------------------------------------------------------------------------------------------

function getOpenChatText(response: OpenChatResponse): string {
  const message =
    response.json && response.json.choices && response.json.choices[0] && response.json.choices[0].message;
  const content = message && message.content;
  const text = Array.isArray(content) ? content.map((part: any) => (part && part.text) || '').join('') : content;
  if (typeof text !== 'string' || !text) throw new OpenChatError(OPEN_CHAT_WORDS.empty, false);
  return text;
}
// what to change after a 400: 'temperature', 'max_tokens', 'pictures', 'format', or null when it is not ours to fix
function getOpenChatFix(sent: { ask: OpenChatAsk; payload: any; level: number }, detail: string) {
  const { ask, payload, level } = sent;
  const hasImages = ask.messages.some((message) => message.images && message.images.length);
  if (payload.temperature !== undefined && /temperature/i.test(detail)) return 'temperature';
  if (payload.max_tokens !== undefined && /max_tokens/i.test(detail)) return 'max_tokens';
  if (hasImages && /image|vision|picture|multimodal/i.test(detail)) return 'pictures';
  if (ask.schema && level < OPEN_CHAT_FORMATS.length - 1) return 'format';
  return hasImages ? 'pictures' : null;
}
async function getOpenChatChat(state: OpenChatState, ask: OpenChatAsk): Promise<string> {
  const config = state.config();
  if (!getOpenChatBase(config.address)) throw new OpenChatError(OPEN_CHAT_WORDS.noAddress, false);
  const url = getOpenChatChatUrl(config.address);
  let level = state.learned.formatLevel;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const payload = getOpenChatPayload(state, ask, OPEN_CHAT_FORMATS[level]);
    const response = await getOpenChatSend(state, url, { method: 'POST', body: payload });
    if (response.status < STATUS.badRequest) {
      if (ask.schema) state.learned.rememberFormat(level); // remembered only now that it worked
      return getOpenChatText(response);
    }
    const fix =
      response.status === STATUS.badRequest
        ? getOpenChatFix({ ask, payload, level }, getOpenChatDetail(response))
        : null;
    if (fix === 'temperature') state.learned.dropTemperature();
    else if (fix === 'max_tokens') state.learned.dropMaxTokens();
    else if (fix === 'format') level++;
    else if (fix === 'pictures') throw new OpenChatError(OPEN_CHAT_WORDS.pictures, false);
    else throw getOpenChatBadResponse(response);
  }
  throw getOpenChatBadResponse({ status: STATUS.badRequest, text: 'too many retries' });
}

// system + user (+ optional images) -> a parsed JSON object. Asks once more if the answer is not JSON; salvage(text)
// may rescue a broken one.
async function getOpenChatJson(state: OpenChatState, ask: OpenChatJsonAsk): Promise<any> {
  const { system, user, schema, temperature, maxTokens, salvage, images } = ask;
  const userMessage: OpenChatMessage = { role: 'user', content: user };
  if (Array.isArray(images) && images.length) userMessage.images = images;
  const messages = [{ role: 'system', content: system }, userMessage];
  for (let attempt = 1; attempt <= JSON_ATTEMPTS; attempt++) {
    const content = await getOpenChatChat(state, { messages, schema, temperature, maxTokens });
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (error) {
      const salvaged = salvage ? salvage(content) : null;
      if (salvaged) return salvaged;
    }
  }
  throw new OpenChatError(OPEN_CHAT_WORDS.notJson, false);
}

// ---- models, test, embed ------------------------------------------------------------------------------------------

// the service's model names for the settings dropdown; [] on any failure (the settings box stays a text box)
async function getOpenChatModels(state: OpenChatState): Promise<string[]> {
  try {
    const base = getOpenChatBase(state.config().address);
    if (!base) return [];
    const response = await getOpenChatSend(state, `${base}/models`, { method: 'GET' });
    if (response.status >= STATUS.badRequest || !response.json || !Array.isArray(response.json.data)) return [];
    return response.json.data.map((model: any) => String(model && model.id ? model.id : '')).filter(Boolean);
  } catch (error) {
    return [];
  }
}
// one tiny ask: true, or a calm OpenChatError
async function getOpenChatTest(state: OpenChatState): Promise<boolean> {
  await getOpenChatChat(state, { messages: [{ role: 'user', content: 'Say ok.' }], maxTokens: 16 });
  return true;
}
function getOpenChatNoEmbed(texts: string[]): never {
  const error = new OpenChatError(OPEN_CHAT_WORDS.noEmbed, false);
  error.noEmbed = true;
  error.detail = `${texts.length} text(s) not embedded`;
  throw error;
}

function createOpenChat(request: OpenChatRequest, settings: () => Partial<OpenChatSettings> | undefined) {
  const getConfig = (): OpenChatSettings =>
    Object.assign({ address: '', key: '', model: '' }, (settings && settings()) || {});
  const state: OpenChatState = {
    request,
    config: getConfig,
    learned: new OpenChatLearned()
  };
  return {
    chat: (ask: OpenChatAsk) => getOpenChatChat(state, ask),
    chatJson: (ask: OpenChatJsonAsk) => getOpenChatJson(state, ask),
    embed: async (texts: string[]): Promise<Float32Array[]> => getOpenChatNoEmbed(texts),
    models: () => getOpenChatModels(state),
    test: () => getOpenChatTest(state)
  };
}

if (typeof module !== 'undefined') module.exports = { createOpenChat, OpenChatError };
