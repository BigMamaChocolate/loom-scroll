// caps: none
// Tapestry (view): the Behind the scenes page of the Personal settings, as the approved mock: the On switch with What
// is happening under it, the local-model words switch, then Folder and start-up and Tuning. Its sub-pages
// show always, switched off too; each says in one line what it cannot do while the engine is off or not answering.
// `tab` is the settings tab.
// Tested in Node: tapestry/test/settings/engine-page.test.js.
const { drawHint, drawBox } = require('./page-controls.ts');
const { drawPageRow } = require('./list-and-pages.ts');
const { drawSwitchRow } = require('./switch-row.ts');
const { getEngineState } = require('./engine-state.ts');
const { getHappeningPage } = require('./engine-happening-page.ts');
const { getStartupPage } = require('./engine-startup-page.ts');
const { getTuningPage } = require('./engine-tuning-page.ts');

const { FILING_WAITS_WORDS } = require('../../../shuttle/src/view-models/atomic-board.ts');

const HINT = 'Nothing starts and its commands do nothing while it is off.';
const ENGINE_LABEL = 'Search and filing';
const WORDS_LABEL = 'Words and motifs from the AI';

/** @returns the facts the page and its picture read now */
function getFacts(tab: any) {
  const plugin = tab.plugin;
  const isOn = !!(plugin.features && plugin.features.isOn('engine'));
  return {
    isOn,
    isAiOff: !!plugin.noAsk,
    state: getEngineState(isOn, !!plugin.status),
    hasWords: plugin.settings.labels !== false
  };
}

/** @returns the Behind the scenes page, with its sub-pages; values.engine is the words of its row */
function getEnginePage(tab: any, values: { engine: string }) {
  const plugin = tab.plugin;
  const facts = getFacts(tab);
  const children = [getHappeningPage(tab, facts.state), getStartupPage(tab), getTuningPage(tab)];
  const getChild = (pageId: string) => children.find((page) => page.id === pageId);
  const withValue = (page: any) => ({ ...page, getValue: () => values.engine });
  return {
    id: 'engine',
    title: 'Behind the scenes',
    getValue: () => values.engine,
    hasOwnRows: true,
    draw: (body, open) => {
      // While the AI is Off nothing here can run, so say so and show no switch as ON. Saved values stay as they are.
      const shownEngine = facts.isOn && !facts.isAiOff;
      const shownWords = facts.hasWords && !facts.isAiOff;
      if (facts.isAiOff) drawHint(body, FILING_WAITS_WORDS);
      else if (!facts.isOn) drawHint(body, HINT);
      const first = drawBox(body);
      drawSwitchRow(tab, first, {
        label: ENGINE_LABEL,
        isOn: shownEngine,
        key: 'part-engine',
        onToggle: () => {
          plugin.features.set('engine', !shownEngine);
          tab.render();
        }
      });
      drawPageRow(first, withValue(getChild('happening')), open);
      drawSwitchRow(tab, drawBox(body), {
        label: WORDS_LABEL,
        isOn: shownWords,
        key: 'labels',
        onToggle: () => tab.save({ labels: !shownWords })
      });
      const last = drawBox(body);
      for (const pageId of ['startup', 'tuning']) drawPageRow(last, getChild(pageId), open);
    },
    children: children.map((page) => (page.id === 'happening' ? withValue(page) : page))
  };
}

if (typeof module !== 'undefined') module.exports = { getEnginePage };
