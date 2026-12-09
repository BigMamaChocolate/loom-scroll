// caps: none
// Tapestry (view): Home: the in-card YouTube player's logic. A tap on a liked video's picture swaps the thumbnail for a
// youtube-nocookie embed in the same box (autoplay, inline so iOS plays in the card). One player at a time; a player
// whose card scrolls out of view is taken out and the thumbnail comes back (home-media-card.ts does the DOM part).
//   getYoutubeId(href) -> the 11-character video id of a YouTube link, '' when it is not one
//   canEmbedHere(protocol, userAgent) -> false on iOS (Error 153): the plugin's own iframe cannot play there
//   getPlayerPlan(protocol, userAgent, href) -> 'iframe' | 'markdown' (iOS: Obsidian's own embed) | 'open'
//   getEmbedUrl(href) -> the nocookie embed url that autoplays inline, '' when there is no id
//   makePlayerKeeper() -> { play(entry), stop(entry), stopAll(), current }: the one-player rule (entry = { stop() })
//   watchOutOfView(target, onOut, Observer?) -> stops watching: onOut runs when target leaves the screen
// Pure: no Obsidian. Tested in Node: tapestry/test/home/home-youtube-player.test.js.

const ID_PATTERN = /^[\w-]{11}$/;
const HOST_PATTERN = /^(?:www\.|m\.|music\.)?youtube\.com$/;
const ID_PATHS = new Set(['shorts', 'embed', 'live', 'v']);
const EMBED_BASE = 'https://www.youtube-nocookie.com/embed/';
/** How far (px) past the screen the card may go before its player is taken out. */
const OUT_MARGIN = '0px';

/** The video id of a YouTube link (watch, youtu.be, shorts, embed, live); '' for anything else. */
function getYoutubeId(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return '';
  }
  let videoId = '';
  if (url.hostname === 'youtu.be') videoId = url.pathname.split('/')[1] || '';
  else if (HOST_PATTERN.test(url.hostname)) {
    const [, first, second] = url.pathname.split('/');
    videoId = first === 'watch' ? url.searchParams.get('v') || '' : ID_PATHS.has(first) ? second || '' : '';
  }
  return ID_PATTERN.test(videoId) ? videoId : '';
}

/** The embed url of a YouTube link: nocookie host, autoplay, inline playback; '' when the link has no video id. */
function getEmbedUrl(href: string): string {
  const videoId = getYoutubeId(href);
  return videoId ? `${EMBED_BASE}${videoId}?autoplay=1&playsinline=1` : '';
}

/** False where YouTube answers Error 153 to the embed (the iOS app serves from capacitor://localhost, no usable referrer). */
function canEmbedHere(protocol: string, userAgent: string): boolean {
  return protocol !== 'capacitor:' && !/iPhone|iPad|iPod/.test(userAgent);
}

/**
 * What a tap on a liked video does: 'iframe' (the plugin's own embed), 'markdown' (iOS: Obsidian renders the embed
 * itself, home-youtube-markdown.ts) or 'open' (a link that is no video: open it).
 */
function getPlayerPlan(protocol: string, userAgent: string, href: string): 'iframe' | 'markdown' | 'open' {
  if (!getYoutubeId(href)) return 'open';
  return canEmbedHere(protocol, userAgent) ? 'iframe' : 'markdown';
}

type PlayerEntry = { stop: () => void; cardId?: string };

/** The one-player rule: starting a player stops the one before it. */
function makePlayerKeeper() {
  let current: PlayerEntry | null = null;
  return {
    get current() {
      return current;
    },
    play(entry: PlayerEntry) {
      const before = current;
      current = entry;
      if (before && before !== entry) before.stop();
    },
    // (only the current player is stopped; a stale entry that is already gone changes nothing)
    stop(entry: PlayerEntry) {
      if (current !== entry) return;
      current = null;
      entry.stop();
    },
    stopAll() {
      const before = current;
      current = null;
      if (before) before.stop();
    }
  };
}

type ObserverCtor = new (
  callback: (entries: { isIntersecting: boolean }[]) => void,
  options?: object
) => { observe: (target: unknown) => void; disconnect: () => void };

/** Calls onOut when `target` is no longer on the screen; returns the function that stops watching. */
function watchOutOfView(
  target: unknown,
  onOut: () => void,
  Observer: ObserverCtor | undefined = (globalThis as any).IntersectionObserver
): () => void {
  if (typeof Observer !== 'function') return () => undefined;
  const observer = new Observer(
    (entries) => {
      if (entries.some((entry) => !entry.isIntersecting)) onOut();
    },
    { rootMargin: OUT_MARGIN }
  );
  observer.observe(target);
  return () => observer.disconnect();
}

if (typeof module !== 'undefined')
  module.exports = { canEmbedHere, getPlayerPlan, getYoutubeId, getEmbedUrl, makePlayerKeeper, watchOutOfView };
