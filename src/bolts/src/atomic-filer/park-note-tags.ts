// caps: none
// Bolts (pure): a parked thought in the Inbox. The Park door writes `<stamp>-park.md` (or `-park-2.md`) with its words
// and, on the last line, the Park tag. The filer reads those files from the Park folder, and the tag goes on as a topic
// of every note made from them (so Open loops still shows them), not into the text the AI splits.
// isParkName(name) -> whether a file name (claim marks allowed) is a parked thought
// takeParkTags(text) -> { text, tags }: the text without its last line when that line is only #tags, and those tags
// Tested in Node (test/atomic-filer/park-note-tags.test.js).
const PARK_NAME = /-park(-\d+)?(\.claim-[a-z0-9]+-\d+)?\.md$/i;
const TAGS_LINE = /^\s*(#[^\s#]+\s*)+$/;
const MIN_LINES = 2;
const TAG_WORD = /#([^\s#]+)/g;

const isParkName = (name: string): boolean => PARK_NAME.test(name);

function takeParkTags(text: string): { text: string; tags: string[] } {
  const lines = text.replace(/\n+$/, '').split('\n');
  const last = lines[lines.length - 1];
  if (lines.length < MIN_LINES || !TAGS_LINE.test(last)) return { text, tags: [] };
  const tags = [...last.matchAll(TAG_WORD)].map((match) => match[1].toLowerCase());
  return { text: `${lines.slice(0, -1).join('\n').replace(/\n+$/, '')}\n`, tags };
}

if (typeof module !== 'undefined') module.exports = { isParkName, takeParkTags };
