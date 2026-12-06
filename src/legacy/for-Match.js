/* legacy pieces for Match (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function tally(m){const r={h:{},a:{}};m.log.forEach(e=>{r[e.t][e.type]=(r[e.t][e.type]||0)+1});return r}
function setsWon(m){let h=0,a=0;for(let i=0;i<=m.n;i++){const[x,y]=sc(m,i);if(i<m.n||m.done){if(x>y)h++;else if(y>x)a++}}return[h,a]}
const HDF=[['venue','Venue'],['match','Match'],['no','Match #'],['court','Court'],['ref','Referee Team']];
const HD0=()=>({venue:'',match:'',no:'',court:'',ref:''});
const SX0=()=>({id:null,tid:'',rule:'local',date:todayS(),keep:null,a:{name:''},b:{name:''},hd:HD0()});
function newSM(){ScoreForms.newSM(sfDep())}
function editSM(id){ScoreForms.editSM(sfDep(),id)}
function syncSx(){ScoreForms.syncSx(sfDep())}
function smTnPick(v){ScoreForms.smTnPick(sfDep(),v)}
function newSMT(id){ScoreForms.newSMT(sfDep(),id)}
function sxCancel(){ScoreForms.sxCancel(sfDep())}
function saveSMatch(){ScoreForms.saveSMatch(sfDep())}
function delSMatch(id){ScoreForms.delSMatch(sfDep(),id)}
function smForm(){return ScoreForms.smForm(sfDep())}
const scM=m=>new Match(m,i=>scState(m,i).pts);
const scSetsWon=(m,t)=>scM(m).setsWon(t);
function scMatchWinner(m){return scM(m).winner()}
/* ===== Remarks: incidents and complaints, with the score at the moment they are requested ===== */
/* ===== End of the match: reason, points per set, then the signatures ===== */
const FINREQ=Match.signaturesRequired();
const mvpNeeded=m=>scM(m).mvpNeeded();
const mvpDone=m=>scM(m).mvpDone();
const mvpTxt=m=>m.mvp&&m.fin?['a','b'].map(t=>{const v=m.mvp[t],o=t==='a'?'b':'a';return v!=null&&v!=='-'?'MVP nominated by '+esc(m[t].name)+': '+scPn(m,o,v)+' ('+esc(m[o].name)+')':null}).filter(Boolean).join('; '):'';
function scFinTxt(m,r){return scM(m).finishText(r)}
function scFinWinner(m,r){return scM(m).finishWinner(r)}
function scFinSets(m){return scM(m).finishSets()}
