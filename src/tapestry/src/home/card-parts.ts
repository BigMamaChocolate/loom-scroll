// caps: none
// (no export statement here: an export type would make the bundler read this file as an ES module)
// Tapestry (view): the card's part vocabulary and the one dispatcher. A generic card is drawn by walking a short,
// ordered list of parts; each part calls the view method that draws it and draws only when its data is on the card.
// A part never asks the card's type: the few type conditions (contradiction, quote) are worked out once by the
// caller and arrive in the context; the part list and the fields a part reads come from the card's record.
// 'rows' draws the ring lines of a card whose record names a rows field (the Todos card); 'picture' is named here for
// the records that come later, and the generic card draws nothing for either.
// Tested in Node: tapestry/test/home/card-parts.test.js.

/** The twelve shared parts, in the order of the vocabulary (a test counts them). */
const PART_NAMES = [
  'label',
  'title',
  'word',
  'quote',
  'pair',
  'list',
  'text',
  'sub',
  'rows',
  'picture',
  'actions',
  'thoughts'
] as const;
type PartName = (typeof PART_NAMES)[number];

/** The parts only one kind of card has, drawn by that card's own code (a frozen list of three). */
const OWN_PARTS = ['shot-trim', 'review-menu', 'life-line'] as const;
type OwnPart = (typeof OWN_PARTS)[number];

/** What a part may need besides the card: the label read for it, and the look flags worked out by the caller. */
type PartContext = { lab: any; isContra: boolean; isQuote: boolean; fields: Record<string, string[]> };

const { setAct } = require('./home-acts.ts');
const { MOST_TODOS } = require('../../../shuttle/src/home/open-todos.ts');

/** A card shows at most this many action buttons. */
const MAX_ACTIONS = 3;

/** What a card with no record of its own draws: today's order (the head, the title, the body, the buttons). */
const DEFAULT_PARTS: PartName[] = ['label', 'title', 'quote', 'pair', 'list', 'text', 'sub', 'actions', 'thoughts'];

/** What a zone or a placeholder text card draws: the head, the title and the text, and no buttons (the view puts its
 *  own button row under it). */
const TEXT_PARTS: PartName[] = ['label', 'title', 'text'];

/** What the dispatcher is given: the view, the card's element, the card, and the context. */
type PartTarget = { view: any; element: any; card: any; context: PartContext };
/** What one part is given: the target and the button row once the 'actions' part has made it. A part that makes the
 *  row returns it. */
type PartCall = PartTarget & { acts?: any };
type PartDrawer = (call: PartCall) => any;

/** The body parts all go through the view's one body method, told which one is wanted. */
const drawBodyPart =
  (part: string): PartDrawer =>
  ({ view, element, card, context }) =>
    view.drawCardBody(element, card, { isContra: context.isContra, isQuote: context.isQuote, part });

/** The button row: the card's own buttons (AI Off: one that carries a question for Ask is not drawn), then Ask now. */
const drawActionsPart: PartDrawer = ({ view, element, card }) => {
  const acts = element.createDiv({ cls: 'wh-actions wh-push' });
  const shown = (card.actions || []).filter((act: any) => !(view.plugin.noAsk && act.question));
  for (const act of shown.slice(0, MAX_ACTIONS)) view.drawCardAction(acts, card, act);
  view.drawAskNow(acts, card);
  return acts;
};

/** The ring lines of a card whose record names a rows field: a list of lines, each a ring button that ticks the line
 *  (the card and the line's place go to actTickTodo) and the line's words. A card whose record names none draws
 *  nothing. */
const drawRowsPart: PartDrawer = ({ element, card, context }) => {
  const names = context.fields?.rows;
  if (!names) return undefined;
  const items: any[] = names.map((name) => card[name]).find(Boolean) || [];
  const list = element.createDiv({ cls: 'wh-todos-list' });
  for (const item of items.slice(0, MOST_TODOS)) {
    const line = list.createDiv({ cls: 'wh-todos-row' });
    const ring = line.createEl('button', { cls: 'wh-todos-ring', attr: { type: 'button' } });
    ring.createSpan({ cls: 'wh-todos-ring-mark' });
    setAct(ring, 'click', { do: 'actTickTodo', args: { card, place: item.place } });
    line.createDiv({ cls: 'wh-todos-words', text: item.text });
  }
  return undefined;
};

const DRAWERS: Record<PartName, PartDrawer> = {
  label: ({ view, element, card, context }) => view.drawCardHead(element, card, !context.isContra && !context.isQuote),
  title: ({ view, element, card, context }) =>
    view.drawCardTitle(element, card, { lab: context.lab, isContra: context.isContra }),
  word: ({ view, element, card, context }) =>
    view.drawWordTitle(element, card, { lab: context.lab, fields: context.fields.word || [] }),
  quote: drawBodyPart('quote'),
  pair: drawBodyPart('pair'),
  list: drawBodyPart('list'),
  text: drawBodyPart('text'),
  sub: drawBodyPart('sub'),
  rows: drawRowsPart,
  picture: () => undefined, // (a picture card is drawn by drawPicture, before any parts)
  actions: drawActionsPart,
  thoughts: ({ view, card, acts }) => {
    if (acts) view.drawNoteButton(acts, card);
  }
};

/** Draws `parts` of the target's card into its element, in order. Only the 'actions' part makes
 *  the button row. Once it is there it is closed with the quiet Later and Never and split to the desktop's one row,
 *  the last things the row gets. */
function drawParts(target: PartTarget, parts: PartName[] = DEFAULT_PARTS): void {
  let acts: any;
  for (const part of parts) {
    const made = DRAWERS[part]({ ...target, acts });
    if (part === 'actions') acts = made || acts;
  }
  if (!acts) return;
  target.view.drawQuietButtons(target.element, acts, target.card);
  target.view.drawOneRow(target.element, acts, target.card);
}

if (typeof module !== 'undefined') module.exports = { PART_NAMES, OWN_PARTS, DEFAULT_PARTS, TEXT_PARTS, drawParts };
