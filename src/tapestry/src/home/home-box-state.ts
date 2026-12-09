// caps: none
// Tapestry (state): Home's box. Its four fields (the typed text, the mode, what sits under the box, the highlighted
// find result) live here, and only these methods change them; every other file reads `view.box.text` and so on.
// The fields are read-only outside this class (the typecheck says so).
import type { HomeBoxState, HomeDrop } from './home-view-state';

class HomeBox implements HomeBoxState {
  private textValue = '';
  private modeValue: string | null = null; // null = the guess; Tab or a pill sets it until the text changes
  private dropValue: HomeDrop | null = null; // what sits under the hero: { kind: 'find'|'ask'|'capture', ... }
  private pickValue = 0; // the highlighted find result

  get text(): string {
    return this.textValue;
  }

  get mode(): string | null {
    return this.modeValue;
  }

  get drop(): HomeDrop | null {
    return this.dropValue;
  }

  get pick(): number {
    return this.pickValue;
  }

  setText(text: string): void {
    this.textValue = text;
  }

  setMode(mode: string | null): void {
    this.modeValue = mode;
  }

  setDrop(drop: HomeDrop | null): void {
    this.dropValue = drop;
  }

  setPick(pick: number): void {
    this.pickValue = pick;
  }

  /** The user typed: the new text; the mode goes back to the guess; the highlight to the top. */
  setTyped(text: string): void {
    this.textValue = text;
    this.modeValue = null;
    this.pickValue = 0;
  }

  /** The box is emptied: all four fields back to their start. */
  reset(): void {
    this.textValue = '';
    this.modeValue = null;
    this.dropValue = null;
    this.pickValue = 0;
  }
}

module.exports = { HomeBox };
