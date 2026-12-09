// caps: none
// Shuttle (view-model) mapper `work-recap-names` (channel feed; kind recap): the Look back card of the Home feed,
// drawn as the sample recap was (pill; "Recap · last week"). Its words are a names line, "Events recapped: A, B.
// Projects changed: C." (the daily model paragraph is step J2). "Open recap" opens the newest recapped meeting, else
// the newest changed project. No names, no card.
// kit requires (dev/tools/to-modules.js)
const { getNewNames } = require('../../../bolts/src/zones/zones.js');
const loomMapWorkRecapNames = {
  id: 'work-recap-names',
  caps: [],
  host: 'work',
  channel: 'feed',
  kinds: ['recap', 'recap-paragraph'],
  /** @param {string[]} names @param {string} lead @returns {string} "Lead A, B and others." or '' */
  namesLine(names, lead) {
    const events = [{ items: names.map((name) => ({ outcome: 'named', name })) }];
    return getNewNames(events, 'named', lead);
  },
  present(findings, ctx) {
    const getNewest = (kind) =>
      findings.filter((one) => one.kind === kind).sort((first, second) => second.made - first.made)[0];
    const [found, paragraph] = [getNewest('recap'), getNewest('recap-paragraph')];
    if (!found && !paragraph) return [];
    const { meetings, projects, latest } = found
      ? found.data
      : { meetings: [], projects: [], latest: paragraph.data.latest };
    const namesLine = [
      loomMapWorkRecapNames.namesLine(
        meetings.map((meeting) => meeting.name),
        'Events recapped: '
      ),
      loomMapWorkRecapNames.namesLine(
        projects.map((project) => project.name),
        'Projects changed: '
      )
    ]
      .filter(Boolean)
      .join(' ');
    const text = paragraph ? paragraph.data.paragraph : namesLine;
    const opens = meetings[0] || projects[0] || (paragraph && paragraph.data.claims[0]);
    if (!text || !opens) return [];
    const recordId = 'recap:' + latest;
    return [
      {
        id: recordId,
        key: recordId,
        type: 'recap',
        moment: 'other',
        shape: 'pill',
        size: 'wide',
        source: 'Recap',
        tag: 'Recap · last week',
        text,
        ...(paragraph
          ? { sub: 'Written by the local model from the recap lines; each sentence names its event.' }
          : {}),
        // (the same names, one row per kind with their paths: the phone draws them as a list)
        rows: [
          { kind: 'Events', list: meetings },
          { kind: 'Projects', list: projects }
        ]
          .filter((group) => group.list.length)
          .map((group) => ({
            kind: group.kind,
            names: group.list.map((one) => one.name),
            paths: group.list.map((one) => one.path)
          })),
        actions: [{ id: 'open', label: 'Open recap', style: 'solid', path: opens.path }],
        paths: meetings.map((meeting) => meeting.path).concat(projects.map((project) => project.path)),
        findings: [found, paragraph].filter(Boolean).map((one) => one.id),
        stamp: ctx.now
      }
    ];
  }
};

if (typeof module !== 'undefined') module.exports = { loomMapWorkRecapNames };
