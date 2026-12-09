// caps: none
// Bolts (pure): which filed notes the note engine (dev\engine) gets a copy of. Only kinds that read as content to think
// with: quote, idea, project, music. Never other (a receipt, a code), to-do (it becomes Tasks\ notes), person or event
// (they become People\ and Events\ notes). A note with no kind is still copied, as before the kinds existed.
// ENGINE_KINDS: the kinds handed over.
// getIsEngineKind(kind) -> true when a note of that kind (or no kind) gets a copy
// getEngineCopyName(taken, isVoice) -> '<stamp>-screenshot.md' or '<stamp>-voice.md' from taken ('2026-11-04T10:05'),
//   the same name File it gives, so the engine's inbox looks alike whichever way the copy came
const { SHOT_KINDS } = require('../guess-screenshot-kind/guess-screenshot-kind.ts');

const DATE_DIGITS = 8;
const MINUTE_END = 12;
const STAMP_TIME_WIDTH = 6;
const ENGINE_KINDS = ['quote', 'idea', 'project', 'music'];

const getIsEngineKind = (kind: unknown): boolean => !SHOT_KINDS.includes(kind) || ENGINE_KINDS.includes(kind as string);

function getEngineCopyName(taken: string, isVoice: boolean): string {
  const digits = String(taken || '').replace(/\D/g, '');
  const time = (digits.slice(DATE_DIGITS, MINUTE_END) + '00').slice(0, STAMP_TIME_WIDTH);
  const stamp = `${digits.slice(0, DATE_DIGITS)}-${time}`;
  return `${stamp}-${isVoice ? 'voice' : 'screenshot'}.md`;
}

if (typeof module !== 'undefined') module.exports = { ENGINE_KINDS, getIsEngineKind, getEngineCopyName };
