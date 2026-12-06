/* legacy pieces for Roster (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function nrSel(){const sel=document.getElementById('f-t'),tid=(sel&&sel.value)||(myTeam()||{}).id;return[...document.querySelectorAll('.nr:checked')].map(e=>tv(S.p.find(p=>p.id===e.value),tid))}
function nrStatus(){const el=document.getElementById('nr-st'),f=document.getElementById('f-f');if(!el||!f)return;
  const L=nrSel(),rl=getRule(f.value),fv=rl.roster,c=cnt(L);const rt=document.getElementById('f-rt');if(rt)rt.textContent=ruleText(rl);el.textContent=fv?`${c.pl} of 12 players, ${c.lib} of 2 liberos`:`${L.length} attending`;el.style.color=over({rule:rl},L)?'var(--bad)':''}
function luSet(s,i,f,v){const m=get(S.cur),L=m.lu[s],t=L.map(x=>({...x}));if(matchBusy(m)&&!(f==='role'&&canRoleEdit(m)))return;t[i][f]=v.trim();
  if(f==='role'&&over(m,t)){alert(over(m,t));render();return}
  if(f==='role'&&matchBusy(m)&&v.trim()!==(L[i].role||'')){m.rs=m.rs||{};for(let si=0;si<m.n;si++)if(!m.rs[si])m.rs[si]=Object.fromEntries(L.filter(x=>x.role).map(x=>[x.pid,x.role]))}
  L[i][f]=v.trim();save();render()}
function unplace(m,pid){Roster.unplace(m.st,pid)}
function luDel(s,i){const m=get(S.cur);if(matchBusy(m))return;unplace(m,m.lu[s][i].pid);m.lu[s].splice(i,1);save();render()}
function luToggle(s,pid,on){const m=get(S.cur),L=m.lu[s];if(matchBusy(m)){render();return}
  if(on){const p0=S.p.find(p=>p.id===pid),tid=s==='h'?m.hid:m.aid,p=tv(p0,tid),t=[...L,{role:p.role}];if(over(m,t)){alert(over(m,t)+' Remove someone first or change a role.');render();return}
    L.push({pid:p.id,name:p.name,num:p.num,role:p.role})}
  else{unplace(m,pid);m.lu[s]=L.filter(x=>x.pid!==pid)}
  save();render()}
function luGuest(s){const m=get(S.cur);if(matchBusy(m))return;const n=(prompt('Player name')||'').trim();if(!n)return;const num=(prompt('Shirt number (optional)')||'').trim();
  const t=[...m.lu[s],{role:''}];if(over(m,t)){alert(over(m,t));return}
  m.lu[s].push({pid:'g'+Date.now().toString(36),name:n,num,role:''});save();render()}
function luRow(s,x,i,lead,rm,lk,lkr){return`<div class="row" style="margin-top:8px;flex-wrap:nowrap">${lead}<input aria-label="Shirt number for ${esc(x.name)}" style="width:60px" inputmode="numeric" maxlength="3" value="${esc(x.num)}" onchange="luSet('${s}',${i},'num',this.value)"${lk?' disabled':''}><select aria-label="Role for ${esc(x.name)}" style="width:auto;max-width:42%" onchange="luSet('${s}',${i},'role',this.value)"${(lkr===undefined?lk:lkr)?' disabled':''}><option value="">None</option>${ROLES.map(r=>`<option${x.role===r?' selected':''}>${r}</option>`).join('')}</select>${rm?`<button aria-label="Remove ${esc(x.name)}" onclick="luDel('${s}',${i})"${lk?' disabled':''}>✕</button>`:''}</div>`}
function luHtml(m,s){const lk=matchBusy(m),lkr=!canRoleEdit(m),inj=injured(m),L=m.lu[s],id=s==='h'?m.hid:m.aid,fv=ruleRoster(ruleOf(m)),c=cnt(L),ro=S.p.filter(p=>inTeam(p,id)&&(!p.arch||L.some(x=>x.pid===p.id))).map(p=>tv(p,id)).sort(Roster.compare);
  const st=fv?`${c.pl} of 12 players, ${c.lib} of 2 liberos${c.lib<1?'. Add at least 1 libero.':''}`:`${L.length} attending`;
  let h=`<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px"><div class="row sp"><b>${esc(s==='h'?m.home:m.away)}</b><span class="mut" ${over(m,L)||(fv&&c.lib<1)?'style="color:var(--bad)"':''}>${st}</span></div>`;
  ro.forEach(p=>{const i=L.findIndex(x=>x.pid===p.id);const lead=`<label style="display:flex;gap:8px;align-items:center;color:var(--fg);font-size:16px;margin:0;flex:1;min-width:0"><input type="checkbox" style="width:22px;height:22px;flex:none" ${i>=0?'checked':''}${lk?' disabled':''} onchange="luToggle('${s}','${p.id}',this.checked)"><span style="overflow-wrap:anywhere">${esc(p.name)}${inj.has(p.id)?' <span class="mut">(injured, out for the match)</span>':''}</span></label>`;
    h+=i>=0?luRow(s,L[i],i,lead,false,lk,lkr):`<div class="row" style="margin-top:8px">${lead}<span class="mut">${p.num?'#'+esc(p.num):''}</span></div>`});
  L.forEach((x,i)=>{if(!ro.some(p=>p.id===x.pid))h+=luRow(s,x,i,`<span style="flex:1;min-width:0;overflow-wrap:anywhere">${esc(x.name)}</span>`,true,lk,lkr)});
  if(!ro.length&&!L.length)h+=`<div class="mut" style="margin-top:6px">No saved players for this team yet.</div>`;
  return h+`<button style="margin-top:10px" onclick="luGuest('${s}')"${lk?' disabled':''}>Add a player not on the roster</button></div>`}
const teamSigned=(m,t)=>new Roster(m).signed(t);
const teamDone=(m,t)=>new Roster(m).done(t);
const rosterDone=m=>new Roster(m).bothDone();
function rxNext(){ScoreSteps.rxNext(ssDep())}
/* ===== Roster step (one team at a time) ===== */
function rxSide(m,t){return ScoreSteps.rxSide(ssDep(),m,t)}
function openRoster(id,t){ScoreSteps.openRoster(ssDep(),id,t)}
function syncRx(){ScoreSteps.syncRx(ssDep())}
function commitTeam(ask){return ScoreSteps.commitTeam(ssDep(),ask)}
function rxTeam(t){ScoreSteps.rxTeam(ssDep(),t)}
function saveRoster(){ScoreSteps.saveRoster(ssDep())}
const teamReady=t=>Roster.isReady(t),rosterReady=m=>new Roster(m).bothReady();
