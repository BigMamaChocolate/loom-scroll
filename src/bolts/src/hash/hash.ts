// caps: none
// Bolts (model): a short stable fingerprint of a text. FNV-1a, 32 bit, as 8 hex characters.
// loomHash(text) -> '811c9dc5' for the empty text. Used for finding ids and for "has this note changed".

/** @returns 8 hex characters */
function loomHash(text: string): string {
  const FNV_OFFSET = 0x811c9dc5;
  const FNV_PRIME = 0x01000193;
  const HEX_RADIX = 16;
  const HEX_WIDTH = 8;
  let hash = FNV_OFFSET;
  const source = String(text);
  for (let charPosition = 0; charPosition < source.length; charPosition++) {
    hash ^= source.charCodeAt(charPosition);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return (hash >>> 0).toString(HEX_RADIX).padStart(HEX_WIDTH, '0');
}

if (typeof module !== 'undefined') module.exports = { loomHash };
