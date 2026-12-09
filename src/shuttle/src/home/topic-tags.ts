// caps: none
// Shuttle: the pure logic of topic tagging. A note carries a TYPE tag (zettel, source, daily...: what kind of note it
// is) and 1-2 TOPIC tags (food, music...: what it is about). The topics come from one approved list the user edits
// (plugin setting `topics`); the local model may only pick from it. Used by the backfill ("Tag notes by topic") and by
// intake (screenshot review, Promote Scratch, the Home box). Nothing here touches a file or the model. Tested in Node
// (test/home/topic-tags.test.js).
// MAX_TOPICS / MAX_PICKS            the proposal size (20) and topics per note (2)
// getCleanTopics(raw)               a topic list (or text) cleaned like tags: lower case, dashes, no repeats
// getTypeTags(rules)                the tags that say what KIND a note is: the folder rules' tags, source and the kind
//                                   words (music, idea, quote...): none of them is a topic
// getMergedTopics(lists, seed, o)   the proposed topic list from every note's free tags; seed first, shared ones next
// getTopicPrompt(title, text, list) { system, user, schema }: two answers, each a topic of the list or "none"
// getTopicPicks(reply, list)        the model's reply read into 0-2 topics, spelled as in the list
// getHasTopic(tags, list)           whether a note's tags already hold a listed topic
// getOffListTags(typed, list, skip) the typed tags that are not on the list (and not in skip, e.g. the kinds)
// getTopicGroups(rows, list)        review rows grouped by their first topic, in list order; the rest last
const { getNormalTags } = require('./tag-backfill.ts');
const { SHOT_KINDS } = require('../../../bolts/src/guess-screenshot-kind/guess-screenshot-kind.ts');

const MAX_TOPICS = 20;
const MAX_PICKS = 2;
const MAX_LIST = 40; // a saved list may be longer than a proposal, never endless
const FILL_TO = 10; // a short proposal is filled up to this many with single-use candidates
const MIN_SHARED = 2;
const MAX_PROMPT_CHARS = 3000;
const NO_TOPIC_GROUP = 'No topic yet';
const NO_PICK = 'none'; // the model's answer when no topic fits
// the kind words (music, idea, quote, to-do...) say what a note IS: type tags, so never topics
const EXTRA_TYPE_TAGS = ['source', ...SHOT_KINDS];

const getCleanTopics = (raw: unknown): string[] =>
  Array.isArray(raw) || typeof raw === 'string' ? getNormalTags(raw, MAX_LIST) : [];

function getTypeTags(rules: { tag: string }[]): string[] {
  return getNormalTags([...(rules || []).map((rule) => rule.tag), ...EXTRA_TYPE_TAGS]);
}

/** The same word however it is spelled: case, dashes and a trailing s do not count. */
const getKey = (tag: string): string => tag.toLowerCase().replace(/[-_]/g, '').replace(/s$/, '');

type Tally = { name: string; count: number; spellings: Map<string, number> };

/** Counts every candidate tag by its key; the display name is the spelling used most. */
function getTallies(lists: string[][], skip: Set<string>): Map<string, Tally> {
  const tallies = new Map<string, Tally>();
  for (const list of lists) {
    for (const tag of getNormalTags(list)) {
      const key = getKey(tag);
      if (skip.has(key)) continue;
      const tally = tallies.get(key) || { name: tag, count: 0, spellings: new Map() };
      tally.count++;
      tally.spellings.set(tag, (tally.spellings.get(tag) || 0) + 1);
      const best = [...tally.spellings].sort((first, second) => second[1] - first[1])[0][0];
      Object.assign(tally, { name: best });
      tallies.set(key, tally);
    }
  }
  return tallies;
}

function getMergedTopics(lists: string[][], seed: string[], options: { types?: string[]; max?: number }): string[] {
  const max = options.max || MAX_TOPICS;
  const skip = new Set((options.types || []).map(getKey));
  const topics: string[] = [];
  const keys = new Set<string>();
  const add = (name: string) => {
    if (keys.has(getKey(name)) || topics.length >= max) return;
    keys.add(getKey(name));
    topics.push(name);
  };
  for (const tag of getNormalTags(seed)) if (!skip.has(getKey(tag))) add(tag);
  const ranked = [...getTallies(lists, skip).values()].sort((first, second) => second.count - first.count);
  for (const tally of ranked) if (tally.count >= MIN_SHARED) add(tally.name);
  for (const tally of ranked) if (topics.length < FILL_TO) add(tally.name);
  return topics;
}

/**
 * Two answers, each a topic of the list or "none". A model that had to fill a list of tags always found something
 * (measured on 40 liked videos: a wrong topic on 24, mostly the one that shares a word with "video"); with "none" as a
 * real answer and the format ruled out, a wrong topic on 4.
 */
function getTopicPrompt(title: string, text: string, topics: string[]) {
  const system =
    'You file things under topics. The topics are: ' +
    topics.join(', ') +
    `. "topic" is the one topic that says what this is ABOUT, or "${NO_PICK}" when no topic clearly fits. ` +
    `"second" is another topic only when it fits just as clearly; otherwise "${NO_PICK}". ` +
    'Judge by the subject, never by the format: being a note, a video, a film, a screenshot or a recording is not ' +
    'a topic. Never use a topic that is not in the list. Answer as JSON: {"topic": "...", "second": "..."}.';
  const user = `Title: ${title}\n\n${String(text).slice(0, MAX_PROMPT_CHARS)}`;
  const slot = { type: 'string', enum: [...topics, NO_PICK] };
  const schema = { type: 'object', properties: { topic: slot, second: slot }, required: ['topic', 'second'] };
  return { system, user, schema };
}

/** The reply as a plain list: the two answers, or an older { tags: [...] } / bare list. */
function getReplyTags(reply: any): unknown {
  if (!reply || Array.isArray(reply) || typeof reply !== 'object') return reply;
  return Array.isArray(reply.tags) ? reply.tags : [reply.topic, reply.second].filter((tag) => typeof tag === 'string');
}

function getTopicPicks(reply: any, topics: string[]): string[] {
  const raw = getReplyTags(reply);
  if (!Array.isArray(raw)) return [];
  const byKey = new Map(topics.map((topic) => [topic.toLowerCase(), topic]));
  const picks: string[] = [];
  for (const tag of getNormalTags(raw)) {
    const topic = byKey.get(tag);
    if (topic && !picks.includes(topic)) picks.push(topic);
    if (picks.length >= MAX_PICKS) break;
  }
  return picks;
}

function getHasTopic(tags: string[], topics: string[]): boolean {
  const listed = new Set(topics.map((topic) => topic.toLowerCase()));
  return getNormalTags(tags).some((tag) => listed.has(tag));
}

function getOffListTags(typed: string[], topics: string[], skip: string[]): string[] {
  if (!topics.length) return [];
  const known = new Set([...topics, ...skip].map((tag) => tag.toLowerCase()));
  return getNormalTags(typed).filter((tag) => !known.has(tag));
}

function getTopicGroups<Row extends { tags: string[] }>(rows: Row[], topics: string[]) {
  const byTopic = new Map<string, Row[]>(topics.map((topic) => [topic, []]));
  const rest: Row[] = [];
  for (const row of rows) {
    const topic = topics.find((name) => getNormalTags(row.tags).includes(name.toLowerCase()));
    if (topic) byTopic.get(topic)!.push(row);
    else rest.push(row);
  }
  const groups = [...byTopic].filter(([, list]) => list.length).map(([topic, list]) => ({ topic, rows: list }));
  if (rest.length) groups.push({ topic: NO_TOPIC_GROUP, rows: rest });
  return groups;
}

if (typeof module !== 'undefined')
  module.exports = {
    MAX_TOPICS,
    MAX_PICKS,
    NO_TOPIC_GROUP,
    getCleanTopics,
    getTypeTags,
    getMergedTopics,
    getTopicPrompt,
    getTopicPicks,
    getHasTopic,
    getOffListTags,
    getTopicGroups
  };
