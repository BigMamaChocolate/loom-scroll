// caps: none
// Tapestry (art): the size and place of a project cover's line art. The board draws it full size, its middle 160 px
// down the cover. A narrow, short cover (the phone's 150 x 224 card in the sideways Projects row) has no room for
// that: it would be cut at the sides and run over the cover's name. So the art is drawn smaller, as a whole, in the
// room above the name, and every wider, taller cover keeps the board's size and place exactly.
// Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-cover-scale.test.js.

/** How far each cover symbol reaches from its middle, in the board's px: across, and up (the halo's stem is longer). */
const COVER_REACH: Record<string, { across: number; up: number }> = {
  halo: { across: 78, up: 126 },
  rosette: { across: 110, up: 110 },
  compass: { across: 114, up: 114 },
  crescent: { across: 108, up: 108 },
  sunburst: { across: 116, up: 116 }
};
const FALLBACK_REACH = { across: 116, up: 126 };

/** Where the board puts the middle of a cover's art, px from the top. */
const BOARD_CENTRE_Y = 160;
/** The room the art keeps from the cover's top and sides, px: numbers.md keeps 20 px from a curved edge, and the top
 *  dot of the halo's stem reaches a few px past the reach used here. */
const TOP_MARGIN = 24;
const SIDE_MARGIN = 24;
/** The room under the art that the small title's block takes on a short cover (its height, its gap to the foot and
 *  the 20 px a symbol keeps from words). */
const WORDS_ROOM_SHORT = 118;
/** A cover shorter than this has the small title and the smaller art; every taller one is drawn as the board does. */
const SHORT_COVER_H = 300;
const HALF = 2;

type CoverBox = { width: number; height: number };
type CoverFit = { scale: number; centreY: number };
/** `wordsRoom`: the room under the art for the name's block and its clear space; `overshoot`: how far a drawing reaches
 *  past its listed reach, kept clear on every side. */
type CoverRoom = { wordsRoom: number; overshoot: number };
const PHONE_ROOM: CoverRoom = { wordsRoom: WORDS_ROOM_SHORT, overshoot: 0 };

/** @returns how big (1 = the board's size) and how far down (px) the art of this symbol is drawn on a cover this big */
function getCoverFit(name: string, box: CoverBox, room: CoverRoom = PHONE_ROOM): CoverFit {
  if (box.height >= SHORT_COVER_H) return { scale: 1, centreY: BOARD_CENTRE_Y };
  const reach = COVER_REACH[name] ?? FALLBACK_REACH,
    spare = room.overshoot * HALF;
  const scale = Math.min(
    1,
    (box.width - SIDE_MARGIN * HALF - spare) / (reach.across * HALF),
    (box.height - room.wordsRoom - TOP_MARGIN - spare) / (reach.up * HALF)
  );
  return { scale, centreY: TOP_MARGIN + room.overshoot + reach.up * scale };
}

/** The Projects row's covers (five across, as tall as 1.57 times their width): the art is as wide as this share of the
 *  cover and centred in the room above the name, whose middle is this far down (the user's sample, 2026-11-24). */
const ROW_ART_WIDTH = 0.76;
const ROW_ART_CENTRE = 0.36;
/** How far the art may reach up and down from its middle, as a share of the cover's height: the sample's longest
 *  stem ends at 65%, clear above the name. */
const ROW_ART_HALF_HEIGHT = 0.29;
/** The name's words on a Projects-row cover: their foot is this far above the cover's, their block (two title lines,
 *  the gap and the label line: 2 x 24 x 1.15 + 8 + 12 x 1.2) this tall, and the art keeps 20 px from them
 *  (home-look-project-covers.css). */
const NAME_FOOT = 24;
const ROW_NAME_BLOCK = 77.6;
const ART_CLEAR = 20;
/** The most a drawing reaches past its listed reach (the halo's tip dot, the crescent's orbit dot), px at the row's
 *  size: measured in real Obsidian, 6.7 px for the halo, 2.4 for the crescent. */
const ROW_ART_OVERSHOOT = 8;

/** @returns how big (1 = the board's size) and how far down (px) the art of this symbol is drawn on a Projects-row
 *  cover this big: as wide as the share above, but never taller than the room above its middle. */
function getRowCoverFit(name: string, box: CoverBox): CoverFit {
  const reach = COVER_REACH[name] ?? FALLBACK_REACH,
    centreY = box.height * ROW_ART_CENTRE,
    // (the name's words are a fixed size: on a short cover the room above them is less than the sample's 29%)
    roomAbove = box.height - NAME_FOOT - ROW_NAME_BLOCK - ART_CLEAR - ROW_ART_OVERSHOOT - centreY;
  const scale = Math.min(
    (box.width * ROW_ART_WIDTH) / (reach.across * HALF),
    Math.min(box.height * ROW_ART_HALF_HEIGHT, roomAbove) / reach.up
  );
  return { scale, centreY };
}

/** A project cover this tall is on the desktop's Projects row (the phone's and the narrow page's is 224). */
const DESKTOP_ROW_MIN_H = 250;
/** A desktop row cover shorter than the sample's proportions has no room for the sample's art (36% down): its art is
 *  the short cover's, in the room above the 24 px name (so it keeps 20 px from the words, two lines of them). */
const DESKTOP_ROW_ROOM: CoverRoom = {
  wordsRoom: NAME_FOOT + ROW_NAME_BLOCK + ART_CLEAR,
  overshoot: ROW_ART_OVERSHOOT
};

/** The most a desktop Projects-row cover's art reaches across from its middle, px: the feed card's widest glyph (the
 *  sunburst, CARD_RADIUS.sunburst in look-symbols.ts), so a cover's art is no bigger than a card's (owner, 2026-12-17:
 *  "Project glyphs are far too big"). */
const ROW_ART_REACH_MAX = 66;

/** @returns the fit of a desktop Projects-row cover's art: the sample's (getRowCoverFit) where the cover is tall enough
 *  for it, else the short cover's in the room the 24 px name leaves; on the desktop page (`isCapped`) no more than
 *  ROW_ART_REACH_MAX across from its middle (the tall covers keep one centre line, the short cover's art shrinks about
 *  its own middle). The phone's and the narrow page's covers keep the fit they had. */
function getDesktopRowCoverFit(name: string, box: CoverBox, isCapped = false): CoverFit {
  const fit = box.height >= SHORT_COVER_H ? getRowCoverFit(name, box) : getCoverFit(name, box, DESKTOP_ROW_ROOM),
    reach = COVER_REACH[name] ?? FALLBACK_REACH;
  return isCapped ? { ...fit, scale: Math.min(fit.scale, ROW_ART_REACH_MAX / reach.across) } : fit;
}

if (typeof module !== 'undefined')
  module.exports = {
    BOARD_CENTRE_Y,
    COVER_REACH,
    NAME_FOOT,
    ROW_ART_OVERSHOOT,
    ROW_ART_REACH_MAX,
    ROW_NAME_BLOCK,
    DESKTOP_ROW_MIN_H,
    getCoverFit,
    getDesktopRowCoverFit,
    getRowCoverFit
  };
