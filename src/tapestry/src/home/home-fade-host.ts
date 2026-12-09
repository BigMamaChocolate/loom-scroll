// caps: none
// Tapestry (view): Home: the frame of a fading picture wears the class wh-pic-fading while a picture that is its direct
// child carries data-pic-fade (css reads the class in place of `:has(> img[data-pic-fade])`, home-look-motion.css).
// markFadeHost(img) is called right after the mark is set or taken off (home-picture-wait.ts), in the same code path,
// so the class is on and off in the same frame as the mark. It reads the mark as it is now, so it is the same call for
// both; a picture that moved to another parent, or was removed (img.remove(): home-look-acts.ts; element.remove():
// home-acts.ts actRemove), leaves the parent it marked clean.
// Tested in Node: tapestry/test/home/home-fade-host.test.js.

/** The class css reads on the parent of a picture that carries the fade mark. */
const FADE_HOST_CLASS = 'wh-pic-fading';
const FADE_ATTR_NAME = 'data-pic-fade';
/** The frames the css dresses while their picture fades (home-look-motion.css): no other parent gets the class. */
const FRAMES = '.wh-pic-frame, .wh-ph-inset, .wh-ph-media-tap, .wh-ph-media-hold';

type HostEl = {
  matches?: (selector: string) => boolean;
  children?: ArrayLike<any>;
  classList?: { toggle: (name: string, isOn: boolean) => unknown };
};
type FadeImg = { parentElement?: HostEl | null };

const hostOf = new WeakMap<object, HostEl>(); // (the parent each picture last marked)

/** Whether a direct child picture of `host` carries the fade mark. */
const hasFadingChild = (host: HostEl): boolean =>
  Array.from(host.children ?? []).some((child) => child.tagName === 'IMG' && child.hasAttribute?.(FADE_ATTR_NAME));

/** Put the class on, or take it off, as the host's children are now. */
function syncHost(host: HostEl | null | undefined) {
  if (host?.matches?.(FRAMES)) host.classList?.toggle(FADE_HOST_CLASS, hasFadingChild(host));
}

/** The picture's mark was just set or removed: its parent (and the parent it marked before) is read again. */
function markFadeHost(img: FadeImg) {
  const before = hostOf.get(img);
  const now = img.parentElement ?? undefined;
  if (before && before !== now) syncHost(before);
  syncHost(now);
  if (now) hostOf.set(img, now);
  else hostOf.delete(img);
}

if (typeof module !== 'undefined') module.exports = { markFadeHost, FADE_HOST_CLASS };
