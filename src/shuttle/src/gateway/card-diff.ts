// caps: none
// Shuttle (view-model): what changed between the cards on screen and a new build of them, compared by id and by note
// paths.
// loomCardDiff(shown, fresh, changed) -> { update: [card], fold: [id], waiting: [card] }
//   shown = the cards as drawn fresh = the cards from a new build changed = note paths that were edited, renamed or
//   deleted
//   update  = same id, and one of its paths changed: redraw that card in place
//   fold    = drawn, but the new build no longer has it: fold it away
//   waiting = not drawn yet: it waits until the page is back at the top (the shown order is never touched)
// channels.ts sends it as added/updated/removed.
/**
 * @param {{ id: string, paths?: string[] }[] | undefined} shown
 * @param {{ id: string, paths?: string[] }[] | undefined} fresh
 * @param {string[] | undefined} changed
 */
function getLoomCardDiff(shown, fresh, changed) {
  const gone = new Set(changed || []);
  const now = new Map((fresh || []).map((card) => [card.id, card]));
  const have = new Set((shown || []).map((card) => card.id));
  const getTouched = (card) => (card.paths || []).some((path) => gone.has(path));
  const plan = { update: [], fold: [], waiting: [] };
  for (const card of shown || []) {
    const newer = now.get(card.id);
    if (!newer) plan.fold.push(card.id);
    else if (getTouched(newer) || getTouched(card)) plan.update.push(newer);
  }
  for (const card of fresh || []) if (!have.has(card.id)) plan.waiting.push(card);
  return plan;
}

if (typeof module !== 'undefined') module.exports = { getLoomCardDiff };
