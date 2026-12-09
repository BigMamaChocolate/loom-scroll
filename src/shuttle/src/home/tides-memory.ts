// caps: none
// Shuttle: the memory of the scroll past today (the tide channel), kept in the plugin's data.json under `tides`,
// never in a note. Pure steps: each takes a tides object and returns a new one (the input is never changed).
// tides = { lastShown: { [path]: iso }, count, day: 'YYYY-MM-DD', today: [path] }
//   lastShown  when each note was last drawn in a tide (or put Later); the mapper brings back the oldest first
//   count      tides asked for today (each ask of the scroll adds one); a new day sets it back to 0
//   day        the local day `count` and `today` belong to
//   today      the paths drawn today, in drawn order, so a redraw keeps every tide's cards where they were
// getCleanTides(raw)                 -> a valid tides object (bad entries dropped); used by the settings loader
// getTidesForDay(tides, day)         -> a new day: count 0 and today [] (lastShown kept); the same day: unchanged
// getTidesMore(tides)                -> count + 1
// getTidesShown(tides, paths, nowMs) -> paths not yet drawn today join `today` and get lastShown (now + 1 ms each,
//                                       so the drawn order is kept); a path drawn already today is left as it was
// getTidesLater(tides, path, nowMs)  -> out of `today`, lastShown = now: the back of the queue
// Tested in Node (test/home/tides-memory.test.js).
interface Tides {
  lastShown: Record<string, string>;
  count: number;
  day: string;
  today: string[];
}

function getCleanLastShown(raw: any): Record<string, string> {
  const lastShown: Record<string, string> = {};
  const shown = raw && typeof raw === 'object' ? raw : {};
  for (const [path, iso] of Object.entries(shown))
    if (typeof iso === 'string' && !isNaN(Date.parse(iso))) lastShown[path] = iso;
  return lastShown;
}

function getCleanTides(raw: any): Tides {
  const source = raw && typeof raw === 'object' ? raw : {};
  const lastShown = getCleanLastShown(source.lastShown);
  const count = typeof source.count === 'number' && source.count > 0 ? Math.floor(source.count) : 0;
  const day = typeof source.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.day) ? source.day : '';
  const today = Array.isArray(source.today) ? source.today.filter((path) => typeof path === 'string') : [];
  return { lastShown, count, day, today };
}

function getTidesForDay(tides: Tides, day: string): Tides {
  const clean = getCleanTides(tides);
  if (clean.day === day) return clean;
  return { lastShown: clean.lastShown, count: 0, day, today: [] };
}

function getTidesMore(tides: Tides): Tides {
  const clean = getCleanTides(tides);
  return { ...clean, count: clean.count + 1 };
}

function getTidesShown(tides: Tides, paths: string[], nowMs: number): Tides {
  const clean = getCleanTides(tides);
  const lastShown = { ...clean.lastShown };
  const today = clean.today.slice();
  for (const path of paths || []) {
    if (typeof path !== 'string' || today.includes(path)) continue;
    lastShown[path] = new Date(nowMs + today.length).toISOString();
    today.push(path);
  }
  return { ...clean, lastShown, today };
}

function getTidesLater(tides: Tides, path: string, nowMs: number): Tides {
  const clean = getCleanTides(tides);
  return {
    ...clean,
    lastShown: { ...clean.lastShown, [path]: new Date(nowMs).toISOString() },
    today: clean.today.filter((each) => each !== path)
  };
}

if (typeof module !== 'undefined')
  module.exports = { getCleanTides, getTidesForDay, getTidesMore, getTidesShown, getTidesLater };
