// caps: none
// One row of the YouTube likes review page, as the approved mock (design-pack/intake/youtube-likes.html): a card with
// video's picture on top at the card's full width (nothing drawn on it), the title (two lines), the channel and like
// date in the mute colour, the topic chips, then File / Let go / Skip as three pills. A row with no topic gets the
// dashed File pill and a hint, and starts on Skip. Draws only; the page owns the state.
// drawLikeRow(parent, row, handlers) -> { card, addChip }
//   handlers = { addTopic, removeTopic(name), choose(choice) };  row = the row of shuttle's youtube-review-rows
// Tested in Node (test/windows/draw-like-row.test.js).
const { getRowCanFile } = require('../../../shuttle/src/home/youtube-review-rows.ts');
const { showPicture } = require('../home/home-picture-wait.ts');
const { drawMoreMenu } = require('./draw-more-menu.ts');

const MAX_TOPICS = 2;
const NEEDS_TOPIC_HINT = 'Pick a topic to file this one.';
const ACTS: { choice: string; label: string }[] = [
  { choice: 'file', label: 'File' },
  { choice: 'skip', label: 'Skip' }
];

interface LikeHandlers {
  addTopic: () => void;
  removeTopic: (name: string) => void;
  choose: (choice: string) => void;
  owner?: object; // (lives as long as the window: a shown picture is not faded in again on a redraw)
}

function drawText(card: any, row: any): void {
  if (row.choice === 'out') card.createSpan({ cls: 'lp-batch-label', text: 'Let go' });
  const text = card.createDiv({ cls: 'lp-yt-text' });
  const state = row.choice === 'out' ? ' is-out' : row.choice === 'skip' ? ' is-skip' : '';
  text.createDiv({ cls: 'lp-batch-line' + state, text: row.line });
  text.createDiv({ cls: 'lp-batch-from', text: row.from });
  if (!getRowCanFile(row)) text.createDiv({ cls: 'lp-batch-hint', text: NEEDS_TOPIC_HINT });
}

function drawChips(card: any, row: any, handlers: LikeHandlers) {
  const chips = card.createDiv({ cls: 'lp-batch-chips' });
  for (const topic of row.topics) {
    const chip = chips.createEl('button', {
      cls: 'lp-batch-topic',
      text: `${topic} ×`,
      attr: { title: 'Remove this topic' }
    });
    chip.addEventListener('click', () => handlers.removeTopic(topic));
  }
  let addChip = null;
  if (row.topics.length < MAX_TOPICS) {
    addChip = chips.createEl('button', { cls: 'lp-batch-topic', text: '+ topic', attr: { title: 'Add a topic' } });
    addChip.addEventListener('click', () => handlers.addTopic());
  }
  return addChip;
}

function drawActs(card: any, row: any, handlers: LikeHandlers): void {
  const acts = card.createDiv({ cls: 'lp-batch-acts' });
  for (const { choice, label } of ACTS) {
    const isOff = choice === 'file' && !getRowCanFile(row);
    const cls = `lp-batch-act${row.choice === choice ? ' is-on' : ''}${isOff ? ' is-off' : ''}`;
    const pill = acts.createEl('button', { cls, text: label, attr: { 'data-act': choice } });
    pill.addEventListener('click', () => handlers.choose(choice));
  }
  drawMoreMenu(acts, [
    { label: 'Let go', run: () => handlers.choose('out'), cls: 'lp-batch-trash', attr: { 'data-act': 'out' } }
  ]);
}

function drawLikeRow(parent: any, row: any, handlers: LikeHandlers) {
  const card = parent.createDiv({ cls: 'lp-batch-row lp-yt-row' });
  showPicture(card.createEl('img', { cls: 'lp-yt-pic', attr: { alt: '' } }), row.pic, {
    owner: handlers.owner,
    shouldListen: true
  });
  drawText(card, row);
  const addChip = drawChips(card, row, handlers);
  drawActs(card, row, handlers);
  return { card, addChip };
}

if (typeof module !== 'undefined') module.exports = { drawLikeRow };
