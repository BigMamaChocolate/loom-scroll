// caps: none
// The fixed list of caps a file can hold (contract D10; D10's "hub" is split in two: reading what is addressed to this
// vault, and sending).
// hub-read: read records addressed to this vault and mark or remove those same records, writing no words of its own.
// hub-send: put any new words or record in the hub. outside-vault: any non-hub path outside the vault.
const LOOM_CAPS: readonly string[] = Object.freeze([
  'notes-read',
  'notes-write',
  'local-model',
  'engine',
  'hub-read',
  'hub-send',
  'network',
  'outside-vault'
]);

if (typeof module !== 'undefined') module.exports = { LOOM_CAPS };
