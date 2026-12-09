// caps: notes-write, local-model, network
// The job the likes review page takes (the batch page of Sort old screenshots, as the approved YouTube likes mock):
// loadBatch(dealt) deals the next waiting likes of one source ('new' or 'old') with a topic guess from the local model
// on its way; fileRows(answers) saves File rows as notes (with their picture), sets Let go rows aside for good and
// leaves Skip rows waiting. Waiting likes live in the plugin's own saved file (youtube-plugin-files). No network here
// beyond the injected fetchBinary (i.ytimg.com).
// makeReviewJobOf({ files, adapter, fetchBinary, getTopics, askModel?, findNoteByVideoId?, getFolders? })
//   -> makeReviewJob(source) -> job
//   job = { title, intro, topics, loadBatch(dealt), fileRows(answers) }
// Tested through test/youtube-likes-service.test.js.
const { settle, getBatch } = require('../../../bolts/src/youtube-pending/youtube-pending.ts');
const { saveLikes } = require('../../../bolts/src/youtube-file-likes/youtube-file-likes.ts');
const { getThumbnailUrl } = require('../../../bolts/src/youtube-link-note/youtube-link-note.ts');
const { makeTopicSuggester } = require('../../../shuttle/src/home/topic-intake.ts');

const BATCH_SIZE = 20;
const NEW_INTRO = 'Check the topics, change what is wrong, then File these.';
const OLD_INTRO = 'From your Google Takeout. Check the topics, then File these.';

/** The answers that really happened: a File that failed stays waiting. */
function getSettledAnswers(answers, filedIds) {
  const settled = {};
  for (const [videoId, answer] of Object.entries(answers)) {
    const isLost = answer.action === 'file' && !filedIds.includes(videoId);
    settled[videoId] = { action: isLost ? 'skip' : answer.action };
  }
  return settled;
}

function makeReviewJobOf(deps) {
  const { files, adapter, fetchBinary } = deps;
  const suggestTopics = makeTopicSuggester({ askModel: deps.askModel, getTopics: deps.getTopics });

  async function saveReviewedRows(answers) {
    const state = files.readState();
    const toFile = state.pending
      .filter((like) => answers[like.id] && answers[like.id].action === 'file')
      .map((like) => ({ ...like, tags: answers[like.id].tags || [] }));
    const result = await saveLikes(adapter, toFile, {
      fetchBinary,
      findNoteByVideoId: deps.findNoteByVideoId,
      folders: deps.getFolders && deps.getFolders()
    });
    files.saveState(settle(state, getSettledAnswers(answers, result.filed)));
    if (result.failed.length) throw new Error('Some likes could not be filed.');
  }

  return (source) => ({
    title: source === 'old' ? 'Old likes' : 'New likes',
    intro: source === 'old' ? OLD_INTRO : NEW_INTRO,
    topics: deps.getTopics(),
    loadBatch: async (dealt) =>
      getBatch(files.readState(), { source, dealt, size: BATCH_SIZE }).map((like) => ({
        hash: like.id,
        title: like.title,
        channel: like.channel,
        likedAt: like.likedAt,
        pic: like.pic || getThumbnailUrl(like.id), // like.pic: only the fake likes of the test vault carry one
        // (asked by title and channel only: the word "video" made the model pick a video-game topic for everything)
        guess: suggestTopics(like.title, `Channel: ${like.channel}`).then((topics) => ({ topics }))
      })),
    fileRows: saveReviewedRows
  });
}

if (typeof module !== 'undefined') module.exports = { makeReviewJobOf };
