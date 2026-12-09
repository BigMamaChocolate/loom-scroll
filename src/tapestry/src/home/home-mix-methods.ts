// caps: none
// Tapestry (view): Copies the methods of the work-home-* / work-settings-* classes onto the view class they belong to.
// It throws instead of letting one copy silently win: when two groups define the same method name, or a group defines
// a name Obsidian's own view calls (setState, getState, onResize: overriding them broke the first load once).

/** Method names Obsidian calls on its views; a group must never define them. */
const MIX_FORBIDDEN_NAMES = ['setState', 'getState', 'onResize'];

/**
 * @param target the class that receives the methods
 * @param groups classes whose own methods (not their constructor) are copied onto target's prototype, in order
 * @throws Error when two groups define the same method name, or a group defines setState, getState or onResize
 */
function mixInMethods(target: any, groups: any[]) {
  const owners = new Map<string, string>(); // method name -> the group class that brought it
  for (const group of groups) {
    for (const name of Object.getOwnPropertyNames(group.prototype)) {
      if (name === 'constructor') continue;
      if (MIX_FORBIDDEN_NAMES.includes(name)) {
        throw new Error(`mixInMethods: ${group.name} defines ${name}, which Obsidian calls on its views`);
      }
      const owner = owners.get(name);
      if (owner) {
        throw new Error(
          `mixInMethods: ${name} is defined by both ${owner} and ${group.name} (mixing into ${target.name})`
        );
      }
      owners.set(name, group.name);
      Object.defineProperty(target.prototype, name, Object.getOwnPropertyDescriptor(group.prototype, name));
    }
  }
}

if (typeof module !== 'undefined') module.exports = { mixInMethods };
