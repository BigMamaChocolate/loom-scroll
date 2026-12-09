// caps: none
// Tapestry (view): a card word that would be a timestamp file name ("20260101-091000-phone") gives way to the note's
// first line, read a moment after the card is drawn. A note with no words keeps its name.
// useFirstLineTitle(plugin, { element, path, replace }) -> nothing; `replace(title)` sets the words on the element.
// useStoppedTitle(plugin, element, now) -> the same for the Now card's "<name>. You stopped here." line.
import type { HomeFreedPartState } from './home-view-state';
const {
  getWhIsStampName,
  getWhNoteFirstLine,
  getWhTitleOfNote
} = require('../../../shuttle/src/look/home-note-names.ts');

const STOPPED = '. You stopped here.';

const getBasenameOf = (path: string): string =>
  String(path || '')
    .replace(/^.*\//, '')
    .replace(/\.md$/i, '');

function useFirstLineTitle(
  plugin: any,
  card: { element: HTMLElement; path: string; replace: (title: string) => void }
): void {
  const basename = getBasenameOf(card.path);
  if (!getWhIsStampName(basename)) return;
  const vault = plugin.app && plugin.app.vault;
  const file = vault && vault.getAbstractFileByPath(card.path);
  if (!(file && file.extension)) return; // (a note, not a folder)
  vault
    .cachedRead(file)
    .then((text: string) => {
      const title = getWhTitleOfNote(basename, getWhNoteFirstLine(text));
      if (card.element.isConnected && title !== basename) card.replace(title);
    })
    .catch(() => {
      /* the note could not be read: the card keeps the name */
    });
}

function useStoppedTitle(plugin: any, element: HTMLElement | null, now: { text?: string; path?: string }): void {
  if (!element || !String(now.text || '').endsWith(STOPPED)) return;
  useFirstLineTitle(plugin, {
    element,
    path: String(now.path || ''),
    replace: (words) => {
      element.replaceChildren(words.replace(/[.!?]+$/, '') + STOPPED);
    }
  });
}

// The Home view's one call (after the feed is drawn): the Now card's title and the Recent card's links.
interface WorkHomeStampTitle extends HomeFreedPartState {}
class WorkHomeStampTitle {
  useStampTitles(feed: HTMLElement): void {
    const nowTitle = feed.querySelector<HTMLElement>('[data-l2="now"] .wh-card-title');
    if (this.data.now) useStoppedTitle(this.plugin, nowTitle, this.data.now);
    const links = Array.from(feed.querySelectorAll<HTMLElement>('[data-l2="recent"] button.wh-l2-link'));
    (this.data.recent || []).forEach((item: { path?: string }, index: number) => {
      const link = links[index];
      if (link)
        useFirstLineTitle(this.plugin, {
          element: link,
          path: item.path || '',
          replace: (words) => {
            link.textContent = words;
            // (a long first line wraps: the card cuts the links that no longer fit, as at its placing)
            const card = link.closest<HTMLElement>('[data-recent]');
            if (card) this.fitText(card);
          }
        });
    });
  }
}

if (typeof module !== 'undefined') module.exports = { useFirstLineTitle, useStoppedTitle, WorkHomeStampTitle };
