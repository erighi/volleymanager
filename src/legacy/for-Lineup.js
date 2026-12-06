/* legacy pieces for Lineup (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const f5s=(m,si)=>Lineup.fiveFromStart(m.f5,si);
const f5Mid=(m,si)=>Lineup.fiveMidSet(m.f5,si);
function setSys(k){const m=get(S.cur);if(setStarted(m,curSet(m)))return;m.sys=k;save();render()}
function setServe(k){const m=get(S.cur);if(setStarted(m,curSet(m)))return;(m.sv=m.sv||{})[curSet(m)]=k;CoachView.reAuto(cvDep(),m,curSet(m));save();render()}
function pickPos(p){const m=get(S.cur);if(setStarted(m,curSet(m)))return;S.pick=S.pick===p?null:p;render()}
function setPos(p,pid){const m=get(S.cur),si=curSet(m);if(setStarted(m,si))return;if(p===6&&f5s(m,si))return;const a=m.st[si]=m.st[si]||[null,null,null,null,null,null];a[p-1]=pid||null;if(pid)autoFill(m,si);CoachView.reAuto(cvDep(),m,si);save();
  const nx=Lineup.nextEmpty(a,f5s(m,si));S.pick=pid&&nx?nx:null;render()}
function copyPrev(){const m=get(S.cur),si=curSet(m);if(setStarted(m,si))return;m.st[si]=Lineup.copyPrevious(m.st[si-1],injured(m),f5s(m,si));CoachView.reAuto(cvDep(),m,si);save();S.pick=null;render()}
function setFive(v){const m=get(S.cur),si=curSet(m);if(!m||setStarted(m,si)||!ruleFive(ruleOf(m)))return;const f=((m.f5=m.f5||{})[si]=m.f5[si]||{});
  if(v){f.h={at:0,q:(m.q=(m.q||0)+1)};const a=m.st[si]=m.st[si]||[null,null,null,null,null,null];a[5]=null}else if(f.h&&!f.h.lost)delete f.h;
  CoachView.reAuto(cvDep(),m,si);save();S.pick=null;render()}
function declF5(side,pid){const m=get(S.cur);if(!m||m.done||!ruleFive(ruleOf(m)))return;const f=((m.f5=m.f5||{})[m.n]=m.f5[m.n]||{}),K=m.log.filter(e=>e.s===m.n).length;
  if(side==='h'){if(f.h||!pid||!curLU(m,m.n).pos.includes(pid))return;if(!confirm(m.home+' continues with 5 players without '+CoachView.pnum(m,pid).replace('&#39;',"'")+'. Zone 6 is greyed out and every sixth rotation is a ghost rotation. Continue?'))return;f.h={at:K,lost:pid,reason:S.f5r||'Injury',q:(m.q=(m.q||0)+1)}}
  else{if(f.a)return;if(!confirm(m.away+' plays with 5 players from now on. Every sixth side-out of theirs is a ghost rotation. Continue?'))return;f.a={at:K,q:(m.q=(m.q||0)+1)}}
  S.f5pick=false;save();render()}
const SYSP=Lineup.patterns(),RC=Lineup.roleCodes(),RN=Lineup.roleNames();
const slotOk=(slot,c)=>Lineup.slotOk(slot,c);
const lineupOf=m=>new Lineup(m.sys,m.lu.h);
function sysSlots(m,a){return lineupOf(m).slots(a)}
const sysFit=(sl,i,role)=>Lineup.fits(sl,i,role);
function autoFill(m,si){const a=m.st[si];if(!a)return;lineupOf(m).autoFill(a,injured(m))}
function sysEval(m,ok){return lineupOf(m).evaluate(ok)}
function sysCheck(m,ok){const ev=sysEval(m,ok);if(ev.state==='off')return'';
  if(ev.state==='incomplete')return`<div class="mut" style="text-align:center;margin-top:6px">Fill all 6 positions to check the line-up against the ${esc(m.sys)} system.</div>`;
  if(ev.state==='ok')return`<div class="card" style="border-color:var(--good);border-width:2px"><b>Line-up matches the ${esc(m.sys)} system.</b></div>`;
  const rule=m.sys==='5-1'?'setter, outside hitter, middle blocker, opposite, outside hitter, middle blocker':'setter, outside hitter, middle blocker, setter, outside hitter, middle blocker';
  return`<div class="card" style="border-color:var(--bad);border-width:2px"><b>Line-up does not match the ${esc(m.sys)} system.</b>${ev.bad.map(b=>{const e=ev.es[b.i];return`<div style="margin-top:4px">P${b.i+1} ${e.num?'#'+esc(e.num)+' ':''}${esc(e.name)}: ${e.role?esc(e.role):'no role set'}, expected ${RN[b.exp].toLowerCase()}.</div>`}).join('')}<div class="mut" style="margin-top:8px">Going anticlockwise round the pie (P1, P2, P3 to P6) the roles repeat ${rule}, from any starting position. So the middle blockers sit opposite each other, the outside hitters sit opposite each other, and ${m.sys==='5-1'?'the setter sits opposite the opposite':'the two setters sit opposite each other'}. Fix the roles on the Roster tab or move the players.</div></div>`}
const f5=(set,t)=>Lineup.fiveInSet(set,t);
const lineupDone=m=>{const x=m.sets&&m.sets[m.cur||0];return !!(x&&['a','b'].every(t=>Lineup.complete(x.lu[t],f5(x,t)))&&(x.on||['a','b'].every(t=>capNum(m,t,x)!=null)))};
function openLineup(id){ScoreLineup.openLineup(slDep(),id)}
function bpPick(t,p){ScoreLineup.bpPick(slDep(),t,p)}
function bpFive(t){ScoreLineup.bpFive(slDep(),t)}
function bpPlace(n){ScoreLineup.bpPlace(slDep(),n)}
function bpClear(){ScoreLineup.bpClear(slDep())}
