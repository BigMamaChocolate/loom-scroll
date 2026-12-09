// caps: none
// Where a photo or clip ("Loom photo", "Loom clip" Shortcuts) is filed, and what its note says. Pure: no vault access.
// getIsMedia(shot) -> true for a shot of type photo or clip
// MEDIA_NOTES_DIR / MEDIA_DIR / MEDIA_TITLE_WORD by type: the note folder, the media folder and the title word
// getMediaNoteText(shot, picturePath, videoPath?) -> `type: photo|clip`, taken, source, a clip's `video:` path; then
//   the picture (a clip's poster) first, the mp4 embed, and the caption
const { MEDIA_KINDS } = require('../read-phone-screenshots/read-phone-screenshots.ts');
const { MEDIA_NOTES_DIR, MEDIA_DIR, MEDIA_TITLE_WORD } = require('../intake-types/intake-types.ts');
const { getCleanTags, getTopicsOf, getTagShapeLines } = require('../tag-shape/tag-shape.ts');

const STAMP = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})\d{2}$/;

const getIsMedia = (shot: { type?: string }): boolean => MEDIA_KINDS.includes(String(shot.type));

function getMediaNoteText(shot: any, picturePath: string, videoPath: string | undefined): string {
  const [, year, month, day, hour, minute] = STAMP.exec(shot.taken) || [];
  // the one tag shape: kind (photo or clip), topics (any the user gave, no kind words), tags-by (see tag-shape)
  const typed = getCleanTags(shot.tags);
  const [kindLine, topicsLine, tagsByLine] = getTagShapeLines({
    kind: shot.type,
    topics: getTopicsOf(typed),
    tagsBy: shot.tagsBy
  });
  const lines = ['---', `type: ${shot.type}`, kindLine];
  if (typed.length) lines.push(`tags: [${typed.join(', ')}]`);
  lines.push(topicsLine, tagsByLine, `taken: ${year}-${month}-${day}T${hour}:${minute}`, 'source: phone');
  if (videoPath) lines.push(`video: ${videoPath}`);
  // the picture (a clip's poster) comes first: the scroll card shows the first picture it finds
  lines.push('---', `![[${picturePath}]]`);
  if (videoPath) lines.push(`![[${videoPath}]]`);
  if (shot.body) lines.push('', shot.body);
  return lines.join('\n') + '\n';
}

if (typeof module !== 'undefined')
  module.exports = { MEDIA_NOTES_DIR, MEDIA_DIR, MEDIA_TITLE_WORD, getIsMedia, getMediaNoteText };
