/* legacy pieces for Theme (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const SET_THEMES=Theme.modes();
Theme.start();
function applyTheme(){Theme.apply()}
function setTheme(k){Theme.set(k);render()}
