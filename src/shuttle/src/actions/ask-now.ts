// caps: none
// Shuttle (view-model): action `ask-now`. The Ask now button asks the one job behind the card to run again (the
// "asked" event, named for that job), so only it reruns. A card whose job does not wake on asked has no such button.
// A button that brings its own question (Explain a bit more on the Learn card: act.question) hands that question to
// Home's Ask instead, { ask: question }, and runs no job.
// Registry: actions.ts. Tested in Node: shuttle/test/actions/ask-now.test.js.
const askNow = {
  id: 'ask-now',
  run: async (card: any, act: any, host: any): Promise<Record<string, any>> => {
    const question = typeof act.question === 'string' ? act.question.trim() : '';
    if (question) return { ask: question };
    const jobId = host.getAskableJobOf ? host.getAskableJobOf(card) : '';
    if (!jobId || !host.askJob) return { error: 'Nothing here can be asked again.' };
    await host.askJob(jobId);
    return {};
  }
};

if (typeof module !== 'undefined') module.exports = { askNow };
