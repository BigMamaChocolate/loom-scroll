// caps: none
// Shuttle (view-model) mapper `work-people` (channel feed; kind person-mention): the one person card of the Work
// Home feed, drawn as the sample person card was (circle; the pill is People, the person's short name the title,
// their line as the quote, "Open <name>" opening their note). The person with the newest mention wins (the job's
// order). A person note no event mentions yet (a name-only finding) is a card with the name and Open, and no quote.
// No finding, no card.
// kit requires (dev/tools/to-modules.js)
const { getClip } = require('../../../bolts/src/zones/zones.js');
const { loomJobPeople } = require('../../../bolts/src/people/people.js');
const loomMapWorkPeople = {
  id: 'work-people',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['person-mention', 'person-merge'],
  quoteChars: 80,
  present(findings, ctx) {
    const [found] = findings.filter((one) => one.kind === 'person-mention').sort(loomJobPeople.order);
    if (!found) return [];
    const mention = found.data;
    // J2: the model's labelled "maybe the same person" line, when there is one for this person
    const merge = findings.find((one) => one.kind === 'person-merge' && one.data.person === mention.person);
    const recordId = 'person:' + mention.person;
    return [
      {
        id: recordId,
        key: recordId,
        type: 'person',
        moment: 'loop',
        shape: 'circle',
        size: 'circle',
        source: 'People',
        tag: 'People',
        // (the name is the title, the line under it: the one card template, pill / title / words)
        title: mention.short,
        // (a person no event names yet has no line: the card shows the name and the Open button, no invented sentence)
        ...(mention.line ? { quote: getClip(mention.line, loomMapWorkPeople.quoteChars) } : {}),
        actions: [{ id: 'open', label: 'Open ' + mention.short, style: 'ink', path: mention.person }],
        paths: [mention.person, mention.meeting].filter(Boolean),
        ...(merge ? { sub: merge.data.line + ' A guess.' } : {}),
        findings: merge ? [found.id, merge.id] : [found.id],
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkPeople };
