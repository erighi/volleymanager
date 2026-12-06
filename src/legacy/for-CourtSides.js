/* legacy pieces for CourtSides (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Toss ===== */
const SIDE={L:CourtSides.sideName('L'),R:CourtSides.sideName('R')},oppT=t=>CourtSides.other(t),oppS=x=>CourtSides.otherSide(x);
function tossRes(ts){return CourtSides.tossResult(ts)}
function tossText(m,r){return CourtSides.tossText({a:m.a.name,b:m.b.name},r)}
function tossLine(m){if(m.toss&&m.toss.serve)return`<div class="mut" style="margin-top:4px"><b>Toss:</b> ${esc(tossText(m,m.toss))}</div>`;
  return rosterDone(m)?'':`<div class="mut" style="margin-top:4px">Complete both rosters (at least 6 players and a captain each) and have both teams sign before the toss.</div>`}
function openToss(id,tb){ScoreSteps.openToss(ssDep(),id,tb)}
const tsLk=()=>ScoreSteps.tsLk(ssDep());
function tsWin(t){ScoreSteps.tsWin(ssDep(),t)}
function tsPick(c){ScoreSteps.tsPick(ssDep(),c)}
function tsOther(o){ScoreSteps.tsOther(ssDep(),o)}
function tsBack(){ScoreSteps.tsBack(ssDep())}
function tsClear(){ScoreSteps.tsClear(ssDep())}
function tsSave(){ScoreSteps.tsSave(ssDep())}
/* the deciding set (tie break) has its own toss, m.toss2; without it the sides and the serve alternate as in the other sets */
const isTB=(m,i)=>new CourtSides(m).isDecidingSet(i);
const tbSwapAt=(m,i)=>new CourtSides(m).swapPoint(i);
const tbSwapped=(m,i)=>new CourtSides(m).swapped(i);
const tbTossOk=m=>new CourtSides(m).decidingTossDone();
const tbLocked=m=>new CourtSides(m).decidingSetStarted();
const sideOfT=(m,i,t)=>new CourtSides(m).sideAtStart(t,i);
const sideNow=(m,i,t)=>new CourtSides(m).sideOf(t,i);
const serveOfT=(m,i)=>new CourtSides(m).firstServer(i);
const tcol=t=>t==='a'?'var(--home)':'var(--away)';
function sideInfo(m){const set=bset(m),i=m.cur,L=['a','b'].find(t=>sideNow(m,i,t)==='L');return{set,i,L,Rt:L==='a'?'b':'a',srv:serveOfT(m,i)}}
