// caps: none
// The order of the waiting captures in _phone-inbox\. A capture's file is <stamp>-<source>.md; a second thought written
// in the same second is <stamp>-<source>-2.md, then -3 and so on. Sorting the plain names puts "-2" BEFORE the plain
// name ("-" sorts before "."), and "-10" before "-2", so thoughts typed within one second came back scrambled. This
// compares by stamp and source, then by the copy number as a number (the plain name is the first copy).
// Tested in Node: test/phone-inbox/capture-order.test.js.
const COPY_SUFFIX = /^(.*?)(?:-(\d+))?$/;
const FIRST_COPY = 1;

/** @returns the file's name without its folder and its ".md", split into the name and its copy number */
function splitCaptureName(file: string): { base: string; copy: number } {
  const name = file.slice(file.lastIndexOf('/') + 1).replace(/\.md$/, '');
  const match = COPY_SUFFIX.exec(name) as RegExpExecArray;
  return { base: match[1], copy: match[2] ? Number(match[2]) : FIRST_COPY };
}

/** Sort comparator for capture file paths: the order they were written in. */
function compareCaptureFiles(one: string, other: string): number {
  const first = splitCaptureName(one);
  const second = splitCaptureName(other);
  if (first.base !== second.base) return first.base < second.base ? -1 : 1;
  return first.copy - second.copy;
}

if (typeof module !== 'undefined') module.exports = { compareCaptureFiles };
