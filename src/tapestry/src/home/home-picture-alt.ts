// caps: none
// Tapestry (view): Home, the alternative text of a picture card's image: the title of the note the picture came from,
// else the picture's own credit line, else nothing (a decorative picture has an empty alt). Never a file name.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-picture-alt.test.js.

const NOTE_EXTENSION = /\.md$/i;
const FOLDERS = /^.*\//;
const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;

/** @param card a picture card: `pic.note` (a note path), `picLine.by` (a credit line) @returns the image's alt text */
function getPictureAlt(card: any): string {
  const note = String((card && card.pic && card.pic.note) || '');
  if (NOTE_EXTENSION.test(note)) return note.replace(FOLDERS, '').replace(NOTE_EXTENSION, '');
  const credit = String((card && card.picLine && card.picLine.by) || '').trim();
  return credit && !IMAGE_EXTENSION.test(credit) ? credit : '';
}

if (typeof module !== 'undefined') module.exports = { getPictureAlt };
