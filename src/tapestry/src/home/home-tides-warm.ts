// caps: none
/* eslint-disable local/function-verb-name --
   every method of this mixin starts with `tide` so no name collides with another slice of the Home view. */
// Tapestry (view): Home: the boards of the next tides are laid out before they are needed. A Motif's board costs 30 to
// 250 ms to lay out the first time at a width (art/look-motif-board.ts keeps it after that), and it used to be laid
// out in the frame that added a tide: the hitch right before a new tide scrolled up (2026-11-09). Now, after a tide is
// drawn or appended, idle time lays out the Motifs the next few tides may take, one board per slice, so a tide's plan
// finds its boards ready and costs only its own rows.
// getWarmKeys({ date, platform, drawn, ahead }) -> the Motif keys the next `ahead` tides may take: each tide's dealt
// Motif first, then the first Motifs it would try if the dealt one cannot hold its cards (desktop only; the phone tries
// its one Motif). The view part (tideWarm) lays them out one slice at a time and stops when all are laid.
// Tested in Node: tapestry/test/home/home-tides-warm.test.js.
const { getMotifCandidates, getMotifDeals, listFitting } = require('./home-tides-pattern.ts');
const { getStretchedBoard, isBoardLaid } = require('../art/look-motif-board.ts');
const { TIDE_SIZE } = require('./home-tides-constants.ts');
const { getToday } = require('./home-tides.ts');

type Platform = 'desktop' | 'phone';
type WarmOptions = { date: string; platform: string; drawn: number; ahead: number };

const AHEAD_TIDES = 4; // (the scroll asks for a tide within 2.5 screens; a tide is 600 to 1000 px)
const RETRIES = 2; // (a desktop tide whose dealt Motif cannot hold its cards tries the next ones)
const SLICE_WAIT_MS = 120; // (where there is no requestIdleCallback)
const IDLE_TIMEOUT_MS = 250; // (a slice runs after this long even if the page never goes idle)

/** The Motifs the next tides may take, dealt ones first; none for a layout without Motifs. */
function getWarmKeys(options: WarmOptions): string[] {
  const { date, platform, drawn, ahead } = options;
  if ((platform !== 'desktop' && platform !== 'phone') || ahead < 1) return [];
  const counts: number[] = new Array(drawn + ahead).fill(TIDE_SIZE.cards),
    deals = getMotifDeals(counts, { date, platform }),
    next = Array.from({ length: ahead }, (_, offset) => drawn + offset),
    dealt = next.map((index) => deals[index]).filter(Boolean) as string[],
    retries =
      platform === 'phone'
        ? []
        : next.flatMap((index) => {
            const skip = deals[index] ? 1 : 0; // (the dealt Motif is the first candidate)
            return getMotifCandidates(TIDE_SIZE.cards, { date, platform, tide: index + 1, first: deals[index] }).slice(
              skip,
              skip + RETRIES
            );
          });
  // (then the rest of the Motifs a tide of three may take: each board is laid out once per width, so once all are laid
  // out no tide's plan pays for one again)
  const rest = platform === 'phone' ? [] : listFitting(TIDE_SIZE.cards, platform);
  return [...new Set([...dealt, ...retries, ...rest])];
}

class HomeTidesWarm {
  [member: string]: any;

  // Lay out the next missing board in an idle slice, then look again; two asks in a row are one slice.
  tideWarm() {
    if (this.tideWarmQueued || !this.rest) return;
    if (!this.tideWarmNext()) {
      this.tideWarmKeep();
      return;
    }
    this.tideWarmQueued = true;
    this.tideWarmSchedule(() => {
      this.tideWarmQueued = false;
      const next = this.tideWarmNext();
      if (!this.rest || !next) return;
      this.tideWarmLay(next.key, next.platform, next.width);
      this.tideWarm();
    });
  }

  // The first Motif of the next tides whose board is not laid out at the page's width yet; null for none (or for a
  // host without tides, or a layout without Motifs).
  tideWarmNext(): { key: string; platform: Platform; width: number } | null {
    const home = this.plugin && this.plugin.home;
    if (!home || typeof home.moreTides !== 'function') return null;
    const platform = this.layout === 'phone' ? 'phone' : this.layout === 'look' ? 'desktop' : '',
      width = this.tideWidth(),
      drawn = Math.ceil(this.tideCards().length / TIDE_SIZE.cards),
      keys = getWarmKeys({ date: this.tideWarmDate(), platform, drawn, ahead: AHEAD_TIDES }),
      key = keys.find((each) => !this.tideWarmIsLaid(each, platform, width));
    return key ? { key, platform: platform as Platform, width } : null;
  }

  // Nothing is left to lay: a host that keeps laid boards between launches saves them now (one write); any other host
  // lays them out again next time, as before.
  tideWarmKeep() {
    const plugin = this.plugin;
    if (plugin && typeof plugin.keepLaidBoards === 'function') plugin.keepLaidBoards();
  }

  tideWarmDate(): string {
    return getToday();
  }

  tideWarmIsLaid(key: string, platform: string, width: number): boolean {
    return isBoardLaid(key, platform, { width, grow: 1 });
  }

  tideWarmLay(key: string, platform: string, width: number) {
    getStretchedBoard(key, platform, { width, grow: 1 });
  }

  tideWarmSchedule(step: () => void) {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: IDLE_TIMEOUT_MS });
    else setTimeout(step, SLICE_WAIT_MS);
  }
}

if (typeof module !== 'undefined') module.exports = { HomeTidesWarm, getWarmKeys };
