// caps: notes-write
// Hands each filed screenshot or voice note to the note engine (dev\engine), which turns any .md or .txt in its inbox
// into atomic notes. The vault's raw box, Inbox/Raw (the folder Promote Scratch also uses), is one of the engine's
// inboxes for this vault, so this writes ONE .md file there through the vault adapter: the same cleaned text and
// nothing else (the engine drops a .md file's frontmatter, so a kind hint could not reach it). It can take that file
// back on undo while it is still there. Desktop only (the plugin passes nothing on a phone). Anything failing means
// skipped quietly: filing never waits. It never reads or lists notes.
// RAW_BOX: the default folder; getFolder (read at each use) names the one the settings chose.
// makeEngineHandOver({ adapter, isOn?, getFolder? }) -> { send, takeBack }; isOn is read at each send (the engine
//   switch).
//   send({ name, text }) -> the written path, or null (switched off, no adapter, or a failure)
//   takeBack(path) -> true when it removed a file this bolt could have written
//   (<stamp>-screenshot|voice|scratch[-N].md, directly in the raw box now chosen or in one this bolt wrote into
//   earlier, so undo still works after the folder setting changed); anything else is left alone, whatever the
//   switch says
const { makeFolder, getFreePath: getFirstFreePath } = require('../vault-files/vault-files.ts');
const RAW_BOX = 'Inbox/Raw';
const OWN_FILE = /^\d{8}-\d{6}-(?:screenshot|voice|scratch)(?:-\d+)?\.md$/;

/** <stem>.md, else <stem>-2.md and so on: never an existing file. */
async function getFreePath(adapter: any, job: { box: string; name: string }): Promise<string> {
  const { box, name } = job;
  const stem = name.replace(/\.md$/, '');
  return getFirstFreePath(adapter, `${box}/${name}`, (attempt: number) => `${box}/${stem}-${attempt}.md`);
}

function makeEngineHandOver(options: { adapter: any; isOn?: () => boolean; getFolder?: () => string }) {
  // the folder is read at each use: the setting can change while Obsidian is open
  const sentBoxes = new Set<string>(); // every raw box a note was sent into (the setting can change before an undo)
  const getBox = (): string => (options.getFolder && options.getFolder()) || RAW_BOX;
  const send = async (note: { name: string; text: string }): Promise<string | null> => {
    const { adapter, isOn } = options;
    if (!adapter || (isOn && !isOn())) return null;
    try {
      const box = getBox();
      await makeFolder(adapter, box);
      sentBoxes.add(box);
      const path = await getFreePath(adapter, { box, name: note.name });
      await adapter.write(path, String(note.text).trimEnd() + '\n');
      return path;
    } catch (error) {
      return null;
    }
  };
  const takeBack = async (path: string): Promise<boolean> => {
    const { adapter } = options;
    const file = String(path || '');
    const folder = file.slice(0, file.lastIndexOf('/'));
    const isOurs =
      OWN_FILE.test(file.slice(file.lastIndexOf('/') + 1)) && (folder === getBox() || sentBoxes.has(folder));
    if (!adapter || !isOurs || file.includes('..')) return false;
    try {
      if (!(await adapter.exists(file))) return false;
      await adapter.remove(file);
      return true;
    } catch (error) {
      return false;
    }
  };
  return { send, takeBack };
}

if (typeof module !== 'undefined') module.exports = { RAW_BOX, makeEngineHandOver };
