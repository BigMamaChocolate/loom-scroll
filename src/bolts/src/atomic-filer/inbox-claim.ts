// caps: none
// Bolts (pure): the claim between devices. Any device may file an inbox file; it first renames the file to a
// claim-marked name in the same folder ("Idea.claim-pc1-1800000000000.md": the device and the time), so a second
// device that sees the file before sync catches up leaves it alone. A claim another device made more than 30 minutes
// ago is stale (that device stopped): anyone may take the file over. My own claim is always mine (a closed Obsidian
// resumes). A rare double is merged by the identical-title rule.
// makeClaimPath(path, deviceId, now) -> the claim-marked path (from the original name, never claim on claim)
// parseClaim(path) -> { original, deviceId, at } | null
// getClaimState(claim, deviceId, now) -> 'free' | 'mine' | 'theirs'
// Tested in Node (test/atomic-filer/inbox-claim.test.js).

const MS_PER_MINUTE = 60000;
const CLAIM_LIFETIME_MINUTES = 30;
const CLAIM_LIFETIME_MS = CLAIM_LIFETIME_MINUTES * MS_PER_MINUTE;
const CLAIM_MARK = /^(.*)\.claim-([a-z0-9]+)-(\d+)(\.[^./]+)$/;

type Claim = { original: string; deviceId: string; at: number };

/** @returns {string} the device name as it is written in a claim: lower case letters and digits only */
function getSafeDevice(deviceId: string): string {
  return (
    String(deviceId)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'device'
  );
}

function parseClaim(path: string): Claim | null {
  const found = CLAIM_MARK.exec(path);
  if (!found) return null;
  return { original: found[1] + found[4], deviceId: found[2], at: Number(found[3]) };
}

function makeClaimPath(path: string, deviceId: string, now: number): string {
  const claim = parseClaim(path);
  const original = claim ? claim.original : path;
  const dot = original.lastIndexOf('.');
  const hasExtension = dot > original.lastIndexOf('/') + 1;
  const base = hasExtension ? original.slice(0, dot) : original;
  const extension = hasExtension ? original.slice(dot) : '';
  return `${base}.claim-${getSafeDevice(deviceId)}-${now}${extension}`;
}

function getClaimState(claim: Claim | null, deviceId: string, now: number): 'free' | 'mine' | 'theirs' {
  if (!claim) return 'free';
  if (claim.deviceId === getSafeDevice(deviceId)) return 'mine';
  return now - claim.at > CLAIM_LIFETIME_MS ? 'free' : 'theirs';
}

if (typeof module !== 'undefined') module.exports = { makeClaimPath, parseClaim, getClaimState, CLAIM_LIFETIME_MS };
