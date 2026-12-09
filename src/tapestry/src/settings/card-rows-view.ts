// caps: none
// Tapestry (view): the list of Settings > Cards, as the approved mock: one box, one row a card type. A row is the drag
// handle, the card's name, one colour dot and the show switch. The dot opens that row's five colour choices (usual and
// the four tones) in place of the dot and the switch; only the row `openId` names is open. The handle moves the row
// with the drag the Tags list uses (row-drag.ts), by pointer and by ArrowUp / ArrowDown. This file only draws and
// reports; the page (settings-cards.ts) saves.
//   drawCardRows(parent, { rows, tones, openId, focusKey, drawSwitch, onOpen, onClose, onColour, onShow, onOrder })
//     -> the list. `drawSwitch({ row, isOn, label, key, onClick })` draws the page's switch.
// Tested in Node: tapestry/test/settings/card-rows-view.test.js.
const { startRowDrag, stepRow, GRIP_ICON } = require('./row-drag.ts');

const USUAL_LABEL = 'Usual colour';
const USUAL = 'usual';

type Row = { id: string; name: string; colour: string; isShown: boolean };
type Tone = { id: string; name: string };
type ListArgs = {
  rows: Row[];
  tones: Tone[];
  openId: string | null;
  focusKey: string | null;
  drawSwitch: (spec: { row: any; isOn: boolean; label: string; key: string; onClick: () => void }) => any;
  onOpen: (cardId: string) => void;
  onClose: () => void;
  onColour: (cardId: string, colour: string) => void;
  onShow: (cardId: string, isShown: boolean) => void;
  onOrder: (order: string[]) => void;
};

/** One round colour target: a 44 px button holding the 24 px dot (an empty ring is the usual colour). */
function drawDot(parent: any, spec: { colour: string; key: string; label: string; role?: string; isOn?: boolean }) {
  const attr: Record<string, string> = { type: 'button', 'aria-label': spec.label, 'data-k': spec.key };
  if (spec.role) Object.assign(attr, { role: spec.role, 'aria-checked': spec.isOn ? 'true' : 'false' });
  const button = parent.createEl('button', { cls: 'wh-cd-dotbtn' + (spec.isOn ? ' is-on' : ''), attr });
  button.createSpan({ cls: 'wh-cd-dot', attr: { 'data-colour': spec.colour } });
  return button;
}

/** The five choices of one open row. Picking one reports it; Escape closes them. */
function drawChoices(row: any, card: Row, args: ListArgs): void {
  const group = row.createDiv({
    cls: 'wh-cd-choices',
    attr: { role: 'radiogroup', 'aria-label': 'Colour for ' + card.name }
  });
  const options = [{ id: USUAL, name: USUAL_LABEL }, ...args.tones];
  for (const option of options) {
    const button = drawDot(group, {
      colour: option.id,
      key: 'card-col-' + card.id + '-' + option.id,
      label: option.name,
      role: 'radio',
      isOn: option.id === card.colour
    });
    button.addEventListener('click', () => args.onColour(card.id, option.id));
    button.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') args.onClose();
    });
  }
}

/** The dot (the card's colour; it opens the choices) and the show switch. */
function drawClosedEnd(row: any, card: Row, args: ListArgs): void {
  const toneName = args.tones.find((tone) => tone.id === card.colour);
  const label = 'Colour of ' + card.name + ': ' + (toneName ? toneName.name : USUAL_LABEL.toLowerCase());
  const dot = drawDot(row, { colour: card.colour, key: 'card-dot-' + card.id, label });
  dot.setAttribute('aria-expanded', 'false');
  dot.addEventListener('click', () => args.onOpen(card.id));
  args.drawSwitch({
    row,
    isOn: card.isShown,
    label: 'Show ' + card.name,
    key: 'card-show-' + card.id,
    onClick: () => args.onShow(card.id, !card.isShown)
  });
}

function drawRow(list: any, card: Row, args: ListArgs): void {
  const item = list.createEl('li', { cls: 'wh-cd-row', attr: { 'data-card': card.id } });
  const grip = item.createEl('button', {
    cls: 'wh-cd-grip',
    attr: { type: 'button', 'aria-label': 'Move ' + card.name, 'data-k': 'card-grip-' + card.id }
  });
  grip.innerHTML = GRIP_ICON;
  const onChange = (each) => args.onOrder(Array.from<any>(each.children).map((row) => row.getAttribute('data-card')));
  grip.addEventListener('pointerdown', (event) => startRowDrag({ event, list, item, onChange }));
  grip.addEventListener('keydown', (event) => stepRow({ event, list, item, gripSelector: '.wh-cd-grip', onChange }));
  item.createSpan({ cls: 'wh-cd-name', text: card.name });
  if (args.openId === card.id) drawChoices(item, card, args);
  else drawClosedEnd(item, card, args);
}

/** Draws the box of rows into `parent`; the focus goes to `focusKey` when that control is there. @returns the list */
function drawCardRows(parent: any, args: ListArgs): any {
  const list = parent.createEl('ul', {
    cls: 'wh-pg-box wh-cd-list',
    attr: { 'aria-label': 'Card types in the feed, top first' }
  });
  for (const card of args.rows) drawRow(list, card, args);
  const target = args.focusKey ? list.querySelector('[data-k="' + args.focusKey + '"]') : null;
  if (target) target.focus();
  return list;
}

if (typeof module !== 'undefined') module.exports = { drawCardRows };
