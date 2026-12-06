/* legacy pieces for ScoutStats (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const T=ScoutStats.pointTypes();
const TH=ScoutStats.pointTypesHome(),TA=ScoutStats.pointTypesAway();
const SCDEF=ScoutStats.defaultServeGrades();
let SC=JSON.parse(JSON.stringify(SCDEF));
const SKN=ScoutStats.skillNames();
const SKXDEF=ScoutStats.defaultSkillGrades();
let SKX=JSON.parse(JSON.stringify(SKXDEF));
function setSkx(o){ScoutStats.applySkillGrades(SKX,o)}
function saveSkx(){Store.write(SKXK,SKX)}
const gScale=sk=>ScoutStats.scale(sk,SC,SKX,GRK);
function saveScale(sk){sk=sk||'serve';const rd=i=>({n:document.getElementById('g-'+sk+'-n'+i).value.trim().slice(0,12),d:document.getElementById('g-'+sk+'-d'+i).value.trim()});
  if(sk==='serve'){SC=SC.map((x,i)=>{const v=rd(i);return{k:x.k,n:v.n||SCDEF[i].n,d:v.d||SCDEF[i].d}});Store.write(SK,SC)}
  else{SKX[sk]=SKX[sk].map((x,i)=>{const v=rd(i);return{n:v.n||SKXDEF[sk][i].n,d:v.d||SKXDEF[sk][i].d}});saveSkx()}
  render()}
function resetScale(sk){sk=sk||'serve';if(sk==='serve'){SC=JSON.parse(JSON.stringify(SCDEF));Store.remove(SK);}else{SKX[sk]=JSON.parse(JSON.stringify(SKXDEF[sk]));saveSkx()}render()}
function serve(g){const m=get(S.cur);if(m.done)return;const cl=curLU(m,m.n);if(!cl.serving||!cl.pos[0])return;const L=m.log.length,sl=m.sl=m.sl||[],ls=sl[sl.length-1];if(ls&&ls.s===m.n&&ls.at===L)return;
  sl.push({s:m.n,pid:cl.pos[0],g,at:L,q:(m.q=(m.q||0)+1)});
  if(g==='--')m.log.push({t:'a',type:'err',s:m.n,a:1});else if(g==='++')m.log.push({t:'h',type:'ace',s:m.n,a:1});
  if(g==='--'||g==='++')rallyDone(m,cl.serving);
  save();render()}
function undo(){const m=get(S.cur),L=m.log.length,sl=m.sl=m.sl||[],ls=sl[sl.length-1],sb=m.sb=m.sb||[],ag=m.ag=m.ag||[],K=m.log.filter(e=>e.s===m.n).length;
  let lb=null,la=null;for(let i=sb.length-1;i>=0;i--)if(sb[i].s===m.n){lb=sb[i];break}for(let i=ag.length-1;i>=0;i--)if(ag[i].s===m.n){la=ag[i];break}
  const cand=[];if(lb&&lb.k===K)cand.push({t:'sb',q:lb.q||0});if(ls&&ls.s===m.n&&ls.at===L)cand.push({t:'sl',q:ls.q||0});if(la&&la.at===L)cand.push({t:'ag',q:la.q||0});{const f=(m.f5||{})[m.n]||{};if(f.h&&f.h.lost&&f.h.at===K)cand.push({t:'f5h',q:f.h.q||0});if(f.a&&f.a.at===K)cand.push({t:'f5a',q:f.a.q||0})}
  cand.sort((a,b)=>b.q-a.q);const top=cand[0],popPoint=()=>{const p=m.log[L-1];if(!p||p.s!==m.n)return;m.log.pop();if(p.a&&ls&&ls.at===L-1)sl.pop()};
  if(!top)popPoint();
  else if(top.t==='sl')sl.pop();
  else if(top.t==='ag')ag.splice(ag.indexOf(la),1);
  else if(top.t==='f5h')delete m.f5[m.n].h;
  else if(top.t==='f5a')delete m.f5[m.n].a;
  else if(lb.au){for(let i=sb.length-1;i>=0;i--)if(sb[i].s===m.n&&sb[i].au&&sb[i].k===K)sb.splice(i,1);if(K>0)popPoint()}
  else sb.splice(sb.indexOf(lb),1);
  save();render()}
function serveTable(m){const sl=m.sl||[];if(!sl.length)return'';const by=ScoutStats.serveCounts(sl);
  const rows=Object.keys(by).map(pid=>{const e=m.lu.h.find(x=>x.pid===pid),r=by[pid],t=SC.reduce((a,x)=>a+(r[x.k]||0),0);return`<tr><td>${e?(e.num?'#'+esc(e.num)+' ':'')+esc(e.name):'Player'}</td>${SC.map(x=>`<td>${r[x.k]||0}</td>`).join('')}<td>${t}</td></tr>`}).join('');
  return`<h2>Serve grades</h2><div class="card sc"><table><tr><th></th>${SC.map(x=>`<th>${CoachView.G(x.k)}</th>`).join('')}<th>All</th></tr>${rows}</table></div>`}
function advGrade(sk,g){const m=get(S.cur);if(m.done||!ADVK.includes(sk)||!GRK.includes(g))return;const sv0=curLU(m,m.n).serving;
  if(g==='--')m.log.push({t:'a',type:sk==='pass'?'ace':'err',s:m.n,x:sk,g});
  else if(g==='++'&&(sk==='block'||sk==='attack'))m.log.push({t:'h',type:sk==='block'?'block':'kill',s:m.n,x:sk,g});
  else(m.ag=m.ag||[]).push({s:m.n,k:sk,g,at:m.log.length,q:(m.q=(m.q||0)+1)});
  rallyDone(m,sv0);save();render()}
function actRow(){const btn=(sk,x,i)=>{const k=GRK[i];return`<button aria-label="${SKN[sk]} ${esc(k)} ${esc(x.n)}: ${esc(x.d)}" style="min-height:64px;padding:6px 2px;line-height:1.1${k==='--'?';border-color:var(--bad)':k==='++'?';border-color:var(--good)':''}" onclick="advGrade('${sk}','${k}')"><span class="num" style="font-size:26px;display:block">${CoachView.G(k)}</span><span style="font-size:11px">${esc(x.n)}</span></button>`};
  return ADVK.map(sk=>`<div style="margin-top:12px"><b>${SKN[sk]}</b></div><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:6px">${SKX[sk].map((x,i)=>btn(sk,x,i)).join('')}</div>`).join('')+`<details style="margin-top:8px"><summary class="mut" style="cursor:pointer">What do the action grades mean?</summary>${ADVK.map(sk=>`<div style="margin-top:6px"><b>${SKN[sk]}</b></div>${SKX[sk].map((x,i)=>`<div class="mut" style="margin-top:2px"><b>${CoachView.G(GRK[i])}</b> ${esc(x.n)}: ${esc(x.d)}</div>`).join('')}`).join('')}</details>`}
const actCount=(m,sk,g)=>ScoutStats.count(m,sk,g);
function lostTable(m){const any=ADVK.some(sk=>GRK.some(g=>actCount(m,sk,g)));if(!any&&Settings.level()!=='adv')return'';
  return`<h2>Action grades</h2><div class="card sc"><table><tr><th></th>${GRK.map(g=>`<th>${CoachView.G(g)}</th>`).join('')}</tr>${ADVK.map(sk=>`<tr><td>${SKN[sk]}</td>${GRK.map(g=>`<td>${actCount(m,sk,g)}</td>`).join('')}</tr>`).join('')}</table></div>`}
function serveStats(){
  const F=S.sf=S.sf||{opp:'',team:'',tn:'',rule:'',from:'',to:''},any=S.m.some(m=>(m.sl||[]).length);
  let h=`<h2 style="margin-top:8px">Serving by player</h2>`;
  if(!any)return h+`<div class="card"><b>No graded serves yet.</b><div class="mut">Grade serves on the scout page while your team is serving, and each player's totals appear here.</div></div>`;
  const st=ScoutStats.serveByPlayer(S.m,S.p,F,S.tn,SC.map(x=>x.k)),ms={length:st.matches},rows=st.rows,all=st.all;
  const tot=r=>r.total,pc=(n,t)=>t?Math.round(n/t*100)+'%':'–';
  const tr=r=>{const t=tot(r);return`<tr><td>${esc(r.name)}</td>${SC.map(x=>`<td>${r.c[x.k]||0}</td>`).join('')}<td>${t}</td><td>${pc((r.c['+']||0)+(r.c['++']||0),t)}</td><td>${pc(r.c['--']||0,t)}</td></tr>`};
  if(!rows.length)return h+`<div class="card"><div class="mut">No graded serves match these filters.</div></div>`;
  return h+`<div class="mut">${ms.length} match${ms.length===1?'':'es'}, ${tot(all)} graded serves. Good = ${CoachView.G(SC[3].k)} and ${CoachView.G(SC[4].k)}, Err = ${CoachView.G(SC[0].k)}.</div><div class="card sc"><table><tr><th>Player</th>${SC.map(x=>`<th>${CoachView.G(x.k)}</th>`).join('')}<th>All</th><th>Good</th><th>Err</th></tr>${rows.map(tr).join('')}<tr style="font-weight:600">${tr(all).slice(4)}</table></div>`}
function statsFilter(){const F=S.sf=S.sf||{opp:'',team:'',tn:'',rule:'',from:'',to:''};if(!S.m.length)return'';const opps=[...new Set(S.m.map(m=>m.away))].sort(),rids=[...new Set(S.m.map(m=>m.fmt).filter(Boolean))],rn=id=>{const r=allRules().find(x=>x.id===id)||(S.m.find(m=>m.fmt===id)||{}).rule;return r&&r.name?r.name:id},rl=rids.map(id=>[id,rn(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  return`<div class="card"><div class="row" style="gap:10px;align-items:flex-start"><div style="flex:1;min-width:140px"><label for="sf-o">Opponent</label><select id="sf-o" onchange="S.sf.opp=this.value;render()"><option value="">All opponents</option>${opps.map(o=>`<option value="${esc(o)}"${F.opp===o?' selected':''}>${esc(o)}</option>`).join('')}</select></div><div style="flex:1;min-width:140px"><label for="sf-r">Rule set</label><select id="sf-r" onchange="S.sf.rule=this.value;render()"><option value="">All rule sets</option>${rl.map(([id,n])=>`<option value="${esc(id)}"${F.rule===id?' selected':''}>${esc(n)}</option>`).join('')}</select></div>${S.tn.length?`<div style="flex:1;min-width:140px"><label for="sf-tn">Tournament</label><select id="sf-tn" onchange="S.sf.tn=this.value;render()"><option value="">All tournaments</option>${S.tn.map(t=>`<option value="${t.id}"${F.tn===t.id?' selected':''}>${esc(t.name)}</option>`).join('')}<option value="__none"${F.tn==='__none'?' selected':''}>No tournament</option></select></div>`:''}${myTeams().length>1?`<div style="flex:1;min-width:140px"><label for="sf-t">My team</label><select id="sf-t" onchange="S.sf.team=this.value;render()"><option value="">All my teams</option>${myTeams().map(t=>`<option value="${t.id}"${F.team===t.id?' selected':''}>${esc(t.name)}</option>`).join('')}</select></div>`:''}<div style="flex:1;min-width:120px"><label for="sf-f">From</label><input id="sf-f" type="date" value="${esc(F.from)}" onchange="S.sf.from=this.value;render()"></div><div style="flex:1;min-width:120px"><label for="sf-t">To</label><input id="sf-t" type="date" value="${esc(F.to)}" onchange="S.sf.to=this.value;render()"></div></div>${F.opp||F.team||F.tn||F.rule||F.from||F.to?'<div style="margin-top:10px"><button onclick="S.sf={opp:\'\',team:\'\',tn:\'\',rule:\'\',from:\'\',to:\'\'};render()">Clear filters</button></div>':''}</div>`}
const fOk=(m,F)=>ScoutStats.filterMatch(m,F,S.tn);
function attendStats(){const F=S.sf=S.sf||{opp:'',team:'',tn:'',rule:'',from:'',to:''},at=ScoutStats.attendance(S.m,S.p,F,S.tn),ms={length:at.matches},nsets=at.sets,rows=at.rows;
  let h=`<h2 style="margin-top:8px">Appearances</h2>`;
  if(!rows.length)return h+`<div class="card"><div class="mut">No played matches${F.opp||F.team||F.tn||F.rule||F.from||F.to?' match these filters':' yet'}. A match counts once a point has been scored.</div></div>`;
  return h+`<div class="mut">${ms.length} match${ms.length===1?'':'es'}, ${nsets} set${nsets===1?'':'s'} played. Matches: attended. Starts: sets in the starting six. Sets: sets on court, as a starter or a substitute.</div><div class="card sc"><table><tr><th>Player</th><th>Matches</th><th>Starts</th><th>Sets</th></tr>${rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.m}</td><td>${r.st}</td><td>${r.sp}</td></tr>`).join('')}</table></div>`}
