// caps: notes-read, notes-write, local-model, engine
// Obsidian plumbing every plugin had its own copy of. Only usable inside Obsidian (it requires 'obsidian').
// kitRequest(url, { method, body, headers }) -> { status, json, text }: the request function kit ollama.ts /
// engine.ts expect.
// createFileIndexStore(adapter, dir): where a kit index.ts keeps its vectors, as <dir>/index.json + <dir>/index.bin
//   (dir: a vault-relative folder, or a function returning it; usually the plugin's own folder, manifest.dir).
// kitLocalOnly(isOn): an off-by-default switch for a vault that must stay on this PC. kitRequest then reaches
// only this PC (http to 127.0.0.1, localhost or [::1]).
// kit requires (dev/tools/to-modules.js)
const { getKtDir } = require('../text/text.ts');
const { kitProvided } = require('../kit-provided/kit-provided.js');

/** Obsidian's vault adapter, as far as these helpers use it. */
type VaultAdapter = any;

let isLocalOnlyOn = false;
function setKitLocalOnly(isOn: boolean): void {
  isLocalOnlyOn = !!isOn;
}
function getKitIsLocalOnly(): boolean {
  return isLocalOnlyOn;
} // ollama.ts asks (a module cannot read another module's let)
function getKitSealError(): Error & { who?: string } {
  const error: Error & { who?: string } = new Error('Local-only mode: only this PC can be reached.');
  error.who = 'local-only';
  return error;
}
async function sendKitRequestToUrl(
  url: string,
  options: { method?: string; body?: string; headers?: Record<string, string> }
): Promise<{ status: number; json: any; text: string }> {
  if (isLocalOnlyOn) {
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(String(url));
    } catch (error) {
      parsedUrl = null;
    }
    if (
      !parsedUrl ||
      parsedUrl.protocol !== 'http:' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(parsedUrl.hostname)
    )
      throw getKitSealError();
  }
  const response = await getIoObs().requestUrl({
    url,
    method: options.method || 'GET',
    contentType: 'application/json',
    body: options.body,
    headers: options.headers,
    throw: false
  });
  let json = null;
  try {
    json = response.json;
  } catch (error) {
    json = null;
  }
  let text = '';
  try {
    text = response.text;
  } catch (error) {
    text = '';
  }
  return { status: response.status, json, text };
}

function createFileIndexStore(adapter: VaultAdapter, dir: string | (() => string)) {
  const getPathOf = (name: string) => (typeof dir === 'function' ? dir() : dir) + '/' + name;
  return {
    async load() {
      try {
        return {
          meta: await adapter.read(getPathOf('index.json')),
          vectors: new Uint8Array(await adapter.readBinary(getPathOf('index.bin')))
        };
      } catch (error) {
        return null;
      }
    },
    async save({ meta, vectors }: { meta: string; vectors: Uint8Array }) {
      await adapter.write(getPathOf('index.json'), meta);
      await adapter.writeBinary(
        getPathOf('index.bin'),
        vectors.buffer.slice(vectors.byteOffset, vectors.byteOffset + vectors.byteLength)
      );
    }
  };
}

// Obsidian's module, handed over by the bundle's header through the kit-provided registry (Bolts never require
// 'obsidian' themselves);
// read when first used, so this file still loads in Node tests
function getIoObs(): any {
  const obsidian = kitProvided('obsidian');
  if (!obsidian) throw new Error('Obsidian is not available here.');
  return obsidian;
}

// Reading and writing a vault's notes through Obsidian (from Worldkeeper). new KitVaultStore(app, { Problem }):
// Problem = the plugin's own error class for "that note no longer exists" (default Error).
class KitVaultStore {
  app: any;
  Problem: new (message: string) => Error;
  wrote: Map<string, number>; // when this plugin last wrote a file: path -> time

  constructor(app: any, options?: { Problem?: new (message: string) => Error }) {
    this.app = app;
    this.Problem = (options && options.Problem) || Error;
    this.wrote = new Map();
  }

  getFile(path: string): any {
    const found = this.app.vault.getAbstractFileByPath(getIoObs().normalizePath(path));
    return found instanceof getIoObs().TFile ? found : null;
  }

  getNeededFile(path: string): any {
    const file = this.getFile(path);
    if (!file) throw new this.Problem(`The note "${path}" no longer exists.`);
    return file;
  }

  list(): Array<{ path: string; mtime: number; ctime: number }> {
    return this.app.vault
      .getMarkdownFiles()
      .map((file: any) => ({ path: file.path, mtime: file.stat.mtime, ctime: file.stat.ctime }));
  }

  getStat(path: string): { mtime: number; ctime: number } | null {
    const file = this.getFile(path);
    return file ? { mtime: file.stat.mtime, ctime: file.stat.ctime } : null;
  }

  hasFile(path: string): boolean {
    return !!this.getFile(path);
  }

  read(path: string): Promise<string> {
    return this.app.vault.read(this.getNeededFile(path));
  }

  // A folder path the way it is really spelled in the vault. Windows does not tell "World" from "world",
  // but Obsidian's own list of files does, so a folder that exists must be named exactly as it is.
  getRealDir(dir: string): string {
    let node = this.app.vault.getRoot();
    const spelled: string[] = [];
    for (const part of getIoObs()
      .normalizePath(dir || '')
      .split('/')
      .filter(Boolean)) {
      const children = (node && node.children) || [];
      const match =
        children.find((child: any) => child instanceof getIoObs().TFolder && child.name === part) ||
        children.find(
          (child: any) => child instanceof getIoObs().TFolder && child.name.toLowerCase() === part.toLowerCase()
        );
      spelled.push(match ? match.name : part);
      node = match || null;
    }
    return spelled.join('/');
  }

  async ensureFolder(dir: string): Promise<string> {
    const real = this.getRealDir(dir);
    let current = '';
    for (const part of real.split('/').filter(Boolean)) {
      current = current ? `${current}/${part}` : part;
      if (this.app.vault.getAbstractFileByPath(current)) continue;
      try {
        await this.app.vault.createFolder(current);
      } catch (error) {
        // it appeared in the meantime
      }
    }
    return real;
  }

  // Both answer with the path that was really used.
  async create(path: string, text: string): Promise<string> {
    const dir = await this.ensureFolder(getKtDir(path));
    const real = getIoObs().normalizePath(`${dir ? `${dir}/` : ''}${path.slice(path.lastIndexOf('/') + 1)}`);
    await this.app.vault.create(real, text);
    this.wrote.set(real, Date.now());
    return real;
  }

  async move(path: string, text: string): Promise<string> {
    const dir = await this.ensureFolder(getKtDir(text));
    const real = getIoObs().normalizePath(`${dir ? `${dir}/` : ''}${text.slice(text.lastIndexOf('/') + 1)}`);
    // vault.rename, not fileManager.renameFile: renameFile rewrites every [[link]] to the note, which put the dated
    // Sources name into canon text and page titles
    await this.app.vault.rename(this.getNeededFile(path), real);
    return real;
  }

  async edit(path: string, change: (text: string) => string): Promise<void> {
    await this.app.vault.process(this.getNeededFile(path), change);
    this.wrote.set(path, Date.now());
  }

  async moveToTrash(path: string): Promise<void> {
    const file = this.getFile(path);
    if (!file) return;
    if (typeof this.app.fileManager.trashFile === 'function') await this.app.fileManager.trashFile(file);
    else await this.app.vault.trash(file, false);
  }

  async editFrontmatter(path: string, change: (data: any) => void): Promise<void> {
    await this.app.fileManager.processFrontMatter(this.getNeededFile(path), change);
    this.wrote.set(path, Date.now());
  }

  // Obsidian writes what is typed to disk about two seconds later. Before a note is read because the author asked
  // for something to be done with it, have that written now.
  // Only a note whose editor shows something else than its file is saved. Saving one that shows the same would be
  // pointless; and saving one that has merely not caught up with a line this plugin has just written to the file
  // could put the older text back over that line. So after a write of our own, the editor is given a moment first.
  async flush(path: string): Promise<void> {
    const file = this.getFile(path);
    if (!file || typeof this.app.workspace.getLeavesOfType !== 'function') return;
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (!view || !view.file || view.file.path !== path || typeof view.save !== 'function') continue;
      try {
        if (typeof view.getViewData === 'function' && view.getViewData() === view.data) continue;
        await view.save();
      } catch (error) {
        // what is on disk is used
      }
    }
  }
}

// The names the store has always answered to (Worldkeeper, its tests and the shared note code call them): the same
// methods under the verb-first names above.
Object.assign(KitVaultStore.prototype, {
  file: KitVaultStore.prototype.getFile,
  need: KitVaultStore.prototype.getNeededFile,
  stat: KitVaultStore.prototype.getStat,
  exists: KitVaultStore.prototype.hasFile,
  realDir: KitVaultStore.prototype.getRealDir,
  trash: KitVaultStore.prototype.moveToTrash
});

// Anything the code did not foresee must be seen, not swallowed: every button, link and timer runs through kitSafely(),
// which hands the error to the plugin's handler (kitSetTrouble). kitListen(el, type, fn) = addEventListener +
// kitSafely.
let getKitTroubleHandler: (error: unknown) => void = (error) => console.error(error);
function setKitTrouble(handler: (error: unknown) => void): void {
  getKitTroubleHandler = handler;
}
function getKitOnTrouble(error: unknown): void {
  getKitTroubleHandler(error);
}
function getKitSafely(callback: (...args: any[]) => any) {
  return function (this: any, ...args: any[]) {
    try {
      const result = callback.apply(this, args);
      return result && typeof result.then === 'function'
        ? result.then(undefined, (error: unknown) => void getKitOnTrouble(error))
        : result;
    } catch (error) {
      getKitOnTrouble(error);
      return undefined;
    }
  };
}

function getKitListen(element: HTMLElement, type: string, callback: (...args: any[]) => any): void {
  element.addEventListener(type, getKitSafely(callback));
}

// where a plugin's kit index.ts keeps its vectors: its own plugin folder (from Tucker and Answer Bank)
function getKitPluginIndexStore(plugin: any) {
  return createFileIndexStore(
    plugin.app.vault.adapter,
    () => (plugin.manifest && plugin.manifest.dir) || `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}`
  );
}

// Notes read and written through the vault adapter, by vault path (from Tucker; the Tucker intake writes with it too):
// read, write (makes the folders), list (every file under a folder), move (through Obsidian so links follow), trash
// (the system trash, never a hard delete), nameTaken(basename), exists.
function makeKitAdapterIo(app: any) {
  const getAdapter = (): VaultAdapter => app.vault.adapter;
  const getFolderOf = (path: string) => path.split('/').slice(0, -1).join('/');
  const ensureDir = async (folder: string) => {
    let current = '';
    for (const part of folder.split('/').filter(Boolean)) {
      current = current ? current + '/' + part : part;
      if (!(await getAdapter().exists(current))) await getAdapter().mkdir(current);
    }
  };
  return {
    exists: (path: string) => getAdapter().exists(path),
    read: (path: string) => getAdapter().read(path),
    async write(path: string, text: string) {
      await ensureDir(getFolderOf(path));
      await getAdapter().write(path, text);
    },
    async list(folder: string): Promise<string[]> {
      const files: string[] = [];
      const walk = async (current: string) => {
        if (!(await getAdapter().exists(current))) return;
        const listing = await getAdapter().list(current);
        files.push(...listing.files);
        for (const sub of listing.folders) await walk(sub);
      };
      await walk(folder);
      return files;
    },
    async move(from: string, destination: string) {
      await ensureDir(getFolderOf(destination));
      const file = app.vault.getAbstractFileByPath(from);
      if (file) await app.fileManager.renameFile(file, destination);
      else await getAdapter().rename(from, destination);
    },
    async trash(path: string) {
      const file = app.vault.getAbstractFileByPath(path);
      if (file) await app.vault.trash(file, true);
      else await getAdapter().trashSystem(path); // the system trash, never a hard delete
    },
    nameTaken: (baseName: string) =>
      app.vault.getMarkdownFiles().some((file: any) => file.basename.toLowerCase() === baseName.toLowerCase())
  };
}

// notes inside a folder that a note outside it links to (Obsidian's resolved links); folder without the trailing /
function getKitLinkedFromOutside(app: any, folder: string): Set<string> {
  const linked = new Set<string>();
  const resolvedLinks = app.metadataCache && app.metadataCache.resolvedLinks;
  const prefix = folder + '/';
  if (!resolvedLinks) return linked;
  for (const [source, destinations] of Object.entries(resolvedLinks) as Array<[string, Record<string, number>]>) {
    if (source.startsWith(prefix)) continue;
    for (const destination of Object.keys(destinations)) if (destination.startsWith(prefix)) linked.add(destination);
  }
  return linked;
}

// add an entry at the end of a note; the folder and the note (starting with firstLine) are made when missing
async function appendKitToNote(
  app: any,
  note: { folder: string; path: string; firstLine: string; entry: string }
): Promise<void> {
  const { folder, path, firstLine, entry } = note;
  if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof getIoObs().TFile) await app.vault.append(file, entry);
  else await app.vault.create(path, firstLine + entry);
}

// the plugin's panel: the one already open, else a new one in the right sidebar; brought to the front. Returns the
// leaf.
async function openKitView(app: any, type: string): Promise<any> {
  const { workspace } = app;
  let leaf = workspace.getLeavesOfType(type)[0];
  if (!leaf) {
    leaf = workspace.getRightLeaf(false);
    await leaf.setViewState({ type, active: true });
  }
  workspace.revealLeaf(leaf);
  return leaf;
}

if (typeof module !== 'undefined')
  module.exports = {
    kitRequest: sendKitRequestToUrl,
    kitLocalOnly: setKitLocalOnly,
    getKitIsLocalOnly,
    createFileIndexStore,
    getIoObs,
    KitVaultStore,
    setKitTrouble,
    getKitOnTrouble,
    getKitSafely,
    getKitListen,
    getKitPluginIndexStore,
    kitAdapterIo: makeKitAdapterIo,
    getKitLinkedFromOutside,
    appendKitToNote,
    openKitView
  };
