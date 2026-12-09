// caps: none
// Tapestry (view): Work Assistant settings: the picture placement editor. The whole picture with a marker on what must
// stay in view (drag it, click, or use the arrow keys), and two live crops, one wide and one tall, that show what the
// feed will draw.
const { Modal } = require('obsidian');
const { showPicture } = require('../home/home-picture-wait.ts');
const { getPointInBox, getNudgedPoint } = require('../../../shuttle/src/look/picture-placement.ts');

const MIDDLE = { x: 50, y: 50 };
const STEP = 1;
const STEP_SHIFT = 5;
const ZOOM_MIN = 100;
const ZOOM_MAX = 300;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

class PlacementEditor extends Modal {
  /** @param {any} app @param {{path: string, url: string, point: {x: number, y: number} | null,
   * onSave: (point: {x: number, y: number}) => void, onReset: () => void}} options */
  constructor(app, options) {
    super(app);
    this.options = options;
    this.point = options.point || MIDDLE;
    this.zoom = (options.point && options.point.zoom) || ZOOM_MIN;
    this.isDragging = false;
  }

  onOpen() {
    const { contentEl, titleEl, options } = this;
    titleEl.setText('Place picture');
    contentEl.addClass('wh-place');
    contentEl.createDiv({
      cls: 'wh-place-note',
      text:
        'Move the marker onto the part of the picture that must stay in view. A picture that already fits its frame ' +
        'has no room to move: zoom in to get some. ' +
        options.path
    });
    const body = contentEl.createDiv({ cls: 'wh-place-body' });
    const stage = body.createDiv({
      cls: 'wh-place-stage',
      attr: {
        tabindex: '0',
        role: 'application',
        'aria-label': 'Picture. Drag the marker, or use the arrow keys. Shift moves it further.'
      }
    });
    const full = stage.createEl('img', { cls: 'wh-place-full', attr: { alt: '', draggable: 'false' } });
    showPicture(full, options.url, { owner: this, shouldListen: true });
    this.marker = stage.createDiv({ cls: 'wh-place-marker', attr: { 'aria-hidden': 'true' } });
    const crops = body.createDiv({ cls: 'wh-place-crops' });
    this.crops = [
      this.drawCrop(crops, 'wh-place-wide', 'Wide cards and the banner'),
      this.drawCrop(crops, 'wh-place-tall', 'Tall cards')
    ];
    this.drawZoom(contentEl);
    this.caption = contentEl.createDiv({ cls: 'wh-place-caption' });
    this.bindStage(stage);
    this.drawButtons(contentEl);
    this.showPoint();
    stage.focus();
  }

  drawZoom(parent) {
    const row = parent.createDiv({ cls: 'wh-place-zoom' });
    row.createSpan({ text: 'Zoom' });
    const slider = row.createEl('input', {
      attr: { type: 'range', min: String(ZOOM_MIN), max: String(ZOOM_MAX), step: '1', value: String(this.zoom) }
    });
    slider.addEventListener('input', () => {
      this.zoom = Number(slider.value);
      this.showPoint();
    });
  }

  drawCrop(parent, shape, label) {
    const box = parent.createDiv({ cls: 'wh-place-crop ' + shape });
    const frame = box.createDiv({ cls: 'wh-place-crop-frame' });
    const picture = frame.createEl('img', {
      cls: 'wh-place-crop-img',
      attr: { alt: '' }
    });
    showPicture(picture, this.options.url, { owner: this, shouldListen: true });
    box.createDiv({ cls: 'wh-place-crop-label', text: label });
    return picture;
  }

  bindStage(stage) {
    const place = (event) => {
      this.point = getPointInBox(stage.getBoundingClientRect(), event.clientX, event.clientY);
      this.showPoint();
    };
    stage.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.isDragging = true;
      if (stage.setPointerCapture && event.pointerId !== undefined) stage.setPointerCapture(event.pointerId);
      place(event);
    });
    stage.addEventListener('pointermove', (event) => {
      if (this.isDragging) place(event);
    });
    const stop = () => {
      this.isDragging = false;
    };
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
    stage.addEventListener('keydown', (event) => {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      const step = event.shiftKey ? STEP_SHIFT : STEP;
      this.point = getNudgedPoint(this.point, arrow[0] * step, arrow[1] * step);
      this.showPoint();
    });
  }

  drawButtons(parent) {
    const row = parent.createDiv({ cls: 'wh-place-buttons' });
    const save = row.createEl('button', { cls: 'mod-cta', text: 'Save', attr: { type: 'button' } });
    save.addEventListener('click', () => {
      this.options.onSave(this.zoom > ZOOM_MIN ? { ...this.point, zoom: this.zoom } : this.point);
      this.close();
    });
    this.drawCentre(row);
    const reset = row.createEl('button', { text: 'Back to automatic', attr: { type: 'button' } });
    reset.addEventListener('click', () => {
      this.options.onReset();
      this.close();
    });
  }

  drawCentre(row) {
    const centre = row.createEl('button', { text: 'Centre', attr: { type: 'button' } });
    centre.addEventListener('click', () => {
      this.point = MIDDLE;
      this.showPoint();
    });
  }

  // the marker and both crops follow the point
  showPoint() {
    const across = this.point.x + '%',
      down = this.point.y + '%';
    Object.assign(this.marker.style, { left: across, top: down });
    const held = across + ' ' + down;
    for (const crop of this.crops) {
      Object.assign(crop.style, { objectPosition: held, transformOrigin: held, scale: String(this.zoom / ZOOM_MIN) });
    }
    this.caption.setText('Held ' + across + ' across and ' + down + ' down, zoom ' + this.zoom + '%.');
  }
}

if (typeof module !== 'undefined') module.exports = { PlacementEditor };
