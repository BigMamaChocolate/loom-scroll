// caps: notes-read
// Shuttle (mapping): the open project notes of the vault, for the Todo filer: each with its path, name, aliases, body
// and the file's time (the key of its cached vector). Which notes are open projects is the bolts' rule
// (is-open-project.js); the properties come from Obsidian's metadata cache. A note that cannot be read is left out.
// Tested in Node (test/home/open-projects.test.js).
const { isOpenProject } = require('../../../bolts/src/todo-filing/is-open-project.js');

type ProjectNote = { path: string; name: string; aliases: string[]; body: string; mtime: number };
type App = {
  vault: { getMarkdownFiles: () => any[]; cachedRead: (file: any) => Promise<string> };
  metadataCache: { getFileCache: (file: any) => any };
};

/** @returns the aliases property as a list (a single text is a list of one) */
function getAliases(frontmatter: any): string[] {
  const raw = frontmatter && frontmatter.aliases;
  return (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String).filter(Boolean);
}

/** @param app Obsidian's app @param folders the folder-names table's names (the Projects folder) @returns the open
 * projects, by name */
async function getOpenProjects(app: App, folders?: unknown): Promise<ProjectNote[]> {
  const projects: ProjectNote[] = [];
  for (const file of app.vault.getMarkdownFiles()) {
    const cache = app.metadataCache.getFileCache(file);
    const frontmatter = cache && cache.frontmatter;
    if (!isOpenProject(file.path, frontmatter, folders)) continue;

    try {
      const body = await app.vault.cachedRead(file);
      projects.push({
        path: file.path,
        name: file.basename,
        aliases: getAliases(frontmatter),
        body,
        mtime: (file.stat && file.stat.mtime) || 0
      });
    } catch {
      // (a note that cannot be read right now is left out this time)
    }
  }
  return projects.sort((first, second) => first.name.localeCompare(second.name));
}

if (typeof module !== 'undefined') module.exports = { getOpenProjects };
