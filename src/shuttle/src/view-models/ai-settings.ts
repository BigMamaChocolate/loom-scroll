// caps: network, notes-read, notes-write, local-model, engine
// Shuttle view model (ai-settings): what the AI section of the settings draws. It says which rows to show for each
// choice and in which words, and builds the setting (on the vault's local storage, key "loom-ai") and the two cloud
// clients the section talks to, so Tapestry never requires a bolt. A saved key is never handed to the page: the key
// row only says whether one is saved.
const { createAiSetting, AI_CHOICE_TABLE } = require('../../../bolts/src/ai-setting/ai-setting.ts');
const { createClaude } = require('../../../bolts/src/claude/claude.ts');
const { createOpenChat } = require('../../../bolts/src/open-chat/open-chat.ts');
const {
  createOllama,
  pickOllamaModels,
  getOllamaIsEmbedModel,
  OLLAMA_DEFAULTS
} = require('../../../bolts/src/ollama/ollama.ts');

type AiChoiceName = 'off' | 'local' | 'anthropic' | 'other';
type AiValue = {
  choice: string;
  anthropic: { key: string; model: string };
  other: { address: string; key: string; model: string };
  local: { model: string };
};
type AiRow = {
  kind: 'choice' | 'hint' | 'field' | 'model' | 'button' | 'link' | 'steps';
  href?: string;
  lines?: string[];
  key?: string;
  label?: string;
  text?: string;
  value?: string;
  placeholder?: string;
  isSecret?: boolean;
  options?: { value: string; text: string; isDisabled?: boolean }[];
  hasList?: boolean;
  names?: string[];
};
type ChoiceLines = Partial<Record<AiChoiceName, string>>;
type RowContext = {
  isPhone?: boolean;
  models?: string[] | null;
  testedWith?: string[];
  hint?: string;
  lines?: ChoiceLines;
};
type AiRequest = (url: string, options: any) => Promise<any>;
type DepsParts = {
  app: any;
  isPhone: boolean;
  hasLoomBefore?: boolean;
  request?: AiRequest;
  aiSetting?: any;
  hint?: string;
  lines?: ChoiceLines;
};

const AI_STORE_KEY = 'loom-ai';
/** Loom Personal's own words: they name Home, Find, Park and Ask, so only its AI page hands them in */
const AI_PERSONAL_LINES: ChoiceLines = {
  off: 'Find and Park work. Nothing is sent anywhere.',
  local: 'Ask and the AI cards run on this PC through Ollama. Nothing leaves it.',
  anthropic: 'Ask and the AI cards run through Anthropic.'
};
/** The lines every Loom plugin gets: one per choice, naming no part of Loom Personal */
const AI_NEUTRAL_LINES: Record<AiChoiceName, string> = {
  off: 'Nothing is sent anywhere.',
  local: 'Runs on this PC through Ollama. Nothing leaves it.',
  anthropic: 'Needs an API key from your Anthropic account. Each answer uses a little of your credit.',
  other: "Any service that works like OpenAI's: its address, a key and a model name."
};
const NEEDS_KEY_WORDS = 'Paste a key above first.';
const NEEDS_ADDRESS_WORDS = "Type the service's address above first.";
const OLLAMA_DOWN_WORDS = 'Ollama is not running. Start it, or get it at ollama.com.';
const OLLAMA_NO_MODEL_WORDS = 'Ollama has no chat model yet. In a terminal: ollama pull ' + OLLAMA_DEFAULTS.model;
const LOCAL_HINT = 'Loom uses Ollama on this PC.';
const LOCAL_EMBED_HINT =
  'Notes are matched by meaning when bge-m3 is installed in Ollama, and by their words when it is not.';
const KEY_NOTE_WORDS = 'The key stays on this device, outside your vault, so each device needs its own.';
const PHONE_NO_OLLAMA_WORDS = "Ollama can't run on this phone. Pick another AI to use here.";
/** First in a phone's choice list while Ollama is saved: greyed, so the box is never blank and says what to do */
const PICK_AN_AI = { value: '', text: 'Pick an AI', isDisabled: true };
const ANTHROPIC_STEPS = ['Open your Anthropic account and make an API key.', 'Paste it here.', 'Press Test.'];
const GET_OLLAMA = { text: 'Get Ollama', href: 'https://ollama.com/download' };
const GET_KEY = { text: 'Get a key', href: 'https://platform.claude.com/settings/keys' };
const ANTHROPIC_SEND_WORDS = 'Note text is sent to Anthropic while this is chosen.';
const TEST_OK_WORDS = 'It answered.';
const TEST_FAILED_WORDS = 'The test did not work.';
const NEEDS_OLLAMA_WORDS = 'Filing Todos into projects and project ideas need Ollama for search by meaning.';
/** Under Test while a large local model loads, with a Stop button beside it */
const AI_LOADING_WORDS = 'Loading the model. A large one can take a few minutes.';
const AI_STOP_LABEL = 'Stop';
const ASK_LIMIT_MS = 600000; // the longest Test waits for a large local model to load and answer: 10 minutes
const KEY_SAVED = 'Key saved';
const KEY_EMPTY = 'Paste your key';

/** The services Other has really been tried with: one list, empty until the names are known (the line hides). */
const AI_TESTED_WITH: string[] = [];

/** The dropdown's words per choice (the table's own labels are shorter: Local, not On this PC (Ollama)) */
const CHOICE_TEXT: Record<AiChoiceName, string> = {
  off: 'Off',
  local: 'On this PC (Ollama)',
  anthropic: 'Anthropic',
  other: 'Other'
};
const CHOICE_OPTIONS = (Object.keys(AI_CHOICE_TABLE) as AiChoiceName[]).map((value) => ({
  value,
  text: CHOICE_TEXT[value]
}));

/** @returns the dropdown's choices; a phone cannot run Ollama, so On this PC is not listed there */
function getAiChoiceOptions(isPhone: boolean): { value: string; text: string }[] {
  return CHOICE_OPTIONS.filter((option) => !(isPhone && option.value === 'local'));
}

/** @returns the words the settings list shows for the saved choice; a phone with Ollama saved shows "Pick an AI" */
function getAiChoiceText(choice: string, isPhone: boolean): string {
  if (isPhone && choice === 'local') return PICK_AN_AI.text;
  const found = CHOICE_OPTIONS.find((option) => option.value === choice);
  return found ? found.text : '';
}

/** @returns the model dropdown's names, with the chosen one kept in; hasList false means a text box */
function getModelOptions(models: string[] | null | undefined, current: string) {
  const list = Array.isArray(models) ? models.filter(Boolean) : [];
  if (!list.length) return { names: [] as string[], selected: current, hasList: false };
  const names = !current || list.includes(current) ? list : [current, ...list];
  return { names, selected: current, hasList: true };
}

/** @returns the "Tested with" line for Other, or '' while the list is empty or another choice is open */
function getTestedWithLine(services: string[], choice: string): string {
  if (choice !== 'other' || !services.length) return '';
  return 'Tested with: ' + services.join(', ');
}

/** @returns the words under the Test button: calm, and never holding the key; a test may answer in its own words */
function getTestWords(error: any, result?: unknown): string {
  if (!error) return typeof result === 'string' && result ? result : TEST_OK_WORDS;
  return error.message ? String(error.message) : TEST_FAILED_WORDS;
}

/** @returns one key row: the box is always empty; only the placeholder says whether a key is saved */
function getKeyRow(key: string, saved: string): AiRow {
  return {
    kind: 'field',
    key,
    label: 'Key',
    isSecret: true,
    value: '',
    placeholder: saved ? KEY_SAVED : KEY_EMPTY
  };
}

function getModelRow(key: string, current: string, models: string[] | null | undefined): AiRow {
  const options = getModelOptions(models, current);
  return { kind: 'model', key, label: 'Model', value: current, hasList: options.hasList, names: options.names };
}

/** @returns what Test needs first when nothing is typed, or '' when it can go ahead */
function getTestBlocker(value: AiValue): string {
  if (value.choice === 'anthropic' && !value.anthropic.key) return NEEDS_KEY_WORDS;
  if (value.choice === 'other' && !value.other.address) return NEEDS_ADDRESS_WORDS;
  return '';
}

/** Loom Personal's page is the one that hands in its own lines; the links, steps and key note are its alone */
function getIsPersonal(lines?: ChoiceLines): boolean {
  return !!lines && Object.keys(lines).length > 0;
}

/** @returns the line that says where the key stays, under a key field (Loom Personal only) */
function getKeyNoteRows(isPersonal: boolean): AiRow[] {
  return isPersonal ? [{ kind: 'hint', key: 'ai-key-note', text: KEY_NOTE_WORDS }] : [];
}

function getLocalRows(value: AiValue, context: RowContext, isPersonal: boolean): AiRow[] {
  const rows: AiRow[] = [
    { kind: 'hint', key: 'ai-local', text: LOCAL_HINT },
    { kind: 'hint', key: 'ai-local-embed', text: LOCAL_EMBED_HINT }
  ];
  if (isPersonal) rows.push({ kind: 'link', key: 'ai-link', ...GET_OLLAMA });
  rows.push(getModelRow('ai-local-model', (value.local || { model: '' }).model, context.models), {
    kind: 'button',
    key: 'ai-test',
    label: 'Test'
  });
  return rows;
}

/** @returns the one calm line that says the Todo filer needs Ollama: Loom Personal's page on a desktop only (the filer
 * never runs on a phone) */
function getNeedsOllamaRows(context: RowContext, isPersonal: boolean): AiRow[] {
  return isPersonal && !context.isPhone ? [{ kind: 'hint', key: 'ai-ollama-need', text: NEEDS_OLLAMA_WORDS }] : [];
}

function getAnthropicRows(value: AiValue, context: RowContext, isPersonal: boolean): AiRow[] {
  const rows: AiRow[] = [];
  if (isPersonal)
    rows.push(
      { kind: 'hint', key: 'ai-needs', text: AI_NEUTRAL_LINES.anthropic },
      { kind: 'steps', key: 'ai-steps', lines: ANTHROPIC_STEPS },
      { kind: 'link', key: 'ai-link', ...GET_KEY }
    );
  rows.push(
    getKeyRow('ai-anthropic-key', value.anthropic.key),
    ...getKeyNoteRows(isPersonal),
    getModelRow('ai-anthropic-model', value.anthropic.model, context.models),
    { kind: 'button', key: 'ai-test', label: 'Test' },
    { kind: 'hint', key: 'ai-send', text: ANTHROPIC_SEND_WORDS },
    ...getNeedsOllamaRows(context, isPersonal)
  );
  return rows;
}

function getOtherRows(value: AiValue, context: RowContext, isPersonal: boolean): AiRow[] {
  const { address } = value.other;
  const rows: AiRow[] = [];
  // on Loom Personal's page the send line sits above the Address field, so an empty address is "below"
  if (isPersonal) {
    const where = 'Note text is sent to ' + (address || 'the address below') + ' while this is chosen.';
    rows.push({ kind: 'hint', key: 'ai-where', text: where });
  }
  rows.push(
    {
      kind: 'field',
      key: 'ai-other-address',
      label: 'Address',
      value: address,
      placeholder: 'https://api.example.com/v1'
    },
    getKeyRow('ai-other-key', value.other.key),
    ...getKeyNoteRows(isPersonal),
    getModelRow('ai-other-model', value.other.model, context.models),
    { kind: 'button', key: 'ai-test', label: 'Test' }
  );
  if (!isPersonal) {
    const sendWords = 'Note text is sent to ' + (address || 'the address above') + ' while this is chosen.';
    rows.push({ kind: 'hint', key: 'ai-send', text: sendWords });
  }
  const tested = getTestedWithLine(context.testedWith || AI_TESTED_WITH, 'other');
  if (tested) rows.push({ kind: 'hint', key: 'ai-tested', text: tested });
  rows.push(...getNeedsOllamaRows(context, isPersonal));
  return rows;
}

/** Every row any choice can draw, top to bottom: the section draws these once and a choice shows, hides or refills
 * them. Each choice's rows are a subsequence of this list (a test holds that). `box` groups rows that share a frame. */
const AI_SLOTS: { key: string; kind: AiRow['kind']; box?: string }[] = [
  { key: 'ai-choice', kind: 'choice', box: 'choice' },
  { key: 'ai-choice-hint', kind: 'hint' },
  { key: 'ai-line', kind: 'hint' },
  { key: 'ai-phone-ollama', kind: 'hint' },
  { key: 'ai-where', kind: 'hint' },
  { key: 'ai-choices-intro', kind: 'hint' },
  { key: 'ai-choices-local', kind: 'hint' },
  { key: 'ai-choices-anthropic', kind: 'hint' },
  { key: 'ai-choices-other', kind: 'hint' },
  { key: 'ai-local', kind: 'hint' },
  { key: 'ai-local-embed', kind: 'hint' },
  { key: 'ai-needs', kind: 'hint' },
  { key: 'ai-steps', kind: 'steps' },
  { key: 'ai-link', kind: 'link' },
  { key: 'ai-other-address', kind: 'field', box: 'fields' },
  { key: 'ai-anthropic-key', kind: 'field', box: 'fields' },
  { key: 'ai-other-key', kind: 'field', box: 'fields' },
  { key: 'ai-key-note', kind: 'hint' },
  { key: 'ai-local-model', kind: 'model', box: 'models' },
  { key: 'ai-anthropic-model', kind: 'model', box: 'models' },
  { key: 'ai-other-model', kind: 'model', box: 'models' },
  { key: 'ai-test', kind: 'button' },
  { key: 'ai-send', kind: 'hint' },
  { key: 'ai-tested', kind: 'hint' },
  { key: 'ai-ollama-need', kind: 'hint' }
];

const OFF_CHOICES_INTRO = 'To add an AI, pick one from the list above:';

/** @returns the hints shown while the AI is Off: what each other choice gives and needs, in its own line */
function getOffChoiceRows(context: RowContext): AiRow[] {
  const lines = context.lines || {};
  const rows: AiRow[] = [{ kind: 'hint', key: 'ai-choices-intro', text: OFF_CHOICES_INTRO }];
  for (const option of getAiChoiceOptions(!!context.isPhone)) {
    const name = option.value as AiChoiceName;
    if (name === 'off') continue;
    // Loom Personal's own first line for Anthropic is for the chosen page; the Off list keeps the neutral one
    const line = (name !== 'anthropic' && lines[name]) || AI_NEUTRAL_LINES[name];
    rows.push({ kind: 'hint', key: 'ai-choices-' + name, text: option.text + ': ' + line });
  }
  return rows;
}

/** @returns the rows of a phone with Ollama saved: the choice list (another AI can be picked) and one true message.
 * Ollama cannot run on a phone, so no Ollama field, model list or Test is drawn. */
function getPhoneLocalRows(): AiRow[] {
  return [
    {
      kind: 'choice',
      key: 'ai-choice',
      label: 'AI',
      value: PICK_AN_AI.value,
      options: [PICK_AN_AI, ...getAiChoiceOptions(true)]
    },
    { kind: 'hint', key: 'ai-phone-ollama', text: PHONE_NO_OLLAMA_WORDS }
  ];
}

/** @returns the rows to draw, top to bottom, for the setting's value */
function getAiRows(value: AiValue, context: RowContext): AiRow[] {
  if (context.isPhone && value.choice === 'local') return getPhoneLocalRows();
  const rows: AiRow[] = [
    {
      kind: 'choice',
      key: 'ai-choice',
      label: 'AI',
      value: value.choice,
      options: getAiChoiceOptions(!!context.isPhone)
    }
  ];
  // the line under the choice is the plugin's own (Loom Personal's names Home); no hint given, none drawn
  if (context.hint) rows.push({ kind: 'hint', key: 'ai-choice-hint', text: context.hint });
  const line = (context.lines || {})[value.choice as AiChoiceName] || AI_NEUTRAL_LINES[value.choice as AiChoiceName];
  if (line) rows.push({ kind: 'hint', key: 'ai-line', text: line });
  const isPersonal = getIsPersonal(context.lines);
  const makers: Record<AiChoiceName, () => AiRow[]> = {
    off: () => getOffChoiceRows(context),
    local: () => getLocalRows(value, context, isPersonal),
    anthropic: () => getAnthropicRows(value, context, isPersonal),
    other: () => getOtherRows(value, context, isPersonal)
  };
  if (Object.prototype.hasOwnProperty.call(AI_CHOICE_TABLE, value.choice))
    rows.push(...makers[value.choice as AiChoiceName]());
  return rows;
}

/** @returns the installed models that chat (embedding models are never offered); throws calm words when Ollama is
 * not there */
async function getInstalledChatModels(ollama: any): Promise<any[]> {
  let installed: any[] = [];
  try {
    installed = await ollama.models();
  } catch (error: any) {
    throw new Error(error && error.down ? OLLAMA_DOWN_WORDS : (error && error.message) || OLLAMA_DOWN_WORDS);
  }
  return installed.filter((entry) => !getOllamaIsEmbedModel(entry));
}

/** @returns the chat model Local uses: the saved one when it is installed, else the one pickOllamaModels prefers */
function getLocalChoice(installed: any[], saved: string): string {
  const current = { chatModel: saved || OLLAMA_DEFAULTS.model, embedModel: OLLAMA_DEFAULTS.embedModel };
  return pickOllamaModels(installed, current).chatModel;
}

type TestControl = { onLoading?: () => void; stopped?: Promise<void> };

/** Asks the chosen model one short question (Loom Personal's Test). Not running -> the "not running" words; any other
 * failure -> the "did not work" words (the service's own text is not passed on). A model that is not loaded yet calls
 * control.onLoading first; control.stopped ends the wait (the error has isStopped). The wait itself is capped by the
 * Ollama client's chat timeout, which getAiDeps sets to ASK_LIMIT_MS (10 minutes). */
async function askOllamaOnce(ollama: any, model: string, control: TestControl): Promise<void> {
  let isLoaded = false;
  try {
    const loaded = await ollama.loaded();
    isLoaded = loaded.some((entry: any) => entry.name === model || entry.name === model + ':latest');
  } catch (error: any) {
    if (error && error.down) throw new Error(OLLAMA_DOWN_WORDS);
  }
  if (!isLoaded && control.onLoading) control.onLoading();
  const stopping = new Promise<never>((_, reject) => {
    if (control.stopped) control.stopped.then(() => reject(Object.assign(new Error('Stopped.'), { isStopped: true })));
  });
  try {
    await Promise.race([
      ollama.chat({ messages: [{ role: 'user', content: 'Reply with: ok' }], maxTokens: 8 }),
      stopping
    ]);
  } catch (error: any) {
    if (error && error.isStopped) throw error;
    throw new Error(error && error.down ? OLLAMA_DOWN_WORDS : TEST_FAILED_WORDS);
  }
}

/** @returns { models, test } for Local: the Model row's list (the default first) and the Test button's answer. The
 * default is saved as local.model when none is saved, so what the row shows is what Loom asks for. On Loom Personal's
 * page (isPersonal) Test also asks the chosen model one short question. */
function createLocalClient(ollama: any, aiSetting: any, isPersonal = false) {
  const getSaved = (): string => aiSetting.get().local.model;
  return {
    models: async (): Promise<string[]> => {
      const installed = await getInstalledChatModels(ollama);
      if (!installed.length) return [];
      const picked = getLocalChoice(installed, getSaved());
      if (!getSaved()) aiSetting.set({ local: { model: picked } });
      const names = installed.map((entry) => entry.name);
      return [picked, ...names.filter((name) => name !== picked)];
    },
    test: async (control: TestControl = {}): Promise<string> => {
      const installed = await getInstalledChatModels(ollama);
      if (!installed.length) throw new Error(OLLAMA_NO_MODEL_WORDS);
      const picked = getLocalChoice(installed, getSaved());
      if (!getSaved()) aiSetting.set({ local: { model: picked } });
      // a saved model that is not installed is named, never replaced behind the user's back
      if (picked !== getSaved()) return getSaved() + ' is not installed, ' + picked + ' would be used.';
      if (!isPersonal) return 'Ollama answered. Using ' + picked + '.';
      await askOllamaOnce(ollama, picked, control);
      return 'The model answered. Using ' + picked + '.';
    }
  };
}

// Obsidian's request function, taken only when the section is really used (the Node tests hand in a fake one)
function getObsidianRequest(): AiRequest {
  return require('../../../bolts/src/obsidian-io/obsidian-io.ts').kitRequest;
}

/** @returns {object} get, set, isPhone, hint (the caller's own line under the choice) and
 * getClient(choice): { models, test } for Local, Anthropic or Other, else null */
function getAiDeps(parts: DepsParts) {
  const app = parts.app;
  const isPhone = !!parts.isPhone;
  const request = parts.request || getObsidianRequest();
  const aiSetting =
    parts.aiSetting ||
    createAiSetting({
      load: () => app.loadLocalStorage(AI_STORE_KEY),
      save: (saved: unknown) => app.saveLocalStorage(AI_STORE_KEY, saved),
      hadLoomBefore: !!parts.hasLoomBefore,
      isPhone
    });
  const clients: Record<string, any> = {
    anthropic: createClaude(request, () => aiSetting.get().anthropic),
    other: createOpenChat(request, () => aiSetting.get().other),
    local: createLocalClient(
      createOllama(request, () => ({
        model: aiSetting.get().local.model || OLLAMA_DEFAULTS.model,
        chatTimeoutMs: ASK_LIMIT_MS
      })),
      aiSetting,
      getIsPersonal(parts.lines)
    )
  };
  return {
    get: (): AiValue => aiSetting.get(),
    set: (patch: object): AiValue => aiSetting.set(patch),
    isPhone,
    hint: parts.hint || '',
    lines: parts.lines || {},
    getClient: (choice: AiChoiceName | string) => clients[choice] || null
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    AI_TESTED_WITH,
    AI_PERSONAL_LINES,
    AI_SLOTS,
    AI_LOADING_WORDS,
    AI_STOP_LABEL,
    getIsPersonal,
    AI_NEUTRAL_LINES,
    AI_STORE_KEY,
    getAiChoiceText,
    getAiChoiceOptions,
    getModelOptions,
    getTestedWithLine,
    getTestWords,
    getTestBlocker,
    getAiRows,
    getAiDeps
  };
