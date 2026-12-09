// caps: none
// Bolts (pure): the path of the daily note for a date, from Obsidian's Daily notes settings (folder and date format).
// Understands the date format words Obsidian's own daily notes use: YYYY YY MMMM MMM MM M DD D dddd ddd, and text in
// [square brackets] kept as written. Local time. Nothing is read or created here.
// getDailyNotePath(dateMs, { folder?, format? }?) -> 'Folder/2026-11-10.md'
// Test: dev/loom/bolts/test/daily-note-path/daily-note-path.test.js

const DEFAULT_FORMAT = 'YYYY-MM-DD';
const TWO_DIGITS = 2;
const PAD = '0';
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_NAME_LENGTH = 3;
// longest words first, so MMMM is not read as two MM
const FORMAT_WORDS = /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd/g;

interface DailyNoteSettings {
  folder?: string;
  format?: string;
}

const getPadded = (value: number): string => String(value).padStart(TWO_DIGITS, PAD);

function getWordFor(word: string, date: Date): string {
  const month = date.getMonth();
  const weekday = date.getDay();
  const byWord: Record<string, string> = {
    YYYY: String(date.getFullYear()),
    YY: String(date.getFullYear()).slice(-TWO_DIGITS),
    MMMM: MONTH_NAMES[month],
    MMM: MONTH_NAMES[month].slice(0, SHORT_NAME_LENGTH),
    MM: getPadded(month + 1),
    M: String(month + 1),
    DD: getPadded(date.getDate()),
    D: String(date.getDate()),
    dddd: WEEKDAY_NAMES[weekday],
    ddd: WEEKDAY_NAMES[weekday].slice(0, SHORT_NAME_LENGTH)
  };
  return byWord[word];
}

function getNameFor(date: Date, format: string): string {
  return format.replace(FORMAT_WORDS, (word: string, literal?: string) =>
    literal === undefined ? getWordFor(word, date) : literal
  );
}

function getCleanFolder(folder: unknown): string {
  return typeof folder === 'string' ? folder.trim().replace(/^\/+|\/+$/g, '') : '';
}

function getDailyNotePath(dateMs: number, settings?: DailyNoteSettings): string {
  const format =
    settings && typeof settings.format === 'string' && settings.format.trim() ? settings.format.trim() : DEFAULT_FORMAT;
  const folder = getCleanFolder(settings && settings.folder);
  const name = `${getNameFor(new Date(dateMs), format)}.md`;
  return folder ? `${folder}/${name}` : name;
}

if (typeof module !== 'undefined') module.exports = { getDailyNotePath };
