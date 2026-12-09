// caps: none
// The state of the "Sort old screenshots" page (fix 7.3; the YouTube likes review page uses it too, with its own rows
// model and intro line): the rows dealt so far, which list is open, the one line under
// the title. It asks the job for the next rows, puts each row's guess in when it arrives (never over a row the user
// touched), and files every row as it says. No view code and no numbers: the window draws what this holds.
// class SortBatchPage(job, onChange): job = { loadBatch(dealtHashes) -> Promise<items>, fileRows(answers) -> Promise,
//   rowModel? (default: sort-batch-rows), intro? (the line under the title) };
//   item = { hash, body, guess?: Promise<{ kind, topics } | null> }; onChange() is called after every change.
// Fields: rows, sub, menu ({ hash, type: 'kind' | 'topic' } or null), isFiled.
// Methods: addMoreRows(), applyAnswers(), changeRow(hash, change), toggleMenu(hash, type), close()
// Tested in Node (test/home/sort-batch-page.test.js).
const screenshotRows = require('./sort-batch-rows.ts');

const INTRO = 'Check the guesses, change what is wrong, then File these.';
const NONE_LEFT = 'Nothing more waits.';
const FAILED = 'Could not file these. They are still waiting.';

type MenuType = 'kind' | 'topic';

class SortBatchPage {
  rows: any[] = [];
  sub = '';
  menu: { hash: string; type: MenuType } | null = null;
  isFiled = false;
  isBusy = false;
  /** hash -> { name?, pick?, isBlocked? } from the name fields the window draws (set by the window) */
  getExtra: (hash: string) => any = () => ({});
  isOpen = true;
  dealt: string[] = [];
  job: any;
  rowModel: any;
  onChange: () => void;
  constructor(job: any, onChange: () => void) {
    this.job = job;
    this.rowModel = job.rowModel || screenshotRows;
    this.onChange = onChange;
  }

  close() {
    this.isOpen = false;
  }

  /** Asks for the next rows and adds them under the ones there; their guesses fill them when they arrive. */
  async addMoreRows() {
    if (this.isBusy) return;
    this.isBusy = true;
    let items: any[] = [];
    try {
      items = await this.job.loadBatch(this.dealt.slice());
    } catch (error) {
      console.warn('Loom Personal: could not read the waiting screenshots', error);
    }
    this.isBusy = false;
    if (!this.isOpen) return;
    this.sub = items.length ? (this.isFiled ? '' : this.job.intro || INTRO) : NONE_LEFT;
    if (items.length) this.isFiled = false;
    for (const item of items) {
      this.dealt.push(item.hash);
      this.rows.push(this.rowModel.makeBatchRow(item, null));
      if (item.guess) void this.takeGuess(item);
    }
    this.onChange();
  }

  async takeGuess(item: any) {
    let guess = null;
    try {
      guess = await item.guess;
    } catch (error) {
      return; // a guess that fails is just no guess: the row waits on Skip until the user tags it
    }
    const index = this.rows.findIndex((row) => row.hash === item.hash);
    if (!this.isOpen || index < 0) return;
    this.rows[index] = this.rowModel.applyRowGuess(this.rows[index], guess);
    this.onChange();
  }

  changeRow(hash: string, change: (row: any) => any) {
    const index = this.rows.findIndex((row) => row.hash === hash);
    if (index >= 0) this.rows[index] = change(this.rows[index]);
    this.menu = null;
    this.onChange();
  }

  /** Turns the open list on or off under one chip. */
  toggleMenu(hash: string, type: MenuType) {
    const isSame = !!this.menu && this.menu.hash === hash && this.menu.type === type;
    this.menu = isSame ? null : { hash, type };
    this.onChange();
  }

  /** Files every row as it says; skipped rows stay waiting. The rows then clear, the page says so in words. */
  async applyAnswers() {
    if (this.isBusy || this.isFiled || !this.rows.length) return;
    this.isBusy = true;
    try {
      await this.job.fileRows(this.rowModel.getBatchAnswers(this.rows, this.getExtra));
      this.rows = [];
      this.isFiled = true;
      this.sub = '';
    } catch (error) {
      console.warn('Loom Personal: could not file the batch', error);
      this.sub = FAILED;
    }
    this.isBusy = false;
    this.onChange();
  }
}

if (typeof module !== 'undefined') module.exports = { SortBatchPage };
