// caps: none
// Tapestry (view): Work Home, Look 2: an empty card. Its one calm line says what fills it and, on a few cards, one
// button makes the note. The words are the empty-hint bolt's; the approved mock is
// design-pack/intake/empty-card-hint.html. A card with no hint says "Nothing here today". The wiring (plugin.home)
// picks the words: while the model behind a card cannot be reached, the card says Ollama is not running
// (home-wire-core.ts).
// Mixed into the Home view with the other home-* classes. Tested in Node: tapestry/test/home/home-look-empty.test.js.
import type { HomeLookPartState } from './home-view-state';
const { getEmptyHint } = require('../../../shuttle/src/home/empty-hint-words.ts');
const { getShowMeHow } = require('../../../shuttle/src/home/sample-show-how.ts');
const { getEmptyLine } = require('./home-look-empty-line.ts');
const { canWearArt, getLabelKind, getPartShape } = require('./home-card-language.ts');
const {
  addSeatFilled,
  getHintWithoutSample,
  getSeatLabel,
  isSampleKept
} = require('../../../shuttle/src/home/sample-seats.ts');

const { setAct } = require('./home-acts.ts');
const { drawAddPlus } = require('../art/look-add-plus.ts');
const { drawSvgInto } = require('../art/svg-nodes.ts');
const { watchAddOutline } = require('./home-look-add-outline.ts');

const SAMPLE_PILL = 'Sample';
const ADD_PROJECT_WORDS = 'Add more projects';

interface WorkHomeLookEmpty extends HomeLookPartState {}
class WorkHomeLookEmpty {
  // The words of an empty card (the wiring's, or on the harness page the usual words). A seat that has held a real card
  // shows no sample any more: it speaks as it did before samples existed (settings.sampleSeatsFilled).
  getEmptyHintOf(label: string) {
    const home = this.plugin?.home,
      hint = home && home.emptyHintOf ? home.emptyHintOf(label) : getEmptyHint(label);
    return hint?.sample && !isSampleKept(this.plugin?.settings?.sampleSeatsFilled, label)
      ? getHintWithoutSample(hint)
      : hint;
  }

  // Whether an empty card of this label offers a button, says it stays (the AI-Off tag cards' "Needs a #tag tag") or
  // shows a sample: a row of such cards stays (home-look-empty-rows.ts; a sample is the named exception to "an empty
  // seat gives way", user 2026-11-18).
  hasEmptyAction(label: string): boolean {
    const hint = this.getEmptyHintOf(label);
    return !!(hint?.button || hint?.stays || hint?.sample);
  }

  // Whether an empty card of this label has a button (the phone hides one that has none, a sample or not; the desktop
  // keeps a sample seat: hasEmptyAction).
  hasEmptyButton(label: string): boolean {
    const hint = this.getEmptyHintOf(label);
    return !!(hint?.button || this.getShowMeHowOf(label, hint));
  }

  // Whether the Art behind an empty seat stays: always, except under a sample whose kind may not wear a picture
  // (card language: Asks have colour and no picture).
  isEmptyArtKept(part, label: string): boolean {
    if (!this.getEmptyHintOf(label)?.sample) return true;
    const shape = getPartShape(part.rect || { w: 0, h: 0 }, 0, this.isPhoneHero() ? 'phone' : 'desktop');
    return canWearArt({ kind: getLabelKind(label), shape, isStandIn: true });
  }

  // A real card, zone or cover drawn into a seat: that seat's sample is gone for good (settings.sampleSeatsFilled,
  // saved with the settings the first time only).
  recordSeatFilled(source, card?) {
    const label = getSeatLabel(source, card),
      settings = this.plugin?.settings;
    if (!label || !settings) return;
    const next = addSeatFilled(settings.sampleSeatsFilled, label);
    if (next === settings.sampleSeatsFilled) return;
    settings.sampleSeatsFilled = next;
    this.plugin.saveSettings?.();
  }

  // An empty card seat: its Art if it keeps one, then the empty card.
  drawLookEmptySeat(slot, part, label: string) {
    if (part.art && this.isEmptyArtKept(part, label)) this.drawLookArt(slot, part.art.cardId);
    this.drawLookEmpty(slot, part, label);
  }

  drawLookEmpty(slot, part, label: string) {
    const hint = this.getEmptyHintOf(label),
      body = this.makeLookText({
        el: slot,
        kind: label,
        title: hint?.sample ?? '',
        text: hint?.sample ? hint.line : getEmptyLine(hint),
        id: part.id
      });
    if (hint?.sample) this.drawSampleNotes(body);
    if (hint?.stays) body.addClass('wh-l2-needs'); // (AI Off: "Needs a #tag tag", muted: home-look.css)
    this.drawEmptyButtons(body, hint, this.getShowMeHowOf(label, hint));
  }

  // The card's own button, then "Show me how" when a tutorial fills the card. One filled button, at most one outlined:
  // "Show me how" is filled when it is alone and outlined beside the card's own button.
  drawEmptyButtons(body, hint, how) {
    if (!hint?.button && !how) return;
    const acts = body.createDiv({ cls: how ? 'wh-actions wh-push wh-l2-show-how' : 'wh-actions wh-push' });
    if (hint?.button) {
      const { kind } = hint.button;
      this.makeHomeButton(
        acts,
        { label: hint.button.label, style: 'solid' },
        { do: 'actMakeHintNote', args: { kind } }
      );
    }
    if (!how) return;
    const style = hint?.button ? 'line' : 'solid';
    this.makeHomeButton(acts, { label: how.label, style }, { do: 'actShowMeHow', args: { tutorial: how.tutorial } });
  }

  // The "Show me how" button of a Sample card a tutorial fills (shuttle sample-show-how.ts); null when it has none.
  getShowMeHowOf(label: string, hint) {
    return getShowMeHow(hint, label, (tutorialId) => !!this.plugin?.tutorials?.hasNote(tutorialId));
  }

  // "Show me how": the tutorial's note opens in Home's tab (Back returns).
  actShowMeHow(args: { tutorial: string }) {
    const path = this.plugin?.tutorials?.getPathOf(args.tutorial);
    if (path) this.openFile({ path }, false);
  }

  // A sample card (a made-up example as its title, nothing written to the vault): the label, the example, then
  // today's fill line (the card's text; a card with no fill line has none). The word "Sample" is a stamp over the
  // card's top right corner (home-look-samples.css: absolute, out of the card's flow, takes no click), so a sample
  // lays out like a real card. The hint's button, if any, is drawn after.
  drawSampleNotes(body) {
    body.addClass('wh-l2-sample');
    const pill = body.createSpan({ cls: 'wh-chip wh-sample-pill', text: SAMPLE_PILL });
    body.querySelector?.('.wh-card-head')?.after?.(pill);
  }

  // The dotted card that ends the Projects row while it holds fewer than four projects: the whole card is one button
  // (so a tap, a click, Enter or Space all start a new project, the way the empty Projects card's button does:
  // actMakeHintNote). Its words sit where a project cover's title sits.
  drawLookAddProject(slot) {
    const button = slot.createEl('button', { cls: 'wh-l2-add-project', attr: { type: 'button' } });
    // the plus fills the room above the words (css centres it, 20 px clear): the hint that a tap makes a project
    drawSvgInto(button.createDiv({ cls: 'wh-l2-add-plus', attr: { 'aria-hidden': 'true' } }), drawAddPlus());
    const words = button.createDiv({ cls: 'wh-l2-add-words' });
    words.createDiv({ cls: 'wh-card-title', text: ADD_PROJECT_WORDS });
    words.createDiv({ cls: 'wh-chip', attr: { 'aria-hidden': 'true' } }); // (holds the line a cover's chip takes)
    setAct(button, 'click', { do: 'actMakeHintNote', args: { kind: 'project' } });
    slot.setAttribute('data-add-project', 'true');
    watchAddOutline(slot); // (the dotted edge, drawn to the card's own corners once the layout has shaped it)
    slot.parentElement?.classList.add('wh-l2-covers'); // (the stage is marked: css reads it, no :has)
  }

  actMakeHintNote(args: { kind: string }) {
    this.plugin.makeHintNote?.(args.kind);
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomeLookEmpty };
