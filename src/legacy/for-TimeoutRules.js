/* legacy pieces for TimeoutRules (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Shared: timeouts. The limit per set comes from the rule; both views count what a team has used. The interaction differs (the coach view toggles a box, the score table asks to confirm and writes the log), so only the rule and the counting are shared. ===== */
const toLimit=r=>new TimeoutRules(r).limit();
const toUsed=(list,t)=>new TimeoutRules().used(list,t);
const toLeft=(rule,list,t)=>new TimeoutRules(rule).left(list,t);
const ruleTO=toLimit;
function callTO(t,i){const m=get(S.cur);if(m.done)return;m.to=m.to||[];const mine=m.to.filter(e=>e.s===m.n&&e.t===t);
  if(mine[i]){m.to.splice(m.to.indexOf(mine[i]),1)}
  else{if(mine.length>=ruleTO(ruleOf(m)))return;const[x,y]=sc(m,m.n);m.to.push({s:m.n,t,sc:[x,y]})}
  save();render()}
const scToMax=m=>toLimit(m.rule);
const scToLeft=(m,set,t)=>toLeft(m.rule,set.tos,t);
