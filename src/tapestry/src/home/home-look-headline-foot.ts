// caps: none
// Tapestry (view): Home, desktop: the picture quote (D6) and Pipeline (D3) share a baseline, and the pass the foot
// rule calls (home-look-clear.ts keepGlyphsClear) runs the words' foot drop, the Headlines cards' top start
// (home-look-headline-top.ts) and that D6 / D3 line, in that order. The measuring runs in the gate's Obsidian.
import type { HomeLookPartState } from './home-view-state';
const { WORDS_FOOT_GAP } = require('./home-look-foot-words.ts');

/** A move under this many px is no move: layout rounds to half pixels. */
const TOLERANCE = 0.5;

interface HomeLookHeadlineFoot extends HomeLookPartState {}
class HomeLookHeadlineFoot {
  // D6 (the picture quote) and D3 (Pipeline) stand side by side: the last line of D6 (its credit line, the name) and
  // D3's last text line stand on one baseline (user, 2026-11-24: the Contradictions text sat high; its last line is
  // level with the quote card's last line). D3's words are anchored over its buttons, so they move by the room between
  // them (the button row's top padding, never under the 20 px foot gap), down or up. The card's own text stays where D6
  // puts it.
  alignQuoteAndPipeline(parts: any[]) {
    if (this.isLookPhone() || this.feedEl?.classList.contains('wh-l2-narrow')) return;
    const find = (name: string) => (this.lookParts || []).find((item) => item.el.dataset.part === name);
    const quote = find('sync'),
      pipeline = find('contra');
    if (!quote || !pipeline || !(parts.includes(quote) || parts.includes(pipeline))) return;
    const found = this.getPipelineWords(quote.el, pipeline.el);
    if (!found) return;
    const { line, text, push } = found;
    push.style.removeProperty('padding-top');
    const shift = this.getRestingBaseline(line) - this.getLastBaseline(text),
      scale = pipeline.el.getBoundingClientRect().height / pipeline.el.offsetHeight || 1,
      padding = parseFloat(getComputedStyle(push).paddingTop) || 0;
    if (Math.abs(shift) < TOLERANCE) return;
    push.style.setProperty('padding-top', Math.max(WORDS_FOOT_GAP, padding - shift / scale) + 'px');
  }

  // The pass the foot rule calls instead of dropWordsToFoot alone (home-look-clear.ts keepGlyphsClear).
  dropWordsToFootInLine(parts: any[]) {
    this.dropWordsToFoot(parts);
    this.alignHeadlineTop(parts);
    this.alignQuoteAndPipeline(parts);
  }

  // D6's quote line, D3's text block and D3's button row, when all are drawn and placed.
  getPipelineWords(quoteEl: HTMLElement, pipelineEl: HTMLElement) {
    const line: HTMLElement | null =
        quoteEl.querySelector('.wh-pic-quote span') || quoteEl.querySelector('.wh-pic-quote q'),
      text: HTMLElement | null = pipelineEl.querySelector(':scope > .wh-l2-card .wh-card-sub, .wh-card-text'),
      push: HTMLElement | null = pipelineEl.querySelector(':scope > .wh-l2-card > .wh-push');
    return line?.offsetHeight && text?.offsetHeight && push ? { line, text, push } : null;
  }

  // The quote rises and drifts with the scroll on a transform: its last line is taken where it rests, so the pass gives
  // the same answer whenever it runs.
  getRestingBaseline(line: HTMLElement): number {
    const lifted = new DOMMatrix(getComputedStyle(line.closest('.wh-pic-quote') || line).transform).m42;
    return this.getLastBaseline(line) - lifted;
  }

  // Where the last line of a block of words stands on, in the window's px: the bottom of its last text box, less the
  // font's descent (a measure of the text itself, so the box it sits in - a clamped -webkit-box, a block label - cannot
  // move it, as a probe element did by 10 px).
  getLastBaseline(unit: HTMLElement): number {
    const walker = document.createTreeWalker(unit, NodeFilter.SHOW_TEXT);
    let text: Node | null = null;
    for (let next = walker.nextNode(); next; next = walker.nextNode())
      if (next.textContent?.trim() && next.parentElement?.getClientRects().length) text = next;
    if (!text?.parentElement) return unit.getBoundingClientRect().bottom;
    const range = document.createRange();
    range.selectNodeContents(text);
    const boxes = Array.from(range.getClientRects());
    const style = getComputedStyle(text.parentElement),
      scale = text.parentElement.getBoundingClientRect().height / text.parentElement.offsetHeight || 1,
      context = document.createElement('canvas').getContext('2d');
    if (!boxes.length || !context) return unit.getBoundingClientRect().bottom;
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return boxes[boxes.length - 1].bottom - context.measureText('x').fontBoundingBoxDescent * scale;
  }

  // Where the first line of a block of words stands on, in the window's px (a zero-size inline box put before its first
  // text sits on that line's baseline; taken out again at once).
  getFirstBaseline(unit: HTMLElement): number {
    const walker = document.createTreeWalker(unit, NodeFilter.SHOW_TEXT);
    let text: Node | null = null;
    for (let next = walker.nextNode(); next && !text; next = walker.nextNode())
      if (next.textContent?.trim() && next.parentElement?.getClientRects().length) text = next;
    if (!text?.parentNode) return unit.getBoundingClientRect().bottom;
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;';
    text.parentNode.insertBefore(probe, text);
    const baseline = probe.getBoundingClientRect().bottom;
    probe.remove();
    return baseline;
  }
}

if (typeof module !== 'undefined') module.exports = { HomeLookHeadlineFoot };
