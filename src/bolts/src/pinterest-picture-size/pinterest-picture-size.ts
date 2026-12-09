// caps: none
// Bolts (pure): a Pinterest picture link in its larger and smaller forms. The feed gives 236x; the card shows 736x
// (never originals: ten times the bytes). A link with no size part is left as it is.
// getLargerPictureLink(link) -> the 736x form; getSmallerPictureLink(link) -> the 236x form
// Tested in Node (test/pinterest-picture-size/pinterest-picture-size.test.js).
const SIZE_PART = /^(https:\/\/i\.pinimg\.com\/)(\d+x)(\/)/;
const SMALL = '236x';
const LARGE = '736x';

const getResized = (link: string, size: string): string => String(link).replace(SIZE_PART, '$1' + size + '$3');
const getLargerPictureLink = (link: string): string => getResized(link, LARGE);
const getSmallerPictureLink = (link: string): string => getResized(link, SMALL);

if (typeof module !== 'undefined') module.exports = { getLargerPictureLink, getSmallerPictureLink };
