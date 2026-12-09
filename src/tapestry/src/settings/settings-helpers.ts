// caps: none
// Tapestry (view): Work Assistant settings: the dark-mode test and the style-variable setter.

// ---------- settings: tab "Look" (board 6) and tab "Your feed" (board 12) ----------
const getWhObsidianDark = () => !document.body.classList.contains('theme-light');
const setVars = (element, vars) => {
  for (const k of Object.keys(vars)) element.style.setProperty(k, vars[k]);
};

if (typeof module !== 'undefined') module.exports = { getWhObsidianDark, setVars };
