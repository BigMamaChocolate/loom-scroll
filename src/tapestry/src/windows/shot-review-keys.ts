// caps: none
// Keys for the screenshot review window: Enter files, 1-8 pick that kind in the picker's order, S skips, T trashes, Esc
// pauses. The window listens on itself, so the keys only act while it has the focus (never a global hotkey). Typing
// keeps its keys: in a text field the digits and the letters S and T are text, and in the text box (where Enter is a
// new line) only Ctrl+Enter or Cmd+Enter files. A key held down (auto-repeat) and a key pressed while an input method
// is composing do nothing, so leaning on Enter never files a whole backlog unread.
// getShotReviewKey(press, setup) -> { action: 'file' | 'skip' | 'trash' | 'pause' } | { kind } | null (pure)
//   press = a keydown event (key, ctrlKey, metaKey, altKey, repeat, isComposing); setup = { kinds, typing }
// getTypingOf(target) -> 'text' (the text box) | 'line' (a one-line field, the tags) | '' (not typing) (pure)
// Tested in Node (test/windows/shot-review-keys.test.js; the window's own wiring: show-screenshot-review-keys.test.js).
type ReviewKeyAction = 'file' | 'skip' | 'trash' | 'pause';
type Typing = '' | 'line' | 'text';
type KeyPress = Pick<KeyboardEvent, 'key'> &
  Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'isComposing'>>;
type KeySetup = { kinds?: string[]; typing: Typing };
type KeyAnswer = { action: ReviewKeyAction } | { kind: string } | null;

const LETTER_ACTIONS: { [letter: string]: ReviewKeyAction } = { s: 'skip', t: 'trash' };
const KIND_DIGIT = /^[1-9]$/;

/** Enter files; in the text box it is a new line, so there only Ctrl+Enter or Cmd+Enter files. */
function getEnterAnswer(press: KeyPress, typing: Typing): KeyAnswer {
  const hasCommand = !!(press.ctrlKey || press.metaKey);
  return typing === 'text' && !hasCommand ? null : { action: 'file' };
}

/** The digit keys pick the kind at that place in the list; a digit with no kind there picks nothing. */
function getKindAnswer(key: string, kinds: string[] | undefined): KeyAnswer {
  const kind = KIND_DIGIT.test(key) ? (kinds || [])[Number(key) - 1] : undefined;
  return kind ? { kind } : null;
}

function getShotReviewKey(press: KeyPress, setup: KeySetup): KeyAnswer {
  if (press.isComposing || press.repeat || press.altKey) return null;
  const key = String(press.key || '');
  if (key === 'Escape') return { action: 'pause' };
  if (key === 'Enter') return getEnterAnswer(press, setup.typing);
  if (setup.typing || press.ctrlKey || press.metaKey) return null; // typed text, or a shortcut Obsidian keeps
  const action = LETTER_ACTIONS[key.toLowerCase()];
  return action ? { action } : getKindAnswer(key, setup.kinds);
}

/** What the focused element is: the text box, a one-line field, or neither (a button, the window). */
function getTypingOf(target: { tagName?: string; isContentEditable?: boolean } | null | undefined): Typing {
  if (!target) return '';
  const tag = String(target.tagName || '').toLowerCase();
  if (tag === 'textarea' || target.isContentEditable) return 'text';
  return tag === 'input' ? 'line' : '';
}

if (typeof module !== 'undefined') module.exports = { getShotReviewKey, getTypingOf };
