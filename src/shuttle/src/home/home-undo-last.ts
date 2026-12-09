// caps: none
// Shuttle: Home's undo of the last Accept or put-away (one undo step): the notes go back byte for byte, then the
// channels redraw.
//   makeUndoLast(host) -> async (label?) => the undo's result
// Tested through the wire in Node: test/home/home-wire-core.test.js.

/** @param host the Home host: { loom, channels } @returns the undo function Home's wire hands out */
function makeUndoLast(host: any) {
  return async (label?: string) => {
    const result = await host.loom.undoLast(label);
    host.channels.refresh([]);
    return result;
  };
}

if (typeof module !== 'undefined') module.exports = { makeUndoLast };
