/* legacy pieces for ScorerView (views), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function rosterViewS(){return ScorerView.rosterView(scDep())}
function scorerMatches(){return ScorerView.matchesView(scDep())}
function tossView(){return ScorerView.tossView(scDep())}
function showStep(m,k){ScorerView.showStep(scDep(),m,k)}
function openMatch(id){ScorerView.openMatch(scDep(),id)}
function goStep(k){ScorerView.goStep(scDep(),k)}
function matchRO(m){return ScorerView.matchRO(scDep(),m)}
function rosterRO(m){return ScorerView.rosterRO(scDep(),m)}
function tossRO(m,tb){return ScorerView.tossRO(scDep(),m,tb)}
const lockedM=(id,k)=>ScorerView.lockedM(scDep(),id,k);
const libLine=(m,t)=>ScorerView.libLine(m,t);
function openBoard(id){ScorerView.openBoard(scDep(),id)}
function lineupView(){return ScorerView.lineupView(scDep())}
function openSign(id){ScorerView.openSign(scDep(),id)}
function signView(){return ScorerView.signView(scDep())}
function openSetView(id,i){ScorerView.openSetView(scDep(),id,i)}
function scSetView(){return ScorerView.setView(scDep())}
const scPn=(m,t,x)=>ScorerView.pn(m,t,x);
/* what the old code still owns, handed to ScorerView: the screen state, the data lists, the redraw and the score table functions */
const scDep=()=>({ui:UI,lib:LIB,render:()=>render(),state:(m,i)=>scState(m,i),subOpts:(m,set,t,st)=>scSubOpts(m,set,t,st),toLeft:(m,set,t)=>scToLeft(m,set,t),capNeed:(m,t,st,x,n)=>scCapNeed(m,t,st,x,n),sub:(t,o,i,c)=>scSub(t,o,i,c),to:t=>scTo(t),leave:(t,x,r,c)=>scLeave(t,x,r,c),steps:STEPS,stepsDone:m=>stepsDone(m),stepHead:(m,k)=>stepHead(m,k),crumbs:(m,c)=>crumbs(m,c),editLocked:(m,k)=>editLocked(m,k),roNote:k=>roNote(k),roLine:t=>roLine(t),teamSigned:(m,t)=>teamSigned(m,t),sigSvg:(s,sh)=>sigSvg(s,sh),tossText:(m,r)=>tossText(m,r),sttOf:id=>sttOf(id),hdf:HDF,openStep:{match:id=>editSM(id),roster:id=>openRoster(id),toss:(id,tb)=>openToss(id,tb),lineup:id=>openLineup(id),board:id=>openBoard(id),sheet:id=>openSheet(id),log:id=>openLog(id)},openSign:id=>openSign(id),signPad:(m,k)=>signPad(m,k),mvpDone:m=>mvpDone(m),mvpNeeded:m=>mvpNeeded(m),winner:(m,i)=>scWinner(m,i),matchWinner:m=>scMatchWinner(m),eKey:(m,i)=>scEKey(m,i),cnt:(set,k,t)=>scCnt(set,k,t),setsWon:(m,t)=>scSetsWon(m,t),finSets:m=>scFinSets(m),finWinner:(m,r)=>scFinWinner(m,r),finTxt:(m,r)=>scFinTxt(m,r),ffResult:(m,i,f)=>scFfResult(m,i,f),pn:(m,t,x)=>scPn(m,t,x),toMax:m=>scToMax(m),save:()=>saveSM(),sc:(m,i)=>scSc(m,i),smForm:()=>smForm(),boardView:()=>boardView(),sheetView:()=>sheetView(),logView:()=>logView(),signView:()=>signView(),setView:()=>scSetView(),stepSoon:(m,k)=>stepSoon(m,k),bySt:(L,fn)=>bySt(L,fn),tossLine:m=>tossLine(m),sideInfo:m=>sideInfo(m),lineupDone:m=>lineupDone(m),spie:(...a)=>spie(...a),libLine:(m,t)=>libLine(m,t),tcol:t=>tcol(t),sgPad:(m,t)=>sgPad(m,t),sheetHtml:m=>sheetHtml(m),swapped:(m,i)=>tbSwapped(m,i),swapAt:(m,i)=>tbSwapAt(m,i),finAsk:()=>scFinAsk(),finConfirm:()=>scFinConfirm(),remove:(t,n)=>scRemove(t,n),openBoard:id=>openBoard(id)});
function scSubAsk(t){ScorerView.subAsk(scDep(),t)}
function scSubPick(k,x){ScorerView.subPick(scDep(),k,x)}
function scSubCancel(){ScorerView.subCancel(scDep())}
function scSubConfirm(){ScorerView.subConfirm(scDep())}
function scToAsk(t){ScorerView.toAsk(scDep(),t)}
function scToCancel(){ScorerView.toCancel(scDep())}
function scToConfirm(){ScorerView.toConfirm(scDep())}
function scLvOpen(t){ScorerView.lvOpen(scDep(),t)}
function scLvWho(t,x){ScorerView.lvWho(scDep(),t,x)}
function scLvBack(){ScorerView.lvBack(scDep())}
function scLvReason(r){ScorerView.lvReason(scDep(),r)}
function boardView(){return ScorerView.boardView(scDep())}
function scEndAsk(){ScorerView.endAsk(scDep())}
function scSetEndAsk(){ScorerView.setEndAsk(scDep())}
function scSetFfPick(f){ScorerView.setFfPick(scDep(),f)}
function scSetFfCancel(){ScorerView.setFfCancel(scDep())}
function scSetFfMatch(){ScorerView.setFfMatch(scDep())}
function scSetFfConfirm(){ScorerView.setFfConfirm(scDep())}
function scEndCancel(){ScorerView.endCancel(scDep())}
function scEndConfirm(){ScorerView.endConfirm(scDep())}
function scReopen(){ScorerView.reopen(scDep())}
function scNextSet(){ScorerView.nextSet(scDep())}
function scRemoveAsk(t){ScorerView.removeAsk(scDep(),t)}
function scRemoveN(n){ScorerView.removeN(scDep(),n)}
function scRemoveCancel(){ScorerView.removeCancel(scDep())}
function scRemoveConfirm(){ScorerView.removeConfirm(scDep())}
function scRemove(t,n){ScorerView.remove(scDep(),t,n)}
function scPt(t){ScorerView.pt(scDep(),t)}
function scSwapOk(){ScorerView.swapOk(scDep())}
function scUndo(){ScorerView.undo(scDep())}
function scRemAsk(){ScorerView.remAsk(scDep())}
function scRemWho(t){ScorerView.remWho(scDep(),t)}
function scRemCancel(){ScorerView.remCancel(scDep())}
function scRemConfirm(){ScorerView.remConfirm(scDep())}
function scMvp(t,n){ScorerView.mvp(scDep(),t,n)}
function scFinAsk(reason){ScorerView.finAsk(scDep(),reason)}
function scFinPick(r){ScorerView.finPick(scDep(),r)}
function scFinCancel(){ScorerView.finCancel(scDep())}
function scFinConfirm(){ScorerView.finConfirm(scDep())}
function scFinReopen(){ScorerView.finReopen(scDep())}
function scFinish(){ScorerView.finish(scDep())}
/* ===== Organiser (name or logo in the first cell of the sheet) ===== */
Organiser.load();
/* what the old code still owns, handed to ScoreForms (the score table's match form and tournament screens) */
const sfDep=()=>({S:S,STB:STB,BOOK:BOOK,HDF:HDF,render:()=>render(),lockedM:(id,k)=>lockedM(id,k),saveSM:()=>saveSM(),saveStt:()=>saveStt(),openMatch:id=>openMatch(id),sttOf:id=>sttOf(id),sttRule:t=>sttRule(t),allRules:()=>allRules(),crumbs:(m,c)=>crumbs(m,c),editLocked:(m,k)=>editLocked(m,k),matchRO:m=>matchRO(m),boardStarted:m=>boardStarted(m),syncStt:()=>syncStt(),copy:x=>copy(x),getRule:k=>getRule(k),todayS:()=>todayS(),HD0:()=>HD0(),SX0:()=>SX0(),STD0:()=>STD0()});
/* what the old code still owns, handed to ScoreSteps (the score table's roster step and toss step) */
const ssDep=()=>({S:S,render:()=>render(),saveSM:()=>saveSM(),editLocked:(m,k)=>editLocked(m,k),tbLocked:m=>tbLocked(m),teamReady:t=>teamReady(t),teamSigned:(m,t)=>teamSigned(m,t),teamDone:(m,t)=>teamDone(m,t),rosterDone:m=>rosterDone(m),tossRes:ts=>tossRes(ts),oppT:t=>oppT(t)});
/* what the old code still owns, handed to ScoreLineup (the score table's line-up step) */
const slDep=()=>({S:S,render:()=>render(),saveSM:()=>saveSM(),bset:m=>bset(m),f5:(set,t)=>f5(set,t),lineupDone:m=>lineupDone(m),ruleFive:r=>ruleFive(r),scLog:(m,i,o)=>scLog(m,i,o)});
/* what the old code still owns, handed to ScoreOutput (the score table's scoresheet and action log pages) */
const soDep=()=>({S:S,render:()=>render(),scorerMatches:()=>scorerMatches(),crumbs:(m,k)=>crumbs(m,k),sheetHtml:m=>sheetHtml(m),scLogTxt:(m,e)=>scLogTxt(m,e),scLogText:m=>scLogText(m)});
