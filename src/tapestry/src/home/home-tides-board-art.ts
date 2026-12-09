// caps: none
// Tapestry (view): Home: the Pinterest boards' pictures for the cards the scroll dealt Art folder art to. Which cards
// are dealt art is not touched (home-tides-art.ts and home-tides-art-slots.ts decide, as today): a dealt card whose tag
// has a board, or any card when a board is set to "Any card", takes a remembered picture link of that board instead of
// the Art folder picture (the pool order is the bolt card-art-pool). A card with no board keeps its Art folder picture;
// a card with a picture of its own was not dealt art, so it is never changed. Each link shows once while the pool has
// enough. Pure: no Obsidian, no DOM.
//   getBoardArtCards(cards, { boards, links, seed }) -> the cards
//   getBoardDeck(boards, links) -> every remembered picture of the boards that are on, as [{ path, label }] (the deck
//   to deal from when the Art folder has none)
//   getTideArtWithBoards(cards, { folder, settings, seed, isLean }) -> the tide cards dealt art as today, then given
//   board pictures where a board applies
// Tested in Node: tapestry/test/home/home-tides-board-art.test.js.
const { getCardArtPool } = require('../../../shuttle/src/home/board-art.ts');
const { getWhSeed } = require('../art/art.ts');
const { getTideArt } = require('./home-tides-art.ts');

type Board = { id: string; tag?: string; isOn?: boolean };
type Links = Record<string, string[]>;
type Options = { boards?: readonly Board[]; links?: Links; seed?: string };

/** @returns every picture of the boards that are on and have links, once */
function getBoardDeck(boards: readonly Board[] = [], links: Links = {}) {
  const all = boards.filter((board) => board.isOn === true).flatMap((board) => links[board.id] || []);
  return [...new Set(all)].map((link) => ({ path: link, label: '' }));
}

function getBoardArtCards(cards: any[], { boards = [], links = {}, seed = '' }: Options = {}): any[] {
  if (!boards.length) return cards;
  const used = new Set<string>();
  return cards.map((card) => {
    if (!card.pic || !card.pic.isArt) return card;
    const pool = getCardArtPool({ tags: card.leanTags || [], boards, links, folder: [] }).filter(
      (item) => !used.has(item.path)
    );
    if (!pool.length) return card;
    const pick = pool[getWhSeed(seed + String(card.id)) % pool.length];
    used.add(pick.path);
    return { ...card, pic: { ...card.pic, path: pick.path } };
  });
}

type TideOptions = { folder: any[]; settings?: any; seed: string; isLean: boolean };

function getTideArtWithBoards(cards: any[], { folder, settings, seed, isLean }: TideOptions): any[] {
  const boards = (settings && settings.artBoards) || [],
    links: Links = {};
  for (const [boardId, record] of Object.entries((settings && settings.boardArt) || {}))
    links[boardId] = (record as any).links;
  // (with no Art folder the boards give the deck, so cards are still dealt art)
  const deck = folder.length ? folder : getBoardDeck(boards, links);
  return getBoardArtCards(getTideArt(cards, deck, { seed, isLean }), { boards, links, seed });
}

if (typeof module !== 'undefined') module.exports = { getBoardArtCards, getBoardDeck, getTideArtWithBoards };
