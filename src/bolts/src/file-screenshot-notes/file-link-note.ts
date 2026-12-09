// caps: notes-write, network
// Files a shared link (the "Loom link" Shortcut, type link): asks the site what the page is (oEmbed for YouTube and
// Reddit; a web page through its OpenGraph tags and its own oEmbed link), saves the thumbnail into the vault and writes
// Links/<Site>/<title>.md. Only the injected fetchers reach the network (desktop only; the phone never gets them).
// A fetcher that throws (no network) throws out of here, so the caller leaves the intake waiting; a site that answers
// "no" (404, no tags) still gets a note, named for its host. A YouTube link joins the youtube-link-note note by video
// id;
// a link already in Links/ only gains the words of the new share (nothing is copied).
// fetchers = { fetchJson(url) -> { status, json }, fetchText(url) -> { status, text }, fetchBinary(url) -> bytes }
// makeLinkNote(adapter, shot, fetchers) -> { notePath, madePaths: [new vault files], edited?: { path, before } }
//   shot.folders = the folder-names table's names (partial: a missing one is today's name)
// Tested in Node (test/file-screenshot-notes/file-link-share.test.js).
const youtube = require('../youtube-link-note/youtube-link-note.ts');
const { readKnownNotes } = require('../youtube-file-likes/youtube-file-likes.ts');
const {
  getLinkSite,
  getYoutubeId,
  getOembedUrl,
  getOembedInfo,
  getOpenGraphInfo,
  getOembedLink,
  getImageExtension
} = require('../link-oembed/link-oembed.ts');
const {
  getLinkNotePath,
  getLinkPicturePath,
  getLinkNoteText,
  getLinkUrl,
  getWordsAppended
} = require('../link-share-note/link-share-note.ts');
const { getNoteStamp } = require('../card-note/card-note.ts');
const { getTidyUrl } = require('../inbox-record/clean-link-url.ts');
const { loomHash } = require('../hash/hash.ts');
const { getCleanTags, getTopicsOf, getTagShapeAdded } = require('../tag-shape/tag-shape.ts');
const { makeFolder, getFreePath } = require('./adapter-files.ts');

const STATUS_OK = 200;
const STAMP = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})\d{2}$/;
const REDDIT_FALLBACK = 'Reddit post';

type Adapter = any;
interface Fetchers {
  fetchJson: (url: string) => Promise<{ status: number; json: any }>;
  fetchText: (url: string) => Promise<{ status: number; text: string }>;
  fetchBinary: (url: string) => Promise<ArrayBuffer | string>;
}
interface LinkInfo {
  title: string;
  author: string;
  thumbnail: string;
}
interface LinkMade {
  notePath: string;
  madePaths: string[];
  edited?: { path: string; before: string };
}

const getHost = (url: string): string => new URL(url).hostname.replace(/^www\./, '');

/** A call that may fail without stopping the note (a second look for a picture): its throw is an empty answer. */
async function getTried<T>(call: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await call();
  } catch (error) {
    return empty;
  }
}

async function readOembed(oembedUrl: string | null, fetchers: Fetchers): Promise<LinkInfo | null> {
  if (!oembedUrl) return null;
  const reply = await fetchers.fetchJson(oembedUrl);
  return reply.status === STATUS_OK ? getOembedInfo(reply.json) : null;
}

/** A web page: its OpenGraph tags, then its own oEmbed answer (which wins where it has something). */
async function readPage(url: string, fetchers: Fetchers): Promise<LinkInfo> {
  const reply = await fetchers.fetchText(url);
  if (reply.status !== STATUS_OK) return { title: '', author: '', thumbnail: '' };
  const graph = getOpenGraphInfo(reply.text);
  const link = getOembedLink(reply.text, url);
  const embedded = link ? await getTried(() => readOembed(link, fetchers), null) : null;
  const image = graph.image ? new URL(graph.image, url).href : '';
  return {
    title: (embedded && embedded.title) || graph.title,
    author: (embedded && embedded.author) || graph.author,
    thumbnail: (embedded && embedded.thumbnail) || image
  };
}

const EMPTY_INFO: LinkInfo = { title: '', author: '', thumbnail: '' };

async function getLinkInfo(link: { url: string; site: string }, fetchers: Fetchers): Promise<LinkInfo> {
  if (link.site === 'web') return readPage(link.url, fetchers);
  const oembed = (await readOembed(getOembedUrl(link.url, link.site as any), fetchers)) || EMPTY_INFO;
  if (oembed.thumbnail || link.site === 'youtube') return oembed;
  // Reddit's answer has no picture: the page's own tags may (a best effort, never a reason to fail)
  const page = await getTried(() => readPage(link.url, fetchers), EMPTY_INFO);
  return {
    title: oembed.title || page.title,
    author: oembed.author || page.author,
    thumbnail: page.thumbnail
  };
}

/** The thumbnail saved once; a picture that cannot be fetched or written does not stop the note. */
async function saveThumbnail(adapter: Adapter, job: { from: string; path: string }, fetchers: Fetchers) {
  if (await adapter.exists(job.path)) return false;
  try {
    const picture = await fetchers.fetchBinary(job.from);
    await makeFolder(adapter, job.path.slice(0, job.path.lastIndexOf('/')));
    await adapter.writeBinary(job.path, picture);
    return true;
  } catch (error) {
    console.warn('Loom Personal: could not save a link thumbnail', error);
    return false;
  }
}

/** The note a link is already in: a YouTube video by its id, any other by its `url:` line. */
async function findKnownNote(
  adapter: Adapter,
  link: { site: string; url: string; videoId: string | null },
  folders?: unknown
) {
  if (link.videoId) return (await readKnownNotes(adapter, { folders })).get(link.videoId) || null;
  const sample = getLinkNotePath(link.site, 'x', folders);
  const folder = sample.slice(0, sample.lastIndexOf('/'));
  if (!(await adapter.exists(folder))) return null;
  const wanted = getTidyUrl(link.url);
  for (const path of (await adapter.list(folder)).files.filter((file: string) => file.endsWith('.md')))
    if (getTidyUrl(getLinkUrl(await adapter.read(path)) || '') === wanted) return path;
  return null;
}

function getTaken(shot: any): { day: string; stamp: string } {
  const [, year, month, day, hour, minute] = STAMP.exec(shot.taken) || [];
  const moment = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  return { day: `${year}-${month}-${day}`, stamp: getNoteStamp(moment) };
}

function getNewNoteText(job: {
  shot: any;
  site: string;
  videoId: string | null;
  info: LinkInfo;
  title: string;
  folders?: unknown;
}) {
  const { shot, site, videoId, info, title, folders } = job;
  const { day, stamp } = getTaken(shot);
  const picture = job.videoId
    ? getLinkPicturePath('youtube', `${videoId}.jpg`, folders)
    : getLinkPicturePath(site, `${loomHash(shot.url)}.${getImageExtension(info.thumbnail)}`, folders);
  const pictureOrNone = info.thumbnail || videoId ? picture : '';
  // the one tag shape: kind link, topics (any given), tags-by, source phone (see tag-shape)
  const shape = { kind: 'link', topics: getTopicsOf(getCleanTags(shot.tags)), tagsBy: shot.tagsBy, source: 'phone' };
  if (videoId) {
    const text = youtube.getNoteText({ id: videoId, title, channel: info.author, likedAt: '', kind: '' }, [], folders);
    const words = shot.body ? getWordsAppended(text, shot.body, stamp) : text;
    return { text: getTagShapeAdded(words, shape), picture: pictureOrNone };
  }
  const link = { site, url: shot.url, title, author: info.author, taken: day, words: shot.body, stamp };
  return { text: getTagShapeAdded(getLinkNoteText(link, pictureOrNone), shape), picture: pictureOrNone };
}

/** A share of a link already in the vault: the note only gains the words (and a YouTube note its channel). */
async function makeKnownNoteGain(
  adapter: Adapter,
  job: { path: string; shot: any; info: LinkInfo; id: string | null }
) {
  const before = await adapter.read(job.path);
  let after = job.id
    ? youtube.getMergedText(before, { id: job.id, title: '', channel: job.info.author, likedAt: '' })
    : before;
  if (job.shot.body) after = getWordsAppended(after, job.shot.body, getTaken(job.shot).stamp);
  if (after === before) return { notePath: job.path, madePaths: [] as string[] };
  await adapter.write(job.path, after);
  return { notePath: job.path, madePaths: [] as string[], edited: { path: job.path, before } };
}

async function makeLinkNote(adapter: Adapter, shot: any, fetchers: Fetchers): Promise<LinkMade> {
  const { folders } = shot;
  const videoId = getYoutubeId(shot.url);
  const site = videoId ? 'youtube' : getLinkSite(shot.url) === 'reddit' ? 'reddit' : 'web';
  const info = await getLinkInfo({ url: shot.url, site }, fetchers);
  const known = await findKnownNote(adapter, { site, url: shot.url, videoId }, folders);
  if (known) return makeKnownNoteGain(adapter, { path: known, shot, info, id: videoId });
  const fallback = videoId ? `YouTube ${videoId}` : site === 'reddit' ? REDDIT_FALLBACK : getHost(shot.url);
  const title = info.title || fallback;
  const made = getNewNoteText({ shot, site, videoId, info, title, folders });
  const wanted = getLinkNotePath(site, title, folders);
  const folder = wanted.slice(0, wanted.lastIndexOf('/'));
  const stem = wanted.slice(folder.length + 1).replace(/\.md$/, '');
  const notePath = await getFreePath(adapter, {
    folder: await makeFolder(adapter, folder).then(() => folder),
    stem,
    extension: 'md'
  });
  await adapter.write(notePath, made.text);
  const madePaths = [notePath];
  const thumbnail = videoId ? youtube.getThumbnailUrl(videoId) : info.thumbnail;
  if (made.picture && thumbnail && (await saveThumbnail(adapter, { from: thumbnail, path: made.picture }, fetchers)))
    madePaths.push(made.picture);
  return { notePath, madePaths };
}

if (typeof module !== 'undefined') module.exports = { makeLinkNote, getLinkInfo };
