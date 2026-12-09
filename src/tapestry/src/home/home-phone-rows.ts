// caps: none
// Tapestry (view): Home, the phone's list cards (design laws, phone page, 2026-11-09). The recap card of the Look back
// row, the "Since you last looked" zone and the "One note or two?" card are reshaped, on the phone only, into the card
// template's slots: pill, ONE title, a list of rows, the one button row. A row is the kind in 13 px mute and the note
// name(s) in 15 px ink, one line each (a note row of the two-note card shows its whole name, wrapping); it is a 44 px
// button that opens its note when it names exactly one. Up to three rows show; with more, "See all" (no number) is the
// outline button of the row (or sits under "..." when it does not fit) and unfolds the rest in place, then reads
// "Show fewer". The decisions are pure: home-phone-rows-rules.ts. Tested in Node:
// tapestry/test/home/home-phone-rows.test.js.
const { setAct } = require('./home-acts.ts');
const { markFoldedRows } = require('./home-fold-marks.ts');
const {
  ROWS_SHOWN,
  getRowsSplit,
  getSinceRows,
  getCardRows,
  getRowTarget,
  getRowsHeightKind
} = require('./home-phone-rows-rules.ts');

const RECAP_TITLE = 'Since you last looked';
const CARD_LISTS = ['recap', 'twonotes']; // (the feed cards drawn as a list)
const SEE_ALL = 'See all';
const SHOW_FEWER = 'Show fewer';
const OLD_WORDS = ':scope > .wh-card-title, :scope > .wh-card-text, :scope > .wh-card-sub, :scope > .wh-card-list';

type Row = { kind: string; names: string[]; paths: string[] };
type Spec = { kind: 'recap' | 'since' | 'twonotes'; title: string; rows: Row[] };

const getOwnChild = (parent: any, selector: string): any => parent.querySelector(':scope > ' + selector);

class HomePhoneRows {
  [member: string]: any;

  // The list a slot is drawn as, or null: the zone Since you last looked, the recap card, the two-note card.
  getPhoneRowsSpec(item: any): Spec | null {
    const source = item.part && item.part.source;
    if (!source) return null;
    if (source.kind === 'zone' && source.zone === 'since')
      return this.makePhoneRowsSpec('since', RECAP_TITLE, getSinceRows(this.data && this.data.recapState?.recent));
    const card = source.kind === 'card' && this.lookCards ? this.lookCards.get(source.cardId) : null;
    if (!card || !CARD_LISTS.includes(card.type)) return null;
    return this.makePhoneRowsSpec(card.type, card.type === 'recap' ? RECAP_TITLE : card.title, getCardRows(card));
  }

  makePhoneRowsSpec(kind: Spec['kind'], title: string, rows: Row[]): Spec | null {
    return rows.length && title ? { kind, title, rows } : null;
  }

  // Draws the list into the card in place of its sentences; returns the height kind the list needs, or '' when this
  // card is no list card.
  drawPhoneRowList(item: any, article: any): 'standard' | 'tall' | '' {
    const spec = this.getPhoneRowsSpec(item);
    if (!spec) return '';
    for (const old of Array.from<any>(article.querySelectorAll(OLD_WORDS))) old.remove();
    const head = getOwnChild(article, '.wh-card-head'),
      title = article.createDiv({ cls: 'wh-card-title wh-ph-title', text: spec.title }),
      list = article.createDiv({ cls: 'wh-ph-rows', attr: { role: 'list' } }),
      after = head ? head.nextSibling : article.firstChild;
    article.insertBefore(title, after);
    article.insertBefore(list, title.nextSibling);
    spec.rows.forEach((row, index) => this.drawPhoneRow(list, row, index));
    const { hasMore } = getRowsSplit(spec.rows.length);
    if (hasMore) this.addPhoneRowsSeeAll(article, list, spec.kind);
    return getRowsHeightKind({ kind: spec.kind, count: spec.rows.length });
  }

  // One row: the kind (when it has one) before the note name(s); a button when it opens one note.
  drawPhoneRow(list: any, row: Row, index: number) {
    const target = getRowTarget(row),
      element = target
        ? list.createEl('button', { cls: 'wh-ph-row', attr: { type: 'button' } })
        : list.createDiv({ cls: 'wh-ph-row' });
    if (row.kind) element.createSpan({ cls: 'wh-ph-row-kind', text: row.kind });
    element.createSpan({ cls: 'wh-ph-row-name', text: row.names.join(', ') });
    if (target) setAct(element, 'click', { do: 'actOpenNote', args: { target } });
    if (index >= ROWS_SHOWN) {
      element.classList.add('wh-ph-row-more');
      element.style.setProperty('--wh-ph-n', String(index - ROWS_SHOWN)); // (the extra rows unfold 40 ms apart)
    }
  }

  // "See all" beside the card's own button: the solid one stays solid (a lone "Got it" is promoted), See all is the
  // outline one.
  addPhoneRowsSeeAll(article: any, list: any, kind: Spec['kind']) {
    list.classList.add('wh-ph-rows-fold', 'wh-ph-rows-short');
    markFoldedRows(list); // (css reads the part's mark, not :has)
    const row = getOwnChild(article, '.wh-actions') || article.createDiv({ cls: 'wh-actions wh-push' });
    const first = row.querySelector('button.wh-btn');
    if (first && kind === 'since') {
      first.classList.remove('wh-btn-quiet');
      first.classList.add('wh-btn-solid');
    }
    const args = { host: article, button: null as any };
    args.button = this.makeHomeButton(row, { label: SEE_ALL, style: 'line' }, { do: 'actPhoneRowsAll', args });
  }

  // See all: the rows unfold in place (the card grows); a second tap folds them back to three.
  actPhoneRowsAll(args: { host: any; button?: any }, _event?: unknown, button?: any) {
    const { host } = args,
      list = host.querySelector('.wh-ph-rows');
    if (!list) return;
    const isShort = list.classList.toggle('wh-ph-rows-short'),
      shown = args.button || button;
    if (shown) shown.textContent = isShort ? SEE_ALL : SHOW_FEWER;
    markFoldedRows(list);
    delete host.dataset.phKey; // (the "..." list copies a label when the row is fitted)
    this.phoneCardsRefit?.();
  }
}

// The names the other Home files still call this mixin by; they point at the verb-first methods above.
const OLD_NAMES: Record<string, string> = {
  phoneRowsSpec: 'getPhoneRowsSpec',
  phoneRowsMake: 'makePhoneRowsSpec',
  phoneRowsDraw: 'drawPhoneRowList',
  phoneRowsRow: 'drawPhoneRow',
  phoneRowsSeeAll: 'addPhoneRowsSeeAll'
};
for (const [oldName, newName] of Object.entries(OLD_NAMES)) {
  Object.defineProperty(HomePhoneRows.prototype, oldName, {
    value: function callByNewName(this: any, ...args: unknown[]) {
      return this[newName](...args);
    },
    writable: true,
    configurable: true
  });
}

if (typeof module !== 'undefined') module.exports = { HomePhoneRows };
