// caps: none
// Bolts (pure): a board's feed text (RSS) becomes the list of its picture links. Each <item> has a <description> that
// holds escaped html; it is un-escaped first, then the img src is read. An item with no picture is skipped.
// getFeedPictureLinks(feedText) -> the picture links, in feed order
// Tested in Node (test/pinterest-feed-pictures/pinterest-feed-pictures.test.js, with a saved fake feed).
const ITEM = /<item>([\s\S]*?)<\/item>/gi;
const DESCRIPTION = /<description>([\s\S]*?)<\/description>/i;
const IMAGE_SRC = /<img\s[^>]*?src\s*=\s*["']([^"']+)["']/i;
const CDATA = /^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/;
const PICTURE_LINK = /^(?:https:\/\/|data:image\/)/;
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'", '#x27': "'" };

const getDecoded = (text: string): string => text.replace(/&(#?\w+);/g, (whole, name) => ENTITIES[name] ?? whole);
const getDescriptionHtml = (raw: string): string => {
  const cdata = CDATA.exec(raw);
  return cdata ? cdata[1] : getDecoded(raw);
};

function getFeedPictureLinks(feedText: unknown): string[] {
  const links: string[] = [];
  for (const item of String(feedText || '').matchAll(ITEM)) {
    const description = DESCRIPTION.exec(item[1]);
    const source = description ? IMAGE_SRC.exec(getDescriptionHtml(description[1])) : null;
    if (source && PICTURE_LINK.test(source[1])) links.push(getDecoded(source[1]));
  }
  return links;
}

if (typeof module !== 'undefined') module.exports = { getFeedPictureLinks };
