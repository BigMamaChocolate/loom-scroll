// caps: local-model
// Local Ollama client shared by every plugin. ONE set of model settings for the whole family: if two plugins ask
// for the same model with a different num_ctx, Ollama loads a second copy into VRAM. Change them here, not per plugin.
// createOllama(request, settings): request(url, { method, body }) -> { status, json, text? } (Obsidian: kit kitRequest;
// Node tests: wrap fetch). settings() may return overrides from the plugin's settings tab:
//   { url, model, numCtx, embedModel, keepAlive, chatTimeoutMs }.
// Rules: short keep-alive while a batch runs, then release() at the end of the batch,
// on Obsidian's quit event and in onunload. Never keep_alive 0 on every call (the model would reload each time).
// Errors are OllamaError with e.who === 'ollama' and e.down (true = Ollama could not be reached at all); an answer
// with an error also has e.status and e.detail, and a model that is not installed has e.missing = its name.
// Since kit 0.8.0 it also carries what Worldkeeper's own client had: models / version / loaded, chatJson (retries once,
// optional salvage), the think-flag fallback, releaseHeld / releaseAndLook (free VRAM and check it really was freed).
// kit requires (dev/tools/to-modules.js)
const { getKitIsLocalOnly } = require('../obsidian-io/obsidian-io.ts');

/** The settings the whole family shares; a plugin's settings tab may override any of them. */
interface OllamaSettings {
  url: string;
  model: string;
  numCtx: number;
  embedModel: string;
  keepAlive: string;
  chatTimeoutMs: number;
}

/** What the plugin's request function gives back (Obsidian: kit kitRequest; Node tests: a wrapped fetch). */
interface OllamaResponse {
  status: number;
  json?: any;
  text?: string;
}
// signal: aborted when we give up waiting, so a request function that can cancel (fetch) stops the model
type OllamaRequest = (
  url: string,
  options: { method: string; body?: string; signal?: AbortSignal }
) => Promise<OllamaResponse>;

interface ChatMessage {
  role: string;
  content: string;
  images?: string[];
}
interface InstalledModel {
  name: string;
  size: number;
  details: any;
}

const OLLAMA_DEFAULTS: OllamaSettings = {
  url: 'http://127.0.0.1:11434',
  model: 'qwen3.5:9b',
  numCtx: 20480,
  embedModel: 'bge-m3',
  keepAlive: '2m',
  chatTimeoutMs: 240000
};
type YesNo = boolean; // the flags keep the names callers read (e.down); typed through an alias like ModelError
const DETAIL_LENGTH = 300;
const STATUS_BAD_REQUEST = 400;
const STATUS_FORBIDDEN = 403;
const STATUS_NOT_FOUND = 404;
const QUICK_TIMEOUT_MS = 8000;
const EMBED_TIMEOUT_MS = 120000;
const DROP_TIMEOUT_MS = 15000;
const PAUSE_MS = 600;
const EMBED_BATCH = 16;
const CHAT_ATTEMPTS = 2;
const RETRY_SEED = 20240; // fixed, so the retry's answer is repeatable too
const RETRY_TEMPERATURE = 0.2; // a retry at the same settings would give the same bad answer
const SMALL_MODEL_BYTES = 11e9;
const GIGABYTE = 1e9;
const SMALL_MODEL_SCORE = 1000;
const QWEN_SCORE = 100;
const OLLAMA_SLOW =
  'The model took too long to answer. A model that does not fit on the graphics card can be this slow: ' +
  'try a smaller one.';

class OllamaError extends Error {
  down: YesNo; // could not be reached at all
  who: string;
  status?: number;
  detail?: string;
  timedOut?: YesNo; // we stopped waiting for the answer
  missing?: string; // the name of a model that is not installed
  constructor(message: string, isDown?: boolean) {
    super(message);
    this.down = !!isDown;
    this.who = 'ollama';
  }
}
function getOllamaIsEmbedModel(model: { name: string; details?: any }): boolean {
  return (
    /embed|bge|minilm|(^|[/:-])e5|(^|[/:-])gte|arctic/i.test(model.name) ||
    /bert/i.test(String((model.details || {}).family || ''))
  );
}

// what one Ollama client was made with: the request, the current settings, the base address, what it has used
class OllamaState {
  request: OllamaRequest;
  config: () => OllamaSettings;
  baseUrl: () => string;
  used = new Set<'chat' | 'embed'>(); // what this client has used since the last release
  modelsWithoutThink = new Set<string>(); // models that rejected the think flag
  chatsInFlight = new Map<string, number>(); // chat calls running now, per model
  constructor(request: OllamaRequest, config: () => OllamaSettings) {
    this.request = request;
    this.config = config;
    this.baseUrl = () => String(config().url).replace(/\/+$/, '');
  }
  trackChat(model: string, change: number): void {
    this.chatsInFlight.set(model, (this.chatsInFlight.get(model) || 0) + change);
  }
}

/** One call to Ollama: the body (none = a GET), how long to wait, and what to say when it is too slow. */
interface OllamaCall {
  body?: any;
  timeoutMs: number;
  slowMessage?: string;
}

// the error for a response Ollama sent back with status >= 400 (or none)
function getOllamaBadResponse(response: OllamaResponse | undefined) {
  const detail = String((response && response.json && response.json.error) || (response && response.text) || '').slice(
    0,
    DETAIL_LENGTH
  );
  const error = new OllamaError(
    response && response.status === STATUS_FORBIDDEN
      ? 'Ollama refused the request (403). If OLLAMA_ORIGINS is set on this PC, add app://obsidian.md ' +
          'to it and restart Ollama.'
      : detail
        ? `Ollama answered with an error (${response ? response.status : '?'}): ${detail}`
        : `Ollama answered with error ${response ? response.status : '?'}.`,
    false
  );
  error.status = response ? response.status : 0;
  error.detail = detail;
  return error;
}

async function getOllamaPost(ollamaState: OllamaState, route: string, call: OllamaCall) {
  const { body, timeoutMs, slowMessage } = call;
  let timer: any, response: OllamaResponse | undefined;
  const cancel = new AbortController();
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = slowMessage
        ? new OllamaError(slowMessage, false)
        : new OllamaError('Ollama is not answering.', true);
      error.timedOut = true;
      cancel.abort();
      reject(error);
    }, timeoutMs);
  });
  try {
    response = await Promise.race([
      ollamaState.request(ollamaState.baseUrl() + route, {
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: cancel.signal
      }),
      tooLate
    ]);
  } catch (error) {
    if (error instanceof OllamaError) throw error;
    throw new OllamaError(`Ollama is not running, or it is not at ${ollamaState.baseUrl()}.`, true);
  } finally {
    clearTimeout(timer);
  }
  if (!response || response.status >= STATUS_BAD_REQUEST) throw getOllamaBadResponse(response);
  if (response.json === null || response.json === undefined || typeof response.json !== 'object')
    throw new OllamaError('Ollama sent an answer that could not be read.', false);
  return response.json;
}

// a 404 / "not found" for a model: say which model and how to get it
function getOllamaMissing(error: any, model: string) {
  if (
    error instanceof OllamaError &&
    !error.down &&
    (error.status === STATUS_NOT_FOUND || /not found/i.test(error.detail || ''))
  ) {
    const notInstalled = new OllamaError(
      `The model "${model}" is not installed in Ollama. Choose an installed model on the AI page (the Model row), or ` +
        `run this in a terminal: ollama pull ${model}`,
      false
    );
    notInstalled.missing = model;
    notInstalled.status = error.status;
    notInstalled.detail = error.detail;
    return notInstalled;
  }
  return error;
}

// one chat request; drops the think flag for a model that has no such switch
// one /api/chat call; a model still generating after the timeout would make the next request wait behind it, so stop it
async function getOllamaChatPost(ollamaState: OllamaState, body: any, timeoutMs: number) {
  const { model } = body;
  let hasTimedOut = false;
  ollamaState.trackChat(model, 1);
  try {
    return await getOllamaPost(ollamaState, '/api/chat', { body, timeoutMs, slowMessage: OLLAMA_SLOW });
  } catch (error) {
    hasTimedOut = error instanceof OllamaError && !!error.timedOut;
    throw error;
  } finally {
    ollamaState.trackChat(model, -1);
    if (hasTimedOut) stopOllamaModelInBackground(ollamaState, model);
  }
}

// Stops a model that is still generating after a timeout, without making the caller wait for it. Another call on the
// same model may be using it: then it is left running. A stop that fails is logged, not swallowed.
function stopOllamaModelInBackground(ollamaState: OllamaState, model: string): void {
  if ((ollamaState.chatsInFlight.get(model) || 0) > 0) return;
  getOllamaStopChat(ollamaState, ollamaState.config(), model).catch((error) => {
    console.warn(`Loom: could not stop the model "${model}" after a timeout (${error && error.message})`);
  });
}

async function getOllamaChatRequest(ollamaState: OllamaState, payload: any, timeoutMs: number) {
  // "thinking" makes these models much slower and is not needed here
  const body = !ollamaState.modelsWithoutThink.has(payload.model) ? { ...payload, think: false } : payload;
  try {
    return await getOllamaChatPost(ollamaState, body, timeoutMs);
  } catch (error) {
    if (body.think !== undefined && error instanceof OllamaError && /think/i.test(error.detail || '')) {
      const withoutThink = { ...body };
      delete withoutThink.think;
      ollamaState.modelsWithoutThink.add(payload.model);
      return getOllamaChatPost(ollamaState, withoutThink, timeoutMs);
    }
    throw error;
  }
}

// In local-only mode (kitLocalOnly) the plugin never uses an Ollama cloud model: it would send the text off this PC.
function checkOllamaSeal(model: string) {
  if (getKitIsLocalOnly() && /(^|[:-])cloud$/i.test(String(model || ''))) {
    const error = new OllamaError(
      'Local-only mode: only this PC can be reached. The model "' + model + '" runs in the cloud.',
      false
    );
    error.who = 'local-only';
    throw error;
  }
}

// Settings that work on this PC: think off, JSON schema output, explicit num_ctx. Temperature 0 unless asked.
async function getOllamaChat(
  ollamaState: OllamaState,
  {
    messages,
    schema,
    temperature,
    maxTokens,
    seed
  }: { messages: ChatMessage[]; schema?: any; temperature?: number; maxTokens?: number; seed?: number }
): Promise<string> {
  const config = ollamaState.config();
  checkOllamaSeal(config.model);
  const options: any = {
    temperature: typeof temperature === 'number' ? temperature : 0,
    num_ctx: Number(config.numCtx)
  };
  if (maxTokens) options.num_predict = maxTokens;
  if (seed !== undefined) options.seed = seed;
  let payload;
  try {
    payload = await getOllamaChatRequest(
      ollamaState,
      { model: config.model, messages, stream: false, format: schema, keep_alive: config.keepAlive, options },
      config.chatTimeoutMs
    );
  } catch (error) {
    throw getOllamaMissing(error, config.model);
  }
  ollamaState.used.add('chat');
  if (!payload.message) throw new OllamaError('Ollama gave an empty answer.', false);
  return payload.message.content;
}

interface OllamaJsonAsk {
  system: string;
  user: string;
  schema?: any;
  temperature?: number;
  maxTokens?: number;
  salvage?: (text: string) => any;
  images?: string[];
}

// the first try asks as given; a retry is a little warmer so it does not repeat the same bad answer
function getOllamaAttemptTemperature(attempt: number, temperature?: number): number | undefined {
  return attempt === 1 ? temperature : Math.max(temperature || 0, RETRY_TEMPERATURE);
}

// system + user (+ optional images: raw base64 strings, on the user message only) -> a parsed JSON object. Asks once
// more if the answer is not JSON; salvage(text) may rescue a broken one.
async function getOllamaChatJson(ollamaState: OllamaState, ask: OllamaJsonAsk): Promise<any> {
  const { system, user, schema, temperature, maxTokens, salvage, images } = ask;
  const userMessage: ChatMessage = { role: 'user', content: user };
  // raw base64, no data: prefix (vision model)
  if (Array.isArray(images) && images.length) userMessage.images = images;
  const messages = [{ role: 'system', content: system }, userMessage];
  for (let attempt = 1; attempt <= CHAT_ATTEMPTS; attempt++) {
    const attemptTemperature = getOllamaAttemptTemperature(attempt, temperature);
    const seed = attempt === 1 ? undefined : RETRY_SEED;
    const content =
      (await getOllamaChat(ollamaState, { messages, schema, temperature: attemptTemperature, maxTokens, seed })) || '';
    try {
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (error) {
      const salvaged = salvage ? salvage(content) : null;
      if (salvaged) return salvaged;
    }
  }
  throw new OllamaError(
    'The model did not answer in the form it was asked for, twice in a row. A larger context size or ' +
      'another model may help.',
    false
  );
}

// texts -> one Float32Array per text (16 per request; over-long texts are cut, not refused)
async function getOllamaEmbed(ollamaState: OllamaState, texts: string[]): Promise<Float32Array[]> {
  const config = ollamaState.config();
  const vectors: Float32Array[] = [];
  checkOllamaSeal(config.embedModel);
  for (let start = 0; start < texts.length; start += EMBED_BATCH) {
    let payload;
    try {
      const body = {
        model: config.embedModel,
        input: texts.slice(start, start + EMBED_BATCH),
        truncate: true,
        keep_alive: config.keepAlive
      };
      payload = await getOllamaPost(ollamaState, '/api/embed', {
        body,
        timeoutMs: EMBED_TIMEOUT_MS,
        slowMessage: OLLAMA_SLOW
      });
    } catch (error) {
      throw getOllamaMissing(error, config.embedModel);
    }
    if (!Array.isArray(payload.embeddings)) throw new OllamaError('Ollama gave no embeddings.', false);
    if (payload.embeddings.length !== Math.min(EMBED_BATCH, texts.length - start))
      throw new OllamaError('Ollama returned the wrong number of embeddings.', false);
    for (const vector of payload.embeddings) vectors.push(Float32Array.from(vector));
  }
  ollamaState.used.add('embed');
  return vectors;
}

async function getOllamaModels(ollamaState: OllamaState): Promise<InstalledModel[]> {
  const payload = await getOllamaPost(ollamaState, '/api/tags', { timeoutMs: QUICK_TIMEOUT_MS });
  return (Array.isArray(payload.models) ? payload.models : [])
    .map((model: any) => ({
      name: String(model.name || model.model || ''),
      size: Number(model.size) || 0,
      details: model.details || {}
    }))
    .filter((model: InstalledModel) => model.name);
}

async function getOllamaLoaded(ollamaState: OllamaState): Promise<Array<{ name: string; size: number; vram: number }>> {
  const payload = await getOllamaPost(ollamaState, '/api/ps', { timeoutMs: QUICK_TIMEOUT_MS });
  return (Array.isArray(payload.models) ? payload.models : []).map((model: any) => ({
    name: String(model.name || ''),
    size: Number(model.size) || 0,
    vram: Number(model.size_vram) || 0
  }));
}

// which of our two models Ollama holds right now; null: Ollama cannot say (too old), [] when it is not running
async function getOllamaOurs(ollamaState: OllamaState): Promise<string[] | null> {
  const config = ollamaState.config();
  const isMine = (name: string) =>
    [config.model, config.embedModel].some(
      (model) => model && (name === model || name === `${model}:latest` || `${name}:latest` === model)
    );
  try {
    return (await getOllamaLoaded(ollamaState)).map((model) => model.name).filter(isMine);
  } catch (error) {
    return error instanceof OllamaError && error.down ? [] : null;
  }
}

// Free VRAM now. Two traps (from the Note Taker engine): num_ctx must match the loaded copy or Ollama loads a
// second one, and the embed model needs a real tiny input or it stays loaded. Never throws.
// Freeing memory is best effort: a drop that fails changes nothing the caller needs, so the error is left out.
const getDropIgnored = (): void => undefined;
const getOllamaStopChat = (ollamaState: OllamaState, config: OllamaSettings, model: string) => {
  const body = { model, keep_alive: 0, options: { num_ctx: Number(config.numCtx) } };
  return getOllamaPost(ollamaState, '/api/generate', { body, timeoutMs: DROP_TIMEOUT_MS });
};
const getOllamaDropChat = (ollamaState: OllamaState, config: OllamaSettings, model: string) =>
  getOllamaStopChat(ollamaState, config, model).catch(getDropIgnored);
const getOllamaDropEmbed = (ollamaState: OllamaState, model: string) => {
  const body = { model, input: 'a', keep_alive: 0 };
  return getOllamaPost(ollamaState, '/api/embed', { body, timeoutMs: DROP_TIMEOUT_MS }).catch(getDropIgnored);
};

async function getOllamaRelease(ollamaState: OllamaState, shouldReleaseAll?: boolean) {
  const config = ollamaState.config();
  if (ollamaState.used.has('chat') || shouldReleaseAll) await getOllamaDropChat(ollamaState, config, config.model);
  if (ollamaState.used.has('embed') || shouldReleaseAll) await getOllamaDropEmbed(ollamaState, config.embedModel);
  ollamaState.used.clear();
}

// Ask only about the models Ollama really holds, all at once (Obsidian may be closing). Returns the names asked
// about.
async function getOllamaReleaseHeld(ollamaState: OllamaState): Promise<string[]> {
  const config = ollamaState.config();
  const held = await getOllamaOurs(ollamaState);
  const names = held === null ? [config.model, config.embedModel] : held;
  await Promise.all(
    names.map((name) =>
      getOllamaIsEmbedModel({ name })
        ? getOllamaDropEmbed(ollamaState, name)
        : getOllamaDropChat(ollamaState, config, name)
    )
  );
  ollamaState.used.clear();
  return names;
}

// releaseHeld, then look whether Ollama really let go (an embed model sometimes needs one more nudge).
async function getOllamaReleaseAndLook(ollamaState: OllamaState) {
  const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  const asked = await getOllamaReleaseHeld(ollamaState);
  if (!asked.length) return { asked, still: [] as string[] };
  await pause();
  let still = (await getOllamaOurs(ollamaState)) || [];
  const stillEmbed = still.find((name) => getOllamaIsEmbedModel({ name }));
  if (stillEmbed) {
    await getOllamaDropEmbed(ollamaState, stillEmbed);
    await pause();
    still = (await getOllamaOurs(ollamaState)) || [];
  }
  return { asked, still };
}

function createOllama(request: OllamaRequest, settings?: () => Partial<OllamaSettings> | undefined) {
  const getConfig = (): OllamaSettings => Object.assign({}, OLLAMA_DEFAULTS, (settings && settings()) || {});
  const ollamaState = new OllamaState(request, getConfig);
  return {
    chat: (ask: { messages: ChatMessage[]; schema?: any; temperature?: number; maxTokens?: number }) =>
      getOllamaChat(ollamaState, ask),
    chatJson: (ask: OllamaJsonAsk) => getOllamaChatJson(ollamaState, ask),
    embed: (texts: string[]) => getOllamaEmbed(ollamaState, texts),
    release: (shouldReleaseAll?: boolean) => getOllamaRelease(ollamaState, shouldReleaseAll),
    releaseHeld: () => getOllamaReleaseHeld(ollamaState),
    releaseAndLook: () => getOllamaReleaseAndLook(ollamaState),
    version: async (): Promise<string> =>
      String((await getOllamaPost(ollamaState, '/api/version', { timeoutMs: QUICK_TIMEOUT_MS })).version || '?'),
    models: () => getOllamaModels(ollamaState),
    loaded: () => getOllamaLoaded(ollamaState),
    ours: () => getOllamaOurs(ollamaState),
    missing: getOllamaMissing,
    config: getConfig
  };
}

// Which installed models to use when the configured ones are not there (Worldkeeper's first-run choice).
function pickOllamaModels(models: InstalledModel[], current: { chatModel: string; embedModel: string }) {
  const names = models.map((model) => model.name);
  const isInstalled = (name: string) => names.includes(name) || names.includes(`${name}:latest`);
  const score = (model: InstalledModel) =>
    (model.size > 0 && model.size <= SMALL_MODEL_BYTES ? SMALL_MODEL_SCORE : 0) +
    (/qwen/i.test(model.name) ? QWEN_SCORE : 0) +
    Math.min(model.size, SMALL_MODEL_BYTES) / GIGABYTE;
  let chatModel = current.chatModel,
    embedModel = current.embedModel;
  if (!isInstalled(chatModel)) {
    const best = models
      .filter((model) => !getOllamaIsEmbedModel(model))
      .sort((left, right) => score(right) - score(left))[0];
    if (best) chatModel = best.name;
  }
  if (!isInstalled(embedModel)) {
    const embedModels = models.filter(getOllamaIsEmbedModel);
    const best = embedModels.find((model) => /bge-m3/i.test(model.name)) || embedModels[0];
    if (best) embedModel = best.name;
  }
  return { chatModel, embedModel };
}

function getOllamaWithTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: any;
  const tooLate = new Promise<never>((resolve, reject) => {
    timer = setTimeout(() => reject(new OllamaError(message)), timeoutMs);
  });
  return Promise.race([promise, tooLate]).finally(() => clearTimeout(timer));
}

if (typeof module !== 'undefined')
  module.exports = {
    createOllama,
    OllamaError,
    OLLAMA_DEFAULTS,
    getOllamaIsEmbedModel,
    pickOllamaModels,
    getOllamaWithTimeout
  };
