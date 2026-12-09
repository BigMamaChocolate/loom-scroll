// caps: none
// Bolts (pure): the YouTube link note (feed-media-ideas 5a). One note per video, Links/YouTube/<title>.md, keyed by the
// `youtube: <id>` line so a like and a share of the same video are one note. The thumbnail lives once at
// Attachments/Links/YouTube/<id>.jpg. An existing note only gains the lines it lacks (liked, channel).
// getCleanName(title) -> a file-name-safe title (60 characters); link-share-note reuses it for Reddit and web notes
// getNotePath(title, folders?), getPicturePath(id, folders?), getNoteFolder(folders?), getThumbnailUrl(id),
//   getVideoUrl(id)
// getNoteText(like, topics, folders?) -> the whole note; like = { id, title, channel, likedAt, kind }
// folders = the folder-names table's names (partial: a missing one is today's name)
// getYoutubeId(text) -> the id in the front matter, or null
// getMergedText(text, like) -> the note text with `liked:` and `channel:` added when missing
// Tested in Node (test/youtube-link-note/youtube-link-note.test.js).
const { getQuotedValue } = require('../inbox-record/escape-front-matter.ts');
const { getFrontMatter } = require('../note-text/note-text.ts');

const { getFolderNames } = require('../folder-names/folder-names.ts');

const TITLE_LIMIT = 60;
const NAME_UNSAFE = /[\\/:*?"<>|#^[\]]/g;
const DAY_LENGTH = 10;
const ID_LINE = /^youtube:\s*(\S+)\s*$/m;

interface Like {
  id: string;
  title: string;
  channel: string;
  likedAt: string;
  kind?: string;
}

const getCleanName = (title: string): string =>
  String(title || '')
    .replace(NAME_UNSAFE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TITLE_LIMIT)
    .trim();

const getNoteFolder = (folders?: unknown): string => getFolderNames(folders).youtubeNotes;
const getNotePath = (title: string, folders?: unknown): string =>
  `${getNoteFolder(folders)}/${getCleanName(title) || 'Video'}.md`;
const getPicturePath = (videoId: string, folders?: unknown): string =>
  `${getFolderNames(folders).youtubePictures}/${videoId}.jpg`;
const getThumbnailUrl = (videoId: string): string => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
const getVideoUrl = (videoId: string): string => `https://www.youtube.com/watch?v=${videoId}`;
const getDay = (likedAt: string): string => String(likedAt || '').slice(0, DAY_LENGTH);
const getChannelLine = (channel: string): string => `channel: ${getQuotedValue(channel)}`;

function getNoteText(like: Like, topics: string[], folders?: unknown): string {
  const tags = [...new Set([...(like.kind === 'music' ? ['music'] : []), ...topics])];
  const lines = ['---', 'type: link', 'site: youtube', `youtube: ${like.id}`, `url: ${getVideoUrl(like.id)}`];
  if (like.channel) lines.push(getChannelLine(like.channel));
  if (getDay(like.likedAt)) lines.push(`liked: ${getDay(like.likedAt)}`);
  if (like.kind) lines.push(`kind: ${like.kind}`);
  if (tags.length) lines.push(`tags: [${tags.join(', ')}]`);
  lines.push('---', `![[${getPicturePath(like.id, folders)}]]`, '');
  return lines.join('\n');
}

function getYoutubeId(text: string): string | null {
  const front = getFrontMatter(String(text || ''), 'link');
  const found = front ? ID_LINE.exec(front.inner) : null;
  return found ? found[1] : null;
}

function getMergedText(text: string, like: Like): string {
  const front = getFrontMatter(text, 'link');
  if (!front) return text;
  const added: string[] = [];
  if (!/^channel:/m.test(front.inner) && like.channel) added.push(getChannelLine(like.channel));
  if (!/^liked:/m.test(front.inner) && getDay(like.likedAt)) added.push(`liked: ${getDay(like.likedAt)}`);
  if (!added.length) return text;
  return `---\n${front.inner}\n${added.join('\n')}\n---${front.body}`;
}

if (typeof module !== 'undefined')
  module.exports = {
    getNoteFolder,
    getCleanName,
    getNotePath,
    getPicturePath,
    getThumbnailUrl,
    getVideoUrl,
    getNoteText,
    getYoutubeId,
    getMergedText
  };
