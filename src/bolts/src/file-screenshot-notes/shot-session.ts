// caps: none
// Bolts (pure): the third argument of bringInShots (the "session"), read into its parts, and the review card's
// "only this one".
// getReviewParts(session) -> { review, guesser, handOver, linkFetchers, only, folders }: the session is the review
//   step alone (a function) or an object with any of those; a missing part is undefined
// getOnlyRecord(reads, only) -> the reads (one per inbox: { inbox, read }) cut down to the record whose fingerprint
//   is `only` (the review card files ONE record, the rest of the inbox is left alone); with no `only` the reads come
//   back as they are. A cut read has no blank and no repeat intakes either, so this round sets nothing else aside.
// Tested in Node (test/file-screenshot-notes/shot-session.test.js, and through bringInShots).

interface Read {
  ready: any[];
  blank: string[];
  seen: string[];
  [field: string]: any;
}

interface SessionParts {
  review?: any;
  guesser?: any;
  handOver?: any;
  linkFetchers?: any;
  only?: string;
  /** the folder-names table's names (partial: a missing one is today's name) */
  folders?: unknown;
}

function getReviewParts(session?: SessionParts | ((...args: any[]) => any)): SessionParts {
  if (typeof session === 'function') return { review: session };
  return {
    only: session && session.only,
    linkFetchers: session && session.linkFetchers,
    review: session && session.review,
    guesser: session && session.guesser,
    handOver: session && session.handOver,
    folders: session && session.folders
  };
}

function getOnlyRecord(reads: { inbox: any; read: Read }[], only?: string) {
  if (!only) return reads;
  return reads.map(({ inbox, read }) => ({
    inbox,
    read: {
      ...read,
      ready: read.ready.filter((found) => found.hash === only),
      blank: [] as string[],
      seen: [] as string[]
    }
  }));
}

if (typeof module !== 'undefined') module.exports = { getOnlyRecord, getReviewParts };
