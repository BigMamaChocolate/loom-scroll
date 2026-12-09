// caps: local-model
// Grounded answers (the family's RAG pattern): find notes, let the local model answer ONLY from them as JSON with
// quotes, check every quote word for word, and say "the notes don't say" rather than guess.
// The helpers are copied from dev/loom/plugins/loom-therapy/src/brain.js (test/kit.test.js checks they still agree);
// the loop is
// brain.js's ask() with the therapy-specific wording lifted out into arguments.
//
// io = {
//   search(q)     -> { hits: [{ rel, title, similarity }] }   a Retriever: the Note Taker engine's /api/ask,
//                                                             or kit index.js for a plugin's own small corpus
//   readNote(rel) -> string
//   chat({ messages, schema, temperature }) -> string         kit ollama.js
//   debug?(info)
// }
const GROUNDED_EVIDENCE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: { note: { type: 'integer' }, quote: { type: 'string' } },
    required: ['note', 'quote']
  }
};

/** The plugin's side of the loop: a Retriever, a note reader and the chat call (kit ollama.ts). */
interface GroundedIo {
  search(query: string): Promise<{ hits: Array<{ rel: string; title: string; similarity: number }> }>;
  readNote(rel: string): Promise<string>;
  chat(args: {
    messages: Array<{ role: string; content: string }>;
    schema?: any;
    temperature?: number;
  }): Promise<string>;
  debug?(info: any): void;
}

/** A note the model is shown: `n` is the number it is cited by. */
interface GatheredNote {
  n: number;
  title: string;
  rel: string;
  text: string;
  date: string;
}

/** A quote the model gave that really appears in the note it cites. */
interface VerifiedQuote {
  text: string;
  rel: string;
  note: GatheredNote;
}

interface GatherOptions {
  floor?: number;
  maxNotes?: number;
}

interface AnswerRequest extends GatherOptions {
  question: string;
  system: string;
  lines: { none: string; dontSay: string };
  extra?: Record<string, any>;
  accept?: (out: any, proof: VerifiedQuote[]) => boolean | undefined;
  minQuotes?: number;
}

interface GroundedReply {
  kind: 'answer' | 'unknown';
  text: string;
  sources: Array<{ text: string; rel: string }>;
  out: any;
}

const getNorm = (s: any): string =>
  String(s || '')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
const getBody = (raw: any): string =>
  String(raw || '')
    .replace(/^---[\s\S]*?\n---\s*/, '')
    .split(/\n## (?:Related|Log)\b/)[0]
    .trim();
const getCreatedOf = (raw: any): string => (/^created:\s*(\d{4}-\d{2}-\d{2})/m.exec(String(raw || '')) || [])[1] || '';
const getDateInName = (name: any): string => (/(\d{4}-\d{2}-\d{2})/.exec(String(name || '')) || [])[1] || '';
const clip = (text: string, maxLength: number): string =>
  text.length > maxLength ? text.slice(0, maxLength - 1).trimEnd() + '…' : text;

function parseJson(text: any): any {
  const trimmed = String(text || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch (error) {
    /* fall through */
  }
  const braced = /\{[\s\S]*\}/.exec(trimmed);
  if (braced) {
    try {
      return JSON.parse(braced[0]);
    } catch (error) {
      /* fall through */
    }
  }
  return null;
}

// keep only quotes that really appear in the cited note, word for word
function verifyEvidence(evidence: any, notes: GatheredNote[]): VerifiedQuote[] {
  const good: VerifiedQuote[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(evidence) ? evidence : []) {
    const note = notes.find((candidate) => candidate.n === Number(entry && entry.note));
    const quote = String((entry && entry.quote) || '').replace(/^["“”'‘’\s]+|["“”'‘’\s.…]+$/g, '');
    if (!note || quote.length < 8) continue;
    if (!getNorm(note.title + ' ' + note.text).includes(getNorm(quote))) continue; // the title is part of the note too
    const key = note.n + '|' + getNorm(quote);
    if (seen.has(key)) continue;
    seen.add(key);
    good.push({
      text: `“${clip(quote, 160)}”  ·  ${note.title}${note.date ? ' (' + note.date + ')' : ''}`,
      rel: note.rel,
      note
    });
  }
  return good;
}

// Find and read the notes for a question: [{ n, title, rel, text, date }]. Do not gate hard on similarity
// (hard-won: an appointment question scores 0.69 against a meeting note); the model judges the top few.
async function getGdGather(groundedIo: GroundedIo, question: string, options?: GatherOptions): Promise<GatheredNote[]> {
  const opts = options || {};
  const found = await groundedIo.search(question);
  const hits = ((found && found.hits) || [])
    .filter((hit) => hit.similarity >= (opts.floor === undefined ? 0.4 : opts.floor))
    .slice(0, opts.maxNotes || 6);
  const notes: GatheredNote[] = [];
  for (const hit of hits) {
    const raw = await groundedIo.readNote(hit.rel);
    const text = getBody(raw);
    if (text)
      notes.push({
        n: notes.length + 1,
        title: hit.title,
        rel: hit.rel,
        text,
        date: getCreatedOf(raw) || getDateInName(hit.rel)
      });
  }
  return notes;
}

function createGrounded(groundedIo: GroundedIo) {
  const gather = (question: string, options?: GatherOptions) => getGdGather(groundedIo, question, options);

  // answer({ question, system, lines: { none, dontSay }, extra?, accept?, floor?, maxNotes?, minQuotes? })
  //   system: the character's rules; it must tell the model to fill "enough", "answer" and "evidence".
  //   extra:  more schema properties (for example a "kind" enum); they come back in reply.out.
  //   accept(out, proof) -> true | false | undefined: the plugin's own rule; undefined = the default (out.enough).
  // Reply: { kind: 'answer' | 'unknown', text, sources: [{ text, rel }], out }
  async function getAnswer(request: AnswerRequest): Promise<GroundedReply> {
    const getUnknown = (text: string, out?: any): GroundedReply => ({
      kind: 'unknown',
      text,
      sources: [],
      out: out || null
    });
    const notes = await gather(request.question, request);
    if (!notes.length) return getUnknown(request.lines.none);
    const context = notes
      .map((note) => `[${note.n}] "${note.title}"${note.date ? ` (written ${note.date})` : ''}\n${note.text}`)
      .join('\n\n');
    const schema = {
      type: 'object',
      properties: Object.assign(
        { enough: { type: 'boolean' }, answer: { type: 'string' }, evidence: GROUNDED_EVIDENCE_SCHEMA },
        request.extra || {}
      ),
      required: ['enough', 'answer', 'evidence'].concat(Object.keys(request.extra || {}))
    };
    const reminder =
      '\n\nYour last quotes could not be found word for word inside the notes. Copy short phrases exactly ' +
      'as they are written in the note text.';
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await groundedIo.chat({
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: `NOTES\n\n${context}\n\nQUESTION\n${request.question}${attempt ? reminder : ''}` }
        ],
        schema,
        temperature: 0
      });
      const out = parseJson(raw);
      if (!out || typeof out.answer !== 'string') return getUnknown(request.lines.dontSay);
      const proof = verifyEvidence(out.evidence, notes);
      if (groundedIo.debug)
        groundedIo.debug({
          stage: 'answer',
          attempt,
          enough: out.enough,
          verified: proof.length,
          noteTitles: notes.map((note) => note.title)
        });
      const verdict = request.accept ? request.accept(out, proof) : undefined;
      if (verdict === false || (verdict === undefined && !out.enough)) return getUnknown(request.lines.dontSay, out);
      if (proof.length >= (request.minQuotes || 1))
        return {
          kind: 'answer',
          text: out.answer.trim(),
          sources: proof.slice(0, 3).map(({ text, rel }) => ({ text, rel })),
          out
        };
      // a claim with no checkable line is not trusted: try once more, then give up honestly
    }
    return getUnknown(request.lines.dontSay);
  }

  return { answer: getAnswer, gather, verifyEvidence, parseJson, norm: getNorm, body: getBody };
}

// Any figure in the draft that is in none of the supplied text is suspect.
function getGdUnsupportedFigures(text: string, known: string): string[] {
  const knownText = known.replace(/,/g, '');
  const figures = (text.replace(/,/g, '').match(/\$?\d+(?:\.\d+)?\s?(?:%|[MKB]\b|x\b)?/g) || []).map((figure) =>
    figure.trim()
  );
  return [
    ...new Set(
      figures.filter((figure) => !knownText.includes(figure) && !knownText.includes(figure.replace(/[^\d.]/g, '')))
    )
  ];
}

// A draft written from retrieved notes (from Answer Bank): one model call, its thinking removed, every figure the notes
// do not contain flagged, and the notes it came from (hits whose text starts "[Title]"). The prompt is the plugin's.
// gdDraft({ chat, system, user, hits, known, temperature }) -> { text, unsupported, sources }
async function gdDraft(draft: {
  chat: (args: { messages: Array<{ role: string; content: string }>; temperature: number }) => Promise<string>;
  system: string;
  user: string;
  hits?: Array<{ text: string }>;
  known: string;
  temperature?: number;
}): Promise<{ text: string; unsupported: string[]; sources: string[] }> {
  const reply = await draft.chat({
    messages: [
      { role: 'system', content: draft.system },
      { role: 'user', content: draft.user }
    ],
    temperature: draft.temperature == null ? 0.1 : draft.temperature
  });
  const text = String(reply)
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .trim();
  const unsupported = getGdUnsupportedFigures(text, draft.known);
  return {
    text,
    unsupported,
    sources: [...new Set((draft.hits || []).map((hit) => (hit.text.match(/^\[(.*?)\]/) || [])[1]).filter(Boolean))]
  };
}

if (typeof module !== 'undefined')
  module.exports = { createGrounded, GROUNDED_EVIDENCE_SCHEMA, getGdUnsupportedFigures, gdDraft };
