// caps: none
'use strict';
// Decision copies: a sync service that cannot merge (iCloud) leaves "data 2.json" / "data(1).json" beside data.json,
// and the file that wins can be the one without your choice. These pure rules pick the newest choice per card across
// data.json and its copies, and remember a choice you took back (data.json key `decisionsCleared`: card key -> when)
// so a copy cannot bring it back.
// Run: node dev/loom/plugins/loom-personal/test/decision-copies.test.js

const COPY_NAME = /^data(?: \d+|\(\d+\))\.json$/;

/** @param {string} name a file name (no folder) @returns {boolean} true for a sync conflict copy of data.json */
const isDataCopyName = (name) => COPY_NAME.test(name);

/** @param {any} decision @returns {number} when the choice was made (0 when it does not say) */
const getDecisionTime = (decision) => (decision && Number(decision.at)) || 0;

/**
 * @param {(Record<string, any>|null)[]} sources the parsed data.json and its copies; the first one wins a tie
 * @returns {{ decisions: Record<string, any>, cleared: Record<string, number> }} the newest choice per card, without
 *   the ones taken back since, and the takings back that still stand; the sources are untouched
 */
function getNewestDecisions(sources) {
  let decisions = {},
    cleared = {};
  for (const source of sources) {
    decisions = getWithNewerDecisions(decisions, (source && source.decisions) || {});
    cleared = getWithLaterCleared(cleared, (source && source.decisionsCleared) || {});
  }
  for (const key of Object.keys(cleared)) {
    if (!(key in decisions)) continue;
    if (getDecisionTime(decisions[key]) > cleared[key]) delete cleared[key];
    else delete decisions[key];
  }
  return { decisions, cleared };
}

/** @returns {Record<string, any>} the table so far plus one file's choices, where it has none or an older one */
function getWithNewerDecisions(soFar, table) {
  const next = { ...soFar };
  for (const key of Object.keys(table))
    if (!(key in next) || getDecisionTime(table[key]) > getDecisionTime(next[key])) next[key] = table[key];
  return next;
}

/** @returns {Record<string, number>} the takings back so far plus one file's, the latest time per card */
function getWithLaterCleared(soFar, gone) {
  const next = { ...soFar };
  for (const key of Object.keys(gone)) next[key] = Math.max(next[key] || 0, Number(gone[key]) || 0);
  return next;
}

/**
 * @param {{ before: Record<string, any>, after: Record<string, any>, cleared: Record<string, number>, now: number }}
 *   args the choices at the last load or save, the choices being saved, the takings back so far, and the time
 * @returns {Record<string, number>} the takings back after this save: a choice that is gone is added, one that is
 *   there again is dropped
 */
function getClearedNext({ before, after, cleared, now }) {
  const next = { ...cleared };
  for (const key of Object.keys(before || {})) if (!(key in (after || {}))) next[key] = now;
  for (const key of Object.keys(after || {})) delete next[key];
  return next;
}

module.exports = { isDataCopyName, getNewestDecisions, getClearedNext };
