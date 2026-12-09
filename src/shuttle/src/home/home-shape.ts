// caps: none
// Shuttle: Work Home's data shape (V1b): the zones, shelf and feed channels as the one object the page draws.
// whHomeShape(channels) -> { now, meeting, since, recent, shelf, feed, recapState, recap }; channels = { get(name) ->
// [card] } (createChannels).
// since carries recapState and recap (the kit's createRecap object) for "Got it". Feed cards lose key and findings: the
// page never needs them.
// One place per note: a note a tag card shows is left out of now and recent (the tag card wins).
// Pure; tested in Node (test/home-shape.test.js). Before any job has run a zone is null (and `recent` empty), never an
// error.
/**
 * @param {{ get(channel: string): any[] }} channels
 */
function getWhHomeShape(channels) {
  const zones = channels.get('zones');
  const getZone = (name) => zones.find((card) => card.zone === name) || null;
  const getZoneValue = (name, empty) => {
    const found = getZone(name);
    return found && found.value !== undefined ? found.value : empty;
  };
  const since = getZone('since');
  const feed = channels.get('feed').map((card) => {
    const plain = Object.assign({}, card);
    delete plain.key;
    delete plain.findings;
    return plain;
  });
  // (one place per note: a tag card shows its note, so Now and Recent leave that note out; the tag card wins)
  const taggedPaths = new Set(
    channels
      .get('feed')
      .filter((card) => card.tagged)
      .flatMap((card) => card.paths || [])
  );
  const nowZone = getZone('now');
  const now = getZoneValue('now', null);
  // (Now never goes empty: it takes the next note in line that no tag card shows; none left, it is null)
  const nowNext = ((nowZone && nowZone.nowNotes) || []).find((note) => !taggedPaths.has(note.path)) || null;
  return {
    now: now && taggedPaths.has(now.path) ? nowNext : now,
    meeting: getZoneValue('meeting', null),
    since: getZoneValue('since', null),
    recent: getZoneValue('recent', []).filter((note) => !taggedPaths.has(note.path)),
    shelf: channels.get('shelf').map((card) => card.tile),
    feed,
    recapState: since ? since.recapState : undefined,
    recap: since ? since.recap : undefined
  };
}

if (typeof module !== 'undefined') module.exports = { getWhHomeShape };
