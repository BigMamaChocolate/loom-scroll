// caps: none
// Tapestry (art): how a Runner Motif part is cut to its shape on the page (home-look-rows.ts setLookShape): its
// outline as a clip path, and each bite (a circle plus one gutter) cut out by a mask layer, the layers kept where all
// of them keep (intersect), as getBiteMask does for one bite. A part with no bite has no mask. Pure: no Obsidian, no
// DOM.
// Tested in Node: tapestry/test/art/look-motif-mask.test.js.
type MotifShape = {
  path: string;
  holes: { x: number; y: number; r: number }[];
  safe?: { x: number; y: number; w: number; h: number };
  words?: { x: number; y: number; w: number; h: number };
};

/** The css text that cuts a slot to a Motif part: its clip path, then its mask (or no mask). */
function getMotifCss(motif: MotifShape): string {
  const clip = ` clip-path: path("${motif.path}");`;
  if (!motif.holes.length) return clip + ' -webkit-mask-image: none; mask-image: none;';
  const layers = motif.holes
      .map((hole) => `radial-gradient(circle ${hole.r}px at ${hole.x}px ${hole.y}px, transparent 99.4%, #000 100%)`)
      .join(', '),
    composite = motif.holes.map(() => 'source-in').join(', '),
    intersect = motif.holes.map(() => 'intersect').join(', ');
  return (
    clip +
    ` -webkit-mask-image: ${layers}; mask-image: ${layers};` +
    ` -webkit-mask-composite: ${composite}; mask-composite: ${intersect};`
  );
}

/** The padding that keeps a Motif card's words in its safe area (at least 32 px in, clear of every bite and tail);
 *  '' for a part with no safe area. */
function getMotifPadding(motif: MotifShape | undefined, size: { w: number; h: number }): string {
  const safe = motif?.safe;
  if (!safe) return '';
  return `${safe.y}px ${size.w - safe.x - safe.w}px ${size.h - safe.y - safe.h}px ${safe.x}px`;
}

/** The padding of a Motif card's words: its safe area, or, for a card with a circle in its top left corner, the room
 *  below the circle (`words`, art/look-gap-check.ts), so the words sit under the circle at the card's full width. */
function getMotifWordsPadding(motif: MotifShape | undefined, size: { w: number; h: number }): string {
  if (!motif?.words) return getMotifPadding(motif, size);
  return getMotifPadding({ ...motif, safe: motif.words }, size);
}

if (typeof module !== 'undefined') module.exports = { getMotifCss, getMotifPadding, getMotifWordsPadding };
