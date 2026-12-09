// caps: none
// Tapestry (view): the plain controls a settings page is built from, in the look of the list-and-pages frame: one hint
// line, numbered steps, a box of rows, a field row, a choice row and a line of buttons (at most one solid). No page
// knowledge here; a page hands in words and functions. Tested in Node: tapestry/test/settings/page-controls.test.js.

type FieldRow = {
  label: string;
  value: string;
  key: string;
  placeholder?: string;
  type?: string;
  onChange: (text: string) => void;
};
type Choice = { value: string; text: string; isDisabled?: boolean };
type ChoiceRow = { label: string; choices: Choice[]; value: string; key: string; onChange: (value: string) => void };
type ButtonSpec = { label: string; key: string; isSolid?: boolean; onClick: (event?: any) => void };

/** One short line of help under a page's title. */
function drawHint(parent: any, text: string): any {
  return parent.createDiv({ cls: 'wh-pg-hint', text });
}

/** Numbered steps, one short line each. */
function drawSteps(parent: any, lines: string[]): any {
  const list = parent.createEl('ol', { cls: 'wh-pg-steps' });
  for (const line of lines) list.createEl('li', { text: line });
  return list;
}

/** A box that holds related rows. */
function drawBox(parent: any): any {
  return parent.createDiv({ cls: 'wh-pg-box' });
}

const LISTED = new WeakMap<object, string>(); // each choice list's options as last drawn

/** Draws a choice list's options into the select (a greyed one for isDisabled); a list that is already drawn stays. */
function setChoiceOptions(select: any, choices: Choice[]): void {
  const listed = choices.map((choice) => [choice.value, choice.text, !!choice.isDisabled].join('|')).join('~');
  if (LISTED.get(select) === listed) return;
  LISTED.set(select, listed);
  select.empty();
  for (const choice of choices) {
    const attr: Record<string, string> = { value: choice.value };
    if (choice.isDisabled) attr.disabled = 'disabled';
    select.createEl('option', { text: choice.text, attr });
  }
}

/** A row in a box: its name on the left; the caller adds the control on the right. */
function drawLineRow(box: any, label: string): any {
  const row = box.createDiv({ cls: 'wh-pg-line' });
  row.createSpan({ cls: 'wh-pg-name', text: label });
  return row;
}

/** A row with a text field on the right. @returns the input */
function drawFieldRow(box: any, spec: FieldRow): any {
  const row = drawLineRow(box, spec.label);
  row.addClass('wh-pg-has-field'); // (the line is marked: css reads it, no :has)
  const input = row.createEl('input', {
    cls: 'wh-pg-field',
    attr: {
      type: spec.type || 'text',
      placeholder: spec.placeholder || '',
      'aria-label': spec.label,
      'data-k': spec.key
    }
  });
  input.value = spec.value;
  input.addEventListener('change', () => spec.onChange(input.value));
  return input;
}

/** A row with a choice list on the right. @returns the select */
function drawChoiceRow(box: any, spec: ChoiceRow): any {
  const row = drawLineRow(box, spec.label);
  row.addClass('wh-pg-has-field'); // (the line is marked: css reads it, no :has)
  const select = row.createEl('select', { cls: 'wh-pg-field', attr: { 'aria-label': spec.label, 'data-k': spec.key } });
  setChoiceOptions(select, spec.choices);
  select.value = spec.value;
  select.addEventListener('change', () => spec.onChange(select.value));
  return select;
}

/** One line of buttons (outline, or solid when isSolid). @returns the line */
function drawButtons(parent: any, specs: ButtonSpec[]): any {
  const line = parent.createDiv({ cls: 'wh-pg-btns' });
  for (const spec of specs) {
    const button = line.createEl('button', {
      cls: 'wh-pg-btn' + (spec.isSolid ? ' is-solid' : ''),
      text: spec.label,
      attr: { type: 'button', 'data-k': spec.key }
    });
    button.addEventListener('click', spec.onClick);
  }
  return line;
}

type TapRow = { label: string; key: string; onTap: () => void };

/** A box of plain rows you tap to do something (not buttons): each is a row of the Folders / Tuning look, the name
 *  on the left and nothing else, one tap runs it. @returns the box */
function drawTapRows(parent: any, specs: TapRow[]): any {
  const box = drawBox(parent);
  for (const spec of specs) {
    const row = box.createEl('button', { cls: 'wh-pg-row', attr: { type: 'button', 'data-k': spec.key } });
    row.createSpan({ cls: 'wh-pg-name', text: spec.label });
    row.addEventListener('click', spec.onTap);
  }
  return box;
}

if (typeof module !== 'undefined')
  module.exports = {
    drawTapRows,
    drawHint,
    drawSteps,
    drawBox,
    drawLineRow,
    drawFieldRow,
    drawChoiceRow,
    setChoiceOptions,
    drawButtons
  };
