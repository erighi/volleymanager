/* legacy pieces for SetPlay (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function rallyDone(m,prevServing){if(prevServing!==curLU(m,m.n).serving)autoLib(m)}
function setWin(m,si,x,y){return SetPlay.coachWinner(setRule(m,si),x,y,ruleMin(ruleOf(m))?()=>CoachView.timeLeft(cvDep(),m):null)}
function point(t,type){const m=get(S.cur);if(m.done)return;const sv0=curLU(m,m.n).serving;m.log.push({t,type,s:m.n});rallyDone(m,sv0);save();render()}
const autoServe=(m,si)=>{m.sv=m.sv||{};const f=SetPlay.firstServerOf(m.sv,si,()=>ruleOf(m).sets.length);if(f)m.sv[si]=f};
function setPd(){const m=get(S.cur);if(!m)return;S.pd=m.id+':'+m.n;render()}
function endSet(){const m=get(S.cur);if(m.n<ruleOf(m).sets.length-1){m.n++;autoServe(m,m.n)}S.sb=null;S.pm=null;S.mt='set';S.setv=null;S.pick=null;S.pv='cur';save();render();scrollTo(0,0)}
const curSet=m=>SetPlay.viewedSet(m,S.setv);
const setReady=(m,si)=>SetPlay.isReady(m,si);
function startSet(){const m=get(S.cur);{const ev=sysEval(m,(m.st[m.n]||[]).map(id=>m.lu.h.some(x=>x.pid===id)?id:null));if(!f5s(m,m.n)&&ev.state==='bad'&&!confirm('The line-up does not match the '+m.sys+' system. Start the set anyway?'))return}if(ruleMin(ruleOf(m))&&!tmOf(m)){m.tm={acc:0,run:Date.now()};save()}m.ss=m.ss||{};m.ss[m.n]=true;if(alOf(m).on&&!m.log.some(e=>e.s===m.n)&&!(m.sb||[]).some(x=>x.s===m.n)){autoLib(m)}save();S.mt='scout';S.pv='cur';S.pick=null;render();scrollTo(0,0)}
const setStarted=(m,si)=>SetPlay.isStarted(m,si);
function clearSet(){const m=get(S.cur);if(setStarted(m,curSet(m)))return;m.st[curSet(m)]=[null,null,null,null,null,null];CoachView.reAuto(cvDep(),m,curSet(m));save();S.pick=null;render()}
const setBusy=(m,si)=>SetPlay.isBusy(m,si);
const canResetSet=(m,si)=>SetPlay.canReset(m,si);
function resetSet(si){const m=get(S.cur);if(!m||si==null)si=m.n;if(!canResetSet(m,si))return;
  const n=si+1;
  if(!confirm('Delete everything scouted in set '+n+' (points, serves, grades, substitutions and timeouts) and start the set again? The starting line-up and first serve are kept.'+(m.done?' The match will be reopened.':'')+(m.rs&&m.rs[si]?' Roles go back to what they were in that set.':'')+' This cannot be undone.'))return;
  SetPlay.discard(m,si,!!ruleMin(ruleOf(m)));
  S.pd=null;S.sb=null;S.pm=null;S.pick=null;S.setv=null;S.mt='set';S.pv='cur';save();render();scrollTo(0,0)}
function resetBtn(m,si){const n=si+1;
  if(canResetSet(m,si))return`<div class="card"><b>Missed something in set ${n}?</b><div class="mut">Delete everything scouted in set ${n} and scout it again. The starting line-up and first serve are kept.</div><div style="margin-top:10px"><button class="del" onclick="resetSet(${si})">Delete and re-scout set ${n}</button></div></div>`;
  return`<div class="mut" style="margin-top:8px">Set ${n} cannot be deleted on its own because a later set has already been scouted.</div>`}
function reopenSet(){const m=get(S.cur);if(m.n<1||m.done||setBusy(m,m.n))return;m.n--;S.setv=null;S.pick=null;S.sb=null;S.pv='cur';S.mt='scout';save();render();scrollTo(0,0)}
function reopenBtn(m){if(m.n<1||m.done||setBusy(m,m.n))return'';return`<div class="card"><b>Closed set ${m.n} by mistake?</b><div class="mut">Reopen it to carry on scoring. The set ${m.n+1} setup is kept.</div><div style="margin-top:10px"><button onclick="reopenSet()">Reopen set ${m.n}</button></div></div>`}
function bset(m){return SetPlay.current(m)}
function startSetS(){ScoreLineup.startSetS(slDep())}
const scSc=(m,i)=>{const x=scState(m,i);return[x.pts.a,x.pts.b]};
function scWinner(m,i){const set=m.sets&&m.sets[i];if(!set||!set.on||set.end)return null;const{win,hard}=scSetRule(m,i);return SetPlay.winner(scState(m,i).pts,win,hard)}
const scCnt=(set,k,t)=>SetPlay.count(set,k,t);
const scEKey=(m,i)=>SetPlay.endKey(m,i);
/* End set: a set that is stopped before it is won (a team forfeits the set). The other team is credited with the points needed to win the set, the forfeiting team keeps its points, and the next set can still be played. The popup also leads to End match. */
function scFfResult(m,i,f){const{win,hard}=scSetRule(m,i);return SetPlay.forfeit(win,hard,scState(m,i).pts,f)}
const scQ=set=>SetPlay.order(set);
function scSub(t,out,inn,cap){ScorerView.sub(scDep(),t,out,inn,cap)}
/* remove points from a team (rotation fault found a few points later): the team's last n points are taken out of the log wherever they are; timeouts, substitutions and five-player entries stay, moved back so that they keep their place among the remaining points */
function scTo(t){ScorerView.to(scDep(),t)}
function scLeave(t,num,reason,cap){ScorerView.leave(scDep(),t,num,reason,cap)}
const scCanUndo=set=>SetPlay.canUndo(set);
