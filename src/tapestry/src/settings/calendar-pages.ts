// caps: none
// Tapestry (view): the Apple Calendar pages of the Personal settings, under Sources, built like the Pinterest boards
// pages: one row a calendar, each with its own page, and a last row "Add a calendar". A page has a password-type link
// field (it shows only "Link saved" once a link is set), one solid "Save link" button, a plain Remove, one line of
// help, and set-up steps only while no link is saved. The picture is the Next event card (not pinned on the phone).
// Saves go through tab.save({ calendarLinks }) and then plugin.calendar.restart(). The link is a secret: no text,
// notice or title on a page holds it.
// getCalendarPage(tab, values) -> the Apple Calendar sub-page of Sources
// drawCalendarBlock(tab, body) -> the calendar's line, link field and Save link, drawn on the Sources page itself
// Tested in Node: tapestry/test/settings/calendar-pages.test.js.
const { getCleanCalendarLinks } = require('../../../shuttle/src/look/calendar-links-setting.ts');
const {
  getLinksWithAdded,
  getLinksWithReplaced,
  getLinksWithout,
  getCalendarsText,
  getCalendarTitle,
  MAX_CALENDARS
} = require('../../../shuttle/src/look/calendar-links-edit.ts');
const { drawHint, drawSteps, drawBox, drawFieldRow, drawButtons } = require('./page-controls.ts');

const HELP_LINE = 'Read only. Loom asks Apple for your events while Obsidian is open, and nowhere else.';
const LINK_WARNING = 'Anyone who has this link can read the calendar.';
const NEW_ROW_TITLE = 'Add a calendar';
const CALENDAR_LINE = 'Your next events show on Home. Paste the link of a calendar you have shared.';
const HOW_LINE = 'How do I get the link?';
const SAVED_LINE = 'Link saved';
const REFRESH_FAILED_LINE = 'Link saved, but the calendar could not refresh yet.';
const REMOVE_REFRESH_FAILED_LINE = 'Link removed, but the calendar could not refresh yet.';
const NO_LINK_MESSAGE = 'Paste your Apple calendar link first.';
const SETUP_STEPS = [
  'Open Calendar on your iPhone or Mac and share the calendar as a Public Calendar.',
  'Copy the link that starts with webcal://.',
  'Paste it here and press Save link.'
];

/**
 * Saves the new list, then starts the calendar again so the card follows the links now saved. False only when the
 * write failed (tab.save has shown its own notice). When the write worked but the restart rejects, the links ARE
 * saved: the page keeps them, one honest notice says the refresh did not happen, and the result is true.
 */
async function saveLinks(tab: any, links: any[], refreshFailedLine: string = REFRESH_FAILED_LINE): Promise<boolean> {
  if ((await tab.save({ calendarLinks: links })) === false) return false;
  try {
    await tab.plugin.calendar.restart();
    return true;
  } catch (error) {
    console.error('Loom: calendar restart failed after a change', error);
    const { Notice } = require('obsidian'); // (loaded when a notice shows, so the row values load without Obsidian)
    new Notice(refreshFailedLine);
    return true;
  }
}

/** What pressing Save link does: the message to show ('' when the link was saved; null when the save failed). */
async function saveTyped(tab: any, index: number | null, typed: string): Promise<string | null> {
  const links = getCleanCalendarLinks(tab.plugin.settings.calendarLinks);
  if (!typed.trim()) return NO_LINK_MESSAGE;
  const edit = index === null ? getLinksWithAdded(links, typed) : getLinksWithReplaced(links, index, typed);
  if (edit.message) return edit.message;
  return (await saveLinks(tab, edit.links)) ? '' : null;
}

// (the Sources page draws again as soon as a link is saved: this holds the words Link saved for that next draw)
const justSaved = new WeakSet<object>();
const liveNotes = new WeakMap<object, any>(); // (each tab's newest status line: the old one is gone after a draw)

/**
 * The calendar's block on the Sources page: the line, the hidden link field, then one line with Save link and the
 * button that opens the three steps (side by side, never stacked), the status line and the steps under it. It saves
 * through the same save path as the Calendar page (saveTyped), and its messages are a status line.
 */
function drawCalendarBlock(tab: any, body: any): void {
  const links = getCleanCalendarLinks(tab.plugin.settings.calendarLinks);
  if (links.length >= MAX_CALENDARS) return;
  drawHint(body, CALENDAR_LINE);
  drawHint(body, LINK_WARNING);
  const field = drawFieldRow(drawBox(body), {
    label: 'Link',
    value: '',
    type: 'password',
    placeholder: 'webcal://',
    key: 'calendar-link',
    onChange: () => undefined
  });
  let note: any = null;
  const save = async () => {
    justSaved.add(tab); // (held only while the save runs: the draw it causes takes the flag)
    let message: string | null = '';
    let isDrawnAgain = false;
    try {
      message = await saveTyped(tab, null, String(field.value));
      isDrawnAgain = !justSaved.has(tab); // (the draw after the save took the flag and shows the words itself)
    } finally {
      justSaved.delete(tab); // (a save that throws, or a refusal, leaves nothing for the next draw)
    }
    if (message === null)
      liveNotes.get(tab)?.setText(''); // (failed: the draw may have said Link saved already)
    else if (!isDrawnAgain) note.setText(message || SAVED_LINE);
  };
  let steps: any = null;
  const toggle = () => {
    const isOpen = how.getAttribute('aria-expanded') === 'true';
    steps.empty();
    if (!isOpen) drawSteps(steps, SETUP_STEPS);
    how.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
  };
  const line = drawButtons(body, [
    { label: 'Save link', isSolid: true, key: 'calendar-save', onClick: save },
    { label: HOW_LINE, key: 'calendar-how', onClick: toggle }
  ]);
  const how = line.children[1];
  how.setAttribute('aria-expanded', 'false');
  note = drawHint(body, justSaved.delete(tab) ? SAVED_LINE : '');
  // (a status line: a screen reader hears the words when they are filled in)
  liveNotes.set(tab, note);
  note.setAttribute('role', 'status');
  note.setAttribute('aria-live', 'polite');
  steps = body.createDiv();
}

function drawCalendarPage(tab: any, body: any, index: number | null): void {
  const links = getCleanCalendarLinks(tab.plugin.settings.calendarLinks);
  const isSaved = index !== null && !!links[index];
  drawHint(body, HELP_LINE);
  drawHint(body, LINK_WARNING);
  if (!isSaved) drawSteps(body, SETUP_STEPS);
  const field = drawFieldRow(drawBox(body), {
    label: 'Link',
    value: '',
    type: 'password',
    placeholder: isSaved ? 'Link saved' : 'webcal://',
    key: 'calendar-link',
    onChange: () => undefined
  });
  // (the refusal sentence sits under the buttons, so the gap above them stays the mock's)
  let note: any = null;
  const buttons = [
    {
      label: 'Save link',
      isSolid: true,
      key: 'calendar-save',
      onClick: async () => {
        const message = await saveTyped(tab, index, String(field.value));
        if (message !== null) note.setText(message);
      }
    }
  ];
  if (isSaved)
    buttons.push({
      label: 'Remove',
      isSolid: false,
      key: 'calendar-remove',
      onClick: async () =>
        void (await saveLinks(tab, getLinksWithout(links, index as number), REMOVE_REFRESH_FAILED_LINE))
    });
  drawButtons(body, buttons);
  note = drawHint(body, '');
}

function getLinkPage(tab: any, entry: { link: string; name: string }, index: number | null) {
  const isNew = index === null;
  return {
    id: isNew ? 'calendar-new' : 'calendar-' + index,
    title: isNew ? NEW_ROW_TITLE : 'Calendar',
    rowTitle: isNew ? NEW_ROW_TITLE : getCalendarTitle(entry, index as number),
    getValue: () => (isNew ? '' : 'Link saved'),
    draw: (body) => drawCalendarPage(tab, body, index)
  };
}

function getCalendarPage(tab: any, values: any) {
  const links = getCleanCalendarLinks(tab.plugin.settings.calendarLinks);
  const rows = links.map((entry, index) => getLinkPage(tab, entry, index));
  if (links.length < MAX_CALENDARS) rows.push(getLinkPage(tab, { link: '', name: '' }, null));
  return {
    id: 'calendar',
    title: 'Apple Calendar',
    getValue: () => values.calendar,
    children: rows
  };
}

/** This source as one record: the Sources page loops over these (sources-pages.ts). */
const SOURCE_PAGE = {
  id: 'calendar',
  isOn: (plugin: any) => !!plugin.calendar,
  getPage: getCalendarPage,
  drawBlock: drawCalendarBlock,
  getFacts: () => ({}),
  getRowValue: (facts: any): string => getCalendarsText(getCleanCalendarLinks(facts.settings.calendarLinks))
};

if (typeof module !== 'undefined') module.exports = { getCalendarPage, drawCalendarBlock, SOURCE_PAGE };
