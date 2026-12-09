// caps: none
// Bolts (pure): what the Merge button of a "One note or two?" card writes. The action is a list of writes for the
// commander, so it is one undo step: the first note gets the second note's words at its bottom, and the second note
// goes to Obsidian's trash (recoverable; the undo makes it again with its text).
// getJoinedText(firstText, secondText) -> the first text, a blank line, then the second text without its properties
// applyDuplicateMerge(cmd, ctx) -> { writes } | { error }   ctx = { findings, read }
const { getBodyAfterFrontMatter } = require('../note-text/note-text.ts');

const MERGE = 'merge';

/** The text of a note after its properties, line ends made plain. */
const getBodyOf = (text: string): string => getBodyAfterFrontMatter(text, 'merge').replace(/\r\n/g, '\n');

/** The first note's text with the second note's words (no properties) under a blank line at the bottom. */
function getJoinedText(firstText: string, secondText: string): string {
  const first = firstText.replace(/\s+$/, '');
  const second = getBodyOf(secondText).trim();
  if (!second) return firstText;
  return (first ? first + '\n\n' : '') + second + '\n';
}

type MergeContext = {
  findings: { data: { first: { path: string }; second: { path: string } } }[];
  read: (path: string) => Promise<string | undefined>;
};

async function applyDuplicateMerge(cmd: { actionId: string }, ctx: MergeContext) {
  if (cmd.actionId !== MERGE) return { error: 'nothing can do that action' };
  const pair = ctx.findings[0];
  if (!pair) return { error: 'That pair is not there any more.' };
  const firstPath = pair.data.first.path;
  const secondPath = pair.data.second.path;
  const firstText = await ctx.read(firstPath);
  const secondText = await ctx.read(secondPath);
  if (typeof firstText !== 'string' || typeof secondText !== 'string')
    return { error: 'One of those notes is not there any more, so nothing was merged.' };
  return {
    writes: [
      { path: firstPath, before: firstText, after: getJoinedText(firstText, secondText) },
      { path: secondPath, before: secondText, shouldTrash: true }
    ]
  };
}

if (typeof module !== 'undefined') module.exports = { getJoinedText, applyDuplicateMerge };
