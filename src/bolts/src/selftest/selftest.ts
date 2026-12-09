// caps: notes-write, local-model, engine
// One self-test for every plugin in the family. The user runs it in real Obsidian (command "Self-test"); the result is
// a
// file the agent can read, so a real-Obsidian check needs no copying from the screen.
// Object.assign(MyPlugin.prototype, selfTestMethods({ ... })) gives the plugin selfTest() -> the result lines.
// Options (each plugin keeps its own words):
//   name ('Tucker'), meantFor ('the Personal vault'),
//   header ('# Tucker self-test\n' for a note, or 'Dealer self-test' for a log), where (shown in the notice),
//   write(plugin, text)  where the result goes (default: selftest.log in the plugin's own folder),
//   checks: [ stCheck.panel(...), selfTestView.sprite(...) (Tapestry selftest-view.js, with the notify option),
//   stCheck.ollama(...), stCheck.engine(...), { name, run: async (plugin, ctx) -> [pass, detail] } ]
// Every result starts with the kit version and the vault folder. A check that throws is a FAIL with its message.
// kit requires (dev/tools/to-modules.js)
const { ktVaultBase } = require('../text/text.ts');
const { kitRequest } = require('../obsidian-io/obsidian-io.ts');
const { kitProvided } = require('../kit-provided/kit-provided.js');
const HTTP_OK = 200;
/** One self-test check: a name and a run() that answers [pass, detail?]. `ctx` is shared by the checks of one run. */
interface SelfTestCheck {
  name: string;
  run: (plugin: any, ctx: any) => Promise<[boolean, string?]>;
}

const stCheck = {
  // opens the plugin's panel; later checks find it in ctx.view
  panel: (open: (plugin: any) => Promise<any>): SelfTestCheck => ({
    name: 'panel opens',
    run: async (plugin, ctx) => {
      const view = await open(plugin);
      Object.assign(ctx, { view });
      return [!!(view && view.contentEl && view.contentEl.isConnected)];
    }
  }),
  // ollama(p) -> { url, chat, embed }: is Ollama up, and are the models there
  ollama: (models: (plugin: any) => { url: string; chat?: string; embed?: string }): SelfTestCheck => ({
    name: 'Ollama reachable',
    run: async (plugin) => {
      const wanted = models(plugin);
      let reply;
      try {
        reply = await kitRequest(wanted.url + '/api/tags', { method: 'GET' });
      } catch (requestError) {
        return [false, 'not running'];
      }
      const installedNames: string[] = ((reply.json && reply.json.models) || []).map((model: any) => model.name);
      const getPresence = (wantedModel: string) =>
        installedNames.some((name) => name === wantedModel || name.startsWith(wantedModel + ':'))
          ? 'present'
          : 'MISSING';
      return [
        reply.status === HTTP_OK,
        [
          wanted.chat ? `chat model ${getPresence(wanted.chat)}` : '',
          wanted.embed ? `embed model ${getPresence(wanted.embed)}` : ''
        ]
          .filter(Boolean)
          .join(', ')
      ];
    }
  }),
  // the Note Taker engine (kit engine.ts) answers
  engine: (): SelfTestCheck => ({
    name: 'engine running',
    run: async (plugin) => [await plugin.engine.alive(), plugin.engine.folder ? plugin.engine.folder() : '']
  })
};

function getSelfTestMethods(options: {
  name: string;
  meantFor: string;
  header?: string;
  where?: string;
  failWhere?: string;
  write?: (plugin: any, text: string) => Promise<unknown>;
  checks?: SelfTestCheck[];
  notify: (text: string) => void; // shows the result notice (selfTestView.notify)
}) {
  const defaultWrite = async (plugin: any, text: string) => {
    const dir =
      (plugin.manifest && plugin.manifest.dir) || `${plugin.app.vault.configDir}/plugins/${plugin.manifest.id}`;
    await plugin.app.vault.adapter.write(dir + '/selftest.log', text);
  };
  return {
    async selfTest(this: any): Promise<string[]> {
      const lines: string[] = [];
      const record = (name: string, isPass: boolean, detail?: string) =>
        lines.push(`- ${isPass ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
      record('kit version', true, kitProvided('KIT_VERSION'));
      record('vault folder', true, ktVaultBase(this.app) + ` (${options.name} is meant for ${options.meantFor})`);
      const ctx = {};
      for (const check of options.checks || []) {
        try {
          const [isPass, detail] = await check.run(this, ctx);
          record(check.name, isPass, detail);
        } catch (checkError: any) {
          record(check.name, false, checkError && checkError.message ? checkError.message : String(checkError));
        }
      }
      const text =
        `${options.header || options.name + ' self-test'}\n${new Date().toISOString()}\n` + `\n${lines.join('\n')}\n`;
      await (options.write || defaultWrite)(this, text);
      const where = options.where || 'selftest.log in the plugin folder';
      options.notify(
        lines.some((line) => line.includes('FAIL'))
          ? `${options.name} self-test: something failed. See ${options.failWhere || where}.`
          : `${options.name} self-test passed. See ${where}.`
      );
      return lines;
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getSelfTestMethods, stCheck };
