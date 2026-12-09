// caps: none
// Tapestry (pure): a closing card (home-card-close.ts) whose view closes mid-fold. The view stops every pending
// closing (stop), and a stopped closing never resolves its `done`, so whoever awaited it would never store the
// decision. getClosingSettled(closing) gives a promise that goes on when the closing is done OR stopped; the card's
// put-away then still saves. Call it once, right after the closing starts. Tested in Node:
// tapestry/test/home/home-card-close.test.js.

type Stoppable = { done: Promise<void>; stop: () => void };
type Closing = Stoppable & { cancel: () => void };
type View = {
  isClosing: boolean;
  isOpen: () => boolean;
  apply: () => unknown;
  flip: (draw: () => unknown) => Promise<unknown>;
};

/** Resolves when the closing is done or stopped, whichever comes first. */
function getClosingSettled(closing: Stoppable): Promise<void> {
  const stop = closing.stop;
  let release: () => void = () => {};
  const stopped = new Promise<void>((resolve) => {
    release = resolve;
  });
  Object.assign(closing, {
    stop: () => {
      stop();
      release();
    }
  });
  return Promise.race([closing.done, stopped]);
}

/** The act's outcome; an act that throws first brings its folding card back (closing may be missing). */
async function getOutcomeOrCancel<T>(
  closing: Pick<Closing, 'cancel'> | null | undefined,
  run: () => Promise<T>
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    closing?.cancel();
    throw error;
  }
}

/** After the act: a card that does not close is brought back and the outcome applied; a closing one waits for its fold
 * (done or stopped), then the outcome is applied, sliding the cards below only while the view is still open. */
async function finishClosing(
  closing: Closing | null | undefined,
  settled: Promise<void> | null | undefined,
  view: View
) {
  if (closing && !view.isClosing) closing.cancel();
  if (!closing || !view.isClosing) return view.apply();
  await settled;
  if (view.isOpen()) await view.flip(view.apply);
  else view.apply();
}

/** Stores a put-away and then draws what follows. A refused save says so (notify) and leaves this card no Undo (a later
 * card's step is left alone); a failure while drawing is logged, never taken for a failed save. */
function savePutAway(
  view: any,
  card: any,
  options: { how?: string; isNextWanted?: boolean; notify: (words: string) => void }
) {
  const { how, isNextWanted, notify } = options;
  const handleRefusal = () => {
    notify('Could not be saved, it may come back.');
    if (view.lastAway === card.id) Object.assign(view, { lastAway: null });
    if (view.lastAwayNext === card) Object.assign(view, { lastAwayNext: null });
    if (view.rest !== null) view.drawFeed();
  };
  const handleStored = (result: any) => {
    if (result && result.tide) Object.assign(view, { lastAway: null }); // (Later on a tide card is tide memory)
    if (view.rest === null) return; // (the view closed: the decision is stored, nothing is drawn)
    if (isNextWanted) view.showNextCard(card);
    else if (!view.lastAway) view.drawFeed();
  };
  Promise.resolve(view.plugin.home.putAway(card.id, how))
    .then(handleStored, handleRefusal)
    .catch((error) => console.error('Loom: drawing after a put-away failed', error));
}

if (typeof module !== 'undefined')
  module.exports = { getClosingSettled, getOutcomeOrCancel, finishClosing, savePutAway };
