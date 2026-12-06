/* legacy pieces for Team (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const myTeam=()=>TMB.mine();
const myTeams=()=>TMB.mineAll(),inTeam=(p,id)=>Team.hasMember(p,id);
const tmOf=m=>m.tm&&typeof m.tm.acc==='number'?m.tm:null;
const teamByName=n=>TMB.byName(n);
function ensureTeam(n){const k=S.t.length,t=TMB.ensure(n);if(S.t.length>k)saveT();return t}
