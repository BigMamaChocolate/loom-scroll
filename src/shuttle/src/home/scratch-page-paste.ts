// caps: none
// Shuttle (mapping): the Scratch page's paste rules, with no screen in them. What a paste is (a link alone, a
// picture, or plain words), the words of the thought a link or picture makes, the picture's file name, and how a
// thought's words are cut into text, link and picture pieces for drawing. Tested in Node
// (test/home/scratch-page-paste.test.js).

type PasteKind = 'url' | 'image' | 'text';
type ThoughtPiece =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'picture'; text: string; name: string };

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

/** @returns the thought's words cut into text, link and picture pieces, in order (no pieces for no words) */
function getThoughtPieces(text: string): ThoughtPiece[] {
  const words = String(text || '');
  const pieces: ThoughtPiece[] = [];
  let last = 0;
  for (const match of words.matchAll(PIECE)) {
    const start = match.index as number;
    if (start > last) pieces.push({ kind: 'text', text: words.slice(last, start) });
    if (match[3]) pieces.push({ kind: 'picture', text: match[3].trim(), name: match[3].trim() });
    else pieces.push({ kind: 'link', text: match[1], href: match[2] });
    last = start + match[0].length;
  }
  if (last < words.length) pieces.push({ kind: 'text', text: words.slice(last) });
  return pieces;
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
