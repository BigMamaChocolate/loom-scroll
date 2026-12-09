// caps: none
// Bolts (pure): reads the CSV of liked videos from Google Takeout. The header row says which columns are the "Video ID"
// and the "Playlist Video Creation Timestamp" (the time the like was added); any file the user picks works. Quotes,
// a BOM, CRLF and blank lines are fine; a row without a video id is dropped; a time that does not read is left empty.
// parseTakeoutCsv(text) -> [{ id, likedAt }]  (likedAt = ISO time or '')
// Tested in Node (test/youtube-takeout-csv/youtube-takeout-csv.test.js).
const ID_HEADER = 'video id';
const TIME_HEADER = 'playlist video creation timestamp';

/** One CSV line into cells; a quoted cell may hold commas and doubled quotes. */
function getCells(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let isQuoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (isQuoted) {
      if (char === '"' && line[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') isQuoted = false;
      else cell += char;
    } else if (char === '"') isQuoted = true;
    else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell);
  return cells.map((text) => text.trim());
}

/** "2024-06-14T12:30:00+00:00" or "2023-01-02 03:04:05 UTC" into an ISO time; '' when it does not read. */
function getIsoTime(stamp: string): string {
  const spaced = stamp.replace(/^(\d{4}-\d{2}-\d{2}) (\d)/, '$1T$2').replace(/ UTC$/, 'Z');
  const time = Date.parse(spaced);
  return Number.isNaN(time) ? '' : new Date(time).toISOString();
}

function parseTakeoutCsv(text: unknown): { id: string; likedAt: string }[] {
  const lines = String(text || '')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim());
  if (!lines.length) return [];
  const header = getCells(lines[0]).map((name) => name.toLowerCase());
  const idAt = header.indexOf(ID_HEADER);
  const timeAt = header.indexOf(TIME_HEADER);
  if (idAt < 0) return [];
  const rows: { id: string; likedAt: string }[] = [];
  for (const line of lines.slice(1)) {
    const cells = getCells(line);
    if (!cells[idAt]) continue;
    rows.push({ id: cells[idAt], likedAt: timeAt >= 0 ? getIsoTime(cells[timeAt] || '') : '' });
  }
  return rows;
}

if (typeof module !== 'undefined') module.exports = { parseTakeoutCsv };
