// caps: none
// Bolts (pure): note names. Ports safe_name, unique_name and source_label of dev/engine/zk.py.
// getSafeName(title, maxLength = 90) -> a name legal on Windows that does not break Obsidian links
// getUniqueName(name, takenLowerCase) -> name, or "name (2)", "name (3)" ... the first one not taken
// getSourceLabel(fileName) -> the human part of a file name (no extension, no ".transcript", no leading date)
// Tested in Node (test/atomic-note-format/names.test.js).
const { PY_SPACE_CLASS, stripChars, stripEnd, takeChars, makeFirstUpper, stripSpace } = require('./py-text.ts');

const BAD_CHARACTERS = /[\\/:*?"<>|#^[\]\x00-\x1f]/g;
const NAME_SPACE_RUNS = new RegExp(`${PY_SPACE_CLASS}+`, 'g');
const RESERVED_NAMES = new Set(['con', 'prn', 'aux', 'nul']);
const LAST_NUMBERED_PORT = 9;
for (let number = 1; number <= LAST_NUMBERED_PORT; number++) {
  RESERVED_NAMES.add(`com${number}`);
  RESERVED_NAMES.add(`lpt${number}`);
}
// 2026-10-05, 20261005, 2026-10-05 18:45, 20261005-184500 ... at the front of a file name
const DATE_PREFIX =
  /^[0-9]{4}[-_.]?[0-9]{2}[-_.]?[0-9]{2}(?:[ T_-]+[0-9]{2}[-_.:]?[0-9]{2}(?:[-_.:]?[0-9]{2})?)?[ _-]*/;
const TRANSCRIPT_SUFFIX = /\.transcript$/i;
const NAME_LENGTH = 90;
const LABEL_LENGTH = 60;

function getSafeName(title: string, maxLength: number = NAME_LENGTH): string {
  const spaced = title.replace(BAD_CHARACTERS, ' ').replace(NAME_SPACE_RUNS, ' ');
  const trimmed = stripEnd(takeChars(stripChars(spaced, ' .'), maxLength), ' .');
  const name = trimmed || 'Untitled';
  const safe = RESERVED_NAMES.has(name.toLowerCase()) ? `${name} note` : name;
  return makeFirstUpper(safe);
}

function getUniqueName(name: string, takenLowerCase: Set<string>): string {
  let candidate = name;
  let number = 2;
  while (takenLowerCase.has(candidate.toLowerCase())) {
    candidate = `${name} (${number})`;
    number++;
  }
  return candidate;
}

/** Python's Path(fileName).stem: the last path part without its final extension. */
function getFileStem(fileName: string): string {
  const parts = fileName.split(/[\\/]/);
  const last = parts[parts.length - 1];
  const dot = last.lastIndexOf('.');
  return dot > 0 && dot < last.length - 1 ? last.slice(0, dot) : last;
}

function getSourceLabel(fileName: string): string {
  const withoutTranscript = getFileStem(fileName).replace(TRANSCRIPT_SUFFIX, '');
  const stem = stripSpace(withoutTranscript.replace(DATE_PREFIX, ''));
  return stem ? getSafeName(stem, LABEL_LENGTH) : 'Note';
}

if (typeof module !== 'undefined') module.exports = { getSafeName, getUniqueName, getSourceLabel };
