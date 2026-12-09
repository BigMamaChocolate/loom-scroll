// caps: none
// Shuttle: Home's Ask now. makeHomeAsk(parts, host) -> { askJob(jobId), getAskableJobOf(card) };
// host = { loom, channels } (the wiring's). Tested in Node: shuttle/test/home/home-ask.test.js.
//   askJob(jobId): emits "asked" for that one job, so only it reruns, then the channels redraw. An id that is not one
//   of the build's jobs does nothing.
//   getAskableJobOf(card): the id of the job behind the card when that job wakes on "asked" (so the card can offer Ask
//   now), else ''. The page's feed cards lose their findings (home-shape.ts), so the channel's own card of that id is
//   looked up.
function makeHomeAsk(parts, host) {
  async function askJob(jobId) {
    if (!parts.jobs.some((job) => job.id === jobId)) return;
    await host.loom.emit('asked', { job: jobId });
    await host.loom.flush();
    host.channels.refresh([]);
  }

  function getChannelCardOf(card) {
    return host.channels
      .available()
      .flatMap((channel) => host.channels.get(channel))
      .find((each) => each.id === card.id);
  }

  function getAskableJobOf(card) {
    const whole = card && card.findings ? card : card && getChannelCardOf(card);
    const held = host.loom.findings();
    for (const findingId of (whole && whole.findings) || []) {
      const found = held.find((each) => each.id === findingId);
      const job = parts.jobs.find((each) => found && each.id === found.job);
      if (job && job.wakes.includes('asked')) return job.id;
    }
    return '';
  }

  return { askJob, getAskableJobOf };
}

if (typeof module !== 'undefined') module.exports = { makeHomeAsk };
