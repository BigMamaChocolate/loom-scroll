// caps: none
// Bolts (tutorials): the six tutorial projects, in the order Home shows them, and the words of each to-do. A tutorial
// is an ordinary project note (type project) in the "Start here" folder; each to-do is optional.
// A to-do's `signal` names the thing the person does that ticks it ('' = ticked by hand only, Loom cannot see it). The
// last to-do of every tutorial is "Done? Remove this tutorial" (REMOVE_TEXT), which has no signal: ticking it removes
// the note. A to-do's `text` is the markdown of its line (tags sit in code marks so they are not real tags).
// No decisions here, so no test file of its own; tutorial-note-text.test.js checks every note built from it.

type TutorialTodo = { text: string; signal: string };
type Tutorial = { id: string; title: string; intro: string; todos: TutorialTodo[] };

const TUTORIAL_FOLDER = 'Start here';
const REMOVE_TEXT = 'Done? Remove this tutorial';

const SIGNALS = {
  calendarConnected: 'calendar-connected',
  youtubeLikesIn: 'youtube-likes-in',
  pinterestBoardAdded: 'pinterest-board-added',
  tagDecision: 'tag-decision',
  tagConflict: 'tag-conflict',
  tagQuote: 'tag-quote',
  tagDone: 'tag-done',
  tagNever: 'tag-never',
  projectAdded: 'project-added',
  projectTodoAdded: 'project-todo-added',
  projectTodoTicked: 'project-todo-ticked',
  scratchTyped: 'scratch-typed',
  scratchLabelled: 'scratch-labelled',
  scratchTodoTicked: 'scratch-todo-ticked',
  videoPlayed: 'video-played',
  cardLaterOrNever: 'card-later-or-never',
  artPictureAdded: 'art-picture-added'
};

const BY_HAND = '';
const remove: TutorialTodo = { text: REMOVE_TEXT, signal: BY_HAND };

const TUTORIALS: Tutorial[] = [
  {
    id: 'add-your-sources',
    title: 'Add your sources',
    intro: 'Each one is optional. Tick them off as you go.',
    todos: [
      { text: 'Connect your calendar', signal: SIGNALS.calendarConnected },
      { text: 'Bring in your YouTube likes', signal: SIGNALS.youtubeLikesIn },
      { text: 'Bring in your Pinterest boards', signal: SIGNALS.pinterestBoardAdded },
      remove
    ]
  },
  {
    id: 'tag-your-notes',
    title: 'Tag your notes for Loom',
    intro: 'Write a tag as one word, in the note or its properties. Capitals do not matter.',
    todos: [
      { text: 'Add `#decision` to a note: fills Best guess', signal: SIGNALS.tagDecision },
      { text: 'Add `#conflict` to a note: fills Contradictions', signal: SIGNALS.tagConflict },
      { text: 'Add the tag `quote` to a note’s properties: fills Quote', signal: SIGNALS.tagQuote },
      { text: 'Add `#done` to a note: Home skips it', signal: SIGNALS.tagDone },
      { text: 'Add `#loom/never` to a note: Home never shows it', signal: SIGNALS.tagNever },
      remove
    ]
  },
  {
    id: 'start-your-own-project',
    title: 'Start your own project',
    intro: '',
    todos: [
      { text: 'Add a project', signal: SIGNALS.projectAdded },
      { text: 'Give it a to-do', signal: SIGNALS.projectTodoAdded },
      { text: 'Tick one off', signal: SIGNALS.projectTodoTicked },
      remove
    ]
  },
  {
    id: 'use-scratch',
    title: 'Use Scratch',
    intro: '',
    todos: [
      { text: 'Open Scratch and type a thought, then press Enter', signal: SIGNALS.scratchTyped },
      { text: 'Tap its dot and pick a label', signal: SIGNALS.scratchLabelled },
      { text: 'Pick Todo, then tick its box', signal: SIGNALS.scratchTodoTicked },
      remove
    ]
  },
  {
    id: 'add-media-cards',
    title: 'Add media cards',
    intro: 'A note with a picture becomes a card: a liked video, a clipping or a kept screenshot.',
    todos: [
      { text: 'Bring in your YouTube likes', signal: SIGNALS.youtubeLikesIn },
      { text: 'Tap a video’s picture to play it', signal: SIGNALS.videoPlayed },
      { text: 'Pick Later or Never from a card’s "…" list', signal: SIGNALS.cardLaterOrNever },
      remove
    ]
  },
  {
    id: 'add-art-cards',
    title: 'Add art cards',
    intro: '',
    todos: [
      { text: 'Put pictures in Attachments/Art', signal: SIGNALS.artPictureAdded },
      { text: 'Keep "Fill empty cards with a picture" on', signal: BY_HAND },
      { text: 'Add a Pinterest board in Sources', signal: SIGNALS.pinterestBoardAdded },
      remove
    ]
  }
];

if (typeof module !== 'undefined') module.exports = { TUTORIALS, TUTORIAL_FOLDER, REMOVE_TEXT, SIGNALS };
