// caps: local-model, engine, hub-read
/*
 * Work Assistant's parts, no Obsidian in it (tested in Node: test/parts.test.js).
 * A part is one job Work Assistant does for you, with its own switch in settings > Parts. Switching off never deletes
 * anything.
 * - WH_PARTS: the list, with plain labels, one-line descriptions and defaults. "intake", "draft" and "engine" (Behind
 * the scenes).
 * - whRegisterParts(features): registers each part on the kit's ShellFeatures (the switch state lives in
 * settings.parts, only "off" is saved).
 * - whMigrateOld: first-load carry-over of the old plugins' settings. A skeleton for now: it only saves its "done" flag
 * and never deletes anything.
 */

// look.js's cleaners
const getWhLookLib = () => require('./look.ts');

const WH_PARTS = [
  {
    id: 'intake',
    label: 'Receive sent notes',
    desc:
      'Receives the notes other apps send to this vault. They become notes in Inbox; a Meeting goes to ' +
      'Meetings and a Project to Projects. Off: they wait until you turn this on.',
    on: true
  },
  {
    id: 'draft',
    label: 'Draft answers',
    desc:
      'Paste a question and get a draft or tips written from your Answer Bank notes, with the notes ' +
      'it came from. Off: the commands and the ribbon icon do nothing and no index is built.',
    on: true
  },
  {
    id: 'engine',
    label: 'Behind the scenes',
    desc:
      'The Note Taker on this PC files your notes, searches them and records calls. Off: nothing ' +
      'starts, nothing is checked, the status bar item is hidden and its commands do nothing.',
    on: true
  }
];

// list: the parts this build has (default WH_PARTS; Personal hands in personal-parts.ts)
function getWhRegisterParts(features, list) {
  for (const whPartsitem of list || WH_PARTS)
    features.register({ id: whPartsitem.id, label: whPartsitem.label, desc: whPartsitem.desc });
  return features;
}

// Carry-over step "engine": ZK Pipeline's saved settings (engineFolder, autoStart, stopWithObsidian, searchOtherVaults,
// pythonCommand) become
// settings.engine. Reads only: a missing, unreadable or bad file changes nothing, unusable
// values are skipped one by one.
// ZK Pipeline saved its settings flat in data.json.
function getWhEngineStep(readText) {
  return {
    id: 'engine',
    async run(settings) {
      let old = null;
      try {
        const text = await readText();
        old = text ? JSON.parse(text) : null;
      } catch (error) {
        old = null;
      }
      if (!old || typeof old !== 'object' || Array.isArray(old)) return;
      const next = Object.assign({}, settings.engine);
      if (typeof old.engineFolder === 'string' && old.engineFolder.trim()) next.engineFolder = old.engineFolder;
      for (const k of ['autoStart', 'stopWithObsidian', 'searchOtherVaults'])
        if (typeof old[k] === 'boolean') next[k] = old[k];
      if (typeof old.pythonCommand === 'string') next.pythonCommand = old.pythonCommand;
      Object.assign(settings, { engine: getWhLookLib().whCleanEngine(next) });
    }
  };
}

// Runs each carry-over step once. d = { steps: [{ id, run: async (settings) => ... }], save }; settings.migrated = the
// ids that have run.
// The steps read the old plugins' data.json files: "bank" (answer-bank), "engine" (zk-pipeline). With no steps
// this reads nothing, writes nothing, saves nothing, deletes nothing. A step that throws is still marked done, so a
// broken old file cannot
// retry on every load. Returns the ids that ran this time.
async function getWhMigrateOld(settings, payload) {
  if (!Array.isArray(settings.migrated)) Object.assign(settings, { migrated: [] });
  const ran = [];
  for (const step of (payload && payload.steps) || []) {
    if (settings.migrated.includes(step.id)) continue;
    try {
      await step.run(settings);
    } catch (error) {
      /* see above: marked done anyway */
    }
    settings.migrated.push(step.id);
    ran.push(step.id);
  }
  if (ran.length && payload.save) await payload.save();
  return ran;
}

if (typeof module !== 'undefined')
  module.exports = {
    WH_PARTS,
    getWhRegisterParts,
    getWhEngineStep,
    getWhMigrateOld
  };
