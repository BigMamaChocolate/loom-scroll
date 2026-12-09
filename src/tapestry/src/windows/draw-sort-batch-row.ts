// caps: none
// One row of the "Sort old screenshots" page, as the approved mock (layout B, a card): two lines of the text, the kind
// chip and the topic chips, then Home's one button row: File and Skip (the chosen one solid) and the round "…" with
// Trash under it (a card set to Trash shows a "Trash" label pill and the struck line). Draws only; the page owns the
// state.
// drawBatchRow(parent, row, handlers) -> { card, kindChip, addChip }
//   handlers = { kind, addTopic, removeTopic(name), choose(choice), nameRow?, isBlocked? }: nameRow is the name field's
//   element (put between the chips and the pills); isBlocked = a chip must be tapped first, so File is off and Skip on
//   row = the row of sort-batch-rows. A row that cannot be filed gets the dashed "out" File pill and a hint.
// getKindLabel(kind) -> the kind with a capital letter. Tested in test/windows/draw-sort-batch-row.test.js
const { getRowCanFile } = require('../../../shuttle/src/home/sort-batch-rows.ts');
const { drawMoreMenu } = require('./draw-more-menu.ts');

const MAX_TOPICS = 2;
const NEEDS_TAG_HINT = 'Pick a kind or a topic to file this one.';
const ACTS: { choice: string; label: string }[] = [
  { choice: 'file', label: 'File' },
  { choice: 'skip', label: 'Skip' }
];

const getKindLabel = (kind: string): string => kind.charAt(0).toUpperCase() + kind.slice(1);

interface RowHandlers {
  kind: () => void;
  addTopic: () => void;
  removeTopic: (name: string) => void;
  choose: (choice: string) => void;
  nameRow?: any;
  isBlocked?: boolean;
}

function drawLine(card: any, row: any, handlers: RowHandlers): void {
  if (row.choice === 'trash') card.createSpan({ cls: 'lp-batch-label', text: 'Trash' });
  const text = card.createDiv({ cls: 'lp-batch-text' });
  const isSkipped = row.choice === 'skip' || (row.choice === 'file' && !!handlers.isBlocked);
  const state = row.choice === 'trash' ? ' is-out' : isSkipped ? ' is-skip' : '';
  text.createDiv({ cls: 'lp-batch-line' + state, text: row.line });
  if (!getRowCanFile(row)) text.createDiv({ cls: 'lp-batch-hint', text: NEEDS_TAG_HINT });
}

function drawChips(card: any, row: any, handlers: RowHandlers) {
  const chips = card.createDiv({ cls: 'lp-batch-chips' });
  const kindChip = chips.createEl('button', { cls: 'lp-batch-kind', text: `${getKindLabel(row.kind)} ▾` });
  kindChip.addEventListener('click', () => handlers.kind());
  for (const topic of row.topics) {
    const chip = chips.createEl('button', {
      cls: 'lp-batch-topic',
      text: `${topic} ×`,
      attr: { title: 'Remove this topic' }
    });
    chip.addEventListener('click', () => handlers.removeTopic(topic));
  }
  let addChip = null;
  if (row.topics.length < MAX_TOPICS) {
    addChip = chips.createEl('button', { cls: 'lp-batch-topic', text: '+ topic', attr: { title: 'Add a topic' } });
    addChip.addEventListener('click', () => handlers.addTopic());
  }
  return { kindChip, addChip };
}

function drawActs(card: any, row: any, handlers: RowHandlers): void {
  const isBlocked = !!handlers.isBlocked;
  const shown = isBlocked && row.choice === 'file' ? 'skip' : row.choice;
  const acts = card.createDiv({ cls: 'lp-batch-acts' });
  for (const { choice, label } of ACTS) {
    const isOff = choice === 'file' && (!getRowCanFile(row) || isBlocked);
    const cls = `lp-batch-act${shown === choice ? ' is-on' : ''}${isOff ? ' is-off' : ''}`;
    const pill = acts.createEl('button', { cls, text: label, attr: { 'data-act': choice } });
    pill.addEventListener('click', () => handlers.choose(choice));
  }
  drawMoreMenu(acts, [
    { label: 'Trash', run: () => handlers.choose('trash'), cls: 'lp-batch-trash', attr: { 'data-act': 'trash' } }
  ]);
}

function drawBatchRow(parent: any, row: any, handlers: RowHandlers) {
  const card = parent.createDiv({ cls: 'lp-batch-row' });
  drawLine(card, row, handlers);
  const chips = drawChips(card, row, handlers);
  if (handlers.nameRow) card.appendChild(handlers.nameRow);
  drawActs(card, row, handlers);
  return { card, ...chips };
}

if (typeof module !== 'undefined') module.exports = { drawBatchRow, getKindLabel };
