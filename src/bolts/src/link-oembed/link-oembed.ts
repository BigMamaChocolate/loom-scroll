// caps: none
// Bolts (pure): reading a shared link. Which site it is (youtube, reddit, or any other page = web), the oEmbed
// address to ask, and what the answers say: oEmbed json, a page's OpenGraph tags and its oEmbed discovery
// link. No network here;
// the filing bolt asks through injected fetchers. No Spotify: it is an ordinary web page.
// getCleanUrl(text) -> the first http(s) link in the text, or ''
// getLinkSite(url) -> 'youtube' | 'reddit' | 'web' | null (null = not an http(s) link)
// getYoutubeId(url) -> the video id, or null
// getOembedUrl(url, site) -> the oEmbed address for youtube and reddit, null for web (its page says where)
// getOembedInfo(json) -> { title, author, thumbnail } (empty strings when missing)
// getOpenGraphInfo(html) -> { title, author, image, siteName }
// getOembedLink(html, baseUrl) -> the page's own oEmbed json address (absolute), or null
// getImageExtension(url) -> jpg | png | webp | gif (jpg when unknown)
// Tested in Node (test/link-oembed/link-oembed.test.js).
const LINK_IN_TEXT = /https?:\/\/[^\s<>"']+/i;
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;
const YOUTUBE_HOSTS = /^(?:www\.|m\.|music\.)?youtube\.com$|^youtu\.be$/;
const REDDIT_HOSTS = /(?:^|\.)reddit\.com$|^redd\.it$/;
const YOUTUBE_ID = /^[\w-]{6,20}$/;
const PICTURE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const META_TAG = /<meta\s[^>]*>/gi;
const LINK_TAG = /<link\s[^>]*>/gi;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const TITLE_TAG = /<title[^>]*>([\s\S]*?)<\/title>/i;
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'" };

type Site = 'youtube' | 'reddit' | 'web';

const getCollapsed = (text: unknown): string =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
const getDecoded = (text: string): string => text.replace(/&(#?\w+);/g, (whole, name) => ENTITIES[name] ?? whole);

function getCleanUrl(text: string): string {
  const found = LINK_IN_TEXT.exec(String(text || ''));
  return found ? found[0].replace(TRAILING_PUNCTUATION, '') : '';
}

function getParsed(url: string): URL | null {
  try {
    const parsed = new URL(String(url || '').trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null;
  } catch (error) {
    return null;
  }
}

function getLinkSite(url: string): Site | null {
  const parsed = getParsed(url);
  if (!parsed) return null;
  if (YOUTUBE_HOSTS.test(parsed.hostname)) return 'youtube';
  return REDDIT_HOSTS.test(parsed.hostname) ? 'reddit' : 'web';
}

function getYoutubeId(url: string): string | null {
  const parsed = getParsed(url);
  if (!parsed || !YOUTUBE_HOSTS.test(parsed.hostname)) return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  let videoId: string | null | undefined = null;
  if (parsed.hostname === 'youtu.be') videoId = parts[0];
  else if (parsed.pathname === '/watch') videoId = parsed.searchParams.get('v');
  else if (['shorts', 'embed', 'live'].includes(parts[0])) videoId = parts[1];
  return videoId && YOUTUBE_ID.test(videoId) ? videoId : null;
}

function getOembedUrl(url: string, site: Site): string | null {
  if (site === 'youtube') return `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
  if (site === 'reddit') return `https://www.reddit.com/oembed?url=${encodeURIComponent(url)}`;
  return null;
}

function getOembedInfo(json: any): { title: string; author: string; thumbnail: string } {
  const source = json && typeof json === 'object' ? json : {};
  return {
    title: getCollapsed(source.title),
    author: getCollapsed(source.author_name),
    thumbnail: String(source.thumbnail_url || '').trim()
  };
}

/** The attributes of one tag as a lower-cased name -> decoded value map. */
function getAttributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of tag.matchAll(ATTRIBUTE)) found[match[1].toLowerCase()] = getDecoded(match[2] ?? match[3] ?? '');
  return found;
}

/** The page's meta tags as a lower-cased property-or-name -> content map (the first of a name wins). */
function getMetaTags(source: string): Record<string, string> {
  const meta: Record<string, string> = {};
  for (const tag of source.match(META_TAG) || []) {
    const attributes = getAttributes(tag);
    const key = (attributes.property || attributes.name || '').toLowerCase();
    if (key && attributes.content !== undefined && !(key in meta)) meta[key] = attributes.content;
  }
  return meta;
}

function getOpenGraphInfo(html: string): { title: string; author: string; image: string; siteName: string } {
  const source = String(html || '');
  const meta = getMetaTags(source);
  const pageTitle = TITLE_TAG.exec(source);
  return {
    title: getCollapsed(meta['og:title'] || (pageTitle ? getDecoded(pageTitle[1]) : '')),
    author: getCollapsed(meta.author || meta['article:author']),
    image: String(meta['og:image'] || '').trim(),
    siteName: getCollapsed(meta['og:site_name'])
  };
}

function getOembedLink(html: string, baseUrl: string): string | null {
  for (const tag of String(html || '').match(LINK_TAG) || []) {
    const attributes = getAttributes(tag);
    if (!/json\+oembed/i.test(attributes.type || '') || !attributes.href) continue;
    try {
      return new URL(attributes.href, baseUrl).href;
    } catch (error) {
      return null;
    }
  }
  return null;
}

function getImageExtension(url: string): string {
  const parsed = getParsed(url);
  const extension = parsed ? (/\.(\w+)$/.exec(parsed.pathname) || [])[1] : '';
  const lower = String(extension || '').toLowerCase();
  return PICTURE_EXTENSIONS.includes(lower) ? lower : 'jpg';
}

if (typeof module !== 'undefined')
  module.exports = {
    getCleanUrl,
    getLinkSite,
    getYoutubeId,
    getOembedUrl,
    getOembedInfo,
    getOpenGraphInfo,
    getOembedLink,
    getImageExtension
  };
