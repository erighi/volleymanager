/* legacy pieces for Crumbs (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Steps (breadcrumbs) ===== */
const STEPS=Crumbs.steps();
const boardStarted=m=>Crumbs.boardStarted(m);
function stepsDone(m){return Crumbs.done(m,rosterDone(m),lineupDone(m))}
function editLocked(m,k){return Crumbs.locked(m,k,()=>stepsDone(m))}
function crumbs(m,cur){return Crumbs.html(m,cur,m?stepsDone(m):null)}
const stepHead=(m,k)=>Crumbs.head(m,k,stepsDone(m));
function stepSoon(m,k){return Crumbs.soon(m,k,stepsDone(m))}
const roLine=t=>Crumbs.roLine(t);
const roNote=k=>Crumbs.roNote(k);
const startedTxt=set=>Crumbs.startedTxt(set);
function fitCrumbs(){Crumbs.fit()}
