/* legacy pieces for Player (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const ROLES=Player.roles();
const pTm=(p,t)=>new Player(p).teamData(t);
const pNum=(p,t)=>new Player(p).number(t),pRole=(p,t)=>new Player(p).role(t),tv=(p,t)=>new Player(p).view(t);
const prefsOf=p=>new Player(p).preferences();
function freezeTm(p){new Player(p).freeze()}
function syncPrimary(p){new Player(p).syncPrimary()}
const canRoleEdit=m=>!m.done&&(!matchBusy(m)||!setBusy(m,m.n));
