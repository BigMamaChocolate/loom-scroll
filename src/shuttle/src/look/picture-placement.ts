// caps: none
// Shuttle (view model): where each picture is held in its frame. A saved focal point (x and y, 0 to 100) lines that
// point of the picture up with the same point of the frame (CSS object-position), so it stays in view in every shape.
// Pictures are keyed by vault path. No entry means the CSS keeps deciding, as before.

const PERCENT_MAX = 100;
const PERCENT_MIDDLE = 50;

const ZOOM_MAX = 300;

const getClamped = (value) => Math.min(PERCENT_MAX, Math.max(0, Math.round(value)));
const getCleanZoom = (value) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(ZOOM_MAX, Math.max(PERCENT_MAX, Math.round(value)))
    : PERCENT_MAX;
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const getIsMap = (raw) => !!raw && typeof raw === 'object' && !Array.isArray(raw);

/** @returns {{x: number, y: number} | null} the point with both numbers clamped to 0-100, or null when it is not one */
function getCleanPoint(raw): { x: number; y: number; zoom?: number } | null {
  if (!getIsMap(raw) || typeof raw.x !== 'number' || typeof raw.y !== 'number') return null;
  if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y)) return null;
  const point = { x: getClamped(raw.x), y: getClamped(raw.y) };
  const zoom = getCleanZoom(raw.zoom);
  return zoom > PERCENT_MAX ? { ...point, zoom } : point;
}

/** @returns {Object<string, {x: number, y: number}>} the saved map with bad entries dropped and the rest clamped */
function getCleanPlacements(raw) {
  const result = {};
  if (!getIsMap(raw)) return result;
  for (const path of Object.keys(raw)) {
    const point = path ? getCleanPoint(raw[path]) : null;
    if (point) result[path] = point;
  }
  return result;
}

/** @returns {string | null} the object-position for a picture, or null when it has no saved point */
function getPlacementCss(path, placements) {
  if (!path || !getIsMap(placements) || !hasOwn(placements, path)) return null;
  const point = getCleanPoint(placements[path]);
  return point ? `${point.x}% ${point.y}%` : null;
}

/** @returns {number} the saved zoom for a picture as a scale; 1 when it has none. Zoom gives room to move across. */
function getPlacementScale(path, placements) {
  if (!path || !getIsMap(placements) || !hasOwn(placements, path)) return 1;
  const point = getCleanPoint(placements[path]);
  return point && point.zoom ? point.zoom / PERCENT_MAX : 1;
}

/** @returns {Object} a copy of the map with this picture's point set */
function getPlacementsWith(placements, path, point) {
  const clean = getCleanPoint(point);
  const result = Object.assign({}, getCleanPlacements(placements));
  if (path && clean) result[path] = clean;
  return result;
}

/** @returns {Object} a copy of the map without this picture ("Back to automatic") */
function getPlacementsWithout(placements, path) {
  const result = Object.assign({}, getCleanPlacements(placements));
  delete result[path];
  return result;
}

/** @returns {{x: number, y: number}} the point moved by a step in each direction, held inside the picture */
function getNudgedPoint(point, stepX, stepY) {
  return { x: getClamped(point.x + stepX), y: getClamped(point.y + stepY) };
}

/** @param {{left: number, top: number, width: number, height: number}} box the picture as drawn on screen
 * @returns {{x: number, y: number}} where a pointer is within the box, 0-100; the middle for an empty box */
function getPointInBox(box, clientX, clientY) {
  if (!box.width || !box.height) return { x: PERCENT_MIDDLE, y: PERCENT_MIDDLE };
  return {
    x: getClamped(((clientX - box.left) / box.width) * PERCENT_MAX),
    y: getClamped(((clientY - box.top) / box.height) * PERCENT_MAX)
  };
}

/** The settings' own picture paths, cleaned: the banner's own picture (`ownImage`). A value that is not text is
 *  dropped. */
function getCleanPicturePaths(raw?: { ownImage?: unknown } | null) {
  const getPath = (value: unknown): string => (typeof value === 'string' ? value : '');
  return { ownImage: getPath(raw?.ownImage) };
}

if (typeof module !== 'undefined')
  module.exports = {
    getCleanPlacements,
    getPlacementCss,
    getPlacementScale,
    getPlacementsWith,
    getPlacementsWithout,
    getNudgedPoint,
    getPointInBox,
    getCleanPicturePaths
  };
