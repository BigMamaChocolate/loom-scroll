// caps: none
// Tapestry (view): the phone hero's slot rolls. A changed clock digit, the date line and the greeting's second word
// roll: the old text leaves upward and the new arrives from below, cut off at its own line. The text in the page is
// always the NEW text (so a reader, a test and the layout see the final state); while a roll plays, `is-rolling` hides
// that text and the piece holds two EMPTY windows (an old one and a new one, each a fixed box with overflow hidden
// whose padding box is the line): the css (home-micro-phone.css) draws the old and the new letters from their
// data-letter with each window's ::before, moved by transform. The windows go with the mark. The clock is cells, one
// per character, each a fixed place (tabular figures), so nothing shifts sideways. What rolls is decided by
// home-roll-plan.ts.
// Tested in Node: tapestry/test/home/home-roll-view.test.js.
const { getClockRolls, getLineRoll } = require('./home-roll-plan.ts');
const { startTimeout } = require('../pieces/owned-timers.ts');

/** How long `is-rolling` stays on: the longest roll (the greeting's 450 ms) plus a margin. */
const ROLL_CLEAR_MS = 600;

/** Marks `piece` as rolling from `change.from` to `change.next` and gives it the two windows (empty spans, the old and
 * the new letters in data-letter); the mark and the windows come off when the roll is over (or the owner closes). */
function startRoll(piece: any, change: { from: string; next: string }, owner?: object): void {
  piece.setAttr('data-from', change.from);
  piece.setAttr('data-to', change.next);
  piece.addClass('is-rolling');
  const windows = [
    piece.createSpan({ cls: 'wh-roll-win wh-roll-out', attr: { 'data-letter': change.from } }),
    piece.createSpan({ cls: 'wh-roll-win wh-roll-in', attr: { 'data-letter': change.next } })
  ];
  startTimeout(
    owner as any,
    () => {
      piece.removeClass('is-rolling');
      windows.forEach((win) => win.remove());
    },
    ROLL_CLEAR_MS
  );
}

/**
 * The two draws of the clock and the lines, for a view: a roll's mark comes off by a timer that stops when the
 * `owner` view closes (none: a plain timer). `drawClockCells` draws the clock as one cell per character in
 * `holder`; `before` is the text drawn last (null: the first draw, or motion is still), and only the cells that
 * changed roll. `rollLine` sets the line's text and, when it was something else before (`before` is null on the first
 * draw), rolls it.
 */
function makeRoller(owner?: object) {
  return {
    drawClockCells(holder: any, text: string, before: string | null): void {
      const rolls = new Map<number, string>(getClockRolls(before, text).map((roll: any) => [roll.index, roll.from]));
      holder.empty();
      Array.from(text).forEach((char, index) => {
        const cell = holder.createSpan({ cls: char === ':' ? 'wh-ck-cell wh-ck-colon' : 'wh-ck-cell', text: char });
        if (rolls.has(index)) startRoll(cell, { from: rolls.get(index), next: char }, owner);
      });
    },
    rollLine(line: any, text: string, before: string | null): void {
      line.setText(text);
      if (getLineRoll(before, text)) startRoll(line, { from: before, next: text }, owner);
    }
  };
}

const { drawClockCells, rollLine } = makeRoller();

if (typeof module !== 'undefined') module.exports = { drawClockCells, rollLine, makeRoller, ROLL_CLEAR_MS };
