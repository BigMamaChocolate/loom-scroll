// caps: none
/*
 * Work Home pictures, no Obsidian in it (tested in Node: test/images.test.js). Which images the feed shows and where
 * they go.
 * Images are only ever linked by vault path (the view turns a path into a url with the plugin's imageUrl), never copied
 * or fetched.
 * card.pics = [{ path, note, label }] the images a card's own notes embed, then its project cover (zones.js builds
 * this)
 *  whPlanImages(cards, { art, fallback, off, names, tones }) -> { cards, pool, used }
 * - a PICTURE CARD (type 'picture', kind 'picture') follows the text card it came from: an edge label and the number,
 * nothing else.
 * At most one in three cards, and never two in a row. A card with no image of its own takes the art folder's pick
 * (seeded by its id),
 *     while the art folder is on. No image anywhere = no picture card, so the feed is the one it was without images.
 * - the IMAGE-ONLY FALLBACK: a card with nothing to show but a title (no text, quote, quotes, list or word) keeps its
 * type and its slot
 * and shows an image instead, its type name as the edge label. Per type, off with `off[type]`; all of it off with
 * `fallback: false`.
 *   - each image shows once per feed.
 *   - pool: the images left over, not shown by any card.
 *  art = [{ path, label }] the art folder's images (empty while the art folder is off or not set).
 */

const WH_IMG_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const WH_PIC_EVERY = 3; // at most one picture card in three feed cards
const WH_PIC_GAP = WH_PIC_EVERY - 1; // text cards between two picture cards
const WH_PIC_LABEL_MAX = 16; // characters in an edge label before it is cut
const WH_PIC_TONES = ['coral', 'teal', 'shell', 'stone'];

const getWhImgSeed = (text) => require('./art.ts').getWhSeed(text);
const getWhIsImagePath = (part) => WH_IMG_EXT.test(String(part || ''));
const getWhIsPicture = (card) => !!card && card.kind === 'picture';
// a filler card (a plain tone slab, no note behind it): the plugin's labeller skips it
const getWhIsFiller = (card) => !!card && (card.kind === 'filler' || card.type === 'filler');
// The edge label: capitals, short ("FUNGI"). A long name is cut with an ellipsis, so the label never runs out of its
// strip.
function getWhPicLabel(text, max?) {
  const currentText = String(text === null || text === undefined ? '' : text)
      .replace(/\.[a-z0-9]{2,4}$/i, '')
      .replace(/^\d{4}[-. ]\d{2}[-. ]\d{2}\s*/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase(),
    count = max || WH_PIC_LABEL_MAX;
  return currentText.length <= count ? currentText : currentText.slice(0, count - 1).trimEnd() + '…';
}
// A card with no body of any kind (no text, quote, quotes or list), like a filed meeting with no recap yet. A thin note
// and a dealer card are
// all call and no body by design, so they keep their buttons; so does a word card. A learning card whose note has no
// lines yet keeps its title the same way.
const { getTypesWith, BARE_KEEP_ORDER } = require('../home/card-type-looks.ts');
const WH_BARE_KEEP = getTypesWith('keepsButtonsWhenBare', BARE_KEEP_ORDER);
function getWhIsBare(card) {
  return (
    !!card &&
    !getWhIsPicture(card) &&
    !WH_BARE_KEEP.includes(card.type) &&
    !card.imageOnly &&
    !card.dealer &&
    !card.word &&
    !card.text &&
    !card.quote &&
    !(card.quotes && card.quotes.length) &&
    !(card.list && card.list.length)
  );
}

function getWhPlanImages(cards, options) {
  const currentOptions = options || {},
    art = (currentOptions.art || []).filter((artItem) => artItem && getWhIsImagePath(artItem.path)),
    isFallbackOn = currentOptions.fallback !== false,
    off = currentOptions.off || {},
    names = currentOptions.names || {};
  const tones = currentOptions.tones || WH_PIC_TONES,
    used = new Set(),
    list = cards || [];
  const getOwn = (card) =>
    (card.pics || []).filter((pic) => pic && pic.path && getWhIsImagePath(pic.path) && !used.has(pic.path));
  const pickArt = (identifier) => {
    if (!art.length) return null;
    const text = getWhImgSeed(String(identifier));
    for (let k = 0; k < art.length; k++) {
      const first = art[(text + k) % art.length];
      if (!used.has(first.path)) return first;
    }
    return null;
  };
  const getPic = (image, fallbackNote) => ({
    path: image.path,
    note: image.note || fallbackNote || image.path,
    label: image.label || ''
  });

  const plan = {
    list,
    used,
    art,
    fallbackOn: isFallbackOn,
    off,
    names,
    tones,
    own: getOwn,
    artPick: pickArt,
    pic: getPic
  };
  const out = insertWhPictureCards(plan, getWhImageOnlyCards(plan));
  return { cards: out, pool: getWhImagePool(plan), used };
}

// 1. a card with nothing but a title becomes an image-only card (same type, same slot)
function getWhImageOnlyCards(plan) {
  const { list, used, fallbackOn, off, names, own, artPick, pic } = plan;
  return list.map((entry) => {
    if (!fallbackOn || off[entry.type] || !getWhIsBare(entry)) return entry;
    const image = own(entry)[0] || artPick(entry.id);
    if (!image) return entry;
    used.add(image.path);
    return Object.assign({}, entry, {
      imageOnly: true,
      pic: pic(image, (entry.paths || [])[0]),
      label: getWhPicLabel(names[entry.type] || entry.source || entry.type)
    });
  });
}

// 2. picture cards, each after the text card it came from
function insertWhPictureCards(plan, step) {
  const { list, used, tones, own, artPick, pic } = plan;
  const out = [];
  let count = 0,
    since = WH_PIC_EVERY;
  const max = Math.max(1, Math.ceil(list.length / WH_PIC_EVERY));
  for (const stepItem of step) {
    out.push(stepItem);
    if (stepItem.imageOnly || getWhIsPicture(stepItem)) {
      since++;
      continue;
    }
    const image = since >= WH_PIC_GAP && count < max ? own(stepItem)[0] || artPick(stepItem.id) : null;
    if (!image) {
      since++;
      continue;
    }
    used.add(image.path);
    const part = pic(image, (stepItem.paths || [])[0]);
    out.push({
      id: 'pic:' + image.path,
      key: 'pic:' + image.path,
      type: 'picture',
      kind: 'picture',
      moment: 'other',
      source: 'Pictures',
      extra: true,
      for: stepItem.id,
      tone: tones[count % tones.length],
      pic: part,
      label: getWhPicLabel(part.label),
      ...(stepItem.picLine ? { picLine: stepItem.picLine } : {})
    });
    count++;
    since = 0;
  }
  out.forEach((item, index) => {
    if (getWhIsPicture(item)) out[index] = Object.assign({}, item, { no: index + 1 });
  });

  return out;
}

// 3. what is left over, for empty slots: images from the cards' own notes first, then the art folder in a seeded
// shuffle
function getWhImagePool(plan) {
  const { list, used, art, pic } = plan;
  const pool = [],
    seen = new Set();
  const add = (image, note?) => {
    if (image && !used.has(image.path) && !seen.has(image.path) && getWhIsImagePath(image.path)) {
      seen.add(image.path);
      pool.push(pic(image, note));
    }
  };
  for (const entry of list) for (const image of entry.pics || []) add(image, (entry.paths || [])[0]);
  art
    .slice()
    .sort((left, right) => getWhImgSeed('pool:' + left.path) - getWhImgSeed('pool:' + right.path))
    .forEach((artItem) => add(artItem));
  return pool;
}

if (typeof module !== 'undefined')
  module.exports = {
    WH_IMG_EXT,
    WH_PIC_EVERY,
    WH_BARE_KEEP,
    getWhIsImagePath,
    getWhIsPicture,
    getWhIsFiller,
    getWhIsBare,
    getWhPicLabel,
    getWhPlanImages
  };
