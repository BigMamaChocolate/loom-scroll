// caps: none
// Tapestry (view): the one drag of a settings list, used by the Tags list and the Cards list. Rows move by pointer on
// their handle (the row follows the pointer, the rows it passes slide aside, it settles on drop) and by ArrowUp /
// ArrowDown on the focused handle. The list is moved in place (no redraw, so the scroll, the keyboard focus and the
// motions are kept) and the caller is told once the order has changed.
//   startRowDrag({ event, list, item, onChange }) -> pointer down on a handle: holds the row until the pointer lifts
//   stepRow({ event, list, item, gripSelector, onChange }) -> a key on a handle: one place up or down, the handle
//     keeps the focus
// A row is a direct child of `list`; `onChange(list)` is called after a drop that changed the order and after a step.
// The classes it sets (is-lifted on the row, is-dropping on the list) are styled by each list's own CSS.
// Tested in Node through the lists that use it: tapestry/test/settings/settings-feed-tags.test.js and
// card-rows-view.test.js (the order rules: tag-order-rules.test.js).
const { getMovedOrder, getDropIndex, getShiftOf, getStepIndex } = require('./tag-order-rules.ts');
const { isReducedMotion } = require('../home/home-constants.ts');

const KEY_STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
const LIFT_SCALE = 1.02;
const HALF = 2;
const MAIN_BUTTON = 0;
const DRAG_EVENTS = ['pointermove', 'pointerup', 'pointercancel'];
const GRIP_ICON =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">' +
  '<circle cx="9" cy="6" r="1.6"></circle><circle cx="15" cy="6" r="1.6"></circle>' +
  '<circle cx="9" cy="12" r="1.6"></circle><circle cx="15" cy="12" r="1.6"></circle>' +
  '<circle cx="9" cy="18" r="1.6"></circle><circle cx="15" cy="18" r="1.6"></circle></svg>';

type Drag = {
  list: any;
  item: any;
  rows: any[];
  from: number;
  dest: number;
  mids: number[];
  startY: number;
  height: number;
};
type DragArgs = { event: any; list: any; item: any; onChange: (list: any) => void };
type StepArgs = DragArgs & { gripSelector: string };

const setTransform = (element: any, value: string) => element.style.setProperty('transform', value);

/** ArrowUp / ArrowDown on the handle: one place, the handle keeps the focus. */
function stepRow({ event, list, item, gripSelector, onChange }: StepArgs): void {
  const step = KEY_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const rows = Array.from<any>(list.children),
    from = rows.indexOf(item),
    dest = getStepIndex({ from, step, count: rows.length });
  if (dest === from) return;
  for (const row of getMovedOrder(rows, from, dest)) list.appendChild(row);
  const grip = item.querySelector(gripSelector);
  if (grip) grip.focus();
  onChange(list);
}

function moveRowDrag({ drag, pointerY }: { drag: Drag; pointerY: number }): void {
  Object.assign(drag, { dest: getDropIndex({ pointerY, mids: drag.mids, from: drag.from }) });
  const lift = isReducedMotion() ? '' : ' scale(' + LIFT_SCALE + ')';
  setTransform(drag.item, 'translateY(' + (pointerY - drag.startY) + 'px)' + lift);
  drag.rows.forEach((row, index) => {
    if (index === drag.from) return;
    const shift = getShiftOf({ index, from: drag.from, dest: drag.dest, height: drag.height });
    setTransform(row, shift ? 'translateY(' + shift + 'px)' : '');
  });
}

// The pointer lifted: the rows are put in the new order, and the held row eases from where it was let go into its
// place (the others are already there).
function dropRowDrag(drag: Drag, onChange: (list: any) => void): void {
  const { list, item, rows } = drag;
  const letGoTop = item.getBoundingClientRect().top;
  list.classList.add('is-dropping');
  for (const row of rows) setTransform(row, '');
  item.classList.remove('is-lifted');
  for (const row of getMovedOrder(rows, drag.from, drag.dest)) list.appendChild(row);
  if (!isReducedMotion()) {
    const back = letGoTop - item.getBoundingClientRect().top;
    setTransform(item, 'translateY(' + back + 'px) scale(' + LIFT_SCALE + ')');
  }
  void item.offsetHeight; // (the start is settled before the transition is switched on)
  list.classList.remove('is-dropping');
  setTransform(item, '');
  if (drag.dest !== drag.from) onChange(list);
}

/** Pointer down on the handle: the row is held (it follows the pointer, the others slide aside) until it lifts. */
function startRowDrag({ event, list, item, onChange }: DragArgs): void {
  if (typeof event.button === 'number' && event.button !== MAIN_BUTTON) return;
  if (event.preventDefault) event.preventDefault();
  const grip = event.currentTarget,
    rows = Array.from<any>(list.children),
    rects = rows.map((row) => row.getBoundingClientRect()),
    from = rows.indexOf(item);
  const drag: Drag = {
    list,
    item,
    rows,
    from,
    dest: from,
    mids: rects.map((rect) => rect.top + rect.height / HALF),
    startY: event.clientY,
    height: rects[from].height
  };
  if (grip.setPointerCapture) grip.setPointerCapture(event.pointerId);
  item.classList.add('is-lifted');
  const move = (each) => moveRowDrag({ drag, pointerY: each.clientY });
  const end = () => {
    for (const name of DRAG_EVENTS) grip.removeEventListener(name, listeners[name]);
    dropRowDrag(drag, onChange);
  };
  const listeners = { pointermove: move, pointerup: end, pointercancel: end };
  for (const name of DRAG_EVENTS) grip.addEventListener(name, listeners[name]);
}

if (typeof module !== 'undefined') module.exports = { startRowDrag, stepRow, GRIP_ICON };
