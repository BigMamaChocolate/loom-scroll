// caps: none
// Tapestry (view): Work Home, Look 2: the padding sides and corner radius the look code lays on a card, a seat or a
// word block. They used to be inline styles, which only an `!important` in the stylesheet could beat. Now each is a
// custom property on the element (--wh-l2-pad-t|r|b|l, --wh-l2-radius) plus a marker class (wh-l2-pad-t|r|b|l,
// wh-l2-radius); home-look-inline-sides.css turns the pair into the same declaration at a very high specificity, so a
// rule that must beat the look's value wins by specificity instead. Each helper does exactly what the inline write or
// read did: an empty value removes it, a value the property would refuse is ignored, a shorthand sets all four sides.
// setInlineSide(element, prop, value): `element.style.setProperty(prop, value)` for a padding side or the radius
// setInlinePadding(element, shorthand): `element.style.padding = shorthand`
// getInlineSide(element, prop): what `element.style.paddingBottom` (and the like) read: the value written, or ''
// Tested in Node on stand-in elements: tapestry/test/home/home-look-inline-sides.test.js.
type SideElement = {
  style: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): string;
    getPropertyValue(name: string): string;
  };
  classList: { add(name: string): void; remove(name: string): void };
};

/** The property each custom property and marker class stands in for (padding-top ... padding-left, border-radius). */
// (spelled out in full: the build renames the literal wh- names, never a name put together from pieces)
const SIDE_NAMES: Record<string, { prop: string; cls: string }> = {
  'padding-top': { prop: '--wh-l2-pad-t', cls: 'wh-l2-pad-t' },
  'padding-right': { prop: '--wh-l2-pad-r', cls: 'wh-l2-pad-r' },
  'padding-bottom': { prop: '--wh-l2-pad-b', cls: 'wh-l2-pad-b' },
  'padding-left': { prop: '--wh-l2-pad-l', cls: 'wh-l2-pad-l' },
  'border-radius': { prop: '--wh-l2-radius', cls: 'wh-l2-radius' }
};
/** The four padding sides in the order a shorthand lists them (top, right, bottom, left). */
const PADDING_SIDES = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'];

/** True when the browser would take `value` for `prop` (always true with no CSS.supports, as in Node tests). */
function isValidValue(prop: string, value: string): boolean {
  return typeof CSS === 'undefined' || typeof CSS.supports !== 'function' || CSS.supports(prop, value);
}

/** Split a value into its space-separated tokens, keeping a bracketed token (calc(1px + 2px)) whole. */
function splitTokens(value: string): string[] {
  const tokens: string[] = [];
  let depth = 0,
    start = -1;
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    const isSpace = depth === 0 && /\s/.test(char);
    if (isSpace && start >= 0) {
      tokens.push(value.slice(start, index));
      start = -1;
    } else if (!isSpace && start < 0) start = index;
  }
  if (start >= 0) tokens.push(value.slice(start));
  return tokens;
}

/** Write (or, for '' / null, take off) one side or the radius, as `element.style.setProperty(prop, value)` would. */
function setInlineSide(element: SideElement, prop: string, value: string | null): void {
  const names = SIDE_NAMES[prop];
  if (!names) return;
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (text === '') {
    element.style.removeProperty(names.prop);
    element.classList.remove(names.cls);
    return;
  }
  if (!isValidValue(prop, text)) return;
  element.style.setProperty(names.prop, text);
  element.classList.add(names.cls);
}

/** Write a padding shorthand (one to four values), or take all four sides off for '' / null: `style.padding = ...`. */
function setInlinePadding(element: SideElement, shorthand: string | null): void {
  const text = shorthand === null || shorthand === undefined ? '' : String(shorthand).trim();
  if (text === '') {
    for (const side of PADDING_SIDES) setInlineSide(element, side, '');
    return;
  }
  const tokens = splitTokens(text);
  if (tokens.length > PADDING_SIDES.length || !isValidValue('padding', text)) return;
  const [top, right = top, bottom = top, left = right] = tokens;
  [top, right, bottom, left].forEach((token, index) => setInlineSide(element, PADDING_SIDES[index], token));
}

/** What `element.style.paddingBottom` (and the other sides, and borderRadius) read: the value written, or ''. */
function getInlineSide(element: SideElement, prop: string): string {
  const names = SIDE_NAMES[prop];
  return names ? element.style.getPropertyValue(names.prop).trim() : '';
}

if (typeof module !== 'undefined') module.exports = { setInlineSide, setInlinePadding, getInlineSide };
