// caps: none
// Shuttle (mapping): a path the person typed (a Filing folder, the Scratch page) as Obsidian spells it, for every
// vault call. Bolts never require 'obsidian', so the normalizePath comes from the bundle's header through the
// kit-provided registry; outside a bundle (Node tests) the path is left as it is. An empty path stays empty, because
// Obsidian reads "" as the vault root and the settings use "" for "not set".
// Test: dev/loom/shuttle/test/home/vault-path.test.js
const { kitProvided } = require('../../../bolts/src/kit-provided/kit-provided.js');

/** @param path a folder or file path from settings or typed text @returns the path to hand to the vault */
function getVaultPath(path: string): string {
  const obsidian = kitProvided('obsidian');
  return path && obsidian ? obsidian.normalizePath(path) : path;
}

if (typeof module !== 'undefined') module.exports = { getVaultPath };
