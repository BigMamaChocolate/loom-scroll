// caps: none
// Tapestry (view): Work Home: the overflow guard that keeps a card's text from being clipped.
import type { HomeRestPartState } from './home-view-state';
import type { LoomEl } from '../types/dom';

/** On a phone a title that cannot fit its card shrinks by a step before it loses a line, down to this size (px). */
const { fitRecentLinks } = require('./home-look-recent-fit.ts');
const { getNextSize } = require('../art/look-trim.ts');

const PHONE_TITLE_MIN = 17;
const PHONE_TITLE_STEP = 1;
const TITLE_OR_QUOTE = '.wh-card-title, .wh-card-quote, .wh-pair-quote blockquote';

/** How many lines a block takes now (a list: by its first item's line height). */
function getLinesOf(element): number {
  const ref = element.matches('.wh-card-list') ? element.querySelector('li') : element,
    lineHeight = (ref && parseFloat(getComputedStyle(ref).lineHeight)) || element.offsetHeight;
  return Math.round(element.offsetHeight / lineHeight);
}

/** One step smaller for a phone title (false when it is at the least already). */
function shrinkTitle(element): boolean {
  const size = parseFloat(getComputedStyle(element).fontSize);
  if (!(size > PHONE_TITLE_MIN)) return false;
  element.style.setProperty('font-size', Math.max(PHONE_TITLE_MIN, size - PHONE_TITLE_STEP) + 'px');
  return true;
}

/** A title above this size (the Learning card's 44) steps down a size before it is cut, but only after the lines
 *  under it have been cut to one line each and still do not fit (user, 2026-11-24: its title is the next size up). */
const BASE_TITLE = 24;
/** The titles the loop leaves alone: they fit with one line under them. */
const keptBig = new WeakSet<object>();

const isBigTitle = (element): boolean =>
  element.matches('.wh-card-title') && parseFloat(getComputedStyle(element).fontSize) > BASE_TITLE;

/** A title or quote is never hidden (it is cut to one line at the least); a title keeps its floor of lines. */
const isKept = (element, lines: number, floor: number): boolean =>
  (lines <= 1 && element.matches(TITLE_OR_QUOTE)) || (lines <= floor && element.matches('.wh-card-title'));

/** The block to cut next: the tallest one that may still be cut (a later one on a tie), with its line count. */
function pickToCut(parts, floor: number) {
  let best = null,
    bestLines = 1;
  for (const element of parts) {
    if (element.style.display === 'none' || !element.offsetHeight) continue;
    const lines = getLinesOf(element);
    if (isKept(element, lines, floor) || keptBig.has(element)) continue;
    if (!best || lines >= bestLines) {
      best = element;
      bestLines = lines;
    }
  }
  return best ? { best, bestLines } : null;
}

const TEXT_BLOCKS = [
  '.wh-card-title',
  '.wh-card-quote',
  '.wh-card-sub',
  '.wh-card-text',
  '.wh-pair-quote blockquote',
  '.wh-card-list',
  '.wh-lines > *'
];
const MAX_CUT_STEPS = 80;

/** A block as the card gave it: no cut, no smaller type. */
function clearBlock(part) {
  for (const key of ['-webkit-line-clamp', 'display', 'overflow', 'font-size']) part.style.removeProperty(key);
}

/** A block cut to a number of lines, the cut ending in "…". */
function clampBlock(element, lines: number) {
  for (const [key, value] of [
    ['display', '-webkit-box'],
    ['-webkit-box-orient', 'vertical'],
    ['overflow', 'hidden'],
    ['-webkit-line-clamp', String(lines)]
  ])
    element.style.setProperty(key, value);
  element.classList.add('wh-cut');
}

/** A list loses its last item whole, then the last one left is clamped like any text. */
function cutList(list, lines: number) {
  const items = Array.from<LoomEl>(list.querySelectorAll('li')).filter((item) => item.style.display !== 'none');
  if (items.length > 1) items[items.length - 1].style.setProperty('display', 'none');
  else if (lines > 1) clampBlock(items[0], lines - 1);
  else list.style.setProperty('display', 'none');
}

/** One cut of a block: a line less, or hidden when it is down to one. */
function cutBlock(best, lines: number) {
  if (best.matches('.wh-card-list')) cutList(best, lines);
  else if (lines > 1) clampBlock(best, lines - 1);
  else best.style.setProperty('display', 'none');
}

/** A card's text blocks (the title first, so on a tie in height the body goes before it), each as the card gave it. */
function getBlocks(node): any[] {
  const parts: any[] = [];
  // (a phone title is set by the card template, 24 px or 20 px, never shrunk or cut: home-phone-card.ts)
  for (const sel of TEXT_BLOCKS)
    parts.push(...Array.from<LoomEl>(node.querySelectorAll(sel)).filter((item) => !item.matches('.wh-ph-title')));
  for (const item of parts) {
    clearBlock(item);
    item.classList.remove('wh-cut');
  }
  for (const listItem of Array.from<LoomEl>(node.querySelectorAll('.wh-card-list li'))) clearBlock(listItem);
  return parts;
}

/** The next cut, from the title floor given; the floor after it, or 0 when nothing is left to cut. A title keeps its
 *  floor of lines while any other block can still be cut, then the floor falls to one line. On a phone a title shrinks
 *  a step before it loses a line. */
function cutNext(parts: any[], floor: number, isPhone: boolean): number {
  const lowered = floor > 1 && !pickToCut(parts, floor) ? 1 : floor,
    picked = pickToCut(parts, lowered);
  if (!picked) return 0;
  if (!(isPhone && picked.best.matches('.wh-card-title') && shrinkTitle(picked.best)))
    cutBlock(picked.best, picked.bestLines);
  return lowered;
}

/** Every block but the title cut to its first line (a list to its first item): will the big title stay? */
function cutOthersToOneLine(parts: any[], title): void {
  for (const element of parts) {
    if (element === title) continue;
    if (element.matches('.wh-card-list')) cutToOneItem(element);
    else clampBlock(element, 1);
  }
}

function cutToOneItem(list): void {
  const items = Array.from<LoomEl>(list.querySelectorAll('li'));
  items.slice(1).forEach((item) => item.style.setProperty('display', 'none'));
  if (items[0]) clampBlock(items[0], 1);
}

/** A title set above BASE_TITLE stays when it fits with one line under it (the loop then cuts the lines under it, never
 *  the title); when it does not fit even so it steps down one size (and the loop runs as for any title). */
function settleBigTitle(node, parts: any[]): void {
  for (const element of parts) keptBig.delete(element); // (decided again at every placing)
  const title = parts.find(isBigTitle);
  if (!title) return;
  cutOthersToOneLine(parts, title);
  const isFitting = node.scrollHeight <= node.clientHeight + 1;
  for (const element of parts) clearBlock(element);
  for (const element of parts) element.classList.remove('wh-cut');
  for (const item of Array.from<LoomEl>(node.querySelectorAll('.wh-card-list li'))) clearBlock(item);
  if (isFitting) keptBig.add(title);
  else title.style.setProperty('font-size', getNextSize(parseFloat(getComputedStyle(title).fontSize)) + 'px');
}

interface WorkHomeSnapshot extends HomeRestPartState {}
class WorkHomeSnapshot {
  // Overflow guard: no card's text is ever clipped. If a card's content is taller than the card, its longest text
  // blocks lose a line at a time
  // (the cut ends in "…"), and when even one line will not fit the block is hidden, so a cut is always a clean one.
  // Runs on every placement. A card can ask (data-floor) for its title to keep that many lines.
  fitText(node) {
    const parts = getBlocks(node);
    if (!node.clientHeight) return; // not laid out (the view is hidden): nothing to measure, the next placement does it
    if (node.dataset?.recent) fitRecentLinks(node); // (the Recent card shows only the links that fit at 44 px)
    if (!this.isPhoneHero?.()) settleBigTitle(node, parts);
    let floor = Number(node.dataset?.floor) || 1;
    for (let guard = 0; node.scrollHeight > node.clientHeight + 1 && guard < MAX_CUT_STEPS; guard++) {
      floor = cutNext(parts, floor, !!this.isPhoneHero?.());
      if (!floor) return;
    }
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeSnapshot };
