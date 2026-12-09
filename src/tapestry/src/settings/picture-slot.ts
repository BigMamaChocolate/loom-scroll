// caps: none
// Tapestry (view): the picture slot of the list-and-pages frame. A page's `drawSide` hands this a function that draws
// the picture and one caption line; the slot draws a frame nothing in it can be clicked, then the caption. The caption
// is read when drawn, so it follows the setting. Nothing here knows what the picture shows.
// Tested in Node: tapestry/test/settings/picture-slot.test.js.

type Slot = { draw: (frame: any) => void; getCaption: () => string };

/** Draws the frame and the caption into the page's picture column. @returns the frame */
function drawPictureSlot(side: any, slot: Slot): any {
  const frame = side.createDiv({ cls: 'wh-pg-pic', attr: { inert: '' } });
  slot.draw(frame);
  side.createDiv({ cls: 'wh-pg-cap', text: slot.getCaption() });
  return frame;
}

if (typeof module !== 'undefined') module.exports = { drawPictureSlot };
