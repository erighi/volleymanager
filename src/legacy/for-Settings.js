/* legacy pieces for Settings (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function setMode(k){Settings.setLevel(k);S.lm=false;render()}
function setDefMode(k){Settings.setDefLevel(k);render()}
function applyLayout(){Settings.applyLayout()}
function setLayout(k){Settings.setLayout(k);S.lm=false;render()}
applyLayout();
