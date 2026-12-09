// caps: none
// Tapestry (window piece): the name field of the screenshot review window. When the kind chosen is an event, a person
// or a project, one text field shows the title or name the new note will have: first the rules' guess, then the local
// model's when it arrives (never over what the user already typed). A person who already has a note shows as a chip:
// the one match is chosen for the user; with two or more the user taps which one. Nothing is written here.
// makeNameField(parent, job, link) -> { update(), isBlocking(), getAnswer() }
//   job (all optional) = titleGuess(kind) -> text; nameGuess(kind) -> promise of text or null; findPeople(name) ->
//   promise of [{ path, name }]. link = getKind() the kind chosen, isOpen() whether the window is still open, and
//   changed() to say "check File it again".
//   row = the field's element, so a page that redraws can put it back. update() shows or hides the field for the
//   kind now chosen; isBlocking() is true while the People notes are being
//   looked up, or two or more match and none is chosen (File it waits); getAnswer() gives { name?, pick? } for the
//   review answer, empty when the kind has no name.
// joinNameField(field, gate) makes the tag gate's sync() also update the field and keep File it off while it blocks.
// Same look as the tag box and the kind buttons (inline styles; the class names are only hooks and carry no CSS).
// Tested in Node (test/windows/show-screenshot-name-field.test.js).
const NAMED_KINDS = ['event', 'person', 'project'];
const PERSON_KIND = 'person';
const PLACEHOLDERS: Record<string, string> = { event: 'Title', person: 'Name', project: 'Title' };
const PICK_HINT = 'Two people match: tap one.';

type PersonMatch = { path: string; name: string };
interface FieldState {
  kind: string;
  isTouched: boolean;
  matches: PersonMatch[];
  picked: string;
  round: number;
  isLooking: boolean;
}
interface Field {
  job: any;
  link: { getKind: () => string; isOpen: () => boolean; changed: () => void };
  state: FieldState;
  row: any;
  input: any;
  hint: any;
  chips: (matches: PersonMatch[], picked: string) => void;
}

const getIsPickNeeded = (state: FieldState): boolean => state.matches.length > 1 && !state.picked;
const getIsBlocking = (state: FieldState): boolean =>
  state.kind === PERSON_KIND && (state.isLooking || getIsPickNeeded(state));

/** The pick stays while it is still a match; a single match is chosen for the user; otherwise nothing is chosen. */
function getPickAmong(matches: PersonMatch[], picked: string): string {
  if (matches.some((match) => match.path === picked)) return picked;
  return matches.length === 1 ? matches[0].path : '';
}

/** The people chips: one button per match, the chosen one drawn like a chosen kind. */
function makePeopleChips(parent: any, choose: (path: string) => void) {
  const row = parent.createDiv({ cls: 'lp-shot-people' });
  Object.assign(row.style, { display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '0 0 8px' });
  return (matches: PersonMatch[], picked: string) => {
    row.empty();
    for (const match of matches) {
      const chip = row.createEl('button', { cls: 'lp-shot-person', text: match.name });
      chip.toggleClass('mod-cta', match.path === picked);
      chip.toggleClass('is-selected', match.path === picked);
      chip.addEventListener('click', () => choose(match.path));
    }
  };
}

function drawField(field: Field): void {
  const { state } = field;
  field.chips(state.matches, state.picked);
  field.hint.setText(state.kind === PERSON_KIND && getIsPickNeeded(state) ? PICK_HINT : '');
}

/** The People notes this name matches; a lookup that fails is just no matches. */
async function findMatches(field: Field, name: string): Promise<PersonMatch[]> {
  try {
    return await field.job.findPeople(name);
  } catch (error) {
    return [];
  }
}

/**
 * Looks the name up again (a person with a way to look; any other kind has no matches, at once). Only the newest
 * lookup counts, and File it is held back until it is answered.
 */
async function refreshMatches(field: Field): Promise<void> {
  const { state } = field;
  const round = ++state.round;
  const name = String(field.input.value || '').trim();
  const isLookup = state.kind === PERSON_KIND && !!field.job.findPeople && name !== '';
  state.isLooking = isLookup;
  const matches = isLookup ? await findMatches(field, name) : [];
  if (round !== state.round) return;
  state.isLooking = false;
  state.matches = matches;
  state.picked = getPickAmong(matches, state.picked);
  drawField(field);
  if (isLookup) field.link.changed();
}

function setFieldValue(field: Field, text: string): void {
  Object.assign(field.input, { value: text });
  void refreshMatches(field);
}

async function applyModelGuess(field: Field, kind: string): Promise<void> {
  try {
    const name = await field.job.nameGuess(kind);
    const { state, link } = field;
    if (name && !state.isTouched && state.kind === kind && link.isOpen()) setFieldValue(field, name);
  } catch (error) {
    return; // no guess from the model: the field keeps the rules' guess
  }
}

/** Shows the field for a named kind (with the rules' guess, then the model's) and hides it for any other. */
function updateField(field: Field): void {
  const { state, link, job } = field;
  const kind = link.getKind();
  const isNamed = NAMED_KINDS.includes(kind);
  Object.assign(field.row.style, { display: isNamed ? '' : 'none' });
  if (kind === state.kind) return;
  state.kind = kind;
  if (isNamed) Object.assign(field.input, { placeholder: PLACEHOLDERS[kind] });
  if (state.isTouched || !isNamed) void refreshMatches(field);
  else setFieldValue(field, job.titleGuess ? job.titleGuess(kind) : '');
  if (isNamed && job.nameGuess) void applyModelGuess(field, kind);
}

function getFieldAnswer(field: Field): { name?: string; pick?: string } {
  const { state } = field;
  if (!NAMED_KINDS.includes(state.kind)) return {};
  const answer: { name?: string; pick?: string } = {};
  const name = String(field.input.value || '').trim();
  if (name) answer.name = name;
  if (state.kind === PERSON_KIND && state.picked) answer.pick = state.picked;
  return answer;
}

function makeNameField(parent: any, job: any, link: Field['link']) {
  const row = parent.createDiv({ cls: 'lp-shot-namerow' });
  row.style.display = 'none';
  const input = row.createEl('input', { cls: 'lp-shot-name', attr: { type: 'text', 'aria-label': 'Name or title' } });
  Object.assign(input.style, { width: '100%', margin: '0 0 8px' });
  const hint = row.createDiv({ cls: 'lp-shot-name-hint' });
  hint.style.opacity = '0.75';
  const state: FieldState = { kind: '', isTouched: false, matches: [], picked: '', round: 0, isLooking: false };
  const field: Field = { job, link, state, row, input, hint, chips: () => undefined };
  field.chips = makePeopleChips(row, (path) => {
    state.picked = path;
    drawField(field);
    link.changed();
  });
  input.addEventListener('input', () => {
    state.isTouched = true;
    void refreshMatches(field);
  });
  return {
    row,
    update: () => updateField(field),
    isBlocking: () => getIsBlocking(state),
    getAnswer: () => getFieldAnswer(field)
  };
}

/** The tag gate's sync() also updates the name field, and File it stays off while the field is blocking. */
function joinNameField(nameField: { update: () => void; isBlocking: () => boolean }, gate: any): void {
  const syncTags = gate.sync;
  const sync = () => {
    nameField.update();
    syncTags();
    if (nameField.isBlocking() && gate.fileButton) Object.assign(gate.fileButton, { disabled: true });
  };
  Object.assign(gate, { sync });
}

if (typeof module !== 'undefined') module.exports = { NAMED_KINDS, makeNameField, joinNameField };
