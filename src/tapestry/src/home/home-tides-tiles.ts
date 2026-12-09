// caps: none
// Tapestry (view): Home: the Art-pool pictures the wordless Motif parts of the phone wear (home-tides-motif.ts). A
// part with a picture and no card needs its picture known as an art card (`art:<path>`), where drawLookArt finds it.
// getTileArtCards(rows) -> [{ id, type: 'picture', kind: 'picture', pic: { path } }], each picture once.
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-tile-art.test.js.

type TilePart = { source: { kind: string }; art?: { cardId: string }; picKey?: string };
type ArtCard = { id: string; type: 'picture'; kind: 'picture'; pic: { path: string } };

const { getWhIsImagePath } = require('../art/images.ts');

/** The Art pool as paths: the folder's pictures only (an empty folder is an empty pool). */
function getTilePool(art: Array<{ path: string }> | undefined): string[] {
  return (art || []).map((item) => item.path).filter((path) => path && getWhIsImagePath(path));
}

/** The pictures of the wordless parts of some tide rows, as art cards, each once. */
function getTileArtCards(rows: Array<{ parts: TilePart[] }>): ArtCard[] {
  const found = new Map<string, ArtCard>();
  for (const row of rows)
    for (const part of row.parts) {
      if (part.source.kind !== 'tile' || !part.art || !part.picKey) continue;
      found.set(part.art.cardId, {
        id: part.art.cardId,
        type: 'picture',
        kind: 'picture',
        pic: { path: part.picKey }
      });
    }
  return [...found.values()];
}

if (typeof module !== 'undefined') module.exports = { getTileArtCards, getTilePool };
