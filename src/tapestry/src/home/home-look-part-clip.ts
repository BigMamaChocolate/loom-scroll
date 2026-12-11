// caps: none
// Tapestry (view): Work Home, Look 2: the clip-path a seat (or phone piece) is cut to. It is an inline style, and while
// the seat's picture is edited (wh-l2-editing) the cut is lifted so the whole bar and picture can be reached: the
// stylesheet used to say `clip-path: none !important`, now the inline value is 'none' while the seat is edited, and the
// real value is kept here and put back when the editing ends. 'none' and not '' because home-phone-menu.ts
// isPartClipped reads `!!part.style.clipPath`, which must stay true for a clipped seat.
// setPartClip(element, value): keep the cut ('' for none) and apply it (as 'none' while edited)
// getPartClip(element): the cut that was set (not the 'none' of editing)
// syncPartClip(element): apply the kept cut again after wh-l2-editing was added or taken off
// Tested in Node on stand-in elements: tapestry/test/home/home-look-part-clip.test.js.
type ClipElement = { style: { clipPath: string }; classList: { contains(name: string): boolean } };

/** The cut each seat was given. */
const KEPT_CLIPS = new WeakMap<object, string>();

/** The value to write now: 'none' for an edited seat that has a cut, else the cut. */
function getAppliedClip(element: ClipElement, value: string): string {
  return element.classList.contains('wh-l2-editing') && value ? 'none' : value;
}

/** Keep the cut `value` ('' for none) and apply it: while the seat is edited the inline value is 'none'. */
function setPartClip(element: ClipElement, value: string): void {
  KEPT_CLIPS.set(element, value);
  const { style } = element;
  style.clipPath = getAppliedClip(element, value);
}

/** The cut that was set on the seat (its inline value when nothing went through setPartClip). */
function getPartClip(element: ClipElement): string {
  return KEPT_CLIPS.has(element) ? (KEPT_CLIPS.get(element) as string) : element.style.clipPath || '';
}

/** Apply the kept cut again, after the seat's editing class was added or taken off. */
function syncPartClip(element: ClipElement): void {
  if (KEPT_CLIPS.has(element)) {
    const { style } = element;
    style.clipPath = getAppliedClip(element, KEPT_CLIPS.get(element) as string);
    return;
  }
  if (element.classList.contains('wh-l2-editing') && element.style.clipPath && element.style.clipPath !== 'none')
    setPartClip(element, element.style.clipPath); // (a cut written some other way: kept before it is lifted)
}

if (typeof module !== 'undefined') module.exports = { setPartClip, getPartClip, syncPartClip };
