// caps: none
// Tapestry (view): Home: a picture that is still loading (from the internet, or its small copy still being made) is
// marked data-pic-loading from its first draw, so css holds a still block in its place (home-look.css); the feed's
// load listener takes the mark off (releasePicture). If the picture has not arrived after PICTURE_WAIT_MS, it gets the
// same error event a failed load gets, so the acts that exist today run (a stand-in takes the next picture of its
// pool, a card's own picture falls back: home-art-retry.ts, home-look-acts.ts). The wait counts from the moment the
// picture is on screen (a lazy picture far down the page has not started loading, so it is not slow), and starts again
// after an error (a fallback that is itself slow is judged the same way), at most MAX_ROUNDS times.
// holdPicture(img, { waitMs, owner }) and releasePicture(img). Every picture is held and fades in on its first
// appearance, however fast it loads; hasPictureShown(owner, src) tells a redraw of the same view that a picture was
// already shown on screen, so it is not held again (it stays shown). The mark only gives a flat fill; the fade is css.
// Tested in Node: tapestry/test/home/home-picture-wait.test.js, home-picture-wait-fallback.test.js.

const { startTimeout, stopTimeout } = require('../pieces/owned-timers.ts');
const { markFadeHost } = require('./home-fade-host.ts');

/** The view the wait stops with (its close ends the wait; none: a plain timer). */
type Owner = { register: (clear: () => void) => unknown };

/** The attribute css reads to show the block. */
const LOADING_ATTR = 'data-pic-loading';
/** The attribute a just-arrived picture carries while it fades in (phone css). */
const FADE_ATTR = 'data-pic-fade';
/** How long a picture may load before it is treated as failed. */
const PICTURE_WAIT_MS = 8000;
const MAX_ROUNDS = 4;
/** How long a picture released on a timeout waits for its decode before it is shown anyway. */
const DECODE_GRACE_MS = 1500;

type WaitImg = {
  getAttribute?: (name: string) => string | null;
  isConnected?: boolean;
  setAttribute: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
  hasAttribute?: (name: string) => boolean;
  addEventListener?: (name: string, run: (event?: unknown) => void, options?: AddEventListenerOptions) => void;
  dispatchEvent?: (event: Event) => boolean;
  decode?: () => Promise<void>;
};

/** Whether the picture is still on the page (a test image has no such flag). */
const isOnPage = (img: WaitImg): boolean => img.isConnected !== false;

/** Whether the browser can tell when this picture is on screen (a real element; not a Node test's stand-in). */
const canWatchView = (img: WaitImg): boolean =>
  typeof IntersectionObserver === 'function' && typeof Element !== 'undefined' && img instanceof Element;

const timers = new WeakMap<object, ReturnType<typeof setTimeout>>();
const owners = new WeakMap<object, Owner | undefined>(); // (whose timer each wait is, so stopping it tells that owner)
const watchers = new WeakMap<object, IntersectionObserver>();
const rounds = new WeakMap<object, number>(); // (the round each picture's wait is in: a swap's wait carries on from it)
const holdEvents = new WeakMap<object, unknown>(); // (the event being handled when the picture was last held)
const decodes = new WeakMap<object, symbol>(); // (the decode each picture waits for: a newer hold ends it)

/** Stop the wait and the watch for the picture's turn on screen. */
function stopWaiting(img: WaitImg) {
  stopTimeout(owners.get(img), timers.get(img));
  timers.delete(img);
  owners.delete(img);
  watchers.get(img)?.disconnect();
  watchers.delete(img);
}

/** The wait itself: after waitMs the picture gets the error a failed load gets, and the wait goes on. */
function startWait(
  img: WaitImg,
  { waitMs, round, owner, isGentle }: { waitMs: number; round: number; owner?: Owner; isGentle?: boolean }
) {
  const timer = startTimeout(
    owner,
    () => {
      timers.delete(img);
      if (!isOnPage(img)) return;
      // (a picture routed by showPicture has not failed because it is slow: it is shown when it arrives, no error acts)
      if (isGentle) return releasePicture(img, { isForced: true });
      img.dispatchEvent?.(new Event('error'));
      // (an act that held the picture again (a swap) has started its own wait: it is not doubled)
      const isReheld = timers.has(img) || watchers.has(img);
      if (round < MAX_ROUNDS && isOnPage(img) && !isReheld)
        startWait(img, { waitMs, round: round + 1, owner, isGentle });
    },
    waitMs
  );
  (timer as { unref?: () => void }).unref?.(); // (a Node test must not wait for it)
  timers.set(img, timer);
  owners.set(img, owner);
  rounds.set(img, round);
}

/** Mark `img` as loading and start the wait (see the file note). */
function holdPicture(
  img: WaitImg,
  {
    waitMs = PICTURE_WAIT_MS,
    owner,
    isGentle = false,
    isCarried = false
  }: { waitMs?: number; owner?: Owner; isGentle?: boolean; isCarried?: boolean } = {}
) {
  img.setAttribute(LOADING_ATTR, 'true');
  if (owner) ownerOfImg.set(img, owner);
  stopWaiting(img);
  decodes.delete(img);
  holdEvents.set(img, (globalThis as { event?: unknown }).event);
  // (a swap's wait goes on counting from the wait it replaces; past MAX_ROUNDS it only releases)
  const round = isCarried ? (rounds.get(img) ?? 0) + 1 : 1;
  if (!isCarried) rounds.delete(img);
  const isLast = round > MAX_ROUNDS;
  if (typeof img.dispatchEvent !== 'function') return;
  if (!canWatchView(img)) return startWait(img, { waitMs, round, owner, isGentle: isGentle || isLast });
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    watchers.delete(img);
    startWait(img, { waitMs, round, owner, isGentle: isGentle || isLast });
  });
  watcher.observe(img as unknown as Element);
  watchers.set(img, watcher);
}

/** The pictures each view has already shown (faded in once, on screen), by the src they were set with. The feed is
 * redrawn in place often (settings closed, a width crossing, a note changed): a picture of the replaced feed that was
 * on screen is not held again, so it stays shown. A first appearance (first draw, scrolled into view, a new url, a src
 * swap) is never in it, so it always decodes and fades. Capped. */
const SHOWN_CAP = 2000;
const shownByOwner = new WeakMap<object, Set<string>>();
const ownerOfImg = new WeakMap<object, object>(); // (the view each held picture belongs to)

/** Remember that this picture is on screen (its view's next draw keeps it shown). */
function rememberShown(img: WaitImg) {
  const owner = ownerOfImg.get(img);
  const src = img.getAttribute?.('src');
  if (!owner || !src) return;
  const shown = shownByOwner.get(owner) ?? new Set<string>();
  shown.delete(src);
  shown.add(src);
  if (shown.size > SHOWN_CAP) shown.delete(shown.values().next().value as string);
  shownByOwner.set(owner, shown);
}

/** Whether this view has already shown a picture set with this src (a redraw keeps it shown). */
const hasPictureShown = (owner: object | undefined, src: string | null | undefined): boolean =>
  !!owner && !!src && !!shownByOwner.get(owner)?.has(src);

/** Whether the picture is already drawn (its file is in: a remembered or cached one): no load event is waited for. */
const isPicturePainted = (img: WaitImg): boolean => {
  const shown = img as unknown as Record<string, unknown>;
  return shown.complete === true && Number(shown.naturalWidth) > 0;
};

/** Run `run` once the picture is decoded, so it is never painted half-drawn (a failed decode runs it too: the error
 * acts handle a broken picture). A picture with no decode() (a Node test's stand-in) runs it at once. A newer hold
 * ends it. */
function runWhenDecoded(img: WaitImg, run: () => void, graceMs?: number) {
  if (typeof img.decode !== 'function') return run();
  const token = Symbol('decode');
  decodes.set(img, token);
  const resume = () => {
    if (decodes.get(img) !== token) return;
    decodes.delete(img);
    run();
  };
  Promise.resolve(img.decode()).then(resume, resume);
  // (a decode of a load that never comes ends after the grace: the picture is shown rather than hidden for good)
  if (graceMs) (setTimeout(resume, graceMs) as { unref?: () => void }).unref?.();
}

/** The fade starts (the mark goes when it ends). */
function startFade(img: WaitImg) {
  img.setAttribute(FADE_ATTR, 'true');
  markFadeHost(img);
  rememberShown(img);
  img.addEventListener?.(
    'animationend',
    () => {
      img.removeAttribute?.(FADE_ATTR);
      markFadeHost(img);
    },
    { once: true }
  );
}

/** The picture arrived (or left the page): no block, no wait. A picture that was held (it came from the internet or
 * its small copy was made just now) fades in (the phone's css reads FADE_ATTR: opacity only; the mark goes when the
 * fade ends). A lazy picture often arrives well before it is scrolled to, so one that is off screen waits invisible
 * (FADE_ATTR 'pending', its frame still wearing the block) and fades when it comes on screen: the fade is seen. A
 * picture that was never held (already painted) is not marked, so it does not flash. */
function releasePicture(img: WaitImg, { isForced = false }: { isForced?: boolean } = {}) {
  stopWaiting(img);
  if (!isForced) rounds.delete(img);
  const isHeld = !!img.hasAttribute?.(LOADING_ATTR);
  img.removeAttribute?.(LOADING_ATTR);
  if (!isHeld || !img.setAttribute) return;
  // (hidden from now: it is drawn only after it has decoded, and then fades in once it is on screen)
  if (typeof img.decode === 'function' || canWatchView(img)) {
    img.setAttribute(FADE_ATTR, 'pending');
    markFadeHost(img);
  }
  runWhenDecoded(img, () => showWhenOnScreen(img), isForced ? DECODE_GRACE_MS : undefined);
}

/** A decoded picture fades in when on screen (also one decoded while detached: the observer fires on reattach). */
function showWhenOnScreen(img: WaitImg) {
  if (!canWatchView(img)) return startFade(img);
  watchers.get(img)?.disconnect();
  const watcher = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watcher.disconnect();
    watchers.delete(img);
    if (isOnPage(img)) startFade(img);
  });
  watcher.observe(img as unknown as Element);
  watchers.set(img, watcher);
}

const listening = new WeakSet<object>(); // (the pictures that carry their own load and error way out)

/** A first appearance (a swap, or a fresh picture that can be decoded) is hidden before its source is set. */
function hideBeforeSource(img: WaitImg) {
  if (img.getAttribute?.('src') || typeof img.decode === 'function' || canWatchView(img)) {
    img.setAttribute(FADE_ATTR, 'pending');
    markFadeHost(img);
  }
}

/** The picture hears its own load and error, once however often it is swapped (releasePicture does nothing for a
 * picture that is not held, so a second hearing is harmless). */
function listenOnce(img: WaitImg) {
  if (listening.has(img)) return;
  listening.add(img);
  img.addEventListener?.('load', () => releasePicture(img));
  // (an act that ran for this same error and held the picture again (a swap) owns the new wait: it is not cancelled)
  img.addEventListener?.('error', (event?: unknown) => {
    const current = event ?? (globalThis as { event?: unknown }).event;
    if (current && holdEvents.get(img) === current) return;
    releasePicture(img);
  });
}

/** The one way a picture takes a source outside applyPictureSource (home-picture-source.ts): it is held, gets `src`,
 * and fades in once decoded, however fast it loads. A picture that already shows a source (a swap) is hidden at once
 * (pending), so it never shows half-drawn. One this view already showed on screen (a redraw) just takes the source.
 * `shouldListen` is for a picture outside the feed, whose load and error nothing else hears (the feed's own listener
 * does it for a picture inside); a picture already drawn when the source is set is released at once. */
function showPicture(
  img: WaitImg,
  src: string,
  {
    owner,
    shouldListen = false,
    waitMs,
    isWatched = false
  }: { owner?: object; shouldListen?: boolean; waitMs?: number; isWatched?: boolean } = {}
) {
  const waiter = owner as Owner | undefined;
  if (hasPictureShown(owner, src)) return img.setAttribute('src', src);
  // (every first appearance is hidden before its source is set, a fresh picture too: it never paints half-drawn)
  hideBeforeSource(img);
  // (a feed swap is watched like the first draw: a slow one gets the error, and the rounds go on across swaps)
  holdPicture(img, { owner: waiter, waitMs, isGentle: !isWatched, isCarried: isWatched });
  img.setAttribute('src', src);
  if (shouldListen) listenOnce(img);
  if (isPicturePainted(img)) Promise.resolve().then(() => releasePicture(img));
}

if (typeof module !== 'undefined')
  module.exports = {
    showPicture,
    holdPicture,
    releasePicture,
    isPicturePainted,
    hasPictureShown,
    PICTURE_WAIT_MS,
    LOADING_ATTR,
    FADE_ATTR
  };
