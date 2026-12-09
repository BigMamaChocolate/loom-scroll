// caps: none
// Shuttle: the phone Home's topic filter remembers its last pick in the plugin's data (settings.homeTag): a tag key
// ('food'), or '' for Everything. No settings screen. Pure; tested in Node: shuttle/test/home/home-tag-setting.test.js.

const MAX_TAG_CHARS = 60;

/** Whatever data.json holds -> a clean tag key (no "#", lower case), or '' (Everything) for anything else. */
function getCleanHomeTag(value: unknown): string {
  if (typeof value !== 'string') return '';
  const key = value
    .replace(/^\s*#?/, '')
    .trim()
    .toLowerCase();
  return key.length > MAX_TAG_CHARS ? '' : key;
}

if (typeof module !== 'undefined') module.exports = { getCleanHomeTag };
