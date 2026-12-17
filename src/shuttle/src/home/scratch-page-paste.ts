// caps: none
// Shuttle (mapping): the Scratch page's paste rules, with no screen in them. What a paste is (a link alone, a
// picture, or plain words), the words of the thought a link or picture makes, the picture's file name, and how a
// thought's words are cut into text, link, picture and mark pieces for drawing. Tested in Node
// (test/home/scratch-page-paste.test.js).

const { getMarkNodes } = require('./scratch-inline-marks.ts');

type PasteKind = 'url' | 'image' | 'text';
type Atom = { kind: 'link'; text: string; href: string } | { kind: 'picture'; text: string; name: string };
type ThoughtPiece = { kind: 'text'; text: string } | Atom | { kind: 'mark'; style: string; children: ThoughtPiece[] };

const URL_ALONE = /^https?:\/\/\S+$/i;
// a markdown link to an http(s) address, or a picture embed (its size bar, if any, is left off)
const PIECE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|!\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/gi;
const PICTURE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg'
};
const TWO_DIGITS = 2;
const ATOM = '\uE000'; // (a private-use character: stands for a link or picture while the marks are cut)

/** @returns 'image' when the paste holds a picture, 'url' when the words are one web address, else 'text' */
function getPasteKind(paste: { text: string; hasImage: boolean }): PasteKind {
  if (paste.hasImage) return 'image';
  return URL_ALONE.test(String(paste.text || '').trim()) ? 'url' : 'text';
}

/** @returns the thought's words for a pasted address: a markdown link that shows the address as typed */
function getLinkThoughtText(url: string): string {
  const address = String(url || '').trim();
  return `[${address}](${address})`;
}

/** @returns the words as they go on the page from the phone: words that are one web address alone become the link a PC
 * paste makes; any other words (a picture embed too) are returned as they are */
function getWordsWithLink(text: string): string {
  return getPasteKind({ text, hasImage: false }) === 'url' ? getLinkThoughtText(text) : text;
}

/** @returns the thought's words for a saved picture: an embed of its file */
function getPictureThoughtText(name: string): string {
  return `![[${name}]]`;
}

/** @returns the file name for a pasted picture, the way Obsidian names one: "Pasted image 20261114090507.png" */
function getPictureName(mimeType: string, moment: Date): string {
  const getTwoDigits = (value: number) => String(value).padStart(TWO_DIGITS, '0');
  const stamp =
    String(moment.getFullYear()) +
    getTwoDigits(moment.getMonth() + 1) +
    getTwoDigits(moment.getDate()) +
    getTwoDigits(moment.getHours()) +
    getTwoDigits(moment.getMinutes()) +
    getTwoDigits(moment.getSeconds());
  return `Pasted image ${stamp}.${PICTURE_TYPES[String(mimeType || '').toLowerCase()] || 'png'}`;
}

/** @returns the link and picture pieces of the words, in order, and the words with each of them stood for by one
 * ATOM character (so a mark can hold a link, and a star in a link's words is no mark) */
function cutAtoms(words: string): { atoms: Atom[]; masked: string } {
  const atoms: Atom[] = [];
  const masked = words.replace(PIECE, (...match) => {
    const [, linkText, href, pictureName] = match;
    atoms.push(
      pictureName
        ? { kind: 'picture', text: pictureName.trim(), name: pictureName.trim() }
        : { kind: 'link', text: linkText, href }
    );
    return ATOM;
  });
  return { atoms, masked };
}

/** @returns the pieces of a cut node with each ATOM character given back as its link or picture */
function putAtomsBack(nodes: any[], atoms: Atom[]): ThoughtPiece[] {
  const pieces: ThoughtPiece[] = [];
  for (const node of nodes) {
    if (node.kind === 'mark') {
      pieces.push({ kind: 'mark', style: node.style, children: putAtomsBack(node.children, atoms) });
      continue;
    }
    node.text.split(ATOM).forEach((words: string, index: number, all: string[]) => {
      if (words) pieces.push({ kind: 'text', text: words });
      if (index < all.length - 1) pieces.push(atoms.shift() as Atom);
    });
  }
  return pieces;
}

/** @returns the thought's words cut into text, link, picture and mark pieces (bold, italic, strikethrough, highlight,
 * inline code; a mark holds its own pieces), in order (no pieces for no words) */
function getThoughtPieces(text: string): ThoughtPiece[] {
  const { atoms, masked } = cutAtoms(String(text || ''));
  return putAtomsBack(getMarkNodes(masked), atoms);
}

if (typeof module !== 'undefined')
  module.exports = {
    getPasteKind,
    getLinkThoughtText,
    getWordsWithLink,
    getPictureThoughtText,
    getPictureName,
    getThoughtPieces
  };
