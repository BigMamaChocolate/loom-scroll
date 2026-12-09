// caps: none
// Bolts (pure): Keep on a kinded screenshot note makes the notes File it makes (an event, a person, a project, tasks)
// when the note has not made them yet (no made: line), as writes in the same command, so one undo step takes the Keep
// and the notes back.
// getKindWrites({ finding, lines }, ctx) -> Promise<{ writes, links, said? }>
//   finding = the shot finding (data.kind, data.made, data.people = the People notes its name matches, data.taken);
//   lines = the text lines the note keeps (all of them, or what Trim left); ctx = { read(path), exists?(path) }.
//   writes: a new note has no `before` (the writer reads that as new), an updated person note has before and after;
//   links = the "[[...]]" of the notes made or updated (for the made: line); said = a sentence when two people match
//   (Keep still keeps; no person note is made; the finding is not marked, so nothing hides the question).
const { KIND_NOTE_KINDS, getKindNotes, getPersonNote } = require('../make-notes-from-kind/make-notes-from-kind.ts');

const AMBIGUOUS_SAID = 'Kept. Two people match this name, so no person note was made.';
const FIRST_COPY = 2;

type KeepContext = {
  read: (path: string) => Promise<string>;
  exists?: (path: string) => Promise<boolean>;
  folders?: Record<string, unknown>;
};
type KeepWrites = { writes: any[]; links: string[]; said?: string };

const getLinkOf = (path: string): string => `[[${path.replace(/\.md$/i, '')}]]`;

/** The People notes the finding named, read now (a note that is gone is left out). */
async function readPeople(paths: string[], read: KeepContext['read']) {
  const people = [];
  for (const path of paths) {
    const text = await read(path);
    if (typeof text === 'string' && text) people.push(getPersonNote(path, text));
  }
  return people;
}

/** A free path for each new note: not taken in the vault, not taken by another new note of this command. */
async function getFreePaths(notes: { folder: string; stem: string; text: string }[], exists?: KeepContext['exists']) {
  const taken = new Set<string>();
  const made: { path: string; text: string }[] = [];
  for (const note of notes) {
    let path = `${note.folder}/${note.stem}.md`;
    let attempt = FIRST_COPY;
    while (taken.has(path) || (exists && (await exists(path)))) path = `${note.folder}/${note.stem} ${attempt++}.md`;
    taken.add(path);
    made.push({ path, text: note.text });
  }
  return made;
}

async function getKindWrites(job: { finding: any; lines: string[] }, ctx: KeepContext): Promise<KeepWrites> {
  const { finding, lines } = job;
  const shot = finding.data || {};
  const none: KeepWrites = { writes: [], links: [] };
  if (!KIND_NOTE_KINDS.includes(shot.kind) || shot.made) return none;
  const people = shot.kind === 'person' ? await readPeople(shot.people || [], ctx.read) : [];
  const { kind, taken } = shot;
  const plan = getKindNotes({
    kind,
    taken,
    people,
    body: lines.join('\n'),
    source: finding.subject,
    folders: ctx.folders
  });
  if (plan.isAmbiguous) return { ...none, said: AMBIGUOUS_SAID };
  const created = await getFreePaths(plan.creates, ctx.exists);
  const edits = plan.edits.map((edit: { path: string; before: string; after: string }) => ({
    path: edit.path,
    before: edit.before,
    after: edit.after
  }));
  const writes = [...created.map((note) => ({ path: note.path, after: note.text })), ...edits];
  return { writes, links: [...created.map((note) => note.path), ...plan.updated].map(getLinkOf) };
}

if (typeof module !== 'undefined') module.exports = { getKindWrites };
