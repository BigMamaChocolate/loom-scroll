// caps: none
// Tapestry (view): Settings, the Art folder row: the one mute line that says how many pictures the folder holds, so
// nobody has to guess why a card shows no picture. getArtCountLine(count) -> "14 pictures found", "1 picture found" or
// "No pictures found in this folder". Pure: no Obsidian.
// Tested in Node: tapestry/test/settings/settings-art-count.test.js.

/** The plain-words count under the Art folder setting. */
function getArtCountLine(count: number): string {
  if (count < 1) return 'No pictures found in this folder';
  return count === 1 ? '1 picture found' : count + ' pictures found';
}

/** The short count on the Art folder row of the Pictures page: "9 pictures", "1 picture" or "No pictures". */
function getArtCountValue(count: number): string {
  if (count < 1) return 'No pictures';
  return count === 1 ? '1 picture' : count + ' pictures';
}

if (typeof module !== 'undefined') module.exports = { getArtCountLine, getArtCountValue };
