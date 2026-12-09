// caps: none
// Tapestry (view): holds a drawn picture where the user placed it (settings > Look > Picture placement). A picture with
// no saved point is left alone, so the CSS keeps deciding.
const { getPlacementCss, getPlacementScale } = require('../../../shuttle/src/look/picture-placement.ts');

/** @param {{style: {objectPosition?: string}}} picture the img element @param {string} path its vault path
 * @param {{picturePlacement?: Object} | undefined} settings the plugin settings */
function setPicturePosition(picture, path, settings) {
  const css = getPlacementCss(path, settings && settings.picturePlacement);
  if (css) Object.assign(picture.style, { objectPosition: css });
  else if (picture.style.objectPosition) Object.assign(picture.style, { objectPosition: '' });
  setPicturePoint(picture.style, css);
  const scale = getPlacementScale(path, settings && settings.picturePlacement);
  if (scale > 1) Object.assign(picture.style, { scale: String(scale), transformOrigin: css });
  else if (picture.style.scale) Object.assign(picture.style, { scale: '', transformOrigin: '' });
}

// A picture kept at its own size (is-native) has a box as big as itself, so object-position moves nothing: the CSS
// positions the box by these two variables instead (no variable = the middle, as before).
function setPicturePoint(style, css) {
  if (!style.setProperty) return;
  if (!css) {
    style.removeProperty('--wh-pic-x');
    style.removeProperty('--wh-pic-y');
    return;
  }
  const [across, down] = css.split(' ');
  style.setProperty('--wh-pic-x', across);
  style.setProperty('--wh-pic-y', down);
}

if (typeof module !== 'undefined') module.exports = { setPicturePosition };
