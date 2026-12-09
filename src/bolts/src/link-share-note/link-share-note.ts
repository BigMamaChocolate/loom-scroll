// caps: none
// Bolts (pure): the note a shared link becomes. It builds on the existing YouTube link note (youtube-link-note): a
// YouTube link keeps its folder, picture path and note (so a like and a share of one video stay one note); Reddit and
// web links reuse its name cleaning and get Links/Reddit and Links/Web, keyed by the `url:` line. The words the
// user said
// when sharing land under `## Notes` as a stamped line, the shape the Note button writes (card-note).
// getLinkNotePath(site, title, folders?) -> Links/<Site>/<title>.md
// getLinkPicturePath(site, file, folders?) -> Attachments/Links/<Site>/<file> (file = <key>.<extension>)
// folders = the folder-names table's names (partial: a missing one is today's name)
// getLinkNoteText(link, picturePath) -> the note; link = { site, url, title, author, taken: yyyy-mm-dd, words, stamp }
// getLinkUrl(text) -> the `url:` in the front matter, or null
// getWordsAppended(text, words, stamp) -> the note with a stamped line added to its Notes part
// Tested in Node (test/link-share-note/link-share-note.test.js).
const youtube = require('../youtube-link-note/youtube-link-note.ts');
const { getNotesAppended } = require('../card-note/card-note.ts');
const { getQuotedValue } = require('../inbox-record/escape-front-matter.ts');
const { getFrontMatter } = require('../note-text/note-text.ts');
const { getFolderNames } = require('../folder-names/folder-names.ts');

const SITE_FOLDER: Record<string, string> = { youtube: 'YouTube', reddit: 'Reddit', web: 'Web' };
const FALLBACK_TITLE = 'Link';
const URL_LINE = /^url:\s*(\S+)\s*$/m;

interface LinkNote {
  site: string;
  url: string;
  title: string;
  author: string;
  taken: string;
  words: string;
  stamp: string;
}

const getSiteFolder = (site: string): string => SITE_FOLDER[site] || SITE_FOLDER.web;

function getLinkNotePath(site: string, title: string, folders?: unknown): string {
  if (site === 'youtube') return youtube.getNotePath(title, folders);
  const name = youtube.getCleanName(title) || FALLBACK_TITLE;
  return `${getFolderNames(folders).links}/${getSiteFolder(site)}/${name}.md`;
}

function getLinkPicturePath(site: string, file: string, folders?: unknown): string {
  const names = getFolderNames(folders);
  const folder = site === 'youtube' ? names.youtubePictures : `${names.linkPictures}/${getSiteFolder(site)}`;
  return `${folder}/${file}`;
}

const getWordsLine = (stamp: string, words: string): string => `- ${stamp} — ${words.replace(/\s+/g, ' ').trim()}`;

function getLinkNoteText(link: LinkNote, picturePath: string): string {
  const lines = ['---', 'type: link', `site: ${link.site}`, `url: ${link.url}`];
  if (link.author) lines.push(`author: ${getQuotedValue(link.author)}`);
  lines.push(`taken: ${link.taken}`, '---');
  if (picturePath) lines.push(`![[${picturePath}]]`);
  const body = lines.join('\n') + '\n';
  return link.words.trim() ? getWordsAppended(body, link.words, link.stamp) : body;
}

function getLinkUrl(text: string): string | null {
  const front = getFrontMatter(String(text || ''), 'link');
  const found = front ? URL_LINE.exec(front.inner) : null;
  return found ? found[1] : null;
}

const getWordsAppended = (text: string, words: string, stamp: string): string =>
  getNotesAppended(text, getWordsLine(stamp, words));

if (typeof module !== 'undefined')
  module.exports = { getLinkNotePath, getLinkPicturePath, getLinkNoteText, getLinkUrl, getWordsAppended };
