// caps: notes-read, notes-write, engine
// Small text, date and path helpers every plugin had its own copy of. Pure: no Obsidian, tested in Node.
// Names start with "kt" so they never clash with a plugin's own names inside one main.js. All are function
// declarations, so code placed above the kit block can use them too. The first names (ktDay, ktClock, ktDaysBetween,
// ktSquash, ktBase, ktVaultBase, ktSafeName, ktNameWords, ktNameTokens, kitMix) stay exported as aliases of their
// verb names (getKtDay, ... mixKit).
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_DAY = 86400000;
const PAD_WIDTH = 2;
const HALF_HOUR_STEPS = 2;
const DEFAULT_SAFE_NAME_LENGTH = 60;
const DEFAULT_SAFE_TITLE_LENGTH = 80;
const DECIMAL_DAY_LENGTH = 10;
const HEX_RADIX = 16;
const HEX_WIDTH = 8;
const HASH_SEED = 0x811c9dc5;
const HASH_PRIME = 0x01000193;
const HASH_MIX = 0x85ebca6b;
const STEM_MIN_LENGTH = 3;
const STEM_SUFFIX_MIN = 4;
const TOKEN_MIN_LENGTH = 3;
const FIRST_ATTEMPT = 2;
function getKtPad(count: number | string): string {
  return String(count).padStart(PAD_WIDTH, '0');
}
function getKtDay(date: Date): string {
  return `${date.getFullYear()}-${getKtPad(date.getMonth() + 1)}-${getKtPad(date.getDate())}`;
} // 2026-10-18 (local)
function getKtClock(date: Date): string {
  return `${getKtPad(date.getHours())}:${getKtPad(date.getMinutes())}`;
} // 09:05
function getKtDaysBetween(fromDay: string, toDay: string): number {
  return Math.floor((Date.parse(toDay + 'T12:00:00') - Date.parse(fromDay + 'T12:00:00')) / MS_PER_DAY);
} // two ktDay strings
function getKtMmss(seconds: number): string {
  return `${getKtPad(Math.floor(seconds / SECONDS_PER_MINUTE))}:${getKtPad(seconds % SECONDS_PER_MINUTE)}`;
} // recording timer
function getKtSquash(text: any): string {
  return String(text === null || text === undefined ? '' : text)
    .replace(/\s+/g, ' ')
    .trim();
} // one line, single spaces
function getKtBase(path: string): string {
  return String(path).split('/').pop()!.replace(/\.md$/i, '');
} // note name from a vault path
function getKtTidyPath(path: any): string {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
} // compare paths across \ and /
function getKtSamePath(left: any, right: any): boolean {
  return getKtTidyPath(left) === getKtTidyPath(right);
}
function getKtVaultBase(app: any): string {
  const adapter = app && app.vault && app.vault.adapter;
  return adapter && typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : '';
} // the vault's folder on disk ('' on mobile)
function getKtPlural(count: number, one: string, many?: string): string {
  return `${count} ${count === 1 ? one : many || one + 's'}`;
} // 1 file, 3 files
// a title that is safe as a file name: no \ / : * ? " < > | # ^ [ ], no trailing punctuation, at most `max` letters
function getKtSafeName(title: any, maxLength?: number): string {
  const cleaned = String(title || '')
    .replace(/[\\/:*?"<>|#^\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:!?…\s]+$/, '');
  return cleaned.slice(0, maxLength || DEFAULT_SAFE_NAME_LENGTH).trim();
}

// a kit method set onto a plugin class, the way class methods are (not enumerable; getters kept)
function mixKit(pluginClass: { prototype: any }, methods: object) {
  const descriptors = Object.getOwnPropertyDescriptors(methods);
  for (const key of Object.keys(descriptors)) descriptors[key].enumerable = false;
  Object.defineProperties(pluginClass.prototype, descriptors);
  return pluginClass;
}
// --- from Worldkeeper (2026-10-18): names, lists and stamps every plugin can use ---
function getKtEscapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function trimKtSlashes(path: any): string {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim();
}
function getKtDir(path: string): string {
  return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
} // folder of a vault path
function getKtInside(path: string, dir: string): boolean {
  return !!dir && path.toLowerCase().startsWith(dir.toLowerCase() + '/');
}
function getKtStamp(date: Date): string {
  return `${getKtDay(date)} ${getKtPad(date.getHours())}${getKtPad(date.getMinutes())}`;
} // 2026-10-18 0905
function getKtSameForm(text: any): string {
  return getKtSquash(text)
    .toLowerCase()
    .replace(/[.!?]+$/, '');
}
function getKtSameText(left: any, right: any): boolean {
  return getKtSameForm(left) === getKtSameForm(right);
}
function getKtList(value: any): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value))
    return value
      .filter((item) => item !== null && item !== undefined)
      .map((item) => getKtSquash(item))
      .filter(Boolean);
  return String(value).split(',').map(getKtSquash).filter(Boolean);
}
function getKtText(value: any): string {
  if (value === null || value === undefined) return '';
  // some YAML readers turn 2026-10-06 into a date
  if (value instanceof Date) return isNaN(value as any) ? '' : value.toISOString().slice(0, DECIMAL_DAY_LENGTH);
  return getKtSquash(value);
}
function getKtHash(text: string): string {
  let hashA = HASH_SEED;
  let hashB = HASH_PRIME ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i);
    hashA = Math.imul(hashA ^ charCode, HASH_PRIME);
    hashB = (Math.imul(hashB ^ charCode, HASH_MIX) + hashA) | 0;
  }
  return [hashA, hashB].map((hash) => (hash >>> 0).toString(HEX_RADIX).padStart(HEX_WIDTH, '0')).join('');
}
const KT_ARTICLES = /^(the|a|an)\s+/i;
const KT_RESERVED = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9'
]);
const KT_FILLER = new Set([
  'of',
  'the',
  'and',
  'in',
  'on',
  'at',
  'to',
  'for',
  'from',
  'a',
  'an',
  'de',
  'la',
  'le',
  'von',
  'van',
  'der'
]);
function getKtStem(word: string): string {
  // just enough to make "Dog" and "Dogs" one page
  const lower = word.toLowerCase();
  if (lower.length <= STEM_MIN_LENGTH) return lower;
  const stem = lower.slice(0, lower.length - STEM_MIN_LENGTH);
  if (lower.endsWith('ies') && lower.length > STEM_SUFFIX_MIN) return stem + 'y';
  if (lower.endsWith('ves') && lower.length > STEM_SUFFIX_MIN) return stem + 'f';
  if (/(sses|xes|ches|shes|zes)$/.test(lower)) return lower.slice(0, lower.length - PAD_WIDTH);
  if (lower.endsWith('s') && !/(ss|us|is)$/.test(lower)) return lower.slice(0, lower.length - 1);
  return lower;
}
function getKtNameWords(name: any): string[] {
  const plain = getKtSquash(name).toLowerCase().replace(/[‘’]/g, "'").replace(KT_ARTICLES, '').replace(/'s\b/g, '');
  return plain
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(getKtStem);
}
function getKtNameKey(name: any): string {
  return getKtNameWords(name).join(' ');
}
function getKtNameTokens(name: any): string[] {
  return getKtNameWords(name).filter((word) => word.length >= TOKEN_MIN_LENGTH && !KT_FILLER.has(word));
}
function getKtSafeTitle(name: any, maxLength?: number, shouldKeepArticle?: boolean): string {
  // a note name that is legal on Windows and cannot break a [[link]]
  let title = getKtSquash(name);
  // before the next step, or the "A" of "A/B" would be taken for an article
  if (!shouldKeepArticle) title = title.replace(KT_ARTICLES, '');
  title = getKtSquash(title.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' '));
  title = title
    .replace(/^[.\s]+/, '')
    .slice(0, maxLength || DEFAULT_SAFE_TITLE_LENGTH)
    .replace(/[.\s]+$/, '');
  if (!title) title = 'Untitled';
  if (KT_RESERVED.has(title.toLowerCase())) title += ' page';
  return title[0].toUpperCase() + title.slice(1);
}
function getKtUniqueName(name: string, taken: Set<string>): string {
  let unique = name;
  for (let attempt = FIRST_ATTEMPT; taken.has(unique.toLowerCase()); attempt++) unique = `${name} (${attempt})`;
  return unique;
}
function getKtFirstWords(text: any, count: number): string {
  return getKtSquash(text).split(' ').slice(0, count).join(' ');
}

// "2026-10-07 0514 The sky is blue" -> "The sky is blue": the date is shown beside it anyway
function getKtSourceLabel(source: any): string {
  return String(source).replace(/^\d{4}-\d{2}-\d{2} \d{4} /, '') || String(source);
}

function getKtWhen(iso: string | number | Date): string {
  const date = new Date(iso);
  if (isNaN(date as any)) return '';
  const isToday = getKtDay(new Date()) === getKtDay(date);
  const time = `${getKtPad(date.getHours())}:${getKtPad(date.getMinutes())}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return isToday ? time : `${date.getDate()} ${months[date.getMonth()]}, ${time}`;
}

function getKtEstimate(minutes: any): string {
  const rounded = Math.round(Number(minutes) || 0);
  if (rounded <= 0) return '';
  if (rounded < MINUTES_PER_HOUR) return rounded + ' min';
  const hours = Math.round((rounded / MINUTES_PER_HOUR) * HALF_HOUR_STEPS) / HALF_HOUR_STEPS;
  return hours + ' h';
}

// "EST 02:00" readout: minutes as mm:ss
function getKtEstClock(minutes: any): string {
  const rounded = Math.round(Number(minutes) || 0);
  return rounded > 0 ? String(rounded).padStart(PAD_WIDTH, '0') + ':00' : '';
}

// redraw only when the data changed: seen holds what each key last showed (from the engine board and Worldkeeper)
function getKitChanged(seen: Record<string, string>, key: string, payload: any): boolean {
  const signature = JSON.stringify(payload);
  if (seen[key] === signature) return false;
  Object.assign(seen, { [key]: signature });
  return true;
}

// the old names of the renamed helpers, still exported so no caller changes
const kitMix = mixKit;
const ktDay = getKtDay;
const ktClock = getKtClock;
const ktDaysBetween = getKtDaysBetween;
const ktSquash = getKtSquash;
const ktBase = getKtBase;
const ktVaultBase = getKtVaultBase;
const ktSafeName = getKtSafeName;
const ktNameWords = getKtNameWords;
const ktNameTokens = getKtNameTokens;
if (typeof module !== 'undefined')
  module.exports = {
    mixKit,
    kitMix,
    getKtPad,
    getKtDay,
    ktDay,
    getKtClock,
    ktClock,
    getKtDaysBetween,
    ktDaysBetween,
    getKtMmss,
    getKtSquash,
    ktSquash,
    getKtBase,
    ktBase,
    getKtTidyPath,
    getKtSamePath,
    getKtVaultBase,
    ktVaultBase,
    getKtPlural,
    getKtSafeName,
    ktSafeName,
    getKtEscapeRegExp,
    trimKtSlashes,
    getKtDir,
    getKtInside,
    getKtStamp,
    getKtSameText,
    getKtList,
    getKtText,
    getKtHash,
    KT_ARTICLES,
    KT_RESERVED,
    KT_FILLER,
    getKtStem,
    getKtNameWords,
    ktNameWords,
    getKtNameKey,
    getKtNameTokens,
    ktNameTokens,
    getKtSafeTitle,
    getKtUniqueName,
    getKtFirstWords,
    getKtSourceLabel,
    getKtWhen,
    getKtEstimate,
    getKtEstClock,
    getKitChanged
  };
