// caps: none
// Tapestry (view): Work Home, Look 2: the layout builder. A recipe (the rows are in home-look-slots-top / -mid / -low)
// says which roles a row holds, which cards and zones fill them, and for each group of parts which interlock or rect it
// takes; this turns recipe + cards + width into a `Row`, following the approved layout rules
// (the desktop layout rules, kept in the notes vault): a row is whole interlocks and single cards 20 px apart;
// an interlock is always whole, and a slot with no data stays as an empty card, header and "Nothing today"
// (user, 2026-11-07: every card of every row is always drawn, none dropped); nothing is stretched; a
// circle keeps its board size; the first picture of a rebuilt band is the lead and the others go tonal; a row that
// fails a check (home-look-rules.ts) is shown as plain boxes. Pure: no Obsidian, no DOM. Tested in Node:
// tapestry/test/home/home-look-recipes.test.js, home-look-rules.test.js and the golden test.
const { LOOK_CORNERS, LOOK_GUTTER } = require('../art/look-tokens.ts');
const { getInterlock } = require('../art/look-shapes.ts');
const { getMatchFaults } = require('./home-look-rule-table.ts');
const { matchLayout } = require('./home-look-match.ts');
const { getBottomOf, getCardSource, getPictureSource, pack, shift } = require('./home-look-pack.ts');
const { getDressedPart, getPartShape } = require('./home-card-language.ts');
const { getSeating } = require('./home-look-seats.ts');
import type {
  Band,
  Group,
  GroupVariant,
  Part,
  PartSpec,
  Recipe,
  Row,
  RowContext,
  SlotCard,
  SlotInput,
  Slot,
  Sorted
} from '../types/look-pack';

/** A role whose card is held back for another row (the one word card goes to Inspiration): not there, not missing. */
const HELD = { held: true } as const;
type Have = Record<string, SlotCard | true | typeof HELD | undefined>;
/** A seat with no data, as the layout placed it (a trial layout collects them, in the layout's order). */
type EmptySeat = { role: string; rect: Part['rect']; r?: number[] };
type Scope = { recipe: Recipe; have: Have; input: SlotInput; context: RowContext; seats?: EmptySeat[] };
type Chosen = { group: Group; variant: GroupVariant };

const ZONE_FLAG: Record<string, keyof SlotInput['zones']> = {
  meeting: 'hasMeeting',
  now: 'hasNow',
  since: 'hasSince',
  recent: 'hasRecent'
};
const HANDED_ON = ['symbol', 'r', 'radius', 'clip', 'bite', 'hasFrame'] as const;
const HALVES = 2;
const PLAIN_H = 320; // (the height of a plain box of the fallback layout)
const PLAIN_TONE = 's2';

/** Whether a role has something: a card, a zone with something to show, a spare picture (not a held role). */
const isThere = (have: Have, role: string): boolean => !!have[role] && have[role] !== HELD;

/** Whether a gated role is shut for this feed: the one word card goes to Learn, or to Inspiration when there is a quote
 *  or a picture; with two word cards each row has one. */
function isGatedOut(gate: string | undefined, sort: Sorted): boolean {
  if (sort.hasTwoWords) return false;
  if (gate === 'word-in-learn') return sort.hasWordInInspiration;
  return gate === 'word-in-inspiration' && !sort.hasWordInInspiration;
}

/** What is there for each role of the recipe: the card (taken, so no other row gets it), true for a zone with
 *  something to show or a spare picture, HELD for a card another row has, nothing when it is missing. Done once,
 *  before any part is placed. */
function getHave(recipe: Recipe, input: SlotInput, context: RowContext): Have {
  const { sort, pool } = context,
    have: Have = {};
  for (const [role, fill] of Object.entries(recipe.roles)) {
    if ('zone' in fill) have[role] = input.zones[ZONE_FLAG[fill.zone]] ? true : undefined;
    else if ('spare' in fill) have[role] = pool.length > 0 ? true : undefined;
    else if ('shelf' in fill) have[role] = input.shelf > 0 ? true : undefined;
    else if (isGatedOut(fill.gate, sort)) have[role] = HELD;
    else have[role] = sort.take(fill.card) ?? (fill.alt ? sort.take(fill.alt) : undefined);
  }
  return have;
}

/** Whether a variant's roles are there (count variants: the first one that fits is used). */
function isFit(variant: GroupVariant, have: Have): boolean {
  const isHere = (role: string): boolean => isThere(have, role);
  return (
    (variant.needs ?? []).every(isHere) &&
    (!variant.needsAny || variant.needsAny.some(isHere)) &&
    (variant.needsHeld ?? []).every((role) => have[role] === HELD) &&
    !(variant.skipWhenHeld ?? []).some((role) => have[role] === HELD) &&
    !(variant.skipWhenAll && variant.skipWhenAll.every(isHere))
  );
}

/** The next spare picture for a picture part; none left is a tonal card, with its motif when the part has one (so the
 *  slot is never a bare hole). */
function getPictureOf(spec: PartSpec, scope: Scope): Pick<Part, 'source' | 'tone' | 'tileSymbol'> {
  const { pool, artPool, artReserve } = scope.context;
  const hasRoom = !pool.length && artPool && artReserve !== undefined && artPool.length > artReserve;
  const spare = hasRoom ? artPool.shift() : undefined;
  const picture = spare ? getPictureSource([spare]) : getPictureSource(pool);
  const base = { source: picture.source, tone: spec.tones?.[picture.tone] ?? picture.tone };
  return picture.source.kind === 'tile' && spec.tileSymbol ? { ...base, tileSymbol: spec.tileSymbol } : base;
}

/** The source of a part that shows a card (with the Art picture it takes, if it asks for one). */
function getCardPart(spec: PartSpec, scope: Scope): Pick<Part, 'source' | 'tone' | 'art'> {
  const { context } = scope,
    kept = spec.withArt ? context.artKept?.[spec.id] : undefined,
    art = kept ?? (spec.withArt ? context.artPool?.shift() : undefined);
  if (art && !kept && context.artReserve) context.artReserve--;
  return {
    source: getCardSource(scope.have[spec.fill] as SlotCard),
    tone: spec.tone ?? '',
    ...(art ? { art: { cardId: art.id } } : {})
  };
}

/** A role with no data: an empty card. One that would sit on art takes a spare picture only when one is left after
 *  every card with data has had its pick (the second layout pass sets artReserve to what those cards take). */
function getEmptyPart(spec: PartSpec, scope: Scope): Pick<Part, 'source' | 'tone' | 'art'> {
  const { artPool, artReserve } = scope.context,
    hasRoom = !!spec.withArt && artPool && artReserve !== undefined && artPool.length > artReserve,
    art = hasRoom ? artPool.shift() : undefined;
  return {
    source: { kind: 'empty', label: scope.recipe.labels?.[spec.fill] ?? spec.fill },
    tone: spec.tone ?? '',
    ...(art ? { art: { cardId: art.id } } : {})
  };
}

/** The source of a part: the card or zone of its role (a role with no data is an empty card: its header and "Nothing
 *  today"), the next spare picture, or nothing (a tile). */
function getSourceOf(spec: PartSpec, scope: Scope): Pick<Part, 'source' | 'tone' | 'art' | 'tileSymbol' | 'symbol'> {
  const tone = spec.tone ?? '';
  if (spec.fill === 'tile') return { source: { kind: 'tile' }, tone };
  if (spec.fill === 'end') return { source: { kind: 'end' }, tone };
  if (spec.fill === 'picture') return getPictureOf(spec, scope);
  const role = scope.recipe.roles[spec.fill];
  if (!isThere(scope.have, spec.fill)) {
    return getEmptyPart(spec, scope);
  }
  // (a zone seat that gave its place to a card of the row holds that card, not the zone)
  if ('zone' in role && scope.have[spec.fill] === true) return { source: { kind: 'zone', zone: role.zone }, tone };
  return getCardPart(spec, scope);
}

/** A circle drawn larger than its board size (a wide row) is drawn at the board size, on the same foot and centre. */
function getCircleCapped(rect: Part['rect'], max: number): Pick<Part, 'rect' | 'r'> {
  const size = Math.min(max, rect.w, rect.h);
  return {
    rect: { x: rect.x + Math.round((rect.w - size) / HALVES), y: rect.y + rect.h - size, w: size, h: size },
    r: [size / HALVES, size / HALVES, size / HALVES, size / HALVES]
  };
}

function getPartOf(spec: PartSpec, place: { rect: Part['rect']; slot: Slot }, scope: Scope): Part {
  const part: Part = { id: spec.id, ...getSourceOf(spec, scope), rect: place.rect };
  for (const key of HANDED_ON) if (spec[key] !== undefined) (part as any)[key] = spec[key];
  const placed = spec.with ? Object.assign(part, spec.with(place.slot, scope.context.total)) : part;
  if (spec.maxCircle && placed.rect.w > spec.maxCircle)
    Object.assign(placed, getCircleCapped(placed.rect, spec.maxCircle));
  // (a lead with no picture is a quiet tile with its symbol, not an empty hairline frame: the frame is for a picture)
  if (placed.source.kind === 'tile') delete placed.hasFrame;
  // (the card language: a part's own shape decides what picture it may hold, home-card-language.ts)
  return getDressedPart(placed, getPartShape(placed.rect));
}

/** A rect of height `h` across a slot, at the top of its band. */
const getSlotRect =
  (height: number) =>
  (slot: Slot): Part['rect'] => ({ x: slot.x, y: 0, w: slot.w, h: height });

/** A cover slot with no project behind it: the first carries the card (its hint), the rest are plain tonal covers. */
function getBareCover(index: number, label: string): Part['source'] {
  return index ? { kind: 'tile' } : { kind: 'empty', label };
}

/** The source of one cover slot: the dotted "Add more projects" card, a bare slot, or the project's cover. */
function getCoverSource(cover: { isBare: boolean; isAdd: boolean; index: number; label: string }): Part['source'] {
  if (cover.isBare) return getBareCover(cover.index, cover.label);
  return cover.isAdd ? { kind: 'add-project' } : { kind: 'cover', index: cover.index };
}

/** The dotted card is an outline; the first cover takes the picture tone, the rest are tonal. */
function getCoverTone(tones: [string, string], index: number, isAdd: boolean): string {
  if (isAdd) return 'outline';
  return index === 0 ? tones[0] : tones[1];
}

/** A trial layout (scope.seats) notes each part of a card or zone role that has no data: its place and corners. */
function addSeat(part: Part, spec: PartSpec, scope: Scope): void {
  const fill = scope.recipe.roles[spec.fill];
  if (!scope.seats || part.source.kind !== 'empty' || !fill || !('card' in fill || 'zone' in fill)) return;
  scope.seats.push({ role: spec.fill, rect: part.rect, r: part.r });
}

/** A quiet seat (the build names it, input.quiet) with no card is left out of the layout. A trial layout keeps it, so
 *  the seat can still be given to another card of the row. */
const isLeftOut = (spec: PartSpec, scope: Scope): boolean =>
  !scope.seats && (scope.input.quiet ?? []).includes(spec.fill) && !isThere(scope.have, spec.fill);

/** The shapes of a group's interlock: its own `make` (the project covers) or the named shape's parts. */
function getShapesOf(interlock: NonNullable<GroupVariant['interlock']>, size: any): any[] {
  return interlock.make ? interlock.make(size) : getInterlock(interlock.name as any, size).parts;
}

/** The parts of one chosen group, in its slot. */
function getGroupParts({ group, variant }: Chosen, slot: Slot, scope: Scope): Part[] {
  const { input, context } = scope,
    shapes = variant.interlock
      ? getShapesOf(variant.interlock, variant.interlock.size(slot, context.total, input))
      : [];
  const parts: Part[] = [],
    // (covers with no project behind them: the board's slots, each an empty card)
    isBare = (variant.needs ?? []).some((role) => !isThere(scope.have, role));
  for (const spec of variant.parts) {
    if (spec.each) {
      const each = spec.each;
      shapes.forEach((shape: any, index: number) => {
        const place = { rect: shift(shape.rect, slot.x, 0), slot };
        const part = getPartOf({ ...spec, id: spec.id + index, fill: 'tile' }, place, scope);
        const isAdd = !isBare && index === shapes.length - 1 && !!each.addLast?.(input);
        part.source = getCoverSource({ isBare, isAdd, index, label: scope.recipe.labels?.[variant.needs![0]] ?? '' });
        part.tone = getCoverTone(each.tones, index, isAdd);
        if (!isBare && each.corners) part.r = each.corners(place.rect);
        if (!isAdd) part.symbol = each.symbols[index % each.symbols.length];
        parts.push({ ...part, group: group.id });
      });
      continue;
    }
    if (isLeftOut(spec, scope)) continue;
    const shape: any = spec.from === undefined ? undefined : shapes[spec.from],
      rect = shape ? shift(shape.rect, slot.x, 0) : spec.rect!(slot, context.total, input),
      part = getPartOf(spec, { rect, slot }, scope);
    for (const key of spec.keep ?? []) Object.assign(part, { [key]: shape[key] });
    addSeat(part, spec, scope);
    parts.push({ ...part, group: group.id });
  }
  return parts;
}

/** Whether a variant suits what other rows hold back (the data it needs aside): the full board variant of a group with
 *  no data is the first one that passes this. */
const isFitHeld = (variant: GroupVariant, have: Have): boolean =>
  (variant.needsHeld ?? []).every((role) => have[role] === HELD) &&
  !(variant.skipWhenHeld ?? []).some((role) => have[role] === HELD);

/** The groups of a band, each with the variant that fits, in the recipe's order. A group no variant fits (its roles
 *  have no data) is not dropped: it is drawn as the board draws it, every role without data an empty card. */
function getChosen(groups: Group[], have: Have): Chosen[] {
  const chosen: Chosen[] = [];
  for (const group of groups) {
    const variant =
      group.variants.find((candidate) => isFit(candidate, have)) ??
      group.variants.find((candidate) => isFitHeld(candidate, have));
    if (variant) chosen.push({ group, variant });
  }
  return chosen;
}

/** One lead per band: the first picture of a band that was rebuilt (a group dropped, or a card with no data)
 *  stays full colour; any other picture of the band goes tonal. The board's own drawing is left as approved. */
function getOneLead(parts: Part[], isRebuilt: boolean): Part[] {
  if (!isRebuilt) return parts;
  let hasLead = false;
  return parts.map((part) => {
    if (part.tone !== 'pic' || part.source.kind !== 'card') return part;
    if (!hasLead) {
      hasLead = true;
      return part;
    }
    return { ...part, tone: 'tonal-pic' };
  });
}

/** A band's parts: its groups packed side by side across the row, moved down to `top`. */
function getBandParts(groups: Group[], top: number, scope: Scope): Part[] {
  const chosen = getChosen(groups, scope.have),
    slots = pack(
      chosen.map(({ group, variant }) => ({
        id: group.id,
        natW: typeof variant.natW === 'function' ? variant.natW(scope.context.total) : variant.natW,
        isFixed: variant.isFixed
      })),
      scope.context.total
    );
  const parts = chosen.flatMap((item) => getGroupParts(item, slots[item.group.id], scope));
  const isRebuilt = chosen.length < groups.length || parts.some((part) => part.source.kind === 'empty');
  return getOneLead(parts, isRebuilt).map((part) => ({ ...part, rect: { ...part.rect, y: part.rect.y + top } }));
}

/** The recipe's parts, band by band. */
function getRecipeParts(scope: Scope): Part[] {
  const parts: Part[] = [];
  for (const band of scope.recipe.bands) {
    const top = parts.length ? getBottomOf(parts) + (band.gap ?? LOOK_GUTTER) : 0;
    parts.push(...getBandParts(band.groups, top, scope));
  }
  return parts;
}

/** The layout that always passes: the row's cards as plain boxes, two to a line (an odd last one across), the
 *  same small corners all round. */
function getPlainParts(scope: Scope): Part[] {
  const { recipe, have, context } = scope,
    parts: Part[] = [],
    roles = Object.entries(recipe.roles).filter(
      ([role, fill]) => ('card' in fill || 'zone' in fill) && isThere(have, role)
    );
  roles.forEach(([role, fill], index) => {
    const isLast = index === roles.length - 1,
      isAlone = isLast && index % HALVES === 0,
      width = isAlone ? context.total : Math.round((context.total - LOOK_GUTTER) / HALVES),
      left = index % HALVES === 0 ? 0 : context.total - width;
    parts.push({
      id: role,
      group: 'plain-' + role,
      source:
        'zone' in fill && have[role] === true
          ? { kind: 'zone', zone: fill.zone }
          : getCardSource(have[role] as SlotCard),
      tone: PLAIN_TONE,
      r: LOOK_CORNERS,
      rect: { x: left, y: Math.floor(index / HALVES) * (PLAIN_H + LOOK_GUTTER), w: width, h: PLAIN_H }
    });
  });
  return parts;
}

/** Desktop only (the context has `rowOf`): a seat with no data gives itself to the row's next card with content, the
 *  first card of this row that no seat shows yet, in the row's order (laws 39 and 52). The seats are found in a trial
 *  layout on copies of what a layout uses up; the shape keeps all its seats, a seat no card may take stays empty. */
function giveSeats(scope: Scope): void {
  const { recipe, have, context } = scope,
    { rowOf, sort } = context;
  if (!rowOf) return;
  const next = sort.cards.filter(
    (card) => !sort.used.has(card.id) && (rowOf[String(card.type)] ?? 'needs') === recipe.key
  );
  if (!next.length) return;
  const seats: EmptySeat[] = [],
    trial = { ...context, pool: context.pool.slice(), artPool: context.artPool?.slice() };
  getRecipeParts({ ...scope, context: trial, seats });
  for (const [role, card] of Object.entries(getSeating(seats, next)) as [string, SlotCard][]) {
    have[role] = card;
    sort.used.add(card.id);
  }
}

/** The row a recipe gives for this data. Every row is drawn, whole, with all its groups: a card slot with no data is an
 *  empty card (its header and "Nothing today"), never a missing card and never one blank card for the row; on the
 *  desktop it gives its seat to the row's next card first (giveSeats). */
function getRecipeRow(recipe: Recipe, input: SlotInput, context: RowContext): Row {
  const scope: Scope = { recipe, have: getHave(recipe, input, context), input, context };
  giveSeats(scope);
  // (the matcher's try order: the board recipe, then plain boxes, which pass; a layout that fails a check is not shown.
  // The spare pictures the board took are not given back, the plain boxes hold none. No board recipe has seeded
  // candidates yet: the shape recipes add them.)
  const ids = Object.values(scope.have)
    .map((item) => (item && typeof item === 'object' && 'id' in item ? String(item.id) : ''))
    .filter(Boolean);
  const { parts } = matchLayout(
    [
      { id: 'board', kind: 'board', get: () => getRecipeParts(scope) },
      { id: 'plain', kind: 'plain', get: () => getPlainParts(scope) }
    ],
    {
      ids: [recipe.key, ...ids],
      total: context.total,
      isPass: (tried: Part[]) => !getMatchFaults(tried, context.total).length
    }
  );
  return { key: recipe.key, parts, contentH: getBottomOf(parts), padBottom: recipe.padBottom };
}

if (typeof module !== 'undefined') module.exports = { getRecipeRow, getSlotRect };
