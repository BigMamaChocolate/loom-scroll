// caps: none
// Loom Personal's self test: the checks the "run the self test" command makes against the open Home.
// getPersonalSelfTestMethods() returns methods that the plugin class takes on (Object.assign onto its prototype).
'use strict';
const { getSelfTestMethods, stCheck } = require('../../../bolts/src/selftest/selftest.ts');
const { selfTestView } = require('../../../tapestry/src/pieces/selftest-view.ts');
const { getWhObsidianDark } = require('../../../tapestry/src/settings/settings-helpers.ts');
const { getWhNormalizeSettings, getWhPaletteFor } = require('../../../shuttle/src/look/look.ts');

const LEAST_ZONES = 3; // the personal Home draws at least this many zones

/** @returns {object} the self test methods, for Object.assign onto the plugin class */
function getPersonalSelfTestMethods() {
  return getSelfTestMethods({
    name: 'Loom-Scroll',
    meantFor: 'this vault',
    notify: selfTestView.notify,
    checks: [
      stCheck.panel((plugin) => plugin.openHome()),
      { name: 'the one box is there', run: async (plugin, ctx) => [!!ctx.view.contentEl.querySelector('.wh-input')] },
      {
        name: 'the zones are there',
        run: async (plugin, ctx) => {
          const count = ctx.view.contentEl.querySelectorAll('.wh-zone').length;
          return [count >= LEAST_ZONES, count + ' zones'];
        }
      },
      {
        name: 'the saved look is valid',
        run: async (plugin) => [
          JSON.stringify(getWhNormalizeSettings(plugin.settings)) === JSON.stringify(plugin.settings),
          getWhPaletteFor(plugin.settings, getWhObsidianDark()).name
        ]
      },
      {
        name: 'the filing status line',
        run: async (plugin) => [
          !plugin.engineOn() || !!plugin.describe().short,
          plugin.engineOn() ? plugin.describe().short : 'Behind the scenes is off'
        ]
      },
      {
        name: 'the feed has an end',
        run: async (plugin, ctx) => [
          !!ctx.view.contentEl.querySelector('.wh-end'),
          ctx.view.contentEl.querySelectorAll('.wh-card').length + ' cards'
        ]
      }
    ]
  });
}

module.exports = { getPersonalSelfTestMethods };
