/* legacy pieces for Tournament (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const TNK=Store.key('tournaments');
S.tn=Store.read(TNK,[]);
function saveTn(){Store.write(TNK,S.tn)}
const newTn=(name,fmt,teams)=>{const n=S.tn.length,t=TNB.create(name,fmt,teams);if(S.tn.length>n)saveTn();return t};
const tnTeams=t=>TNB.wrap(t).teams(S.t.map(x=>x.id));
const tnTeamIds=(t,ms)=>TNB.wrap(t).teamsWithMatches(S.t.map(x=>x.id),ms.map(m=>m.hid));
const matchBusy=m=>!!m.done||(m.log||[]).length>0||(m.sb||[]).some(e=>!e.au)||(m.sl||[]).length>0||(m.ag||[]).length>0||(m.to||[]).length>0;
const tnFmt=id=>TNB.ruleId(id);
const tnOpts=sel=>`<option value="">No tournament</option>${S.tn.map(t=>`<option value="${t.id}"${sel===t.id?' selected':''}>${esc(t.name)}</option>`).join('')}`;
const sttOf=id=>(id&&STB.find(id))||null;
const sttRule=t=>{const r=t&&STB.wrap(t).rules(BOOK);return r?r.data():null};
/* ===== Tournaments (score table): group matches together, with the rules chosen for the tournament ===== */
const STD0=()=>({id:null,name:'',rule:''});
function newStt(){ScoreForms.newStt(sfDep())}
function editStt(id){ScoreForms.editStt(sfDep(),id)}
function syncStt(){ScoreForms.syncStt(sfDep())}
function sttRulePick(){ScoreForms.sttRulePick(sfDep())}
function saveSttForm(){ScoreForms.saveSttForm(sfDep())}
function delStt(id){ScoreForms.delStt(sfDep(),id)}
function sttForm(){return ScoreForms.sttForm(sfDep())}
function sttList(){return ScoreForms.sttList(sfDep())}
function bySt(L,fn){return ScoreForms.bySt(sfDep(),L,fn)}
