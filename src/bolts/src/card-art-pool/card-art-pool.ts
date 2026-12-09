// caps: none
// Bolts (pure): which pictures a card draws its stand-in art from, in this order: (1) a board set for one of the
// card's tags, (2) a board set to "Any card" (tag ''), (3) the Art folder as today, (4) none. A board counts only when
// it is on and has remembered links. Several boards set to the same tag (or to "Any card") pool together. A tag
// matches without #, in any case, and by a part of a nested tag.
// getCardArtPool({ tags, boards, links, folder }) -> [{ path, label }]; a board picture's path is its link
// Tested in Node (test/card-art-pool/card-art-pool.test.js).
type Board = { id: string; tag?: string; isOn?: boolean };
type ArtItem = { path: string; label?: string };
type PoolInput = {
  tags?: readonly string[];
  boards?: readonly Board[];
  links?: Record<string, string[]>;
  folder?: ArtItem[];
};

const getTagParts = (tag: string): string[] => {
  const clean = String(tag || '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase();
  return [clean, ...clean.split('/')];
};
const hasLinks = (board: Board, links: Record<string, string[]>): boolean =>
  board.isOn === true && (links[board.id] || []).length > 0;
const getBoardItems = (board: Board, links: Record<string, string[]>): ArtItem[] =>
  links[board.id].map((link) => ({ path: link, label: '' }));

function getCardArtPool({ tags, boards, links, folder }: PoolInput): ArtItem[] {
  const known = links || {};
  const usable = (boards || []).filter((board) => hasLinks(board, known));
  for (const tag of tags || []) {
    const parts = getTagParts(tag);
    const own = usable.filter((board) => board.tag && parts.includes(String(board.tag).toLowerCase()));
    if (own.length) return own.flatMap((board) => getBoardItems(board, known));
  }
  const any = usable.filter((board) => !board.tag);
  return any.length ? any.flatMap((board) => getBoardItems(board, known)) : folder || [];
}

if (typeof module !== 'undefined') module.exports = { getCardArtPool };
