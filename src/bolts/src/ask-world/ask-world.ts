// caps: local-model
// Asking a world (from Worldkeeper): answer only from its pages, and when they say nothing, a labelled best guess
// (the riff) instead of a dead end. The plugin passes worldAskUse({ Problem, Stopped }).

// what this module reads from the plugin that uses it (each plugin carries its own copy of the kit)
// kit requires (dev/tools/to-modules.js)
const { ktSquash, ktNameWords, ktNameTokens } = require('../text/text.ts');
const { vcDot } = require('../vector-cache/vector-cache.ts');
const { kitProvided } = require('../kit-provided/kit-provided.js');

/** One canon line handed to the asking feature: the page it is on, its text, and how close it is to the question. */
interface AskRow {
  title: string;
  path: string;
  text: string;
  sim: number;
}

/** Everything the asking feature needs from the plugin that uses it (see createAsk below). */
interface AskNeeds {
  id?: string;
  gather: (question: string) => Promise<AskRow[]>;
  chat: (args: { system: string; user: string; schema: any; maxTokens: number; temperature: number }) => Promise<any>;
  ready?: (say?: (message: string) => void) => Promise<unknown> | unknown;
  ungrounded?: ((reply: string, sources: string[]) => string[]) | null;
  ProblemError: new (message: string) => Error;
  StopError: new () => Error;
  words?: Record<string, string>;
}

/** What one ask() run can be given: a progress callback and a flag the plugin sets to stop it. */
interface AskRunOptions {
  say?: (message: string) => void;
  signal?: { stopped?: boolean };
}

/** One question and answer, kept for this session only. */
interface AskTurn {
  text: string;
  reply: string;
  grounded: boolean;
  riff: boolean;
  warn: string[];
  used: Array<{ page: string; path: string; text: string }>;
  shown: Array<{ page: string; text: string; sim: number }>;
}

const worldAskUseOpts: { Problem?: any; Stopped?: any } = {};
function useWorldAsk(options: { Problem?: any; Stopped?: any }) {
  Object.defineProperties(worldAskUseOpts, Object.getOwnPropertyDescriptors(options));
}

const ASK_NONE = 'The world has nothing on that.';

// a line this close to the question is worth handing over (a guess for bge-m3, as in Explore)
const ASK_REL = typeof kitProvided('EXP_REL') === 'number' ? kitProvided('EXP_REL') : 0.38;

const ASK_FACTS = 14;

const ASK_PER_PAGE = 6;

const ASK_TURNS_KEPT = 30;

const ASK_SCHEMA = {
  type: 'object',
  properties: { reply: { type: 'string' }, used: { type: 'array', items: { type: 'integer' } } },
  required: ['reply', 'used']
};

const ASK_SYSTEM =
  `You answer an author's question about their own novel's world, using only their notes.

RULES
- Use ONLY the numbered FACTS. They are everything the notes say that is relevant. Add no names, causes, ` +
  `numbers, dates, places or details that are not in them, and use no outside knowledge.
- If the facts do not answer the question, do not guess: reply with the single word "unknown" and leave ` +
  `"used" empty (a separate step will brainstorm for the author).
- If the facts disagree with each other, say so plainly rather than choosing one.
- Plain words, 1 to 4 sentences, no lists.
- "used": the numbers of the facts your reply relies on. Empty when it relies on none.`;

// When the notes are silent the wizard does not stop the conversation: he says so, then offers a free guess (never
// filed, never canon).
const ASK_RIFF_LEAD = "The lore doesn't say, but if you ask me, ";

const ASK_RIFF_SCHEMA = { type: 'object', properties: { idea: { type: 'string' } }, required: ['idea'] };

const ASK_RIFF_SYSTEM =
  `You are a friendly wizard helping an author brainstorm their own novel. Their ` +
  `notes do not answer the question, so you are allowed to make something up, as an idea for them to react to.

RULES
- Answer the question with a specific, imaginative suggestion. Be concrete: names, causes and details are welcome.
- If NEARBY NOTES are given, stay consistent with them and build on them. Never contradict them.
- 2 to 4 sentences, plain words, no lists, no hedging about being an AI.
- Write "idea" as the middle of a sentence: it continues "if you ask me, ...", so begin with a lowercase ` +
  `word (for example "the Honeypot probably began as...").`;

class Keeper {
  plugin: any;
  feature: ReturnType<typeof createAsk>;
  turns: AskTurn[];
  listeners: Set<() => void>;

  constructor(plugin: any) {
    this.plugin = plugin;
    // the asking itself is the feature below; novel words are its defaults (ASK_*), a plugin may pass its own
    this.feature = createAsk({
      gather: (question) => this.gatherRows(question),
      chat: ({ system, user, schema, maxTokens, temperature }) =>
        this.world.llm.chatJson(system, user, schema, { maxTokens, temperature }),
      ready: (say) => this.world.ready(say),
      ungrounded: typeof kitProvided('expUngrounded') === 'function' ? kitProvided('expUngrounded') : null,
      get ProblemError() {
        return worldAskUseOpts.Problem;
      },
      get StopError() {
        return worldAskUseOpts.Stopped;
      },
      words: { writeFirst: 'Write a question first.' }
    });
    this.turns = this.feature.turns; // this session only: { text, reply, grounded, warn, used, shown }
    this.listeners = this.feature.listeners;
  }

  get world(): any {
    return this.plugin.world;
  }

  // The canon lines closest to the question: by meaning, by the question's own rare words, and by page names it
  // mentions.
  async gather(questionText: string) {
    const world = this.world;
    const questionWords = ` ${ktNameWords(questionText).join(' ')} `;
    const namedPaths = new Set<string>();
    for (const [key, path] of world.keys()) if (key && questionWords.includes(` ${key} `)) namedPaths.add(path);
    const namedTitles = new Set([...namedPaths].map((path) => world.pages.get(path).title.toLowerCase()));
    const questionVector = (await world.llm.embed([questionText]))[0];
    const nameParts = new Set<string>();
    for (const path of namedPaths) {
      const page = world.pages.get(path);
      for (const name of [page.title].concat(page.aliases))
        for (const token of ktNameTokens(name)) nameParts.add(token);
    }
    const wantedWords: string[] = [
      ...new Set<string>(
        ktNameTokens(questionText).filter(
          (token: string) => !(kitProvided('EXP_STOP') && kitProvided('EXP_STOP').has(token)) && !nameParts.has(token)
        )
      )
    ]; // EXP_STOP comes with explore.js when the plugin has it
    const rows: Array<{ page: any; f: any; sim: number; lex: number; named: boolean; score: number }> = [];
    const seen = new Set<string>();
    for (const page of world.pages.values()) {
      for (const fact of page.facts) {
        if (fact.section === 'idea') continue;
        const key = `${page.path}|${fact.text}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const vector = world.vectors.get(world.factKey(page, fact));
        const sim = vector ? vcDot(questionVector, vector) : 0;
        const isNamed =
          namedPaths.has(page.path) || fact.links.some((link: string) => namedTitles.has(link.toLowerCase()));
        const factWords = new Set(ktNameTokens(`${page.title} ${fact.text}`));
        const lex = wantedWords.length
          ? wantedWords.filter((word) => factWords.has(word)).length / wantedWords.length
          : 0;
        rows.push({ page, f: fact, sim, lex, named: isNamed, score: sim + 0.3 * lex + (isNamed ? 0.25 : 0) });
      }
    }
    const countPerPage = new Map<string, number>();
    const visible: typeof rows = [];
    for (const row of rows
      .filter((candidate) => candidate.sim >= ASK_REL || candidate.lex >= 0.5 || candidate.named)
      .sort((left, right) => right.score - left.score)) {
      const onPage = countPerPage.get(row.page.path) || 0;
      if (onPage >= ASK_PER_PAGE) continue;
      countPerPage.set(row.page.path, onPage + 1);
      visible.push(row);
      if (visible.length >= ASK_FACTS) break;
    }
    return visible;
  }

  // The canon lines closest to the question, as plain rows for the feature below.
  async gatherRows(questionText: string): Promise<AskRow[]> {
    return (await this.gather(questionText)).map((row) => ({
      title: row.page.title,
      path: row.page.path,
      text: row.f.text,
      sim: row.sim
    }));
  }

  // The same entry points as before; the work is done by the feature (createAsk, below).
  riff(text: string, facts: any[]) {
    return this.feature.riff(
      text,
      facts.map((fact) =>
        fact.title ? fact : { title: fact.page.title, path: fact.page.path, text: fact.f.text, sim: fact.sim }
      )
    );
  }

  ask(text: string, options?: AskRunOptions) {
    return this.feature.run(text, options);
  }
}

// the shared state of one ask feature: what createAsk builds once and the module functions below read
interface AskState {
  plugin: AskNeeds;
  words: Record<string, string>;
  id: string;
  squash: (value: any) => string;
  nameWords: (value: any) => string[];
  none: string;
  lead: string;
  asker: string;
  speaker: string;
  turns: AskTurn[];
  listeners: Set<() => void>;
}

const askRecent = (askState: AskState) =>
  askState.turns
    .slice(-2)
    .map((turn) => askState.speaker + ': ' + turn.text + '\nYou: ' + turn.reply)
    .join('\n');
const askStopped = (askState: AskState, error: unknown) => askState.plugin.StopError && error instanceof askState.plugin.StopError;
const askNumbered = (rows: AskRow[]) =>
  rows.map((row, i) => '[' + (i + 1) + '] (' + row.title + ') ' + row.text).join('\n');

async function askRiff(askState: AskState, text: string, rows: AskRow[]): Promise<string> {
  try {
    const nearby = askNumbered(rows.slice(0, 8));
    const earlier = askRecent(askState);
    const user =
      (nearby ? 'NEARBY NOTES\n' + nearby + '\n\n' : '') +
      (earlier ? 'EARLIER IN THIS CONVERSATION\n' + earlier + '\n\n' : '') +
      askState.asker +
      '\n' +
      text;
    const payload = await askState.plugin.chat({
      system: askState.words.riffSystem || ASK_RIFF_SYSTEM,
      user,
      schema: ASK_RIFF_SCHEMA,
      maxTokens: 500,
      temperature: 0.8
    });
    const idea = askState
      .squash(payload && payload.idea)
      .replace(/^if you ask me,?\s*/i, '')
      .slice(0, 900);
    if (idea.length < 12) return '';
    return askState.lead + idea;
  } catch (error) {
    if (askStopped(askState, error)) throw error;
    return '';
  }
}

// ask the model over the found lines: { reply, used, warn } (reply stays st.none when no line is leaned on)
async function askGrounded(askState: AskState, text: string, rows: AskRow[]) {
  const found = { reply: askState.none, used: [] as AskRow[], warn: [] as string[] };
  const earlier = askRecent(askState);
  const user =
    'FACTS\n' +
    askNumbered(rows) +
    '\n\n' +
    (earlier ? 'EARLIER IN THIS CONVERSATION\n' + earlier + '\n\n' : '') +
    askState.asker +
    '\n' +
    text;
  const payload = await askState.plugin.chat({
    system: askState.words.system || ASK_SYSTEM,
    user,
    schema: ASK_SCHEMA,
    maxTokens: 600,
    temperature: 0.1
  });
  const usedNumbers = [
    ...new Set(
      (Array.isArray(payload.used) ? payload.used : [])
        .map(Number)
        .filter((k: number) => Number.isInteger(k) && k >= 1 && k <= rows.length)
    )
  ] as number[];
  const said = askState.squash(payload.reply).slice(0, 900);
  // a reply that leans on no line is not an answer, whatever the model wrote
  if (usedNumbers.length && said && !/\b(notes|lore|facts) (do|does)(n't| not) say\b/i.test(said)) {
    found.reply = said;
    found.used = usedNumbers.map((k) => rows[k - 1]);
    if (askState.plugin.ungrounded)
      found.warn = askState.plugin.ungrounded(
        found.reply,
        found.used.map((row) => row.title + ' ' + row.text).concat([text])
      );
  }
  return found;
}

// remember the turn (this session only) and tell the listeners
function askRecord(askState: AskState, turn: AskTurn) {
  askState.turns.push(turn);
  if (askState.turns.length > ASK_TURNS_KEPT) askState.turns.shift();
  for (const listener of askState.listeners) listener();
}

async function askRun(askState: AskState, questionInput: string, options?: AskRunOptions): Promise<AskTurn> {
  const { plugin, words } = askState;
  const opts = options || {};
  const text = askState.squash(questionInput);
  if (!text) throw new plugin.ProblemError(words.writeFirst || 'Write a question first.');
  if (plugin.ready) await plugin.ready(opts.say);
  if (opts.say) opts.say(words.looking || 'Looking through the notes');
  const previous = askState.turns[askState.turns.length - 1];
  // "and his brother?" follows the last question
  const questionText = previous && askState.nameWords(text).length < 4 ? previous.text + '. ' + text : text;
  const rows = await plugin.gather(questionText);
  if (opts.signal && opts.signal.stopped) throw new plugin.StopError();

  let found = { reply: askState.none, used: [] as AskRow[], warn: [] as string[] };
  if (rows.length) {
    if (opts.say) opts.say(words.reading || 'Reading what it found');
    found = await askGrounded(askState, text, rows);
  }
  let reply = found.reply;
  let isGuessed = false;
  if (!found.used.length) {
    if (opts.say) opts.say(words.thinking || 'Thinking up an idea');
    const guess = await askRiff(askState, text, rows);
    if (opts.signal && opts.signal.stopped) throw new plugin.StopError();
    if (guess) {
      reply = guess;
      isGuessed = true;
    }
  }
  const turn: AskTurn = {
    text,
    reply,
    grounded: found.used.length > 0,
    riff: isGuessed,
    warn: found.warn,
    used: found.used.map((row) => ({ page: row.title, path: row.path, text: row.text })),
    shown: rows.map((row) => ({ page: row.title, text: row.text, sim: Math.round(row.sim * 100) / 100 }))
  };
  askRecord(askState, turn);
  return turn;
}

async function askOffer(
  askState: AskState,
  moment: string,
  context?: { text: string; say?: (message: string) => void; signal?: { stopped?: boolean } }
) {
  if (moment !== 'asked') return [];
  const ctx = context || ({} as { text: string });
  const turn = await askRun(askState, ctx.text, { say: (ctx as any).say, signal: (ctx as any).signal });
  return [
    {
      key: 'ask:' + askState.turns.length,
      source: askState.id,
      title: turn.reply,
      guess: turn.riff || undefined,
      lines: turn.warn && turn.warn.length ? turn.warn.slice() : undefined,
      quotes: turn.used.map((usedLine) => ({ text: usedLine.text, note: usedLine.page, path: usedLine.path })),
      data: { turn, grounded: turn.grounded },
      actions: []
    }
  ];
}

// ---- the feature (contract: dev\docs\kit-feature-contract.md) ----
// createAsk(needs) -> { id, moments, offer, act, undo, run, riff, turns, listeners }. Answer only from the notes, else
// a labelled best guess.
//   needs.gather(question) -> [{ title, path, text, sim }] the lines closest to the question (the plugin's notes; its
//   door to them)
//   needs.chat({ system, user, schema, maxTokens, temperature }) -> parsed JSON needs.ready(say) optional (index
//   warm-up)
//   needs.ungrounded(reply, sources) -> [warnings] optional needs.ProblemError / needs.StopError: the plugin's error
//   classes
//   needs.words { none, riffLead, system, riffSystem, asker ('AUTHOR ASKS'), speaker ('Author'), writeFirst, looking,
//   reading, thinking }
// Moment: asked (ctx.text, ctx.say, ctx.signal). Offer: one card, title = the answer, quotes = the lines it leans on,
// guess: true when it is
// the labelled best guess; when the notes say nothing and no guess comes, one quiet card in words.none. It has no
// buttons (Skip etc. are the plugin's).
function createAsk(needs: AskNeeds) {
  const plugin: AskNeeds = needs || ({} as AskNeeds);
  const words: Record<string, string> = plugin.words || {};
  const squash: (value: any) => string =
    typeof ktSquash === 'function'
      ? ktSquash
      : (value: any) =>
          String(value == null ? '' : value)
            .replace(/\s+/g, ' ')
            .trim();
  const nameWords: (value: any) => string[] =
    typeof ktNameWords === 'function'
      ? ktNameWords
      : (value: any) =>
          String(value || '')
            .toLowerCase()
            .match(/[a-z0-9']+/g) || [];
  const askState: AskState = {
    plugin,
    words,
    id: plugin.id || 'ask',
    squash,
    nameWords,
    none: words.none || ASK_NONE,
    lead: words.riffLead || ASK_RIFF_LEAD,
    asker: words.asker || 'AUTHOR ASKS',
    speaker: words.speaker || 'Author',
    turns: [], // this session only: { text, reply, grounded, riff, warn, used, shown }
    listeners: new Set<() => void>()
  };
  const run = (questionInput: string, options?: AskRunOptions) => askRun(askState, questionInput, options);
  const riff = (text: string, rows: AskRow[]) => askRiff(askState, text, rows);
  const offer = (moment: string, context?: any) => askOffer(askState, moment, context);
  const act = async () => ({ done: false }); // valid without buttons; asking again is a new `asked`
  const undo = async () => {}; // nothing is written
  return { id: askState.id, moments: ['asked'], offer, act, undo, run, riff, turns: askState.turns, listeners: askState.listeners };
}

if (typeof module !== 'undefined')
  module.exports = {
    createAsk,
    useWorldAsk,
    ASK_NONE,
    ASK_REL,
    ASK_FACTS,
    ASK_PER_PAGE,
    ASK_TURNS_KEPT,
    ASK_SCHEMA,
    ASK_SYSTEM,
    ASK_RIFF_LEAD,
    ASK_RIFF_SCHEMA,
    ASK_RIFF_SYSTEM,
    Keeper
  };
