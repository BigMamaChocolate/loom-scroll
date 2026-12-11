// caps: none
// Tapestry (view): Home: a liked video plays in its card on iOS (design laws, phone page, 2026-11-09). A
// youtube-nocookie iframe built by a plugin gets YouTube Error 153 there; the embed Obsidian renders itself from a
// markdown image link has a built-in workaround for iOS. So the player box is filled with
// MarkdownRenderer.render(app, '![](https://www.youtube.com/watch?v=ID)', box, '', component) and the iframe it yields
// is sized as the desktop iframe is. If the render throws, yields no iframe within a short wait, or the link is no
// YouTube video, onFail runs (the card opens the video in YouTube, as before).
//   getMarkdownEmbed(href) -> '![](https://www.youtube.com/watch?v=ID)', '' when the link has no video id
//   playWithObsidian({ renderer, app, box, component, href, waitMs?, ratio?, onFail }) -> the iframe, or null (after
//   onFail)
// Pure: the renderer is given, so no Obsidian here. Tested in Node: tapestry/test/home/home-youtube-markdown.test.js.
const { getYoutubeId } = require('./home-youtube-player.ts');

const WATCH_BASE = 'https://www.youtube.com/watch?v=';
const FRAME_WAIT_MS = 1500;
const FRAME_POLL_MS = 50;
const PICTURE_CLASS = 'wh-ph-media-pic';
// The picture's ratio rides on a custom property plus a marker class, not an inline aspect-ratio, so the two
// "aspect-ratio: auto" rules in the stylesheet win by specificity alone (home-tides.css; the build renames wh-).
const PIC_RATIO_VAR = '--wh-ph-pic-ratio';
const PIC_RATIO_CLASS = 'wh-ph-pic-ratio';
const RATIO_DIGITS = 6; // (significant digits of a ratio as CSSOM writes it back)

type Renderer = {
  render: (app: unknown, markdown: string, el: unknown, sourcePath: string, component: unknown) => unknown;
};
type PlayArgs = {
  renderer?: Renderer;
  app: unknown;
  box: any;
  component: unknown;
  href: string;
  waitMs?: number;
  ratio?: string;
  onFail: () => void;
};

/** Gives `picture` the picture ratio `ratio` (the var and the marker class); an empty ratio sets nothing. */
function setPicRatio(picture: any, ratio: string) {
  if (!ratio) return;
  picture.style.setProperty(PIC_RATIO_VAR, ratio);
  picture.classList.add(PIC_RATIO_CLASS);
}

/** The picture ratio `picture` holds; '' for none. */
function getPicRatio(picture: any): string {
  return picture.style.getPropertyValue(PIC_RATIO_VAR) || '';
}

/** A picture's ratio as the old inline style read it back (CSSOM form: 6 significant digits, then " / 1"); '' for none.
 * The video and the frame copy this form, so their boxes stay exactly as before. */
function getRatioCopy(ratio: string): string {
  if (!ratio || ratio.includes('/')) return ratio;
  return `${Number(Number(ratio).toPrecision(RATIO_DIGITS))} / 1`;
}

/** The markdown image embed of a YouTube link; '' when the link has no video id. */
function getMarkdownEmbed(href: string): string {
  const videoId = getYoutubeId(href);
  return videoId ? `![](${WATCH_BASE}${videoId})` : '';
}

const wait = (delay: number) => new Promise<void>((resolve) => setTimeout(resolve, delay));

/** The iframe in `box`, waiting up to `waitMs` for the renderer to put it there; null for none. */
async function waitForFrame(box: any, waitMs: number): Promise<any> {
  for (let waited = 0; waited <= waitMs; waited += FRAME_POLL_MS) {
    const frame = box.querySelector('iframe');
    if (frame) return frame;
    await wait(FRAME_POLL_MS);
  }
  return null;
}

/** The iframe sized as the desktop one is: the picture class, no border, the thumbnail's ratio. */
function sizeFrame(frame: any, ratio: string) {
  frame.classList.add(PICTURE_CLASS);
  setPicRatio(frame, ratio);
  Object.assign(frame.style, { border: '0' });
}

/** Fills the player box with Obsidian's own embed; the iframe it yields, or null after onFail ran. */
async function playWithObsidian(args: PlayArgs): Promise<any> {
  const { renderer, app, box, component, href, onFail } = args,
    markdown = getMarkdownEmbed(href);
  if (!markdown || !renderer || typeof renderer.render !== 'function') {
    onFail();
    return null;
  }
  try {
    await renderer.render(app, markdown, box, '', component);
    const frame = await waitForFrame(box, args.waitMs ?? FRAME_WAIT_MS);
    if (frame) {
      sizeFrame(frame, args.ratio || '');
      return frame;
    }
  } catch (error) {
    console.debug('Home: the markdown embed did not render', error);
  }
  onFail();
  return null;
}

if (typeof module !== 'undefined')
  module.exports = { getMarkdownEmbed, playWithObsidian, setPicRatio, getPicRatio, getRatioCopy };
