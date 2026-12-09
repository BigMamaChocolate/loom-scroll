// caps: none
'use strict';
// Loom Personal: puts the plugin class together from plain-object method groups. It is the twin of tapestry's
// mixInMethods (home-mix-methods.ts, which mixes classes): it throws instead of letting one copy silently win, when a
// name is already defined by the class itself or by an earlier group.
// Tested in Node: test/mix-in-groups.test.js.

/**
 * @param {any} proto the class's prototype that receives the methods
 * @param {object[]} groups plain objects (the get...Methods() results), copied onto proto in order
 * @throws {Error} when a group defines a name the class or an earlier group already defines (both owners are named)
 */
function mixInGroups(proto, groups) {
  const owners = new Map(); // name -> who brought it
  for (const name of Object.getOwnPropertyNames(proto)) if (name !== 'constructor') owners.set(name, 'the class');
  groups.forEach((group, index) => {
    for (const name of Object.getOwnPropertyNames(group)) {
      if (owners.has(name))
        throw new Error(`mixInGroups: ${name} is defined by both ${owners.get(name)} and group ${index + 1}`);
      owners.set(name, `group ${index + 1}`);
      Object.defineProperty(proto, name, Object.getOwnPropertyDescriptor(group, name));
    }
  });
}

module.exports = { mixInGroups };
