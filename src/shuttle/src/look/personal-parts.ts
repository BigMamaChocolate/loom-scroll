// caps: none
// Shuttle: the parts the Personal build has, in the shape of parts.ts's WH_PARTS (id, label, desc, on). One part,
// Behind the scenes: there is no Tucker intake for this vault and no Draft window.
const PERSONAL_PARTS = [
  {
    id: 'engine',
    label: 'Behind the scenes',
    desc:
      'The Note Taker files your notes and searches them. Off: nothing starts, nothing is checked, ' +
      'the status bar item is hidden and its commands do nothing.',
    on: true
  }
];

if (typeof module !== 'undefined') module.exports = { PERSONAL_PARTS };
