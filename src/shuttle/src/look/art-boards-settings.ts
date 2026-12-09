// caps: none
// Shuttle: the two settings keys of the Pinterest board art.
//   artBoards (data.json, synced): the board list, [{ id, link, tag, isOn }]. tag is one of the user's own tags
//     (lower case, no #) or '' for "Any card".
//   boardArt (device state, never data.json): what this device remembers per board id, { links, checkedOn, isFailed }.
// getCleanArtBoards(raw) -> the board list (a row with no id or no text link is dropped, at most MAX_BOARDS rows)
// getCleanBoardArt(raw) -> the records (links are text only, at most LINK_CAP per board)
// Tested in Node: test/look/art-boards-settings.test.js.
const MAX_BOARDS = 12;
const LINK_CAP = 200;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);
const getText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function getCleanArtBoards(raw: unknown) {
  const rows = Array.isArray(raw) ? raw : [];
  return rows
    .filter((row) => isObject(row) && getText(row.id) && getText(row.link))
    .slice(0, MAX_BOARDS)
    .map((row: Raw) => ({
      id: getText(row.id),
      link: getText(row.link),
      tag: getText(row.tag).replace(/^#/, '').toLowerCase(),
      isOn: row.isOn !== false
    }));
}

function getCleanBoardArt(raw: unknown) {
  const result: Record<string, { links: string[]; checkedOn: string; isFailed: boolean }> = {};
  if (!isObject(raw)) return result;
  for (const boardId of Object.keys(raw)) {
    const record = raw[boardId];
    if (!isObject(record)) continue;
    const links = Array.isArray(record.links) ? record.links.filter((link) => typeof link === 'string') : [];
    result[boardId] = {
      links: links.slice(0, LINK_CAP),
      checkedOn: getText(record.checkedOn),
      isFailed: record.isFailed === true
    };
  }
  return result;
}

if (typeof module !== 'undefined') module.exports = { getCleanArtBoards, getCleanBoardArt, MAX_BOARDS };
