// caps: none
// One shared running guard: while one intake job runs (Bring in, or the Sort page filing its rows) a second is turned
// away, so one intake is never filed twice. Make one per plugin and pass it to everything that files.
// makeRunningGuard() -> { isRunning(), run(job) }
//   run(job) -> { ran: true, result } after the job, or { ran: false } at once when another job is running; a job that
//   throws frees the guard and passes its error on.
// Tested in Node (test/inbox-record/running-guard.test.js).
interface RunningGuard {
  isRunning: () => boolean;
  run: <T>(job: () => Promise<T>) => Promise<{ ran: true; result: T } | { ran: false }>;
}

function makeRunningGuard(): RunningGuard {
  let isBusy = false;
  return {
    isRunning: () => isBusy,
    run: async (job) => {
      if (isBusy) return { ran: false };
      isBusy = true;
      try {
        return { ran: true, result: await job() };
      } finally {
        isBusy = false;
      }
    }
  };
}

if (typeof module !== 'undefined') module.exports = { makeRunningGuard };
