// caps: none
// Shuttle (view-model) helper: the "Make a project" card of the Personal Home feed, in the Needs you row.
//   card(idea, looseTodos, ctx) -> the card, or null: no proposal, fewer than three of its todos still loose Scratch
//   todos (host.looseTodos), or the card put away (Later until it runs out, Never; Loom's decisions by key).
// The card has a tag, a title that asks with the name, the todos it would hold one per line, and one solid button, Yes
// (make-project); Later and Never come from the card drawing, as on every card. No counts, no picture.
// The mapper stamps it (personal-feed-map.ts). Tested in Node: test/maps/feed-project-idea-map.test.js.
const { getStillLooseTodos } = require('../../../bolts/src/todo-filing/still-loose-todos.js');
const { getDecisionIsPutAway } = require('../../../bolts/src/decisions/decisions.ts');

const LEAST_SHOWN = 3;

type Idea = { key: string; name: string; todos: { words: string; written: string | null }[] };

const loomFeedProjectIdea = {
  card(idea: Idea | null | undefined, looseTodos: any[] | undefined, ctx: { now: number; decisions: any }) {
    if (!idea) return null;
    const live = getStillLooseTodos(idea.todos, looseTodos || []);
    if (live.length < LEAST_SHOWN) return null;
    if (getDecisionIsPutAway(ctx.decisions.get(idea.key), ctx.now)) return null;
    return {
      id: idea.key,
      key: idea.key,
      type: 'project-idea',
      moment: 'other',
      shape: 'plain',
      size: 'narrow',
      source: 'Project idea',
      tag: 'Project idea',
      title: `Make a project ‘${idea.name}’?`,
      text: live.map((todo: any) => todo.text).join('\n'),
      actions: [{ id: 'make-project', label: 'Yes', style: 'solid' }],
      paths: [],
      findings: []
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomFeedProjectIdea };
