// caps: network
// The three calls the "Loom link" filing makes, through Obsidian's requestUrl (it works without CORS). Desktop only:
// the plugin builds these only on the PC, so the phone never calls a site. A failed call (404, not JSON) is a status;
// only a network failure throws, which leaves the shared link waiting for next time.
// getLinkFetchers(deps = { Platform, requestUrl? }) -> the fetchers on the PC, undefined on a phone
// makeLinkFetchers(requestUrl) -> { fetchJson(url) -> { status, json }, fetchText(url) -> { status, text },
//   fetchBinary(url) }
// Tested in Node (test/link-fetchers.test.js).

/** @param {() => any} read @returns {any} what read gives, else null (a body that is not json) */
function getTried(read) {
  try {
    return read();
  } catch (error) {
    return null;
  }
}

/** @param {(request: any) => Promise<any>} requestUrl */
function makeLinkFetchers(requestUrl) {
  return {
    fetchJson: async (/** @type {string} */ url) => {
      const reply = await requestUrl({ url, throw: false });
      return { status: reply.status, json: getTried(() => reply.json) };
    },
    fetchText: async (/** @type {string} */ url) => {
      const reply = await requestUrl({ url, throw: false });
      return { status: reply.status, text: String(getTried(() => reply.text) || '') };
    },
    fetchBinary: async (/** @type {string} */ url) => (await requestUrl({ url })).arrayBuffer
  };
}

/** Obsidian's requestUrl; not there in Node tests (no obsidian module), so no fetchers. */
function getRequestUrl(deps) {
  try {
    return deps.requestUrl || require('obsidian').requestUrl;
  } catch (error) {
    return undefined;
  }
}

/** The fetchers on the PC (desktop only); on a phone none, so a shared link waits for the PC. */
function getLinkFetchers(deps) {
  const { Platform } = deps;
  if (!Platform || !Platform.isDesktopApp || Platform.isMobile) return undefined;
  const requestUrl = getRequestUrl(deps);
  return requestUrl ? makeLinkFetchers(requestUrl) : undefined;
}

if (typeof module !== 'undefined') module.exports = { makeLinkFetchers, getLinkFetchers };
