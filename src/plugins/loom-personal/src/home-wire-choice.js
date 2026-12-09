// caps: none
'use strict';
// Loom Personal's Home wire follows the AI choice: Personal's own while the AI is on, the AI-Off wire (every card above
// the scroll fed by a tag) while it is Off. The wire is made the first time it is asked for. A changed choice swaps it
// the next time Home opens (getHomeData), or at once when the AI page changes it with Home open (applyLookAll).
// The open Home follows (followChoice in home-view.ts): the old wire is stopped, the new one made and started.
// applyHomeWireChoice(proto, makers?) puts the `home` property and the wrapped getHomeData on the plugin class.
// Tested in Node: test/home-wire-choice.test.js.
const { getWhPersonalHomeWire } = require('../../../shuttle/src/home/home-wire-personal.ts');
const { getWhOffHomeWire } = require('../../../shuttle/src/home/home-wire-off.ts');

const WIRE_MAKERS = { personal: getWhPersonalHomeWire, off: getWhOffHomeWire };

/** @param {any} plugin @returns {boolean} whether the plugin's AI choice is Off (false while it cannot be read) */
const getIsOff = (plugin) => {
  try {
    return !!plugin.noAsk;
  } catch {
    return false;
  }
};

const HOME_VIEW = 'work-assistant-home';

/** @param {any} plugin @param {{ personal: Function, off: Function }} makers @returns {any} the wire made for the
 * plugin's choice now, remembered with that choice */
function makeWireFor(plugin, makers) {
  const isOff = getIsOff(plugin);
  const wire = (isOff ? makers.off : makers.personal)(plugin);
  Object.defineProperty(plugin, 'homeWireIsOff', { value: isOff, writable: true, configurable: true });
  return wire;
}

/** @param {any} plugin @param {{ personal: Function, off: Function }} makers swaps the wire when the choice flipped
 * since it was made (the old wire is stopped first) */
function swapWireIfFlipped(plugin, makers) {
  const isMade = plugin.homeWire && typeof plugin.homeWireIsOff === 'boolean';
  if (!isMade || plugin.homeWireIsOff === getIsOff(plugin)) return;
  plugin.homeWire.stop();
  Object.assign(plugin, { homeWire: makeWireFor(plugin, makers) });
}

/** @param {any} proto @param {string} name @param {{ isWanted: (plugin: any) => boolean, makers: any }} when wraps the
 * method so the wire is swapped first when when.isWanted says so */
function swapBefore(proto, name, when) {
  const base = proto[name];
  if (typeof base !== 'function') throw new Error(`applyHomeWireChoice: the plugin class has no ${name} to wrap`);
  Object.defineProperty(proto, name, {
    configurable: true,
    writable: true,
    value: async function swapped(...args) {
      if (when.isWanted(this)) swapWireIfFlipped(this, when.makers);
      return base.apply(this, args);
    }
  });
}

/** @param {any} plugin @returns {any[]} the open Home tabs */
const getOpenHomes = (plugin) => plugin.app?.workspace?.getLeavesOfType(HOME_VIEW) || [];

/** @param {any} leaf an open Home tab: its view follows the new choice (a view without followChoice is left alone) */
function followLeaf(leaf) {
  if (!leaf.view || typeof leaf.view.followChoice !== 'function') return;
  leaf.view.followChoice().catch((error) => console.error('Home: could not follow the AI choice', error));
}

/** @param {any} proto @param {{ personal: Function, off: Function }} makers wraps applyLookAll (the AI page calls it
 * when the choice changes): a flipped choice swaps the wire at once and every open Home follows it (followChoice) */
function followChoiceWhenOpen(proto, makers) {
  const base = proto.applyLookAll;
  if (!base) return;
  Object.defineProperty(proto, 'applyLookAll', {
    configurable: true,
    writable: true,
    value: function followed(...args) {
      const isFlipped =
        !!this.homeWire && typeof this.homeWireIsOff === 'boolean' && this.homeWireIsOff !== getIsOff(this);
      if (isFlipped) swapWireIfFlipped(this, makers);
      const leaves = isFlipped ? getOpenHomes(this) : [];
      // (the new wire deals its tide scroll afresh, as openHome does for Home opened anew)
      if (leaves.length) this.homeWire.startNewOpen?.();
      const result = base.apply(this, args);
      for (const leaf of leaves) followLeaf(leaf);
      return result;
    }
  });
}

/** @param {any} proto the plugin class's prototype
 * @param {{ personal: Function, off: Function }} [makers] the two wire makers (a test hands in fakes) */
function applyHomeWireChoice(proto, makers = WIRE_MAKERS) {
  Object.defineProperty(proto, 'home', {
    configurable: true,
    get() {
      if (!this.homeWire) this.homeWire = makeWireFor(this, makers);
      return this.homeWire;
    },
    set(wire) {
      this.homeWire = wire;
    }
  });
  swapBefore(proto, 'getHomeData', { isWanted: () => true, makers });
  // (openHome on a Home tab that is already open keeps the wire; a changed choice reaches it by applyLookAll below)
  const isHomeClosed = (plugin) => !plugin.app?.workspace?.getLeavesOfType(HOME_VIEW).length;
  swapBefore(proto, 'openHome', { isWanted: isHomeClosed, makers });
  followChoiceWhenOpen(proto, makers); // (a Home already open follows a changed choice: the AI page's applyLookAll)
}

module.exports = { applyHomeWireChoice };
