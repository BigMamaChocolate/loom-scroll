// caps: none
// Bolts (pure): which liked videos are Shorts, and which are music. YouTube has no Short flag in its API, so the
// rule is a heuristic (feed-media-ideas 5a(e)): 60 seconds or less is a Short; between 60 seconds and 3 minutes only
// when the title or description says #shorts; anything longer, or of unknown length, is kept.
// getSeconds(iso) -> seconds from an ISO 8601 duration ("PT1H2M3S"), or null when it is unknown (P0D, junk)
// getIsShort({ seconds, title, description }) -> true when the video is a Short
// getLikeKind(categoryId) -> 'music' for YouTube's Music category (10), else ''
// Tested in Node (test/youtube-short-rule/youtube-short-rule.test.js).
const SHORT_SECONDS = 60;
const SHORT_WITH_TAG_SECONDS = 180;
const MUSIC_CATEGORY = '10';
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const DURATION = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/;
const SHORTS_TAG = /#shorts/i;

function getSeconds(iso: unknown): number | null {
  const found = DURATION.exec(String(iso || ''));
  if (!found || (!found[1] && !found[2] && !found[3])) return null;
  return Number(found[1] || 0) * SECONDS_PER_HOUR + Number(found[2] || 0) * SECONDS_PER_MINUTE + Number(found[3] || 0);
}

function getIsShort(video: { seconds: number | null; title: string; description: string }): boolean {
  const { seconds } = video;
  if (seconds === null || seconds === undefined) return false;
  if (seconds <= SHORT_SECONDS) return true;
  return seconds <= SHORT_WITH_TAG_SECONDS && SHORTS_TAG.test(`${video.title} ${video.description}`);
}

const getLikeKind = (categoryId: unknown): string => (categoryId === MUSIC_CATEGORY ? 'music' : '');

if (typeof module !== 'undefined') module.exports = { getSeconds, getIsShort, getLikeKind };
