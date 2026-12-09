// caps: none
// Shuttle: the text of a daily note Loom creates from the Daily notes template, as Obsidian's own "Open today's daily
// note" does it: {{title}} and {{date}} are the note's name, {{time}} is the clock now; other text stays as written.
// getNoteTitle(path) -> 'Daily/2026-11-10.md' gives '2026-11-10'
// getDailyNoteText(template, path, now) -> the note's first text ('' when there is no template)
// Test: dev/loom/shuttle/test/home/daily-note-text.test.js

const MD_EXTENSION = /\.md$/;
const TWO_DIGITS = 2;
const PAD = '0';

const getPadded = (value: number): string => String(value).padStart(TWO_DIGITS, PAD);

/** The note's name without its folder or .md. */
function getNoteTitle(path: string): string {
  const name = path.split('/').pop() || path;
  return name.replace(MD_EXTENSION, '');
}

/** The template with {{title}}, {{date}} and {{time}} filled in. */
function getDailyNoteText(template: string, path: string, now: number): string {
  if (!template) return '';
  const title = getNoteTitle(path);
  const clock = new Date(now);
  const time = `${getPadded(clock.getHours())}:${getPadded(clock.getMinutes())}`;
  return template
    .replace(/\{\{title\}\}/g, title)
    .replace(/\{\{date\}\}/g, title)
    .replace(/\{\{time\}\}/g, time);
}

if (typeof module !== 'undefined') module.exports = { getNoteTitle, getDailyNoteText };
