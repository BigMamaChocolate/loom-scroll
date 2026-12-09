// caps: notes-read, local-model
// Bolts (model) job `recap` (kind recap-paragraph; subject: "week"): one short paragraph over the `## Recap` lines of
// the meetings of the last seven days (the same meetings recap-names names). The model writes claims, each giving the
// number of the meeting it came from; a claim is kept only when
//   - its number is one of the meetings shown,
//   - it shares words with that meeting's recap (two, or all it has when it has fewer), and
//   - it holds no figure or date that meeting's recap and name do not.
// Every kept claim names its meeting in the paragraph. No claim kept (or no chat, or Ollama off): no finding, and the
// names line of recap-names stays. data: paragraph, claims [{ text, path, name }], latest. quotes: the recap line of
// each cited meeting. Not a guess: each claim is tied to a recap line. Prompts come from the words table.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { loomJobRecapNames } = require('../recap-names/recap-names.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
const { askLoomModel } = require('../model-ask/model-ask.js');
const { getGdUnsupportedFigures } = require('../grounded/grounded.ts');

const MAX_MEETINGS = 6;
const MAX_CLAIMS = 4;
const CLAIM_REACH = 220;
const SHARED_WORDS = 2;

/** @param {string} text @returns {Set<string>} words of 4+ letters, lowercase */
const getWordsOf = (text) =>
  new Set(
    String(text || '')
      .toLowerCase()
      .match(/[a-z]{4,}/g) || []
  );

/** @param {any} claim @param {any} meeting @returns {boolean} the claim says only what the meeting's recap says */
function getClaimHolds(claim, meeting) {
  const text = String(claim.text || '').trim();
  if (!text || text.length > CLAIM_REACH) return false;
  const words = [...getWordsOf(text)];
  const known = getWordsOf(meeting.recap + ' ' + meeting.name);
  const shared = words.filter((word) => known.has(word)).length;
  if (shared < Math.min(SHARED_WORDS, words.length)) return false;
  return getGdUnsupportedFigures(text, meeting.recap + ' ' + meeting.name).length === 0;
}

/** @returns {{ text: string, meeting: any }[]} the claims of a reply that hold, at most MAX_CLAIMS, no repeats */
function getKeptClaims(reply, meetings) {
  const kept = [];
  const seen = new Set();
  for (const claim of Array.isArray(reply.claims) ? reply.claims : []) {
    const meeting = meetings[Number(claim && claim.note) - 1];
    const key = meeting && meeting.path + '|' + String(claim.text).trim();
    if (!meeting || seen.has(key) || !getClaimHolds(claim, meeting)) continue;
    seen.add(key);
    kept.push({ text: String(claim.text).trim(), meeting });
  }
  return kept.slice(0, MAX_CLAIMS);
}

/** @param {{ text: string, meeting: any }[]} kept @returns {string} "Sentence (Meeting name). Sentence (Name)." */
const getParagraphOf = (kept) =>
  kept.map((claim) => `${claim.text.replace(/[.\s]+$/, '')} (${claim.meeting.name}).`).join(' ');

/** @type {import('../contracts/contracts-types.ts').Job} */
const loomJobRecapParagraph = {
  id: 'recap',
  version: 1,
  by: 'model',
  fresh: 'daily',
  kinds: ['recap-paragraph'],
  wakes: ['day-started', 'asked'],
  cap: 1,
  caps: ['notes-read', 'local-model'],
  reads: (note, conv) => loomJobRecapNames.reads(note, conv),
  async run(ctx) {
    if (!ctx.chat) return [];
    const [names] = await loomJobRecapNames.run(ctx);
    if (!names || !names.data.meetings.length) return [];
    const meetings = names.data.meetings
      .slice()
      .sort((first, second) => first.date.localeCompare(second.date))
      .slice(-MAX_MEETINGS);
    const notes = meetings.map(
      (meeting, index) => `[${index + 1}] ${meeting.name} (${meeting.date})\n${meeting.recap}`
    );
    const reply = await askLoomModel(ctx, 'recap', { notes: notes.join('\n\n') });
    if (reply === null) return [];
    const kept = getKeptClaims(reply, meetings);
    if (!kept.length) return [];
    const cited = [...new Set(kept.map((claim) => claim.meeting.path))];
    const found = makeLoomFinding(loomJobRecapParagraph, {
      kind: 'recap-paragraph',
      subject: 'week',
      note: { path: kept[0].meeting.path, mtime: 0 },
      data: {
        paragraph: getParagraphOf(kept),
        claims: kept.map((claim) => ({ text: claim.text, path: claim.meeting.path, name: claim.meeting.name })),
        latest: names.data.latest
      },
      quotes: cited.map((path) => ({ text: meetings.find((meeting) => meeting.path === path).recap, path })),
      now: ctx.now
    });
    return [{ ...found, by: 'model', sources: names.sources.filter((source) => cited.includes(source.path)) }];
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobRecapParagraph };
