// caps: none
// Tapestry (view): the Tuning page of Behind the scenes: the filing knobs, read from the plugin's settings and saved
// there (merge style, the floors for meaning search and for shared words, how many near notes to look at). Always
// drawn: nothing waits on a program. A value the plugin refuses is named in one line. No picture.
// Tested in Node: tapestry/test/settings/engine-tuning-page.test.js.
const { WH_EN } = require('./engine-board.ts');
const { drawHint, drawBox, drawFieldRow, drawChoiceRow } = require('./page-controls.ts');

const HINT = 'How filing decides. Nothing on Home changes here.';

/** One row: a choice for a choice, a field for a number. A change is saved by key; the page is drawn again. */
function drawTuningRow(tab: any, box: any, spec: { row: any; showErrors: (errors: Record<string, string>) => void }) {
  const { row, showErrors } = spec;
  const save = (value: string) =>
    tab.plugin.saveTuning({ [row.key]: value }).then((result) => {
      const errors = result.errors || {};
      if (Object.keys(errors).length) showErrors(errors);
      else tab.render();
    });
  if (row.kind === 'choice') {
    const choices = row.options.map((option) => ({ value: option, text: option }));
    drawChoiceRow(box, { label: row.label, choices, value: String(row.value), key: 'en-' + row.key, onChange: save });
    return;
  }
  drawFieldRow(box, { label: row.label, value: String(row.value), key: 'en-' + row.key, onChange: save });
}

/** @returns the Tuning page */
function getTuningPage(tab: any) {
  return {
    id: 'tuning',
    title: 'Tuning',
    draw: (body) => {
      drawHint(body, HINT);
      const tuning = body.createDiv({ cls: WH_EN + '-tuning wh-pg-tuning' });
      const problem = body.createDiv({ cls: 'wh-pg-hint ' + WH_EN + '-error' });
      const showErrors = (errors: Record<string, string>) => problem.setText(Object.values(errors).join(' '));
      const box = drawBox(tuning);
      for (const row of tab.plugin.getTuningRows()) drawTuningRow(tab, box, { row, showErrors });
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getTuningPage };
