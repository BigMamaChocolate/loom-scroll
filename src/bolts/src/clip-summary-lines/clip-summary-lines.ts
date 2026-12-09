// caps: none
// Bolts (pure): the model's reply to "summarize this clipping", cut hard into plain lines.
// getSummaryLines(text) -> at most 10 lines: a thinking block and a preamble line ("Here is a summary:") are dropped,
// heading marks, bullet marks, numbering and bold marks are stripped, blank lines go. Not a string: no lines.
// Tested in Node (test/clip-summary-lines/clip-summary-lines.test.js).
const MAX_LINES = 10;
const THINKING = /<think>[\s\S]*?<\/think>/gi;
const HEADING_MARK = /^#{1,6}\s+/;
const BULLET_MARK = /^[-*•+](?:\s+|$)/;
const NUMBER_MARK = /^\d+[.)]\s+/;
const BOLD_MARK = /\*\*|__/g;
const PREAMBLE =
  /^(?:sure|okay|ok|certainly|of course|here|below|the following|summary|key points|main points|in summary)\b.*:$/i;

function getCleanLine(raw: string): string {
  return raw
    .trim()
    .replace(HEADING_MARK, '')
    .replace(BULLET_MARK, '')
    .replace(NUMBER_MARK, '')
    .replace(BOLD_MARK, '')
    .trim();
}

function getSummaryLines(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  return text
    .replace(THINKING, '')
    .split(/\r?\n/)
    .map(getCleanLine)
    .filter((line) => line && !PREAMBLE.test(line))
    .slice(0, MAX_LINES);
}

if (typeof module !== 'undefined') module.exports = { getSummaryLines, MAX_LINES };
