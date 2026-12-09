// caps: notes-read
// Bolts (model) job `quotes` (kind quote; subject: "path|" + the first 40 characters of the quote): every quote line of
// a note called "Quotes"
// (all of those first), then the own text of every note tagged quote in its properties or kind: quote, however old
// (conv.quoteNoteTag), then the #quote lines of the 40 newest other notes (conv.scanLimits.quotes). A saying found
// twice is kept once. data: text,
// author, images; quotes [{ text, path }].
// With conv.frontMatterMarks (Personal) only quote notes count: tagged quote in their properties or kind: quote, each
// one saying, its own text.
// Picking one a day and the away rule are the mapper's job. cap 2000 = conv.scanLimits.quoteFindings.
// kit requires (dev/tools/to-modules.js)
// @ts-check
const { scanNote, getQuoteLines } = require('../zones/zones.js');
const { getIsQuoteNote, getOwnQuoteLines } = require('../zones/zones-text.js');
const { makeLoomFinding } = require('../make-finding/make-finding.ts');
/** @type {import('../contracts/contracts-types.ts').Job & Record<string, any>} */
const loomJobQuotes = {
  id: 'quotes',
  caps: ['notes-read'],
  version: 1,
  by: 'rules',
  fresh: 'live',
  kinds: ['quote'],
  wakes: ['note-changed', 'note-renamed', 'note-deleted'],
  cap: 2000,
  subjectChars: 40,
  reads: (note, conv) => !(conv && conv.frontMatterMarks) || getIsQuoteNote(note, conv),
  async run(jobContext) {
    const { conv: conventions } = jobContext;
    const isWholeQuoteNote = (note) =>
      conventions.quoteName.test(note.basename) || conventions.quoteFolder.test(note.path);
    const isTagged = (/** @type {{ path: string, basename: string, fm?: any }} */ note) =>
      !isWholeQuoteNote(note) && getIsQuoteNote(note, conventions);
    const isStrict = !!conventions.frontMatterMarks;
    const named = isStrict ? [] : jobContext.notes.filter(isWholeQuoteNote);
    const tagged = jobContext.notes.filter(
      isStrict ? (/** @type {any} */ note) => getIsQuoteNote(note, conventions) : isTagged
    );
    const others = (isStrict ? [] : jobContext.notes)
      .filter((note) => !isWholeQuoteNote(note) && !isTagged(note))
      .sort((first, second) => second.mtime - first.mtime)
      .slice(0, conventions.scanLimits.quotes);
    const found = [];
    const seen = new Set();
    for (const note of named.concat(tagged, others)) {
      let text = '';
      try {
        text = await jobContext.read(note.path);
      } catch (error) {
        continue;
      }
      const images = scanNote(text).images;
      const lines = isStrict || isTagged(note) ? getOwnQuoteLines(text) : getQuoteLines(text, isWholeQuoteNote(note));
      for (const line of lines) {
        // (the same saying filed twice, as a screenshot and as the Zettel made from it, is one quote)
        const said = line.text.toLowerCase();
        if (seen.has(said)) continue;
        seen.add(said);
        const payload = { text: line.text, author: line.author, images };
        const subject = note.path + '|' + line.text.slice(0, loomJobQuotes.subjectChars);
        found.push(
          makeLoomFinding(loomJobQuotes, {
            kind: 'quote',
            subject,
            note,
            text,
            data: payload,
            quotes: [{ text: line.text, path: note.path }],
            now: jobContext.now
          })
        );
      }
    }
    return found;
  }
};

if (typeof module !== 'undefined') module.exports = { loomJobQuotes };
