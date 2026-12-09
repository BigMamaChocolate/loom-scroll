// caps: none
// Shuttle (view-model): action `make-project`, Yes on the "Make a project" card: the host's project maker files the
// proposal's todos (project-idea-maker.ts); the card goes and the user is told in the maker's words. Registry:
// actions.ts. Tested in Node: shuttle/test/actions/make-project.test.js.
const NOT_MADE = 'That project could not be made.';

async function run(card: any, act: any, host: any): Promise<Record<string, any>> {
  if (card.type !== 'project-idea') return { soon: act.label || act.id };
  if (!host?.makeProject) return { error: 'Home is not ready yet.' };
  try {
    const result = await host.makeProject(card);
    if (result && result.ok) return result.said ? { gone: true, said: result.said } : { gone: true };
    return { error: (result && result.error) || NOT_MADE };
  } catch {
    return { error: NOT_MADE };
  }
}

const makeProject = { id: 'make-project', run };

if (typeof module !== 'undefined') module.exports = { makeProject };
