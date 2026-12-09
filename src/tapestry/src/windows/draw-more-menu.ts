// caps: none
// The round "…" and its list, shared by every Loom window (Home's button row: one solid, at most one outline, then the
// "…"; everything else is under it). The list is always in the tree, so each item is a real button with a real text;
// the "…" only shows or hides it (class `is-open`). Picking an item closes the list, then runs the item. Draws only.
// drawMoreMenu(parent, items) -> { dots, list, items: the item buttons in order, setOpen(isOpen) }
//   items = [{ label, run, cls?, attr? }]; parent = the button row (the list opens upward from its right end)
// Tested in Node (test/windows/draw-more-menu.test.js).

interface MoreItem {
  label: string;
  run: () => void;
  cls?: string;
  attr?: { [name: string]: string };
}

// Every open menu, so one document tap or Escape closes them all and opening one closes the rest. The two document
// listeners exist only while some menu is open (one pair for every menu, never one per draw).
const openMenus = new Set<{ dots: any; list: any; close: () => void }>();

function closeOutside(event: any) {
  for (const menu of [...openMenus]) {
    const target = event.target;
    if (!(menu.list.contains(target) || menu.dots.contains(target))) menu.close();
  }
}

function closeOnEscape(event: any) {
  if (event.key !== 'Escape') return;
  for (const menu of [...openMenus]) menu.close();
}

function watchDocument(shouldWatch: boolean) {
  const { document } = globalThis as any;
  if (!document || !document.addEventListener) return;
  const method = shouldWatch ? 'addEventListener' : 'removeEventListener';
  document[method]('click', closeOutside);
  document[method]('keydown', closeOnEscape);
}

function drawMoreMenu(parent: any, items: MoreItem[]) {
  const dots = parent.createEl('button', {
    cls: 'lp-win-dots',
    text: '…',
    attr: { 'aria-label': 'More', 'aria-haspopup': 'true' }
  });
  const list = parent.createDiv({ cls: 'lp-win-menu' });
  let isOpen = false;
  const entry = { dots, list, close: () => setOpen(false) };
  const setOpen = (shouldOpen: boolean) => {
    isOpen = shouldOpen;
    if (list.toggleClass) list.toggleClass('is-open', shouldOpen);
    if (shouldOpen) for (const other of [...openMenus]) if (other !== entry) other.close();
    const isWatching = openMenus.size > 0;
    if (shouldOpen) openMenus.add(entry);
    else openMenus.delete(entry);
    if (isWatching !== openMenus.size > 0) watchDocument(openMenus.size > 0);
  };
  dots.addEventListener('click', () => setOpen(!isOpen));
  const buttons: any[] = [];
  for (const { label, run, cls, attr } of items) {
    const item = list.createEl('button', { cls: 'lp-win-item' + (cls ? ' ' + cls : ''), text: label, attr });
    item.addEventListener('click', () => {
      setOpen(false);
      run();
    });
    buttons.push(item);
  }
  return { dots, list, items: buttons, setOpen };
}

if (typeof module !== 'undefined') module.exports = { drawMoreMenu };
