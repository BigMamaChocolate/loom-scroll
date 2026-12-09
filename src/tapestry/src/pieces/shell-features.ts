// caps: none
// The shell's feature switches (S5). Pure, no Obsidian.
// Every module registers itself once: plugin.features.register({ id, label, desc }). The list in Settings shows one
// switch per registered feature. Off = it pushes no cards (ShellQueue.push says false), its queued cards stay but are
// hidden, and its menu entries and commands are hidden. On again = everything is back. A "core" feature (canon check,
// capture, Ask, World pages) has no switch and cannot be turned off. Only what is OFF is saved (settings.features = {
// explore: false }); the default is on.
// A feature may carry its own get/set when its switch already lives somewhere else (prose checks: settings.prose.on).
// ShellFeatures(store, opts)  opts: { persist, changed }; the old name coreList is an alias of getCoreList
// normalizeShellFeatureSwitches(raw) -> { id: false }   only what is off
// getShellFeatures(plugin)    plugin.features, made once (onload, before anything draws)
// isShellFeatureOn(plugin, id), makeShellGate(plugin, id, run), refreshShellDashboards(plugin)
// kit requires (dev/tools/to-modules.js)
const { kitProvided } = require('../../../shuttle/src/view-models/provided-values.ts');

/** @param {any} raw @returns {Record<string, boolean>} only the switches that are off */
function normalizeShellFeatureSwitches(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (value === false) out[key] = false;
  }
  return out;
}

class ShellFeatures {
  declare defs: Map<any, any>;
  declare opts: any;
  declare store: any;
  constructor(store, opts) {
    this.store = store && typeof store === 'object' && !Array.isArray(store) ? store : {};
    this.opts = Object.assign({ persist() {}, changed() {} }, opts || {});
    this.defs = new Map();
  }
  register(def) {
    if (!def || !def.id) return false;
    const recordId = String(def.id);
    const old = this.defs.get(recordId);
    this.defs.set(recordId, {
      id: recordId,
      label: String(def.label || recordId),
      desc: String(def.desc || ''),
      core: Boolean(def.core),
      get: typeof def.get === 'function' ? def.get : null,
      set: typeof def.set === 'function' ? def.set : null,
      order: old ? old.order : this.defs.size
    });
    return true;
  }
  has(recordId) {
    return this.defs.has(recordId);
  }
  // a feature nobody registered counts as on, so a card from an unknown source is never lost
  isOn(recordId) {
    const def = this.defs.get(recordId);
    if (!def || def.core) return true;
    if (def.get) return Boolean(def.get());
    return this.store[recordId] !== false;
  }
  set(recordId, enabled) {
    const def = this.defs.get(recordId);
    if (!def || def.core) return false;
    const isOn = Boolean(enabled);
    if (def.set) def.set(isOn);
    else if (isOn) delete this.store[recordId];
    else this.store[recordId] = false;
    Promise.resolve(this.opts.persist()).catch(() => {
      // a save that fails is tried again on the next change
    });
    this.opts.changed(recordId, isOn);
    return true;
  }
  list() {
    return [...this.defs.values()].filter((def) => !def.core).sort((left, right) => left.order - right.order);
  }
  getCoreList() {
    return [...this.defs.values()].filter((def) => def.core).sort((left, right) => left.order - right.order);
  }
}

// the old name, still what every caller uses
Object.assign(ShellFeatures.prototype, { coreList: ShellFeatures.prototype.getCoreList });

// a switch was turned: the panel draws again without the feature (or with it back)
function refreshShellDashboards(plugin) {
  try {
    for (const view of plugin.dashboards ? plugin.dashboards() : []) {
      view.shellQSig = null;
      view.shellSig = null;
      if (view.seen) delete view.seen.codex;
      if (view.built) view.render();
    }
  } catch (error) {
    /* the panel is not open */
  }
}

// never switchable: the canon check and what feeds it, Ask, and the World pages
function registerCoreShellFeatures(features) {
  features.register({ id: 'canon', label: 'Canon check', core: true });
  features.register({ id: 'held', label: 'Held-back facts', core: true });
  features.register({ id: 'capture', label: 'Capture (the box)', core: true });
  features.register({ id: 'ask', label: 'Ask the wizard', core: true });
  features.register({ id: 'world', label: 'World pages', core: true });
}

// the prose-checks switch already lives in settings.prose.on
function registerProseShellFeature(features, plugin) {
  features.register({
    id: 'prose',
    label: 'Prose checks',
    desc: 'Underlines in your chapters. This is the same switch as under Prose checks below.',
    get: () => Boolean(plugin.settings.prose && plugin.settings.prose.on),
    set: (enabled) => {
      const settings = plugin.settings;
      settings.prose.on = enabled;
      if (typeof kitProvided('proseRefresh') === 'function') kitProvided('proseRefresh')(plugin);
    }
  });
}

function registerSwitchableShellFeatures(features, plugin) {
  features.register({ id: 'recap', label: 'Recap', desc: 'The "Since you last looked" card on the Desk.' });
  features.register({
    id: 'inbox',
    label: 'Inbox',
    desc:
      'The "notes are waiting" card and the command that reads the inbox now. Notes still arrive in ' +
      'the inbox folder.'
  });
  features.register({
    id: 'thin',
    label: 'Thin pages',
    desc: 'The "A page that wants more" card and its list in the World.'
  });
  features.register({
    id: 'chronicle',
    label: 'Chronicle',
    desc: 'The chapter-by-chapter Chronicle in the Book, and its commands.'
  });
  features.register({
    id: 'explore',
    label: 'Explore',
    desc: 'Exploring the world as of a chapter, its menu entries and its command.'
  });
  features.register({ id: 'map', label: 'Place map', desc: 'The Map view of the places.' });
  registerProseShellFeature(features, plugin);
}

// plugin.features is made once (onload, before anything draws). Later modules call plugin.features.register({ id,
// label, desc }) and push their cards with source: id; a menu item or command checks plugin.features.isOn(id) or uses
// makeShellGate.
function getShellFeatures(plugin) {
  if (plugin.features) return plugin.features;
  if (!plugin.settings) Object.assign(plugin, { settings: {} });
  const settings = plugin.settings;
  settings.features = normalizeShellFeatureSwitches(settings.features);
  const features = new ShellFeatures(settings.features, {
    persist: () => plugin.persist && plugin.persist(),
    changed: () => refreshShellDashboards(plugin)
  });
  Object.assign(plugin, { features });
  registerCoreShellFeatures(features);
  registerSwitchableShellFeatures(features, plugin);
  return features;
}

const isShellFeatureOn = (plugin, recordId) => getShellFeatures(plugin).isOn(recordId);

// a command that only exists while its feature is on (the palette hides it otherwise)
function makeShellGate(plugin, recordId, run) {
  return (checking) => {
    if (!isShellFeatureOn(plugin, recordId)) return false;
    if (!checking) run();
    return true;
  };
}

if (typeof module !== 'undefined')
  module.exports = {
    ShellFeatures,
    normalizeShellFeatureSwitches,
    getShellFeatures,
    isShellFeatureOn,
    makeShellGate,
    refreshShellDashboards
  };
