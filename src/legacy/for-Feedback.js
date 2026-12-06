/* legacy pieces for Feedback (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function setFx(k,v){Feedback.set(k,v);render()}
Feedback.start(r=>{S.fx=r});
function applyFx(){const f=S.fx;if(!f)return;S.fx=null;Feedback.flash(f)}
