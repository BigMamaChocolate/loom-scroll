// caps: none
// Makes a Loom window wear Home's sheet: the classes that carry the look (`lp-home lp-look lp-loom-window`), the light
// theme class, and the user's palette variables copied from the Home root (so every palette and the light theme reach
// the window). Used by the Sort / likes windows and the screenshot check window.
// markWindowLook(modalEl, extraClasses?) (no return)
// Tested in Node (test/windows/mark-window-look.test.js).
const LOOK_CLASSES = ['lp-home', 'lp-look', 'lp-loom-window'];

function markWindowLook(modalEl: any, extraClasses: (string | undefined)[] = []): void {
  for (const name of [...LOOK_CLASSES, ...extraClasses]) if (name) modalEl.addClass(name);
  if (typeof document === 'undefined' || !document.body) return;
  if (document.body.classList.contains('theme-light')) modalEl.addClass('lp-l2-light');
  const home = document.querySelector('.lp-home') as any;
  if (!home || !modalEl.style || !modalEl.style.setProperty) return;
  for (const name of Array.from<string>(home.style)) {
    if (name.startsWith('--')) modalEl.style.setProperty(name, home.style.getPropertyValue(name));
  }
}

if (typeof module !== 'undefined') module.exports = { markWindowLook, LOOK_CLASSES };
