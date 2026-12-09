// caps: none
// Values a kit module offers to other kit modules only when it is in the same bundle (a plugin that lists explore.js
// gets Explore's
// word-matching constants in Ask; one that does not gets Ask's own defaults). Each bundle has its own copy of this
// registry.
// A provider calls kitProvide({ NAME }) when it loads; a user calls kitProvided('NAME') when it runs and gets undefined
// if nobody gave it.
// The bundle's entry provides KIT_VERSION first and loads the modules in MODULES order, so a provider is loaded before
// its readers.
'use strict';
const provided = {};

/** @param {Record<string, unknown>} values */
function kitProvide(values) {
  Object.assign(provided, values);
}

/** @param {string} name @returns {any} */
function kitProvided(name) {
  return provided[name];
}

if (typeof module !== 'undefined') module.exports = { kitProvide, kitProvided };
