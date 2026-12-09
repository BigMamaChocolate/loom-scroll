// caps: none
// Tapestry (view): Work Home: the bullet capture. The points so far sit as a list under the box; click or arrow up to
// any earlier point to fix it, Tab / Shift+Tab to indent and outdent, Enter for the next point, then Save writes them
// into a Scratch note. What each key does is the Shuttle's (shuttle/src/home/points-edit.ts); this file only draws and
// listens.
import type { HomeRestPartState } from './home-view-state';
const { Notice } = require('obsidian');
const {
  getStartPoints,
  getPointsAfterKey,
  getSubPointInsert,
  getPointsSave
} = require('../../../shuttle/src/home/points-edit.ts');
const { saveScratchPoints, removeScratchPoints } = require('../../../shuttle/src/home/points-files.ts');
const { getFoldersOf } = require('../../../shuttle/src/look/folders-settings.ts');

const POINT_INDENT_REM = 1.6;

interface WorkHomePoints extends HomeRestPartState {}
class WorkHomePoints {
  // The Bullets button: open the editor. Words already in the box become the first point; points still being edited are
  // kept, so closing and opening again loses nothing.
  async openPoints() {
    if (!this.points || !getPointsSave(this.points)) {
      this.points = getStartPoints('', this.box.text); // (no template: one point, the box's words if any)
      this.input.value = '';
      this.box.setText('');
      this.box.setMode(null);
      this.syncBox();
    }
    const blank = this.points.findIndex((point) => !point.text.trim());
    this.pointAt = blank < 0 ? this.points.length - 1 : blank;
    this.box.setDrop({ kind: 'points' });
    this.reveal();
    this.drawDrop();
  }

  // What sits under the box while bullets are in play: the editor, or the line saying they were saved.
  drawPointsDrop(element, drop) {
    if (drop.kind === 'points') this.drawPoints(element);
    else this.drawPointsSaved(element, drop);
  }

  drawPoints(element) {
    const box = element.createEl('section', { cls: 'wh-results wh-points', attr: { 'aria-label': 'Bullet capture' } });
    box.createDiv({ cls: 'wh-label', text: 'Bullets · into Scratch' });
    const list = box.createDiv({ cls: 'wh-points-list', attr: { role: 'list' } });
    this.pointInputs = this.points.map((point, index) => this.drawPoint(list, point, index));
    box.createDiv({
      cls: 'wh-results-keys',
      text: 'Enter next point · Tab indents · Shift+Tab outdents · Up and Down step between points · click to fix one'
    });
    const acts = box.createDiv({ cls: 'wh-actions' });
    this.makeHomeButton(acts, { label: 'Save to Scratch', style: 'paper' }, () => this.savePoints());
    this.makeHomeButton(acts, { label: 'Add sub-point', style: 'line' }, () => this.addSubPoint());
    this.makeHomeButton(acts, { label: 'Discard', style: 'line' }, () => this.discardPoints());
    const target = this.pointInputs[Math.min(this.pointAt, this.pointInputs.length - 1)];
    if (target) target.focus();
  }

  drawPoint(list, point, index) {
    const row = list.createDiv({ cls: 'wh-point', attr: { role: 'listitem' } });
    row.style.marginLeft = point.depth * POINT_INDENT_REM + 'rem';
    row.createSpan({ cls: 'wh-point-dot', text: point.depth ? '–' : '•', attr: { 'aria-hidden': 'true' } });
    const field = row.createEl('input', {
      cls: 'wh-point-input',
      attr: { type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': `Point ${index + 1}` }
    });
    field.value = point.text;
    this.registerDomEvent(field, 'input', () => {
      this.points[index] = { text: field.value, depth: this.points[index].depth };
    });
    this.registerDomEvent(field, 'focus', () => {
      this.pointAt = index;
    });
    this.registerDomEvent(field, 'keydown', (event) => this.onPointKey(event, index));
    return field;
  }

  // Keys inside a point. Nothing is global: these only run while a point has focus.
  onPointKey(event, index) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = this.pointInputs[index + (event.key === 'ArrowUp' ? -1 : 1)];
      if (next) next.focus();
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.savePoints();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.input.focus();
    } else {
      const change = getPointsAfterKey(this.points, index, event.shiftKey ? 'Shift+' + event.key : event.key);
      if (!change) return;
      event.preventDefault();
      this.changePoints(change);
    }
  }

  // A new list: draw it again with the focus on the point that was asked for.
  changePoints(change) {
    this.points = change.points;
    this.pointAt = change.focus;
    this.drawDrop();
  }

  // A sub-point under the point being edited, then focus it.
  addSubPoint() {
    const change = getSubPointInsert(this.points, Math.min(this.pointAt, this.points.length - 1));
    if (change) this.changePoints(change);
  }

  async savePoints() {
    const save = getPointsSave(this.points);
    if (!save) {
      new Notice('Write a point first.');
      return;
    }
    try {
      const folder = getFoldersOf(this.plugin && this.plugin.settings).scratch;
      const path = await saveScratchPoints(this.app, save.text, { folder });
      this.savedPoints = save.points;
      this.points = null;
      this.box.setDrop({ kind: 'points-saved', path, count: save.points.length });
    } catch (error) {
      this.box.setDrop({
        kind: 'trouble',
        message: 'Could not save that: ' + (error && error.message ? error.message : error)
      });
    }
    this.drawDrop();
  }

  discardPoints() {
    this.points = null;
    this.box.setDrop(null);
    this.drawDrop();
    this.input.focus();
  }

  drawPointsSaved(element, saved) {
    const sec = element.createEl('section', {
      cls: 'wh-parked',
      attr: { 'aria-label': 'Saved', 'aria-live': 'polite' }
    });
    sec.createSpan({ cls: 'wh-parked-text', text: 'Saved.' });
    this.makeHomeButton(sec, { label: 'Undo', style: 'line' }, () => this.undoPoints(saved));
    this.makeHomeButton(sec, { label: 'New bullets', style: 'line' }, () => this.startFreshPoints());
    sec.createSpan({
      cls: 'wh-parked-where',
      text: `${saved.count} ${saved.count === 1 ? 'point' : 'points'} in ${saved.path}. No task was made.`
    });
  }

  // Undo takes the Scratch file back and puts the points in the editor again.
  async undoPoints(saved) {
    try {
      await removeScratchPoints(this.app, saved.path);
    } catch (error) {
      new Notice('Could not take that back: ' + (error && error.message ? error.message : error));
      return;
    }
    this.points = this.savedPoints;
    this.pointAt = this.points.length - 1;
    this.box.setDrop({ kind: 'points' });
    this.drawDrop();
  }

  startFreshPoints() {
    this.points = null;
    this.openPoints();
  }
}

if (typeof module !== 'undefined') module.exports = { WorkHomePoints };
