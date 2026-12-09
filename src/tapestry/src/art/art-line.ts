// caps: none
// Tapestry (view): Work Home: line art for Learn and a best guess.

// Learning explainer: three linked circles (a cache between two reads), board 4.
const LEARN_ART =
  '<svg aria-hidden="true" width="300" height="300" viewBox="0 0 300 300" class="wh-learn-art" ' +
  ('fill="none" stroke="currentColor"><path d="M40 300 A110 110 0 0 1 260 300" ' +
    ('stroke-opacity="0.35"></path><circle cx="70" cy="120" r="22" stroke-opacity="0.7"></circle><circle ' +
      ('cx="150" cy="120" r="30" style="stroke:var(--wh-text)" stroke-opacity="0.7"></circle><circle ' +
        ('cx="230" cy="120" r="22" stroke-opacity="0.7"></circle><path d="M92 120h28M180 120h28" ' +
          'style="stroke:var(--wh-text)" stroke-opacity="0.5"></path><circle cx="150" cy="120" r="5" ' +
          'stroke="none" style="fill:var(--wh-accent)"></circle></svg>'))));
// Best guess beside an answer: rings for an orbit, a near-miss (board 2).
const GUESS_ART =
  '<svg aria-hidden="true" width="220" height="220" viewBox="0 0 220 220" class="wh-guess-art"><circle ' +
  ('cx="110" cy="110" r="80" fill="none" stroke="currentColor" stroke-opacity="0.35"></circle><circle ' +
    ('cx="110" cy="110" r="50" fill="none" stroke="currentColor" stroke-opacity="0.35"></circle><circle ' +
      ('cx="110" cy="30" r="4" fill="currentColor"></circle><circle cx="30" cy="110" r="4" ' +
        'fill="currentColor"></circle></svg>')));

if (typeof module !== 'undefined') module.exports = { LEARN_ART, GUESS_ART };
