// caps: none
// Tapestry (pure): Home, desktop: which Motif parts may hold which cards so the words of neighbouring cards line up
// (the gate's box check: "its words start 88 px in from a straight left side", "its words start 240 px right of the
// words in the card above"). Two small rules, both deciding only where a card sits or which Motif a tide takes: no
// card is ever dropped (a part left empty shows its tonal tile; a tide no Motif seats well is drawn as plain boxes).
//   isSetInPart(part) -> a card part whose words room starts far in (a neighbour's bite runs in below the words)
//     while its left side is straight at the top, where the words sit: words in it start far in from a straight side
//   getLinedSeating(parts, seat) -> the seating with set-in parts left to the cards whose words stand mid-card (a
//     quote), the rest seated in the others; null when the tide cannot be seated without them
//   isFirstCardIndented(row) / isEndedByFullWidthCard(row, total) -> a row whose first card's words start right of a
//     corner circle, and a row that ends in a card whose words start at the margin: the first is not dealt under the
//     second (home-tides-rows.ts getShaped), their words could not line up
// Pure: no Obsidian, no DOM. Tested in Node: tapestry/test/home/home-tides-words-lined.test.js.

/** A words room starting further in than this (px) is far in: the box check's limit, 32 px margin plus half again. */
const INSET_LIMIT = 48;
/** A top left corner this round or rounder (px) leaves no straight side beside the first lines of words. */
const STRAIGHT_TOP_MAX = 40;
/** A words room set in by a bite that runs in below the words starts just past the margin (83 to 95 px); one further
 *  in is a circle beside the card, whose words stand beside the circle (the corner circle rule's). */
const BITE_INSET_MAX = 100;

type SetInFacts = { inset: number; hasWordsRoom: boolean; topLeft: number };

/** Whether a part's words start far in from a side that is straight where they stand (its top). A part with a circle
 *  in its top left has its own words room (`hasWordsRoom`) and is the other rule's. */
function isSetIn(facts: SetInFacts): boolean {
  return (
    !facts.hasWordsRoom &&
    facts.topLeft <= STRAIGHT_TOP_MAX &&
    facts.inset > INSET_LIMIT &&
    facts.inset <= BITE_INSET_MAX
  );
}

/** The same for a part of a board (absolute rect and safe area, `corners` top left first). */
function isSetInPart(part: { rect: { x: number }; safe?: { x: number }; words?: unknown; corners: number[] }): boolean {
  return (
    !!part.safe &&
    isSetIn({ inset: part.safe.x - part.rect.x, hasWordsRoom: !!part.words, topLeft: part.corners[0] ?? 0 })
  );
}

/** The same for a part of a drawn row (rect and safe area from the part's own top left). */
function isSetInRowPart(part: {
  source: { kind: string };
  r?: number[];
  motif?: { safe?: { x: number }; words?: unknown };
}): boolean {
  return (
    part.source.kind === 'card' &&
    !!part.motif?.safe &&
    isSetIn({ inset: part.motif.safe.x, hasWordsRoom: !!part.motif.words, topLeft: part.r?.[0] ?? 0 })
  );
}

/** The cards seated in the parts (the card index each part holds, -1 for none) with no set-in part held by a card whose
 *  words stand at the top. `seat` seats a list of parts the usual way (home-card-language.ts getSeating); `isMid` says
 *  of a card index that its words stand mid-card (a quote). null when there are fewer other parts than cards. */
function getLinedSeating(
  parts: { isSetIn: boolean }[],
  count: number,
  tools: { seat: (kept: number[]) => number[]; isMid: (card: number) => boolean }
): number[] | null {
  const all = parts.map((_, slot) => slot),
    first = tools.seat(all);
  if (!first.some((card, slot) => card >= 0 && parts[slot].isSetIn && !tools.isMid(card))) return first;
  const kept = all.filter((slot) => !parts[slot].isSetIn);
  if (kept.length < count) return null;
  const seated = tools.seat(kept),
    atPart = all.map(() => -1);
  kept.forEach((slot, index) => {
    atPart[slot] = seated[index];
  });
  return atPart;
}

/** Whether a row's first card (top left) has its words start right of a corner circle (a part whose safe area starts
 *  past the limit at the row's top left), so they cannot line up with a card above it. */
function isFirstCardIndented(row: { parts: any[] }): boolean {
  return row.parts.some(
    (part) =>
      part.source?.kind === 'card' &&
      part.rect.x === 0 &&
      part.rect.y === 0 &&
      !!part.motif?.safe &&
      part.motif.safe.x > BITE_INSET_MAX
  );
}

/** Whether a row ends in a card as wide as the feed (`total`) whose words start at the margin (a plain card, or a
 *  Motif's full-width card with no circle or bite at its words): the card the next row's words line up with. */
function isEndedByFullWidthCard(row: { parts: any[]; contentH: number }, total: number): boolean {
  return row.parts.some(
    (part) =>
      part.source?.kind === 'card' &&
      (part.rect.w === 'full' || part.rect.w >= total) &&
      part.rect.y + part.rect.h >= row.contentH &&
      (!part.motif || part.motif.safe.x <= BITE_INSET_MAX)
  );
}

if (typeof module !== 'undefined')
  module.exports = {
    INSET_LIMIT,
    isSetInPart,
    isSetInRowPart,
    getLinedSeating,
    isFirstCardIndented,
    isEndedByFullWidthCard
  };
