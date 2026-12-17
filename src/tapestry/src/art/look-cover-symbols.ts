// caps: none
// Tapestry (art): the line art of a project cover. A cover as tall as the board's is the kit's own drawing
// (look-symbols.ts, role 'cover'); a short one, the phone's 150 x 224 card in the sideways Projects row, has the same
// art drawn smaller and higher (look-cover-scale.ts), so it is whole inside the card and clear of the name.
// The svg frame is the kit's; only the drawing inside it is made here. Pure: no Obsidian, no DOM.
// Tested in Node: tapestry/test/art/look-cover-symbols.test.js.
const { drawCompass, drawCrescent, drawHalo, drawLookSymbol, drawRosette, drawSunburst } = require('./look-symbols.ts');
const { DESKTOP_ROW_MIN_H, getCoverFit, getDesktopRowCoverFit } = require('./look-cover-scale.ts');

/** `isProjectRow`: a project's own cover (not the board's empty ones): on a tall one the art is the row's size;
 *  `isDesktop`: on the desktop page (not the phone, not the narrow page), where that art is no bigger than a card's. */
type CoverBox = { width: number; height: number; isProjectRow?: boolean; isDesktop?: boolean };
type CoverDrawing = (centreX: number, centreY: number, scale: number) => string;

/** The board's cover radii (look-symbols.ts, the cover drawings), which a short cover draws at a fraction. */
const HALO_RADIUS = 62;
const ROSETTE_RADIUS = 108;
const COMPASS_RADIUS = 100;
const CRESCENT_RADIUS = 80;
const SUNBURST_RADIUS = 112;
const COVER_DRAWINGS: Record<string, CoverDrawing> = {
  halo: (centreX, centreY, scale) => drawHalo([centreX, centreY], HALO_RADIUS * scale, true),
  rosette: (centreX, centreY, scale) => drawRosette([centreX, centreY], ROSETTE_RADIUS * scale),
  compass: (centreX, centreY, scale) => drawCompass([centreX, centreY], COMPASS_RADIUS * scale),
  crescent: (centreX, centreY, scale) => drawCrescent([centreX, centreY], CRESCENT_RADIUS * scale),
  sunburst: (centreX, centreY, scale) => drawSunburst([centreX, centreY], SUNBURST_RADIUS * scale)
};
const DRAWING = /<g>[\s\S]*<\/g>/;
const HALF = 2;
const TENTHS = 10;
const toTenths = (value: number): number => Math.round(value * TENTHS) / TENTHS;

/** A whole svg with the cover's one motif in `colour`, at the size its card has room for. */
function drawCoverSymbol(name: string, box: CoverBox, colour: string): string {
  const board = drawLookSymbol(name, box, colour, 'cover'),
    { scale, centreY } =
      box.isProjectRow && box.height >= DESKTOP_ROW_MIN_H
        ? getDesktopRowCoverFit(name, box, box.isDesktop)
        : getCoverFit(name, box),
    draw = COVER_DRAWINGS[name];
  if (scale === 1 || !draw) return board;
  const drawn = draw(toTenths(box.width / HALF), toTenths(centreY), scale);
  return board.replace(DRAWING, () => `<g>${drawn}</g>`);
}

/** The sunburst's biggest solid ring is its outer one, this share of its radius (look-symbols.ts). */
const SUNBURST_OUTER_RING = 0.57;
/** The board radius of each cover symbol's biggest solid ring. */
const SOLID_RING_RADIUS: Record<string, number> = {
  halo: HALO_RADIUS,
  rosette: ROSETTE_RADIUS,
  compass: COMPASS_RADIUS,
  crescent: CRESCENT_RADIUS,
  sunburst: SUNBURST_RADIUS * SUNBURST_OUTER_RING
};

/** @returns the diameter and the middle (px down the cover) of the solid ring of the cover symbol `name` as
 *  drawCoverSymbol draws it in this box (the plus beside it takes this size and line), or null when the name is no
 *  cover symbol */
function getCoverRing(name: string, box: CoverBox): { diameter: number; centreY: number } | null {
  const radius = SOLID_RING_RADIUS[name];
  if (!radius) return null;
  const { scale, centreY } =
    box.isProjectRow && box.height >= DESKTOP_ROW_MIN_H
      ? getDesktopRowCoverFit(name, box, box.isDesktop)
      : getCoverFit(name, box);
  return { diameter: radius * scale * HALF, centreY };
}

if (typeof module !== 'undefined') module.exports = { drawCoverSymbol, getCoverRing };
