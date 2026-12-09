// caps: none
// Shuttle (view-model): what a "New screenshot" card button does (the shot-* entries of the action registry,
// src/actions/). Keep, Trim lines and Not needed are one Loom command each (apply-screenshot-card-action.ts writes; one
// undo step); Park in Tucker first hands the text to the hub door (host.park), then marks the note parked the same
// way, and takes the text back (host.unpark) when the note cannot be marked. What the command said (Keep on a person
// two notes match says so) is shown in place of the fixed line.
// runShotChoice(card, actionId, host) -> Promise<{ gone?, said?, error? }>; host = { command, park?, unpark?, drop? }.
// Tested in Node: shuttle/test/actions/actions.test.js and tapestry/test/home/home-shot-action.test.js.
const SHOT_UNDO_LABEL = 'Screenshot';
// The fixed words are declared by the shot actions (actions/shot-*.ts); read when asked, because the registry
// requires this file.
const getShotSaid = (): Record<string, string> => require('../actions/actions.ts').SAID_OF_COMMAND;
const SHOT_UNDO_HINT = ' Run "Undo last screenshot choice" to take it back.';

/** The lines the note has now, as the text parked in Tucker. */
const getShotParkText = (card: any): string => (card.lines || []).join('\n');

/** Hands the text to Tucker first (Park in Tucker only); returns what undoes it, or an error. */
async function getParkedShotText(card: any, host: any): Promise<{ parked?: any; error?: string }> {
  if (!host.park) return { error: 'Parking is not ready yet.' };
  return { parked: await host.park(getShotParkText(card)) };
}

/** What the command said (Keep on a person two notes match says so), else the fixed line of the action. */
const getSaidOf = (result: any, actionId: string): string => result.said || getShotSaid()[actionId];

async function runShotChoice(card: any, actionId: string, host: any): Promise<Record<string, any>> {
  if (!getShotSaid()[actionId]) return {};
  if (!host?.command) return { error: 'Home is not ready yet.' };
  const park = actionId === 'shot-park' ? await getParkedShotText(card, host) : {};
  if (park.error) return { error: park.error };
  const result = await host.command(card.id, actionId, { title: SHOT_UNDO_LABEL, drop: host.drop });
  if (result?.done) return { gone: true, said: getSaidOf(result, actionId) + SHOT_UNDO_HINT };
  if (park.parked && host.unpark) await host.unpark(park.parked);
  return { error: result?.error || 'That screenshot could not be changed.' };
}

if (typeof module !== 'undefined') module.exports = { SHOT_UNDO_LABEL, runShotChoice };
