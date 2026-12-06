/* legacy pieces for Store (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const K=Store.key('matches');
const PK=Store.key('players'),TK=Store.key('teams');
S.m=Store.read(K,[]);
S.p=Store.read(PK,[]);
S.t=Store.read(TK,[]);
const saveP=()=>{Store.write(PK,S.p)};
const saveT=()=>{Store.write(TK,S.t)};
const save=()=>{Store.write(K,S.m)};
if(S.p.some(p=>!p.teamId)){let t=S.t.find(x=>x.mine);if(!t){t={id:'t-mine',name:'My team',mine:true};S.t.push(t)}S.p.forEach(p=>{if(!p.teamId)p.teamId=t.id});saveT();saveP()}
const SK=Store.key('scale');
try{const a=Store.read(SK,null);if(Array.isArray(a)&&a.length===5)SC=ScoutStats.normalizeServeGrades(a)}catch(e){}
const SKXK=Store.key('skills'),GRK=['--','-','0','+','++'];
try{const o=Store.read(SKXK,null);if(o)setSkx(o)}catch(e){}
const RK=Store.key('rules');
S.r=Store.read(RK,[]);
const saveR=()=>{Store.write(RK,S.r)};
const ADVK=['block','pass','set','attack'];
Settings.load();
/* ===== Views: picker, Score table (VolleyScore) ===== */
const SCK=Store.key('scoreMatches');
S.sm=Store.read(SCK,[]);
const saveSM=()=>{Store.write(SCK,S.sm)};
const STK=Store.key('scoreTournaments');
S.stt=[];
{const r=Store.read(STK,[]);if(Array.isArray(r))try{S.stt=r.filter(t=>t&&t.id&&t.name)}catch(e){}}
S.td=null;
const saveStt=()=>{Store.write(STK,S.stt)};
