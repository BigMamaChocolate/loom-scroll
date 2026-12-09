// caps: none
// Tapestry (view): the AI section of the settings, drawn with the page controls the other pages use (a choice row,
// field rows, one Test button, hint lines). The rows and their words come from the shuttle view model ai-settings.ts;
// deps hands in { get, set, isPhone, getClient(choice) } so this file requires no bolt. The key box is always empty
// (it only says "Key saved"), and nothing here prints a key.
// The section is drawn once, with one slot for every row any choice can show. A change of choice (or of a box) shows,
// hides or refills slots and never empties the section, so an open list, typed text and focus are never lost, and
// nothing is held back. The model list fills its row when it arrives. The model list is asked of the service when a key
// (or an address) is there.
// drawAiSection(containerEl, deps) -> the section's element; getAiPage(plugin) -> the "AI" settings page
// Tested in Node: tapestry/test/settings/ai-section.test.js.
const {
  getAiRows,
  getTestWords,
  getTestBlocker,
  getAiDeps,
  getAiChoiceText,
  getIsPersonal,
  AI_PERSONAL_LINES,
  AI_SLOTS,
  AI_LOADING_WORDS,
  AI_STOP_LABEL
} = require('../../../shuttle/src/view-models/ai-settings.ts');
const { drawHint, drawSteps, drawBox, drawFieldRow, drawChoiceRow, drawButtons } = require('./page-controls.ts');
const { setChoiceOptions } = require('./page-controls.ts');

const FIELD_PATCHES: Record<string, (text: string) => object> = {
  'ai-anthropic-key': (text) => ({ anthropic: { key: text } }),
  'ai-anthropic-model': (text) => ({ anthropic: { model: text } }),
  'ai-other-address': (text) => ({ other: { address: text } }),
  'ai-other-key': (text) => ({ other: { key: text } }),
  'ai-other-model': (text) => ({ other: { model: text } }),
  'ai-local-model': (text) => ({ local: { model: text } })
};
const SECRET_KEYS = ['ai-anthropic-key', 'ai-other-key'];
const MODEL_KEYS = ['ai-anthropic-model', 'ai-other-model', 'ai-local-model'];
const WAITING_WORDS = 'Asking…';
const BOX_OF_KIND: Record<string, string> = { choice: 'choice', field: 'fields', model: 'models' };

type Deps = {
  get: () => any;
  set: (patch: object) => any;
  isPhone: boolean;
  hint?: string;
  onChoice?: () => void;
  lines?: Partial<Record<string, string>>;
  getClient: (choice: string) => {
    models: () => Promise<string[]>;
    test: (control?: { onLoading: () => void; stopped: Promise<void> }) => Promise<boolean | string>;
  } | null;
};
type Change = (slot: Slot, text: string) => void;
type Commits = Array<() => void>;
// what a slot needs to draw itself: where, the frames rows share, and who to tell about a change
// commits: saves a slot asks for during a fill; the section runs them once the fill is over
type Place = { parent: any; boxes: Boxes; onChange: Change; commits: Commits };

// does the chosen service have what it needs to be asked for its models (a key, or for Other an address too)
function getCanAskModels(value: any): boolean {
  if (value.choice === 'local') return true;
  if (value.choice === 'anthropic') return !!value.anthropic.key;
  if (value.choice === 'other') return !!(value.other.address && value.other.key);
  return false;
}

function getIsFocused(element: any): boolean {
  return typeof document !== 'undefined' && (document as any).activeElement === element;
}

function setShown(element: any, isShown: boolean): void {
  Object.assign(element.style, { display: isShown ? '' : 'none' });
}

function setTextIf(element: any, text: string): void {
  const shown = element.textContent !== undefined ? element.textContent : element.text;
  if (shown !== text) element.setText(text);
}

/** The frames rows share (the choice, the boxes the person types in, the Model row); one element each, made once. */
class Boxes {
  private readonly made: Record<string, any> = {};
  getFor(name: string, parent: any): any {
    if (!this.made[name]) this.made[name] = drawBox(parent);
    return this.made[name];
  }
  /** a frame shows while any row in it shows */
  update(slots: Slot[]): void {
    for (const name of Object.keys(this.made)) {
      const mates = slots.filter((slot) => slot.boxName === name);
      setShown(
        this.made[name],
        mates.some((slot) => slot.isShown)
      );
    }
  }
}

/** One row's place on the page: drawn once, then shown, hidden or refilled. */
abstract class Slot {
  wrap: any = null;
  isShown = true;
  readonly boxName: string;
  readonly extras: any[] = [];
  readonly key: string;
  readonly kind: string;
  constructor(key: string, kind: string) {
    this.key = key;
    this.kind = kind;
    this.boxName = BOX_OF_KIND[kind] || '';
  }
  draw(place: Place, row: any): void {
    this.wrap = this.makeWrap(place, row);
  }
  protected abstract makeWrap(place: Place, row: any): any;
  show(isShown: boolean): void {
    this.isShown = isShown;
    setShown(this.wrap, isShown);
    for (const extra of this.extras) setShown(extra, isShown);
  }
  abstract fill(row: any): void;
}

class HintSlot extends Slot {
  protected makeWrap(place: Place): any {
    return drawHint(place.parent, '');
  }
  fill(row: any): void {
    setTextIf(this.wrap, row.text);
  }
}

class StepsSlot extends Slot {
  private seen = '';
  protected makeWrap(place: Place): any {
    return drawSteps(place.parent, []);
  }
  fill(row: any): void {
    const joined = row.lines.join('\n');
    if (this.seen === joined) return;
    this.wrap.empty();
    for (const line of row.lines) this.wrap.createEl('li', { text: line });
    this.seen = joined;
  }
}

class LinkSlot extends Slot {
  private anchor: any = null;
  protected makeWrap(place: Place): any {
    const wrap = drawHint(place.parent, '');
    this.anchor = wrap.createEl('a', { text: '', attr: { href: '', target: '_blank', rel: 'noopener' } });
    return wrap;
  }
  fill(row: any): void {
    setTextIf(this.anchor, row.text);
    this.anchor.setAttr('href', row.href);
  }
}

class ChoiceSlot extends Slot {
  control: any = null;
  protected makeWrap(place: Place, row: any): any {
    const box = place.boxes.getFor(this.boxName, place.parent);
    const spec = { label: row.label, choices: row.options, value: row.value, key: row.key };
    this.control = drawChoiceRow(box, { ...spec, onChange: (picked: string) => place.onChange(this, picked) });
    return this.control.parentElement;
  }
  fill(row: any): void {
    // the list follows the row: a phone with Ollama saved lists a greyed "Pick an AI" first, so the box is never blank
    if (row.options) setChoiceOptions(this.control, row.options);
    if (this.control.value !== row.value) this.control.value = row.value;
  }
}

class FieldSlot extends Slot {
  control: any = null;
  lastValue = ''; // what the box last held from the setting: text typed and not yet saved differs from it
  protected makeWrap(place: Place, row: any): any {
    const box = place.boxes.getFor(this.boxName, place.parent);
    this.control = drawFieldRow(box, {
      label: row.label,
      value: row.value || '',
      key: row.key,
      type: row.isSecret ? 'password' : 'text',
      placeholder: row.placeholder || (row.kind === 'model' ? 'Model name' : ''),
      onChange: (text: string) => place.onChange(this, text)
    });
    this.lastValue = row.value || '';
    return this.control.parentElement;
  }
  fill(row: any): void {
    this.control.setAttr('placeholder', row.placeholder || (row.kind === 'model' ? 'Model name' : ''));
    // a box is written only when the setting changed under it; text typed and not yet saved is left alone
    if (!row.isSecret && row.value !== this.lastValue && !getIsFocused(this.control)) {
      this.control.value = row.value || '';
      this.lastValue = row.value || '';
    }
  }
}

/** A Model row is a text box until the service's list arrives, then a list; it swaps its one control, nothing else. */
class ModelSlot extends FieldSlot {
  private isList = false;
  private seenNames = '';
  private place: Place | null = null;
  protected makeWrap(place: Place, row: any): any {
    this.place = place;
    return super.makeWrap(place, row);
  }
  fill(row: any): void {
    if (row.hasList) this.fillAsList(row);
    else if (this.isList) this.toTextBox(row);
    else super.fill(row);
  }
  private swapControl(make: () => any): void {
    const wasFocused = getIsFocused(this.control);
    this.control.remove();
    this.control = make();
    if (wasFocused) this.control.focus();
  }
  private fillAsList(row: any): void {
    let names: string[] = row.names;
    let value: string = row.value;
    if (!this.isList) {
      const typed = this.control.value.trim();
      this.swapControl(() => this.makeSelect(row.key));
      this.isList = true;
      this.seenNames = '';
      if (typed && typed !== this.lastValue) {
        // words typed and not yet saved become the chosen model, so the list does not lose them
        value = typed;
        if (!names.includes(value)) names = [value, ...names];
        this.place?.commits.push(() => this.place?.onChange(this, typed));
      }
    }
    this.showNames(names, value);
    this.lastValue = value;
  }
  private showNames(names: string[], value: string): void {
    const joined = names.join('\n');
    if (this.seenNames !== joined) {
      this.control.empty();
      for (const name of names) this.control.createEl('option', { text: name, attr: { value: name } });
      this.seenNames = joined;
    }
    if (this.control.value !== value) this.control.value = value;
  }
  private makeSelect(key: string): any {
    const select = this.wrap.createEl('select', { cls: 'wh-pg-field', attr: { 'aria-label': 'Model', 'data-k': key } });
    select.addEventListener('change', () => this.place?.onChange(this, select.value));
    return select;
  }
  private toTextBox(row: any): void {
    this.swapControl(() => {
      const input = this.wrap.createEl('input', {
        cls: 'wh-pg-field',
        attr: { type: 'text', placeholder: row.placeholder || 'Model name', 'aria-label': 'Model', 'data-k': row.key }
      });
      input.addEventListener('change', () => this.place?.onChange(this, input.value));
      return input;
    });
    this.control.value = row.value || '';
    this.isList = false;
    this.lastValue = row.value || '';
  }
}

/** The Test button, its answer line (a polite live region) and the Stop button that shows beside the loading line. */
class TestSlot extends Slot {
  result: any = null;
  stopLine: any = null;
  private readonly handlers: { run: () => void; stop: () => void };
  constructor(key: string, handlers: { run: () => void; stop: () => void }) {
    super(key, 'button');
    this.handlers = handlers;
  }
  protected makeWrap(place: Place): any {
    const line = drawButtons(place.parent, [
      { label: 'Test', key: 'ai-test', isSolid: true, onClick: this.handlers.run }
    ]);
    this.result = drawHint(place.parent, '');
    this.result.setAttr('aria-live', 'polite'); // a screen reader says the Test answer when it lands
    this.result.setAttr('role', 'status');
    this.stopLine = drawButtons(place.parent, [{ label: AI_STOP_LABEL, key: 'ai-stop', onClick: this.handlers.stop }]);
    setShown(this.stopLine, false);
    this.extras.push(this.result);
    return line;
  }
  fill(): void {
    // nothing to refill: its words come from a Test run
  }
  showStop(isShown: boolean): void {
    setShown(this.stopLine, isShown);
  }
}

const SLOT_CLASSES: Record<string, new (key: string, kind: string) => Slot> = {
  hint: HintSlot,
  steps: StepsSlot,
  link: LinkSlot,
  choice: ChoiceSlot,
  field: FieldSlot,
  model: ModelSlot
};

/** One drawn AI section: its slots, the models each service listed, and the Test run in flight. */
class AiSection {
  readonly element: any;
  private readonly slots: Slot[] = [];
  private readonly boxes = new Boxes();
  private readonly commits: Commits = [];
  private readonly models: Record<string, string[] | null> = {};
  private readonly asked: Record<string, number> = {};
  private readonly isPersonal: boolean;
  private testSlot: TestSlot | null = null;
  private testRun = 0;
  private stopWaiting: () => void = () => undefined;

  private readonly deps: Deps;

  constructor(containerEl: any, deps: Deps) {
    this.deps = deps;
    this.element = containerEl.createDiv({ cls: 'wh-ai-section' });
    this.isPersonal = getIsPersonal(deps.lines);
    this.build();
    this.update();
    this.loadModels();
  }

  private getContext() {
    return {
      isPhone: this.deps.isPhone,
      models: this.models[this.deps.get().choice] || null,
      hint: this.deps.hint,
      lines: this.deps.lines
    };
  }

  // the slots: every row any choice can show, once, in the page's order
  private build(): void {
    const prototypes: Record<string, any> = {};
    for (const choice of ['off', 'local', 'anthropic', 'other'])
      for (const row of getAiRows({ ...this.deps.get(), choice }, this.getContext()))
        prototypes[row.key] = prototypes[row.key] || row;
    const onChange: Change = (slot, text) => this.change(slot, text);
    const place: Place = { parent: this.element, boxes: this.boxes, onChange, commits: this.commits };
    for (const spec of AI_SLOTS) {
      if (!prototypes[spec.key]) continue;
      const slot = this.makeSlot(spec);
      slot.draw(place, prototypes[spec.key]);
      this.slots.push(slot);
    }
  }

  private makeSlot(spec: { key: string; kind: string }): Slot {
    if (spec.kind !== 'button') return new SLOT_CLASSES[spec.kind](spec.key, spec.kind);
    this.testSlot = new TestSlot(spec.key, { run: () => this.runTest(), stop: () => this.clearTest() });
    return this.testSlot;
  }

  private update(): void {
    const byKey: Record<string, any> = {};
    for (const row of getAiRows(this.deps.get(), this.getContext())) byKey[row.key] = row;
    for (const slot of this.slots) {
      slot.show(!!byKey[slot.key]);
      if (byKey[slot.key]) slot.fill(byKey[slot.key]);
    }
    this.boxes.update(this.slots);
    for (const commit of this.commits.splice(0)) commit();
  }

  // a Test answer is about one key, address, model and choice: a change of any makes it old
  private clearTest(): void {
    this.testRun++;
    this.stopWaiting();
    if (!this.testSlot) return;
    this.testSlot.result.setText('');
    this.testSlot.showStop(false);
  }

  private async loadModels(): Promise<void> {
    const value = this.deps.get();
    const { choice } = value;
    const client = this.deps.getClient(choice);
    if (!client || !getCanAskModels(value)) return;
    const mine = (this.asked[choice] = (this.asked[choice] || 0) + 1);
    let names: string[] | null = null;
    try {
      names = await client.models();
    } catch (error) {
      names = null;
    }
    if (mine !== this.asked[choice]) return; // a newer ask for this service is the current one
    this.models[choice] = names;
    this.update();
  }

  private async runTest(): Promise<void> {
    const client = this.deps.getClient(this.deps.get().choice);
    const test = this.testSlot;
    if (!client || !test) return;
    const blocker = getTestBlocker(this.deps.get());
    if (blocker) return test.result.setText(blocker);
    const mine = ++this.testRun;
    const stopped = new Promise<void>((resolve) => (this.stopWaiting = resolve));
    test.result.setText(WAITING_WORDS);
    const onLoading = (): void => {
      if (mine !== this.testRun) return;
      test.result.setText(AI_LOADING_WORDS);
      test.showStop(true);
    };
    let failure: any = null;
    let result: unknown = null;
    try {
      result = await client.test({ onLoading, stopped });
    } catch (error) {
      failure = error || {};
    }
    if (mine !== this.testRun) return; // stopped, or the key, address, model or choice changed meanwhile
    test.showStop(false);
    test.result.setText(getTestWords(failure, result));
  }

  private change(slot: Slot, text: string): void {
    if (slot.key === 'ai-choice') {
      this.deps.set({ choice: text });
      if (this.deps.onChoice) this.deps.onChoice();
      this.clearTest();
      this.update();
      this.loadModels();
      return;
    }
    const field = slot as FieldSlot;
    const isSecret = SECRET_KEYS.includes(slot.key);
    if (isSecret && !text.trim()) return; // an empty key box means "leave the saved key"
    this.deps.set(FIELD_PATCHES[slot.key](text.trim()));
    if (isSecret) Object.assign(field.control, { value: '', placeholder: 'Key saved' });
    else field.lastValue = text.trim();
    if (this.isPersonal) this.clearTest();
    this.update();
    if (!MODEL_KEYS.includes(slot.key)) this.loadModels();
  }
}

/** Draws the AI section into containerEl. @returns the section's element */
function drawAiSection(containerEl: any, deps: Deps): any {
  return new AiSection(containerEl, deps).element;
}

/** @returns the AI page. The plugin's own `ai` setting is used when it has one; until then the page builds the same
 * setting on the vault's local storage (key loom-ai), so it works before the plugin is wired. */
function getAiPage(plugin: any) {
  const getDeps = () =>
    getAiDeps({
      app: plugin.app,
      isPhone: !!plugin.isPhone,
      hasLoomBefore: true,
      aiSetting: plugin.ai,
      lines: AI_PERSONAL_LINES // Loom Personal's page: Home, Find and Park are its own
    });
  return {
    id: 'ai',
    title: 'AI',
    getValue: () => getAiChoiceText(getDeps().get().choice, !!plugin.isPhone),
    // a new choice redraws the open Homes, so they follow it without being reopened
    draw: (body: any) =>
      drawAiSection(body, {
        ...getDeps(),
        onChoice: () => plugin.applyLookAll && plugin.applyLookAll()
      })
  };
}

if (typeof module !== 'undefined') module.exports = { drawAiSection, getAiPage };
