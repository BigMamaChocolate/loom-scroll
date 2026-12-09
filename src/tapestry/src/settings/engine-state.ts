// caps: none
// Tapestry (view logic): the engine's state in words for the Behind the scenes pages, and the one plain sentence a page
// shows when the page has nothing to show. Pure.
//   getEngineState(isOn, isRunning) -> 'off' (switched off), 'on' (switched on, not answering) or 'running'
//   getEngineNotice(state, pageId) -> the sentence for the page ('' when the page needs none)
// Tested in Node: tapestry/test/settings/engine-state.test.js.

type EngineState = 'off' | 'on' | 'running';

const NOTICES: Record<string, Partial<Record<EngineState, string>>> = {
  happening: { off: 'Behind the scenes is off, so there is nothing to show.' }
};

/** @returns off, on (switched on but not answering) or running; switched off wins over anything that still answers */
function getEngineState(isOn: boolean, isRunning: boolean): EngineState {
  if (!isOn) return 'off';
  return isRunning ? 'running' : 'on';
}

/** @returns the sentence a page shows in this state, or '' */
function getEngineNotice(state: EngineState, pageId: string): string {
  return (NOTICES[pageId] && NOTICES[pageId][state]) || '';
}

if (typeof module !== 'undefined') module.exports = { getEngineState, getEngineNotice };
