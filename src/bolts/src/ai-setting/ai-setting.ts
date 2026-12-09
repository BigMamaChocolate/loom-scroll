// caps: none
// Bolts (model): the one AI choice per vault: Off, Local (Ollama), Anthropic or Other. The plugin hands in load and
// save (built on app.loadLocalStorage / app.saveLocalStorage under the key "loom-ai", shared by every Loom plugin in
// the vault and never synced), so this file touches nothing outside itself.

type LoomFlag = boolean; // a plain yes/no; the option key keeps the name the other steps use
type AiChoice = 'off' | 'local' | 'anthropic' | 'other';
type AiValue = {
  choice: AiChoice;
  anthropic: { key: string; model: string };
  other: { address: string; key: string; model: string };
  local: { model: string }; // '' = automatic: the installed chat model Loom picks
};
type AiPatch = {
  choice?: string;
  anthropic?: Partial<AiValue['anthropic']>;
  other?: Partial<AiValue['other']>;
  local?: Partial<AiValue['local']>;
};
type AiStore = {
  load: () => unknown;
  save: (value: AiValue) => void;
  hadLoomBefore: LoomFlag;
  isPhone: boolean;
};

const AI_DEFAULT_MODEL = 'claude-haiku-5-5';
const AI_CHOICES: AiChoice[] = ['off', 'local', 'anthropic', 'other'];

// The one table of the four choices. client = the part key model-provider routes chat to (null: nothing, AI is off);
// who = the ModelError / OllamaError who value for that choice's failures; isCloud = the words go to a cloud service.
type AiChoiceRow = { client: 'ollama' | 'claude' | 'openChat' | null; label: string; isCloud: boolean; who: string };
const AI_CHOICE_TABLE: Record<AiChoice, AiChoiceRow> = {
  off: { client: null, label: 'Off', isCloud: false, who: 'ai-off' },
  local: { client: 'ollama', label: 'Local', isCloud: false, who: 'ollama' },
  anthropic: { client: 'claude', label: 'Anthropic', isCloud: true, who: 'anthropic' },
  other: { client: 'openChat', label: 'Other', isCloud: true, who: 'other' }
};

/** @param {unknown} stored @returns {boolean} a plain object (not null, not an array) */
function getIsRecord(stored: unknown): stored is Record<string, unknown> {
  return !!stored && typeof stored === 'object' && !Array.isArray(stored);
}

/** @returns {string} the text, or the fallback when it is not a non-empty string */
function getText(stored: unknown, fallback: string): string {
  return typeof stored === 'string' && stored ? stored : fallback;
}

/** @returns {AiChoice} what a vault gets when nothing usable is stored: a phone or a fresh vault is off */
function getDefaultChoice(hasLoomBefore: LoomFlag, isPhone: boolean): AiChoice {
  if (isPhone) return 'off';
  return hasLoomBefore ? 'local' : 'off';
}

/** @returns {AiValue} a clean value from whatever was stored (never changes what it was given) */
function getCleanAi(raw: unknown, hasLoomBefore: LoomFlag, isPhone: boolean): AiValue {
  const stored = getIsRecord(raw) ? raw : {};
  const anthropic = getIsRecord(stored.anthropic) ? stored.anthropic : {};
  const other = getIsRecord(stored.other) ? stored.other : {};
  const local = getIsRecord(stored.local) ? stored.local : {};
  const isKnown = AI_CHOICES.includes(stored.choice as AiChoice);
  return {
    choice: isKnown ? (stored.choice as AiChoice) : getDefaultChoice(hasLoomBefore, isPhone),
    anthropic: { key: getText(anthropic.key, ''), model: getText(anthropic.model, AI_DEFAULT_MODEL) },
    other: { address: getText(other.address, ''), key: getText(other.key, ''), model: getText(other.model, '') },
    local: { model: getText(local.model, '') }
  };
}

/** @returns {unknown} what the store holds, or nothing when reading it fails */
function getStored(load: () => unknown): unknown {
  try {
    return load();
  } catch (error) {
    return null;
  }
}

/** @returns {object} get, set, settleDefault, isOff, isCloud; get re-reads the store every call */
function createAiSetting(store: AiStore) {
  const get = (): AiValue => getCleanAi(getStored(store.load), store.hadLoomBefore, store.isPhone);
  const set = (patch: AiPatch): AiValue => {
    const now = get();
    const next = getCleanAi(
      {
        choice: patch.choice === undefined ? now.choice : patch.choice,
        anthropic: { ...now.anthropic, ...(patch.anthropic || {}) },
        other: { ...now.other, ...(patch.other || {}) },
        local: { ...now.local, ...(patch.local || {}) }
      },
      store.hadLoomBefore,
      store.isPhone
    );
    store.save(next);
    return next;
  };
  // decides the default once: when no usable choice is stored, saves the default so a later load (after Loom has
  // written its own data) reads the same answer; a choice the person made is never touched
  const settleDefault = (): void => {
    const stored = getStored(store.load);
    if (getIsRecord(stored) && AI_CHOICES.includes(stored.choice as AiChoice)) return;
    store.save(get());
  };
  return {
    get,
    set,
    settleDefault,
    isOff: (): boolean => get().choice === 'off',
    isCloud: (): boolean => AI_CHOICE_TABLE[get().choice].isCloud
  };
}

if (typeof module !== 'undefined')
  module.exports = { getCleanAi, createAiSetting, AI_DEFAULT_MODEL, AI_CHOICES, AI_CHOICE_TABLE };
