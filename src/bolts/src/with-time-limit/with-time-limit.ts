// caps: none
// Bolt: the answer to a question, or null when it takes longer than the limit. The timer is cleared either way, so no
// timer is left pending once the answer is in. A question that fails still fails (the caller decides what that means).
// withTimeLimit(question, timeoutMs) -> Promise of the answer, or null at the limit
// Tested in Node (test/with-time-limit/with-time-limit.test.js).

async function withTimeLimit<Answer>(question: Promise<Answer>, timeoutMs: number): Promise<Answer | null> {
  let timer: ReturnType<typeof setTimeout>;
  const giveUp = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return await Promise.race([question, giveUp]);
  } finally {
    clearTimeout(timer);
  }
}

if (typeof module !== 'undefined') module.exports = { withTimeLimit };
