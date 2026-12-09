// caps: none
// Tapestry (view): a row in a box with a switch on its right, in the look of the list-and-pages frame. The tab draws
// the switch itself (its switchBtn); a page hands in the words, the state, the key and what a click does.
// Tested in Node: tapestry/test/settings/switch-row.test.js.
const { drawLineRow } = require('./page-controls.ts');

type SwitchRow = { label: string; isOn: boolean; key: string; onToggle: () => void };

/** @returns the switch button */
function drawSwitchRow(tab: any, box: any, spec: SwitchRow): any {
  const row = drawLineRow(box, spec.label);
  return tab.switchBtn(row, { isOn: spec.isOn, label: spec.label, key: spec.key, onClick: spec.onToggle });
}

if (typeof module !== 'undefined') module.exports = { drawSwitchRow };
