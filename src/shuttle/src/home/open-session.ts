// caps: none
// Shuttle: what one open of Home remembers about its scroll, in memory only (never saved, never synced).
// makeOpenSession(seed?) -> { shuffleSeed, getDrawn(), addDrawn(paths) }
//   shuffleSeed  text made once per open from real randomness; the tide scroll shuffles with it (forgotten-map.ts), so
//                each open, on each device, deals the notes in a new order that holds still while it is open
//   getDrawn()   the paths the tides of this open drew, in drawn order; these alone keep the front places on a redraw
//   addDrawn(p)  paths drawn now join (a path already there keeps its place)
//   startNew()   a new open begins: a fresh seed and nothing drawn (shuffleSeed reads the current seed)
// getNewShuffleSeed() -> a fresh seed (crypto when the host has it, else the clock and Math.random).
// Tested in Node (test/home/open-session.test.js).

const SEED_WORDS = 4;
const SEED_RANGE = 0x100000000;
const TEXT_RADIX = 36;

function getNewShuffleSeed(): string {
  const words: number[] = [];
  const cryptoSource = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
  if (cryptoSource && typeof cryptoSource.getRandomValues === 'function') {
    words.push(...cryptoSource.getRandomValues(new Uint32Array(SEED_WORDS)));
  } else {
    for (let word = 0; word < SEED_WORDS; word++) words.push(Math.floor(Math.random() * SEED_RANGE));
    words.push(Date.now());
  }
  return words.map((word) => word.toString(TEXT_RADIX)).join('-');
}

function makeOpenSession(seed?: string) {
  let shuffleSeed = seed || getNewShuffleSeed();
  const drawn: string[] = [];
  const seen = new Set<string>();
  return {
    get shuffleSeed() {
      return shuffleSeed;
    },
    startNew() {
      shuffleSeed = getNewShuffleSeed();
      drawn.length = 0;
      seen.clear();
    },
    getDrawn: () => drawn.slice(),
    addDrawn(paths: string[]) {
      for (const path of paths || []) {
        if (typeof path !== 'string' || seen.has(path)) continue;
        seen.add(path);
        drawn.push(path);
      }
    }
  };
}

if (typeof module !== 'undefined') module.exports = { getNewShuffleSeed, makeOpenSession };
