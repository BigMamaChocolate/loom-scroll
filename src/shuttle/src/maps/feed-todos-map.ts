// caps: none
// Shuttle (view-model) helper: the Todos card of the Personal Home feed. It fills the Capture slot of Needs you.
//   card(todos) -> the card for the open Todo thoughts of the Scratch page (host.openTodos: open-todos.ts), or null
//   when there are none (no card, so the slot is empty like any other). The card draws its own lines and buttons; it
//   has no title, no count and no Later or Never.
// The mapper stamps it (personal-feed-map.ts).
type TodoLine = { text: string; place: object };

const loomFeedTodos = {
  card(todos: TodoLine[] | undefined) {
    if (!todos || !todos.length) return null;
    return {
      id: 'todos',
      type: 'todos',
      moment: 'other',
      shape: 'plain',
      size: 'wide',
      source: 'Todos',
      tag: 'Todos',
      todos: todos.map((each) => ({ text: each.text, place: each.place })),
      paths: [],
      actions: []
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomFeedTodos };
