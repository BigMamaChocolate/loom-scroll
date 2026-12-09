// caps: none
// Tapestry (view): Home: the Next event button for a calendar event opens the daily note of the event's day. When
// the note is missing it is made from Obsidian's Daily notes template first, as "Open today's daily note" does.
// Nothing of the event is written into it. Mixed into the Home view with the other home-* classes.
// actOpenDailyNote({ target }): target is the daily note's path
// Tested in Node: tapestry/test/home/home-daily-note.test.js.
import type { HomeRestPartState } from './home-view-state';
const { Notice } = require('obsidian');
const { getDailyNoteText } = require('../../../shuttle/src/home/daily-note-text.ts');

/** The Daily notes template path as the core plugin saved it (no .md), or '' when there is none. */
function getTemplatePath(app: any): string {
  const options = app.internalPlugins?.getPluginById?.('daily-notes')?.instance?.options;
  return options && typeof options.template === 'string' ? options.template.trim() : '';
}

/** The folder of a note path ('' when it has none). */
function getFolderOf(path: string): string {
  const cut = path.lastIndexOf('/');
  return cut > 0 ? path.slice(0, cut) : '';
}

interface HomeDailyNote extends HomeRestPartState {}
class HomeDailyNote {
  async actOpenDailyNote(args: { target: string }) {
    try {
      const file = this.app.vault.getAbstractFileByPath(args.target) || (await this.makeDailyNote(args.target));
      this.getNoteLeaf(false).openFile(file);
    } catch (error) {
      console.error('Home: could not open the daily note', error);
      new Notice('The daily note could not be opened.');
    }
  }

  // The note from the template. A second tap while the same note is being made waits for that one (one note per path).
  makeDailyNote(path: string) {
    const pending: Map<string, Promise<any>> = (this.dailyNotesBeingMade ||= new Map());
    const running = pending.get(path);
    if (running) return running;
    const made = this.createDailyNote(path).finally(() => pending.delete(path));
    pending.set(path, made);
    return made;
  }

  // The note from the template (an empty note when there is no template or it cannot be found).
  async createDailyNote(path: string) {
    const vault = this.app.vault;
    const folder = getFolderOf(path);
    if (folder && !(await vault.adapter.exists(folder))) {
      try {
        await vault.createFolder(folder);
      } catch (error) {
        if (!/already exists/i.test(String((error as any)?.message ?? error))) throw error;
      }
    }
    const templatePath = getTemplatePath(this.app);
    const template =
      templatePath && (vault.getAbstractFileByPath(templatePath + '.md') || vault.getAbstractFileByPath(templatePath));
    const text = template ? await vault.cachedRead(template) : '';
    return vault.create(path, getDailyNoteText(text, path, Date.now()));
  }
}

if (typeof module !== 'undefined') module.exports = { HomeDailyNote };
