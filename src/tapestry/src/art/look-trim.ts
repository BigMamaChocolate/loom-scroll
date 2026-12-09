// caps: none
// Tapestry (art): Look 2 title trim: a clamped title ends on a whole word, then an ellipsis (css line clamp cuts at
// the character). Pure: no Obsidian, no DOM; the caller says what fits (in the browser: the title still fits its lines
// once set). Tested in Node: tapestry/test/art/look-trim.test.js.

const ELLIPSIS = '…';
const HALVES = 2; // (the search halves the range of word counts)
/** What a cut leaves dangling at the end of a word (a comma, a dash), taken off before the ellipsis. */
const TRAILING = /[\s,;:.\-–—]+$/;

/** A search that asks "does this fit?" one try at a time (it yields the try, and is told true or false) and returns its
 *  answer. The sums below are written this way so one title is searched alone (runSearch) or many in lockstep. */
type Search<Try, Answer, Read = boolean> = Generator<Try, Answer, Read>;

/** Runs one search to its end with `fits` answering each try, one after the other. */
function runSearch<Try, Answer>(search: Search<Try, Answer>, fits: (candidate: Try) => boolean): Answer {
  let step = search.next();
  while (!step.done) step = search.next(fits(step.value as Try));
  return step.value;
}

/**
 * The tries of getWordTrim: the whole `text`, then the halving of the word counts; a try is a candidate text. The
 * answer is the longest start of `text` that ends on a whole word and fits with an ellipsis after it. `text` itself
 * when it already fits (`isCut`: it is already known not to fit, so that try is left out). When not even the first
 * word fits (a single word longer than the line), `text` is the answer as it is: that word is the one exception, the
 * css clamp breaks it.
 */
function* getWordTrimSteps(text: string, isCut = false): Search<string, string> {
  if (!isCut && (yield text)) return text;
  const words = text.split(/\s+/).filter(Boolean);
  const make = (count: number): string => words.slice(0, count).join(' ').replace(TRAILING, '') + ELLIPSIS;
  // (a longer start never fits when a shorter one does not: the largest count that fits, by halving; a count that
  // was tried and fitted is not tried again)
  let low = 0,
    high = words.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / HALVES);
    if (yield make(middle)) low = middle;
    else high = middle - 1;
  }
  return low > 0 ? make(low) : text;
}

/** The longest start of `text` that ends on a whole word and fits with an ellipsis after it (see getWordTrimSteps). */
function getWordTrim(text: string, fits: (candidate: string) => boolean): string {
  return runSearch(getWordTrimSteps(text), fits);
}

const FIT_STEP = 2; // (px)

/** The size a fixed word is set at so it fits its lane: `size`, or smaller in steps of 2 px (never below `floor`) until
 *  `fits(size)` says so. A word is never broken: it shrinks instead. */
function getFitSize(size: number, floor: number, fits: (candidate: number) => boolean): number {
  let fitted = size;
  while (fitted > floor && !fits(fitted)) fitted -= FIT_STEP;
  return Math.max(fitted, floor);
}

/** The five text sizes (px), smallest first (numbers.md "Text"): label, body, title, greeting, clock. */
const SIZE_LABEL = 12;
const SIZE_BODY = 15;
const SIZE_TITLE = 24;
const SIZE_GREETING = 44;
const SIZE_CLOCK = 64;
const TEXT_SIZES = [SIZE_LABEL, SIZE_BODY, SIZE_TITLE, SIZE_GREETING, SIZE_CLOCK];

/** @returns the largest of the five sizes below `size` (12 when none is smaller): the next step down */
function getNextSize(size: number): number {
  const smaller = TEXT_SIZES.filter((one) => one < size);
  return smaller.length ? smaller[smaller.length - 1] : TEXT_SIZES[0];
}

/** The tries of getShrunkTitle: `size`, then the next sizes down while the answer is no; a try is a size. The answer
 *  ends at 12, where the words are cut with an ellipsis (a title shrinks one step at a time before it is cut). 12
 *  itself is never tried: it is where the search stops. */
function* getShrunkTitleSteps(size: number): Search<number, number> {
  let now = size;
  while (now > TEXT_SIZES[0] && !(yield now)) now = getNextSize(now);
  return now;
}

/** @returns the size a title is set at: `size`, or the next sizes down while `fits(size)` says no */
function getShrunkTitle(size: number, fits: (candidate: number) => boolean): number {
  return runSearch(getShrunkTitleSteps(size), fits);
}

/** The searches below are run in lockstep: every title that is still searching writes its next try, then all the
 *  answers are read at once, so the page is laid out once per round and a round is one level of the search (the
 *  size steps, the halving of the cuts): the rounds are the depth of the longest search, not the titles times it. */
function runLockstep<Try, Answer, Read>(
  searches: Array<Search<Try, Answer, Read>>,
  writeAll: (tries: Try[]) => void,
  readAll: (tries: Try[]) => Read[]
): Answer[] {
  const answers: Answer[] = [];
  let live = searches.map((search, index) => ({ index, search }));
  let steps = live.map((one) => one.search.next());
  for (;;) {
    const keep = live.map((_, place) => place).filter((place) => !steps[place].done);
    live.forEach((one, place) => {
      if (steps[place].done) answers[one.index] = steps[place].value as Answer;
    });
    live = keep.map((place) => live[place]);
    steps = keep.map((place) => steps[place]);
    if (!live.length) return answers;
    const tries = steps.map((step) => step.value as Try);
    writeAll(tries);
    const reads = readAll(tries);
    steps = live.map((one, place) => one.search.next(reads[place]));
  }
}

/** The items in lanes: the first of each key in the first lane, the second of each key in the second, and so on, each
 *  lane in the items' order. Items of one key (the titles of one card, which share its room) are never in one lane. */
function splitIntoLanes<Item>(items: Item[], getKey: (item: Item) => unknown): Item[][] {
  const seen = new Map<unknown, number>(),
    lanes: Item[][] = [];
  for (const item of items) {
    const key = getKey(item),
      lane = seen.get(key) ?? 0;
    seen.set(key, lane + 1);
    (lanes[lane] ??= []).push(item);
  }
  return lanes;
}

/** One try: what it writes, then (once every try of the round is written) what it reads. */
type Probe = { write: () => void; read: () => unknown };
/** A fit as probes: it yields a try and is given what the try read; between tries it only writes, never reads. */
type Probes<Answer = void> = Generator<Probe, Answer, any>;

/** A probe that writes nothing: a read of the page as it stands. */
const readOnly = (read: () => unknown): Probe => ({ write: () => undefined, read });

/** A search above (its tries, told whether each fits) as probes. */
function* probeSearch<Try, Answer>(search: Search<Try, Answer>, toProbe: (candidate: Try) => Probe): Probes<Answer> {
  let step = search.next();
  while (!step.done) step = search.next(yield toProbe(step.value as Try));
  return step.value;
}

/** Each lane of `items` run in lockstep, lane after lane (see splitIntoLanes), `makeSearch` giving an item's search. */
function runProbeLanes<Item, Try, Answer, Read>(
  lanes: { items: Item[]; getKey: (item: Item) => unknown; makeSearch: (item: Item) => Search<Try, Answer, Read> },
  calls: { writeAll: (tries: Try[]) => void; readAll: (tries: Try[]) => Read[] }
): void {
  for (const lane of splitIntoLanes(lanes.items, lanes.getKey))
    runLockstep(lane.map(lanes.makeSearch), calls.writeAll, calls.readAll);
}

/** The titles' probes run lane by lane: every round writes all the probes, then reads all of them. */
function runProbes<Item>(items: Item[], getKey: (item: Item) => unknown, makeSearch: (item: Item) => Probes): void {
  runProbeLanes(
    { items, getKey, makeSearch },
    {
      writeAll: (probes) => probes.forEach((probe) => probe.write()),
      readAll: (probes) => probes.map((probe) => probe.read())
    }
  );
}

if (typeof module !== 'undefined')
  module.exports = {
    getFitSize,
    getWordTrim,
    getWordTrimSteps,
    getNextSize,
    getShrunkTitle,
    getShrunkTitleSteps,
    runLockstep,
    runProbeLanes,
    runProbes,
    probeSearch,
    readOnly,
    splitIntoLanes,
    TEXT_SIZES
  };
