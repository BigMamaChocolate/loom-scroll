// caps: none
// Shuttle (view-model) helper: the "away" rule of Work Home, over Loom decisions (decisions.all(): key -> { status,
// until? }).
// A card key is away when you chose done or never, or chose later and the until time has not come (zones.js awayOk).
const loomWorkAway = {
  /**
   * @param {Record<string, { status?: string, until?: number }>} decisions
   * @param {number} now ms
   * @returns {(key: string) => boolean} true when the key may be shown
   */
  okFor(decisions, now) {
    return (key) => {
      const choice = (decisions || {})[key];
      if (!choice) return true;
      if (choice.status === 'done' || choice.status === 'never') return false;
      return !(choice.status === 'later' && typeof choice.until === 'number' && choice.until > now);
    };
  }
};

if (typeof module !== 'undefined') module.exports = { loomWorkAway };
