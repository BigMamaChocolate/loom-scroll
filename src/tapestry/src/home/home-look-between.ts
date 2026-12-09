// caps: none
// Tapestry (view): Home, the between-rows pass (plan: cards-and-scroll.md, "Every rule, all at once"). The rules that
// scrolling can break, run over the whole page (today's rows and every tide under them):
//   20             desktop: two picture-heavy rows never touch (heavy, airy, heavy);
//   Ph4            phone: no two interlocks back to back (a row label between them is enough);
//   Ph6            phone: at most one full-colour card per screen; the hero is full colour, so the first card is tonal;
//                  and a full-colour card (a picture or an accent tone) is followed by two plain ones (`isPlainTone`);
//   quote-line     no line a card within two sets (rows) already shows;
//   picture-repeat a picture comes back only three screens after it was last shown.
// applyBetweenRows(rows, { viewportH, isHeroFull, platform }) -> { rows, faults }: a copy of the rows whose parts carry
// the marks that fix a break (`isTonal`, `isPlainInterlock`, `isLineDropped`, `isArtGone`), and the faults still
// left after it
// (none, unless a page cannot be fixed by marks). getBetweenFaults(rows, ctx) -> { [ruleId]: string[] } is the check
// alone; the rule table (home-look-rule-table.ts) runs it. Pure: no Obsidian, no DOM.
// A row is placed at `y` (and is `h` tall) when it says so (a page measured in the DOM); otherwise rows stack:
// headH + contentH + padBottom each. A part's rect.y is from its row's content top. Tested in Node:
// tapestry/test/home/home-look-between.test.js and home-scroll.test.js.
import type { Part } from '../types/look-pack';

type Marks = {
  isTonal?: boolean;
  isPlainTone?: boolean; // (an accent card drawn in the plain tone, s2: Ph6)
  isPlainInterlock?: boolean;
  isLineDropped?: boolean;
  isArtGone?: boolean;
  isArtChosen?: boolean; // (the user chose this card's picture: input to the pass, never marked by it)
};
/** A part as the pass sees it: its line of text and its picture, when the caller knows them. */
type BetweenPart = Omit<Part, 'rect'> &
  Marks & { rect: { x: number; y: number; w: number | string; h: number | string }; line?: string; picKey?: string };
type BetweenRow = {
  key: string;
  parts: BetweenPart[];
  contentH?: number;
  padBottom?: number;
  headH?: number;
  y?: number;
  h?: number;
  isLabel?: boolean;
  isInterlock?: boolean;
};
type BetweenCtx = { viewportH: number; isHeroFull?: boolean; platform: 'desktop' | 'phone' };
type Placed = { row: BetweenRow; index: number; top: number; contentTop: number };
type Faults = Record<string, string[]>;

const HEAVY_SHARE = 0.5; // (a row is picture-heavy when full-colour pictures fill at least half of it)
const REPEAT_SCREENS = 3;
const QUOTE_SETS = 2;
const COLUMN_W = 1000; // (a one-column part's width is "full": every part of the row is as wide)
const PICTURE_TONES = new Set(['pic', 'tonal-pic', 'tonal-soft']);
const PREFIX = /^(pic|art):/;

const getW = (part: BetweenPart): number => (typeof part.rect.w === 'number' ? part.rect.w : COLUMN_W);
const getH = (part: BetweenPart): number => Number(part.rect.h) || 0;
const getArea = (part: BetweenPart): number => getW(part) * getH(part);
const isEnd = (part: BetweenPart): boolean => part.source.kind === 'end';

/** The picture a part shows (a picture card, or the art behind a card), the same key for both; '' for none. */
function getPicKey(part: BetweenPart): string {
  if (part.isArtGone) return '';
  if (part.picKey) return part.picKey.replace(PREFIX, '');
  if (part.art) return part.art.cardId.replace(PREFIX, '');
  if (part.source.kind === 'card' && PICTURE_TONES.has(part.tone)) return part.source.cardId.replace(PREFIX, '');
  return '';
}

/** A full-colour card: a picture (or a card on art) in the 'pic' tone that no mark has toned down. */
const isFull = (part: BetweenPart): boolean =>
  part.tone === 'pic' && part.source.kind === 'card' && !part.isTonal && !part.isArtGone;

/** The rows with their tops on the page (stacked unless a row is placed). */
function getPlaced(rows: BetweenRow[]): Placed[] {
  let next = 0;
  return rows.map((row, index) => {
    const top = row.y ?? next,
      contentTop = top + (row.headH ?? 0),
      height = row.h ?? (row.headH ?? 0) + (row.contentH ?? 0) + (row.padBottom ?? 0);
    next = top + height;
    return { row, index, top, contentTop };
  });
}

/** Every part with its top on the page, top to bottom (left to right on one line). */
function getPartsByTop(placed: Placed[]): Array<{ part: BetweenPart; top: number; row: BetweenRow; index: number }> {
  return placed
    .flatMap(({ row, index, contentTop }) =>
      row.parts.map((part) => ({ part, top: contentTop + part.rect.y, row, index }))
    )
    .sort((first, second) => first.top - second.top || first.part.rect.x - second.part.rect.x);
}

/** The weight for "two picture-heavy rows never touch": full-colour pictures fill at least half of the row (the end
 * bar is not counted). */
function isHeavy(row: BetweenRow): boolean {
  const parts = row.parts.filter((part) => !isEnd(part)),
    total = parts.reduce((sum, part) => sum + getArea(part), 0),
    full = parts.filter(isFull).reduce((sum, part) => sum + getArea(part), 0);
  return total > 0 && full / total >= HEAVY_SHARE;
}

const isInterlock = (row: BetweenRow): boolean => !!row.isInterlock && !row.parts.some((part) => part.isPlainInterlock);
const getSets = (rows: BetweenRow[]): BetweenRow[] => rows.filter((row) => !row.isLabel && row.parts.length);

// ---------- the rules: each walks the page top to bottom; with `fix` it marks the later card of each break (so what
// is above never changes), without it only reports ----------
type Walk = (rows: BetweenRow[], ctx: BetweenCtx, isFixing: boolean) => string[];

const walkHeavy: Walk = (rows, ctx, isFixing) => {
  const sets = getSets(rows),
    faults: string[] = [];
  for (let index = 1; index < sets.length; index++) {
    if (!isHeavy(sets[index]) || !isHeavy(sets[index - 1])) continue;
    faults.push(`20 ${sets[index].key} is picture-heavy under ${sets[index - 1].key}`);
    if (isFixing) for (const part of sets[index].parts.filter(isFull)) part.isTonal = true;
  }
  return faults;
};

const walkInterlocks: Walk = (rows, ctx, isFixing) => {
  const faults: string[] = [];
  for (let index = 1; index < rows.length; index++) {
    if (!isInterlock(rows[index]) || !isInterlock(rows[index - 1])) continue;
    faults.push(`Ph4 ${rows[index].key} is an interlock right under ${rows[index - 1].key}`);
    if (isFixing) for (const part of rows[index].parts) part.isPlainInterlock = true;
  }
  return faults;
};

const walkScreens: Walk = (rows, ctx, isFixing) => {
  let last = ctx.isHeroFull ? 0 : -Infinity,
    lastName = 'the hero';
  const faults: string[] = [];
  for (const { part, top, row } of getPartsByTop(getPlaced(rows)).filter((item) => isFull(item.part))) {
    if (top - last >= ctx.viewportH) {
      last = top;
      lastName = `${row.key} ${part.id}`;
      continue;
    }
    faults.push(`Ph6 ${row.key} ${part.id} is full colour within a screen of ${lastName}`);
    if (isFixing) part.isTonal = true;
  }
  return faults;
};

// A full-colour card on the phone is a card on a picture or one of the accent tones; the next two cards are plain, and
// the hero counts as a full card just above the first (so the first card under it is plain).
const ACCENT_TONES = new Set(['rust', 'sand', 'stone', 'teal', 'contra']);
const ACCENT_GAP = 3;
const HERO_SLOT = -2;
const ACCENT_KINDS = new Set(['card', 'zone', 'empty']); // (an empty partner keeps its place and its tone)
const isAccent = (part: BetweenPart): boolean =>
  ACCENT_KINDS.has(part.source.kind) &&
  !part.isPlainTone &&
  (isFull(part) || (ACCENT_TONES.has(part.tone) && !part.isTonal));

const walkAccents: Walk = (rows, ctx, isFixing) => {
  let last = ctx.isHeroFull ? HERO_SLOT : -Infinity,
    seen = 0;
  const faults: string[] = [];
  for (const { part, row } of getPartsByTop(getPlaced(rows))) {
    const slot = seen++;
    if (!isAccent(part)) continue;
    if (slot - last >= ACCENT_GAP) {
      last = slot;
      continue;
    }
    faults.push(`Ph6 ${row.key} ${part.id} is full colour within two cards of another`);
    if (!isFixing) continue;
    if (part.tone === 'pic') part.isTonal = true;
    else part.isPlainTone = true;
  }
  return faults;
};

const walkPhoneColour: Walk = (rows, ctx, isFixing) => [
  ...walkScreens(rows, ctx, isFixing),
  ...walkAccents(rows, ctx, isFixing)
];

const walkLines: Walk = (rows, ctx, isFixing) => {
  const sets = getSets(rows),
    faults: string[] = [];
  sets.forEach((set, setAt) => {
    const near = sets.slice(Math.max(0, setAt - QUOTE_SETS), setAt).flatMap((each) => each.parts);
    for (const [index, part] of set.parts.entries()) {
      if (!part.line || part.isLineDropped) continue;
      const others = [...near, ...set.parts.slice(0, index)];
      if (!others.some((other) => !other.isLineDropped && other.line === part.line)) continue;
      faults.push(`quote-line ${set.key} ${part.id} repeats a line shown within two sets`);
      if (isFixing) part.isLineDropped = true;
    }
  });
  return faults;
};

const walkRepeats: Walk = (rows, ctx, isFixing) => {
  const seen = new Map<string, number>(),
    faults: string[] = [];
  for (const { part, top, row } of getPartsByTop(getPlaced(rows))) {
    const key = getPicKey(part),
      last = key ? seen.get(key) : undefined;
    if (!key || part.isArtChosen) continue; // (a picture the user chose is never hidden by the repeat rule)
    if (last === undefined || top - last >= REPEAT_SCREENS * ctx.viewportH) {
      seen.set(key, top);
      continue;
    }
    faults.push(`picture-repeat ${row.key} ${part.id} shows ${key} again within three screens`);
    if (isFixing) {
      part.isArtGone = true; // (no picture far enough away: tonal with its symbol)
      part.isTonal = true;
    }
  }
  return faults;
};

/** The rules by id, in the order the pass fixes them, each with its platform. */
const RULES: Array<{ id: string; platform: 'desktop' | 'phone' | 'both'; walk: Walk }> = [
  { id: 'picture-repeat', platform: 'both', walk: walkRepeats },
  { id: '20', platform: 'desktop', walk: walkHeavy },
  { id: 'Ph4', platform: 'phone', walk: walkInterlocks },
  { id: 'Ph6', platform: 'phone', walk: walkPhoneColour },
  { id: 'quote-line', platform: 'both', walk: walkLines }
];
const isOn = (platform: string, ctx: BetweenCtx): boolean => platform === 'both' || platform === ctx.platform;

/** Every between-rows check on the page, by rule id (a rule of the other platform finds nothing). */
function getBetweenFaults(rows: BetweenRow[], ctx: BetweenCtx): Faults {
  const out: Faults = {};
  for (const rule of RULES) out[rule.id] = isOn(rule.platform, ctx) ? rule.walk(rows, ctx, false) : [];
  return out;
}

const copyRows = (rows: BetweenRow[]): BetweenRow[] =>
  rows.map((row) => ({ ...row, parts: row.parts.map((part) => ({ ...part })) }));

/** The page with its marks, and what is still broken after them. */
function applyBetweenRows(rows: BetweenRow[], ctx: BetweenCtx): { rows: BetweenRow[]; faults: string[] } {
  const out = copyRows(rows);
  for (const rule of RULES) if (isOn(rule.platform, ctx)) rule.walk(out, ctx, true);
  const faults = Object.values(getBetweenFaults(out, ctx)).flat();
  return { rows: out, faults };
}

if (typeof module !== 'undefined') module.exports = { applyBetweenRows, getBetweenFaults };
