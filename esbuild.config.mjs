// Builds main.js and styles.css from the source in src/. `npm run build` runs this file.
// It follows the monorepo's own plugin build step for step, so the two outputs match the released files byte for byte.
// The options line below is filled in when the release repo is laid out.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const OPTIONS = {"pluginFolder":"plugins/loom-personal","providedFile":"bolts/src/kit-provided/kit-provided.js","kitVersion":"0.27.24","pluginSrc":"src/plugin.js","prefix":"lp","renameClasses":{"from":"wh","to":"lp"},"cssParts":["../../tapestry/src/fonts/look-fonts.css","../../tapestry/src/home/home-base.css","../../tapestry/src/home/home-type-roles.css","../../tapestry/src/art/art-cards.css","../../tapestry/src/home/home-sets.css","../../tapestry/src/art/art-banner.css","../../tapestry/src/settings/settings.css","../../tapestry/src/settings/list-and-pages.css","../../tapestry/src/settings/page-controls.css","../../tapestry/src/settings/picture-slot.css","../../tapestry/src/settings/source-pictures.css","../../tapestry/src/settings/card-rows.css","../../tapestry/src/settings/look-pages.css","../../tapestry/src/settings/engine-pages.css","../../tapestry/src/home/home-responsive.css","../../tapestry/src/home/home-look-palette.css","../../tapestry/src/home/home-look-inline-sides.css","../../tapestry/src/home/home-look-cards.css","../../tapestry/src/home/home-look-card-buttons.css","../../tapestry/src/home/home-look-pictures.css","../../tapestry/src/home/home-look-project-covers.css","../../tapestry/src/home/home-look-phone-cards.css","../../tapestry/src/home/home-look-phone-extras.css","../../tapestry/src/home/home-look-samples.css","../../tapestry/src/home/home-look-hover.css","../../tapestry/src/home/home-look-motion.css","../../tapestry/src/home/home-glyph-motion.css","../../tapestry/src/home/home-hero.css","../../tapestry/src/home/home-hero-phone.css","../../tapestry/src/home/home-pinned-bar.css","../../tapestry/src/home/home-desktop-top-button.css","../../tapestry/src/home/home-opening.css","../../tapestry/src/home/home-micro-phone.css","../../tapestry/src/home/home-micro-cards.css","../../tapestry/src/home/home-todos-card.css","../../tapestry/src/home/home-project-idea-card.css","../../tapestry/src/home/home-start-card.css","../../tapestry/src/home/home-tides.css","../../tapestry/src/home/home-phone-card.css","../../tapestry/src/home/home-phone-post.css","../../tapestry/src/home/home-phone-parallax.css","../../tapestry/src/home/home-phone-rows.css","../../tapestry/src/home/home-next-event-rows.css","../../tapestry/src/windows/loom-window.css","../../tapestry/src/windows/tag-promote-search.css","../../tapestry/src/windows/sort-waiting-screenshots.css","../../tapestry/src/windows/youtube-likes.css","../../tapestry/src/views/loom-panel.css","../../tapestry/src/css/less-motion-stops-all-animation.css"],"bundleText":[["require(\"child_process\")","null"],["\"child_process\"","null"]]};

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(ROOT, 'src');
const PLUGIN = path.join(SOURCE, OPTIONS.pluginFolder);
const DIST = path.join(PLUGIN, 'dist');
const BUILD_ID_CHARS = 12;
const EXTERNAL = ['obsidian', 'electron'];
// the Home board layout files, whose text gives the layout id (loom-personal only; used when its marker is in the bundle)
const LAYOUT_ENTRIES = [
  'tapestry/src/art/look-motif-board.ts',
  'tapestry/src/art/laid-boards-store.ts',
  'plugins/loom-personal/src/laid-boards-methods.js'
].map((file) => path.join(SOURCE, file));

const forwardSlashes = (file) => file.split(path.sep).join('/');

function writeEntry(entryFile) {
  const providedFile = forwardSlashes(path.join(SOURCE, OPTIONS.providedFile));
  const pluginFile = forwardSlashes(path.join(PLUGIN, OPTIONS.pluginSrc));
  const entry = [
    '// caps: none',
    `/* ---- shared kit ${OPTIONS.kitVersion} (dev/loom/bolts, shuttle, tapestry; bundled by esbuild) ---- */`,
    `const KIT_VERSION = '${OPTIONS.kitVersion}';`,
    `require('${providedFile}').kitProvide({ KIT_VERSION, obsidian: require('obsidian') });`,
    `module.exports = require('${pluginFile}');`,
    ''
  ].join('\n');
  fs.mkdirSync(path.dirname(entryFile), { recursive: true });
  fs.writeFileSync(entryFile, entry);
}

// kit files are named kit/<file>.js in the bundle, not by their folders
function pathFreeBundle(code, meta) {
  const swaps = new Map();
  for (const input of Object.keys(meta.inputs)) {
    if (!path.relative(PLUGIN, path.resolve(PLUGIN, input)).startsWith('..')) continue;
    const stable = 'kit/' + path.basename(input).replace(/\.ts$/, '.js');
    swaps.set(`// ${input}\n`, `// ${stable}\n`);
    swaps.set(`${JSON.stringify(input)}(`, `${JSON.stringify(stable)}(`);
  }
  if (!swaps.size) return code;
  const escaped = [...swaps.keys()].map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return code.replace(new RegExp(escaped.join('|'), 'g'), (found) => swaps.get(found));
}

function getLayoutId() {
  const folder = path.dirname(LAYOUT_ENTRIES[0]);
  const result = esbuild.buildSync({
    entryPoints: LAYOUT_ENTRIES,
    bundle: true,
    write: false,
    outdir: path.join(folder, '.layout-id-out'),
    format: 'cjs',
    platform: 'node',
    external: EXTERNAL,
    metafile: true,
    absWorkingDir: folder,
    logLevel: 'error'
  });
  const files = [...new Set(Object.keys(result.metafile.inputs).map((input) => path.resolve(folder, input)))].sort();
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(path.relative(folder, file).split(path.sep).join('/') + '\0');
    hash.update(fs.readFileSync(file) + '\0');
  }
  return hash.digest('hex').slice(0, BUILD_ID_CHARS);
}

function withBuildId(code) {
  const marker = '/*__BUILD_ID__*/';
  if (!code.includes(marker)) return code;
  const id = createHash('sha256').update(code).digest('hex').slice(0, BUILD_ID_CHARS);
  return code.split(marker).join(id);
}

function renameClassPrefix(code, { from, to }) {
  const classes = new RegExp(`(?<![A-Za-z0-9_$-])${from}-(?=[a-z0-9])`, 'g');
  const variables = new RegExp(`--${from}-(?=[a-z])`, 'g');
  const fonts = new RegExp(`(['"])${from.toUpperCase()} (?=[A-Z])`, 'g');
  return code.replace(classes, `${to}-`).replace(variables, `--${to}-`).replace(fonts, `$1${to.toUpperCase()} `);
}

function minifyLast(code) {
  return esbuild.transformSync(code, {
    loader: 'js',
    minifyWhitespace: true,
    minifySyntax: true,
    minifyIdentifiers: true,
    keepNames: false,
    legalComments: 'none',
    charset: 'utf8'
  }).code;
}

function buildScript() {
  const entryFile = path.join(DIST, '.build', 'main.js.entry.js');
  const outFile = path.join(DIST, 'main.js');
  writeEntry(entryFile);
  const result = esbuild.buildSync({
    entryPoints: [entryFile],
    outfile: outFile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    external: EXTERNAL,
    minify: false,
    metafile: true,
    absWorkingDir: PLUGIN,
    logLevel: 'error'
  });
  const spelled = (OPTIONS.bundleText || []).reduce(
    (code, [from, to]) => code.split(from).join(to),
    pathFreeBundle(fs.readFileSync(outFile, 'utf8'), result.metafile)
  );
  const layoutId = spelled.includes('/*__LAYOUT_ID__*/') ? getLayoutId() : '';
  const withIds = withBuildId(spelled).split('/*__LAYOUT_ID__*/').join(layoutId);
  const built = withIds.split('/*__BUILT_AT__*/').join('');
  const text = OPTIONS.renameClasses ? renameClassPrefix(built, OPTIONS.renameClasses) : built;
  fs.writeFileSync(path.join(ROOT, 'main.js'), minifyLast(text));
}

function prefixCss(css, prefix) {
  return css
    .replace(/\.tp-(?=[a-z])/g, `.${prefix}-`)
    .replace(/--tp-(?=[a-z])/g, `--${prefix}-`)
    .replace(/(['"])TP ([A-Z][A-Za-z]+)\1/g, `$1${prefix.toUpperCase()} $2$1`);
}

function buildStyles() {
  const css = OPTIONS.cssParts.map((part) => fs.readFileSync(path.join(PLUGIN, part), 'utf8')).join('');
  const minified = esbuild.transformSync(prefixCss(css, OPTIONS.prefix), {
    loader: 'css',
    minifyWhitespace: true,
    minifySyntax: false,
    minifyIdentifiers: false,
    legalComments: 'none',
    charset: 'utf8'
  }).code;
  fs.writeFileSync(path.join(ROOT, 'styles.css'), minified);
}

buildScript();
buildStyles();
