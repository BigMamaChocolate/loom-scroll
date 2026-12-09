// caps: none
// Tapestry (view): Work Assistant: what the plugin shows the user outside the Home page: the Notices and the "Ask your
// notes" hit rows.
const { Notice } = require('obsidian');

const TICKED_NOTICE_MS = 10000; // (the Undo notice stays up this long)
const SIMILARITY_DIGITS = 2;

// A one-line notice. ms is optional (Obsidian's default when left out).
function getWhNotify(text: string, millis?: number) {
  return millis ? new Notice(text, millis) : new Notice(text);
}

// "Ticked off in the note." with an Undo button; onUndo runs on click, then the notice closes.
function getWhTickedNotice(onUndo: () => unknown) {
  const frag = document.createDocumentFragment();
  frag.append('Ticked off in the note. ');
  const element = document.createElement('button');
  element.textContent = 'Undo';
  frag.append(element);
  const notice = new Notice(frag, TICKED_NOTICE_MS);
  element.addEventListener('click', async () => {
    await onUndo();
    notice.hide();
  });
  return notice;
}

// One search hit in the "Ask your notes" suggester. prefix is the class prefix (WH_EN).
function renderWhHit(prefix: string, hit: any, element: any) {
  element.addClass(prefix + '-hit');
  element.createDiv({ cls: prefix + '-hit-title', text: hit.title });
  if (hit.snippet) element.createDiv({ cls: prefix + '-hit-snippet', text: hit.snippet });
  const hasTag = !hit.here || !!hit.weak; // (the css hides a meta line with no tag: it reads the mark, not :has)
  const meta = element.createDiv({ cls: prefix + '-hit-meta' + (hasTag ? '' : ' ' + prefix + '-hit-bare') });
  meta.createSpan({ text: `similarity ${hit.similarity.toFixed(SIMILARITY_DIGITS)}` });
  if (!hit.here) meta.createSpan({ cls: prefix + '-tag', text: `in ${hit.vault}` });
  if (hit.weak) meta.createSpan({ cls: prefix + '-tag ' + prefix + '-tag-weak', text: 'not a close match' });
}

if (typeof module !== 'undefined') module.exports = { getWhNotify, getWhTickedNotice, renderWhHit };
