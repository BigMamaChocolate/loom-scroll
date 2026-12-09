// caps: none
// Tapestry (view): Home, Look 2: where a card's label words sit in the card's slot, so the ⋯ picture button keeps clear
// of them. Measured from the page; tested through the Home box check (a Decision card's label under the ⋯).

/** The card label words (not the block they sit in, as wide as the card) in the slot's own px: the ⋯ keeps
 *  clear of them (on a big-curved card whose right is covered, the top left spot sat on the "Decision" label). */
function getCardLabelBoxes(slot): { x: number; y: number; w: number; h: number }[] {
  const label = slot.querySelector('.wh-card-head .wh-chip:not(.wh-sample-pill)');
  if (!label || !slot.ownerDocument) return [];
  const range = slot.ownerDocument.createRange();
  range.selectNodeContents(label);
  const box = range.getBoundingClientRect(),
    frame = slot.getBoundingClientRect(),
    scale = frame.width / slot.offsetWidth || 1;
  if (!box.width) return [];
  return [
    {
      x: (box.left - frame.left) / scale,
      y: (box.top - frame.top) / scale,
      w: box.width / scale,
      h: box.height / scale
    }
  ];
}

if (typeof module !== 'undefined') module.exports = { getCardLabelBoxes };
