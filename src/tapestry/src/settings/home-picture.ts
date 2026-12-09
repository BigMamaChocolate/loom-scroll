// caps: none
// Tapestry (view): the picture beside the Colours page. drawHomePicture draws a small live Home: the
// hero of the open Home copied and scaled to fit (its feed left out, nothing in it can be clicked), then Home's own
// cards (drawn by source-card-drawer.ts, class wh-l2-card), all in the chosen palette; with no Home open it draws
// the sketch and a line saying so. getHomeSide gives the page's `drawSide`: the page hands in the palette, the caption
// and the cards, read when drawn, so the picture follows the setting.
// Tested in Node: tapestry/test/settings/home-picture.test.js.
const { getWhPaletteVars } = require('../../../shuttle/src/look/look.ts');
const { setVars } = require('./settings-helpers.ts');
const { drawPictureSlot } = require('./picture-slot.ts');
const { drawSampleCards } = require('./source-card-drawer.ts');
const { markFadeHost } = require('../home/home-fade-host.ts');

const DEFAULT_HERO_HEIGHT = 420;
const HERO_ASPECT = 0.64;
// (the picture of the hero is about this tall for its width; the rest of the hero is ground)
const PHONE_HERO_MAX = 240; // (the phone picture shows the time and the greeting, so the page stays in reach)
const NO_HOME_LINE = 'Open Home to see your real Home here.';

// findText: the words of the search field in the copy of the hero ('' keeps the field's own words)
type HomePicture = { palette: any; isLight: boolean; cards: any[]; findText?: string };
type HomeSide = {
  getPalette: () => any;
  getIsLight: () => boolean;
  getCards: () => any[];
  getCaption: () => string;
  getFindText?: () => string;
};

/** The hero of the open Home, copied, scaled to the picture's width, with its feed left out. */
function drawHeroCopy(frame: any, home: any, picture: HomePicture): void {
  const holder = frame.createDiv({ cls: 'wh-hp-hero' });
  const copy = home.cloneNode(true);
  copy.setAttribute('inert', ''); // (a picture of Home: nothing in it can be clicked or focused)
  copy.addClass('wh-l2-still'); // (no motion: every card shows where it rests)
  copy.toggleClass('wh-l2-light', picture.isLight);
  setVars(copy, getWhPaletteVars(picture.palette));
  copy.querySelectorAll('.wh-rest, .wh-l2-artbtn, .wh-l2-artedit, .wh-hero-artbtn').forEach((node) => node.remove());
  // (a still copy has no load to wait for: a picture held hidden or loading would stay invisible for good)
  copy.querySelectorAll('img').forEach((img) => {
    img.removeAttribute('data-pic-fade');
    markFadeHost(img); // (the copy's frames wore wh-pic-fading with the mark; the clone carries both)
    img.removeAttribute('data-pic-loading');
  });
  if (picture.findText)
    copy.querySelectorAll('input[placeholder]').forEach((field) => field.setAttribute('placeholder', picture.findText));
  holder.appendChild(copy);
  const width = home.offsetWidth || 1;
  const fit = () => {
    const scale = Math.min(1, (holder.clientWidth || width) / width);
    // (the copy's own hero picture, as it lays out in the copy, not the open Home's taller hero row)
    const pin = copy.querySelector('.wh-hero-pin');
    const first = copy.querySelector('.wh-page > *'); // (the phone's hero has no pin: its first block is the hero)
    const height = pin
      ? Math.min(pin.offsetHeight || DEFAULT_HERO_HEIGHT, width * HERO_ASPECT)
      : Math.min((first && first.offsetHeight) || DEFAULT_HERO_HEIGHT, PHONE_HERO_MAX);
    holder.style.height = Math.round(height * scale) + 'px';
    Object.assign(copy.style, {
      width: width + 'px',
      transform: `scale(${scale})`,
      transformOrigin: 'top left',
      position: 'absolute',
      left: '0',
      top: '0'
    });
  };
  fit();
  window.requestAnimationFrame(fit);
}

/** Draws the small Home into the picture's frame, in the palette. */
function drawHomePicture(tab: any, frame: any, picture: HomePicture): void {
  setVars(frame, getWhPaletteVars(picture.palette));
  const home = tab.getOpenHomeRoot();
  if (!home) {
    tab.drawLookSketch(frame, picture.palette);
    frame.createDiv({ cls: 'wh-pv-note', text: NO_HOME_LINE });
    return;
  }
  drawHeroCopy(frame, home, picture);
  if (picture.cards.length) drawSampleCards(frame, picture.cards);
}

/** @returns the page's drawSide for a small Home in a palette the page picks */
function getHomeSide(tab: any, spec: HomeSide): (side: any) => void {
  return (side) =>
    drawPictureSlot(side, {
      draw: (frame) =>
        drawHomePicture(tab, frame, {
          palette: spec.getPalette(),
          isLight: spec.getIsLight(),
          cards: spec.getCards(),
          findText: spec.getFindText ? spec.getFindText() : ''
        }),
      getCaption: spec.getCaption
    });
}

if (typeof module !== 'undefined') module.exports = { drawHomePicture, getHomeSide };
