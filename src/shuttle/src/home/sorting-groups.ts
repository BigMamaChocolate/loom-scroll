// caps: none
// Shuttle (view-model): the notes the sort check found, grouped for the on-screen list (moved out of the Tapestry
// window; the drawing stays there).
//   whSortingGroups(findings) -> { needed: [{ path, title, missing }], helpful: [...] } (pure; `missing` is the labels
//   in words)

const WH_SORT_PAIR = 2;
const WH_SORT_WORDS = {
  type: 'type',
  date: 'date',
  project: 'project',
  attendees: 'attendees',
  recap: 'recap',
  status: 'status',
  cover: 'cover',
  role: 'role'
};

/** "date", "date and type", "a, b and c" */
function getWhSortingList(labels) {
  const words = labels.map((label) => WH_SORT_WORDS[label] || label);
  if (words.length < WH_SORT_PAIR) return words.join('');
  return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
}

/**
 * @param {{ subject: string, data: { needed: string[], helpful: string[] } }[]} findings sort-check findings
 * @returns {{ needed: { path: string, title: string, missing: string }[], helpful: { path: string, title: string,
 * missing: string }[] }}
 */
function getWhSortingGroups(findings) {
  const getRowOf = (finding, labels) => ({
    path: finding.subject,
    title: finding.subject.split('/').pop().replace(/\.md$/, ''),
    missing: getWhSortingList(labels)
  });
  const getByTitle = (first, second) => first.title.localeCompare(second.title);
  const needed = findings
    .filter((finding) => finding.data.needed.length)
    .map((finding) => getRowOf(finding, finding.data.needed))
    .sort(getByTitle);
  const helpful = findings
    .filter((finding) => finding.data.helpful.length)
    .map((finding) => getRowOf(finding, finding.data.helpful))
    .sort(getByTitle);
  return { needed, helpful };
}

if (typeof module !== 'undefined') module.exports = { getWhSortingGroups, getWhSortingList };
