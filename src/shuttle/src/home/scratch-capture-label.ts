// caps: none
// Shuttle (mapping): the label a phone capture carries (picked on the phone, saved in the capture's own file) is put on
// its thought when the PC folds the capture onto the Scratch page. It goes through the page files' own label calls, so
// the thought is written in its labelled form (tag, Todo checkbox, ticked state) and sent on to intake exactly as if
// it had been labelled on the PC. A capture with no label changes nothing. Applying it twice is harmless (a retry
// after a drain that stopped). Tested in Node (test/home/scratch-capture-label.test.js).
const { getThoughts } = require('../../../bolts/src/scratch-page/scratch-page.js');
const { TODO_TAG } = require('../../../bolts/src/scratch-page/scratch-label.js');

type Mark = { label: string | null; isDone: boolean | null };
type Failure = { ok: false; error: string };
type Done = { ok: true };
type Place = { day: number; thought: number };
type PageFiles = {
  readScratchPage: () => Promise<{ ok: true; page: any } | Failure>;
  setThoughtLabel: (place: Place, label: string | null) => Promise<Done | Failure>;
  setThoughtDone: (place: Place, isDone: boolean) => Promise<Done | Failure>;
};

/** @returns where the thought folded in from this capture file sits on the page, or null */
function findCapturePlace(page: any, captureName: string): Place | null {
  for (let day = 0; day < page.days.length; day++) {
    const thought = getThoughts(page.days[day]).findIndex(
      (each: any) => each.stamp && each.stamp.captureName === captureName
    );
    if (thought >= 0) return { day, thought };
  }
  return null;
}

/**
 * @param files the page files (makeScratchPageFiles) with the engine hand-over, so the label sends the thought on
 * @param captureName the capture file's name (the thought's stamp holds it)
 * @param mark the label saved in the capture (null label: nothing to do) and a Todo's ticked state
 */
async function applyCaptureMark(files: PageFiles, captureName: string, mark: Mark): Promise<Done | Failure> {
  if (!mark.label) return { ok: true };
  const read = await files.readScratchPage();
  if (!read.ok) return read;
  const place = findCapturePlace(read.page, captureName);
  if (!place) return { ok: false, error: 'That capture is not on the page' };
  const labelled = await files.setThoughtLabel(place, mark.label);
  if (!labelled.ok || mark.label !== TODO_TAG || mark.isDone !== true) return labelled;
  return files.setThoughtDone(place, true);
}

if (typeof module !== 'undefined') module.exports = { applyCaptureMark, findCapturePlace };
