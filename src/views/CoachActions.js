/**
 * CoachActions (views): what the coach's buttons do. Each action changes the data, saves it and draws the page again;
 * the forms read their fields from the page. The actions get `d` (what the old code still owns) as first parameter:
 * {S, TMB, render, saveP, saveT}. The page calls them through the `Coach` object in src/legacy/for-CoachView.js.
 *
 * Moved here (1.66.15, slice 6): the team and player actions: addTeam, delTeam, openTeam, toggleMine, renameTeam,
 *   editPlayer, shareIn, archivePlayer, savePlayer, delPlayer, and the role pickers pfChg, prefSlots, roleOptsHtml.
 */
class CoachActions {
  /** a new team (mine on the Teams tab, an opponent on the Opponents tab) from the name field */
  static addTeam(d) {const n=document.getElementById('tm-n').value.trim();if(!n){alert('Enter a team name.');return}
    if(d.TMB.byName(n)){alert('That team already exists.');return}
    const mine=d.S.tab==='teams';
    const t=d.TMB.add(n,mine);d.saveT();d.S.tform=false;d.S.team=t.id;d.render()}
  /** delete the open team with its roster (after asking); players who also play for other teams stay */
  static delTeam(d) {const t=d.S.t.find(t=>t.id===d.S.team);if(confirm('Delete '+t.name+' and its roster? Matches already logged keep their data.')){d.S.p=d.S.p.filter(p=>!Team.hasMember(p,t.id)||new Player(p).leaveTeam(t.id,false));d.TMB.remove(t.id);d.S.team=null;d.saveP();d.saveT();d.render()}}
  static openTeam(d, id) {d.S.team=id;d.S.edit=null;d.render();scrollTo(0,0)}
  /** mine or opponent: the team moves to the other tab */
  static toggleMine(d) {const on=d.TMB.toggleMine(d.S.team);d.S.tab=on?'teams':'opps';d.saveT();d.render()}
  static renameTeam(d) {const t=d.S.t.find(t=>t.id===d.S.team);const n=prompt('Team name',t.name);if(n&&n.trim()){d.TMB.rename(t.id,n.trim());d.saveT();d.render()}}
  /** open the player form ('new' for a new player) and put the cursor in the name field */
  static editPlayer(d, id) {d.S.edit=id;d.render();CoachActions.pfChg();const el=document.getElementById('p-n');if(el)el.focus()}
  /** add a player of another of my teams to the open team */
  static shareIn(d, id) {const p=d.S.p.find(p=>p.id===id);if(!p||Team.hasMember(p,d.S.team))return;new Player(p).shareWith(d.S.team);d.saveP();d.render()}
  static archivePlayer(d, id, on) {const p=d.S.p.find(p=>p.id===id);if(!p)return;new Player(p).archive(on);d.saveP();d.S.edit=null;d.render()}
  /** save the player form: a new player or the changes to the one being edited */
  static savePlayer(d) {
    const v=id=>document.getElementById(id).value.trim();
    const name=v('p-n');if(!name){alert('Enter the player’s name.');return}
    const num=v('p-#'),prefs=[...document.querySelectorAll('.pf-r')].map(e=>e.value).filter((x,i,a)=>x&&a.indexOf(x)===i),rv=v('p-r'),role=rv==='__pref'?(prefs[0]||''):rv;
    if(num!==''&&Player.numberTaken(d.S.p,d.S.team,num,d.S.edit)&&!confirm('Another player already wears #'+num+' in this team. Save anyway?'))return;
    const chk=[...document.querySelectorAll('.pt-also:checked')].map(e=>e.value),cands=[...document.querySelectorAll('.pt-also')].map(e=>e.value);
    if(d.S.edit&&d.S.edit!=='new')new Player(d.S.p.find(p=>p.id===d.S.edit)).applyEdit({name,prefs,teamId:d.S.team,num,role,checked:chk,candidates:cands});
    else d.S.p.push(Player.create({teamId:d.S.team,name,prefs,num,role,also:chk}));
    d.saveP();d.S.edit=null;d.render()}
  /** remove a player from this team (they stay in their other teams) or from the roster for good (after asking) */
  static delPlayer(d, id) {const p=d.S.p.find(p=>p.id===id),M=[p.teamId,...(p.also||[])];
    if(M.length>1){if(confirm('Remove '+p.name+' from this team? They stay in their other teams with all their stats.')){new Player(p).leaveTeam(d.S.team,true);d.saveP();d.S.edit=null;d.render()}return}
    if(confirm('Remove '+p.name+' from the roster for good? Past matches keep their own copy, but their stats are then grouped by name only. Archive instead to keep their stats.')){d.S.p=d.S.p.filter(x=>x.id!==id);d.saveP();d.S.edit=null;d.render()}}
  /** the preferred roles chosen so far: no repeats, the next picker shows when one is chosen, and the form's "first preference" line follows */
  static pfChg() {const sel=[...document.querySelectorAll('.pf-r')];if(!sel.length)return;const vals=[];sel.forEach(e=>{if(e.value&&!vals.includes(e.value))vals.push(e.value)});
    sel.forEach((e,i)=>{e.value=vals[i]||'';const row=document.getElementById('pf-row'+i);if(row)row.style.display=i<=vals.length?'':'none';[...e.options].forEach(o=>{o.disabled=!!o.value&&vals.includes(o.value)&&o.value!==vals[i]})});
    const pr=document.getElementById('p-r'),o=pr&&pr.querySelector('option[value="__pref"]');if(o)o.textContent=vals[0]?'First preference ('+vals[0]+')':'First preference (none set)'}
  /** the six preferred-role pickers (the unused ones hidden) */
  static prefSlots(cur) {return`<div id="pf-box">${[0,1,2,3,4,5].map(i=>`<div class="row" id="pf-row${i}" style="margin-top:6px;flex-wrap:nowrap;align-items:center${i>cur.length?';display:none':''}"><span class="mut" style="width:64px;flex:none">${Fmt.ordinal(i)}</span><select id="pf-s${i}" class="pf-r" aria-label="${Fmt.ordinal(i)} preferred role" style="flex:1" onchange="Coach.pfChg()"><option value="">${i?'None':'Choose a role'}</option>${Player.roles().map(r=>`<option${cur[i]===r?' selected':''}>${r}</option>`).join('')}</select></div>`).join('')}</div>`}
  /** the role options of the player form: first preference, none, then the roles; `ed` is the player being edited */
  static roleOptsHtml(ed, tid) {const pf=ed?new Player(ed).preferences():[],er=ed?new Player(ed).role(tid):'';return`<option value="__pref"${ed?'':' selected'}>${pf[0]?'First preference ('+Html.esc(pf[0])+')':'First preference (none set)'}</option><option value=""${ed&&!er?' selected':''}>None</option>${Player.roles().map(r=>`<option${ed&&er===r?' selected':''}>${r}</option>`).join('')}`}
  /* matches and tournaments (slice 7, 1.66.16) */
  static addMatch(d) {
  const v=id=>document.getElementById(id).value.trim(),sel=document.getElementById('f-t'),my=(sel&&d.S.t.find(t=>t.id===sel.value))||d.myTeam();
  const n=v('f-a');if(!n){alert('Enter the opponent name.');return}
  if(d.myTeams().some(t=>t.name.toLowerCase()===n.toLowerCase())){alert('The opponent must be a different team.');return}
  const L=d.nrSel(),fmt=v('f-f'),msg=CoachView.over(d,{rule:d.getRule(fmt)},L);
  if(msg){alert(msg+' Untick some players or switch to Local tournament.');return}
  let tid='';{const ts=v('f-tn');if(ts==='__new'){const tn=v('f-tnn');if(!tn){alert('Enter the tournament name.');return}tid=d.newTn(tn,fmt,[my.id]).id}else tid=ts||''}
  const A=d.ensureTeam(n);
  const m={id:Date.now().toString(36),home:my.name,away:A.name,hid:my.id,aid:A.id,lu:{h:L.map(p=>({pid:p.id,name:p.name,num:p.num,role:p.role})),a:[]},fmt,rule:d.copy(d.getRule(fmt)),event:'',date:v('f-d')||new Date().toISOString().slice(0,10),n:0,done:false,log:[],notes:'',st:{},al:{on:true,role:'Middle blocker',lib:''}};
  if(tid)m.tid=tid;
  d.S.m.unshift(m);d.save();d.S.form=false;d.S.nf=null;d.S.ntn=null;CoachView.open_(d,m.id)}
  static finish(d) {const m=CoachView.get(d,d.S.cur);m.done=!m.done;d.save();d.render()}
  static del(d, id) {if(confirm('Delete this match and its data?')){d.S.m=d.S.m.filter(m=>m.id!==id);d.S.cur=null;d.save();d.render()}}
  static note(d, v) {CoachView.get(d,d.S.cur).notes=v;d.save()}
  static setTnTeam(d, id, tm, on) {const t=d.TNB.find(id);if(!t)return;const all=d.S.m.filter(m=>m.tid===id);d.TNB.setTeams(id,d.TNB.wrap(t).teamsAfter(tm,on,d.S.t.map(x=>x.id),all.map(m=>m.hid)));d.saveTn();d.render()}
  static tnPick(d, v) {document.getElementById('f-tnn').style.display=v==='__new'?'block':'none';const f=d.tnFmt(v),el=document.getElementById('f-f');if(f&&el){el.value=f}
  const t=d.S.tn.find(x=>x.id===v),ids=t?d.tnTeams(t):[],ft=document.getElementById('f-t');
  if(ft&&ids.length&&!ids.includes(ft.value)){d.S.nt=ids[0];d.S.nf={a:document.getElementById('f-a').value,f:document.getElementById('f-f').value,d:document.getElementById('f-d').value,tn:v};d.render();return}
  d.nrStatus()}
  static setTnFmt(d, id, v) {if(!d.TNB.find(id))return;const old=d.TNB.setRule(id,v);
  if(v&&old&&v!==old)d.S.m.forEach(m=>{if(m.tid===id&&!d.matchBusy(m)&&d.ruleOf(m).id===old){m.fmt=v;m.rule=d.copy(d.getRule(v))}});
  d.save();d.saveTn();d.render()}
  static addTn(d) {const n=document.getElementById('tn-n').value.trim();if(!n){alert('Enter a tournament name.');return}if(d.TNB.nameTaken(n)){alert('That tournament already exists.');return}const mts=d.myTeams(),teams=mts.length>1?[...document.querySelectorAll('.tn-tm:checked')].map(e=>e.value):mts.map(t=>t.id);if(!teams.length){alert('Choose the teams taking part.');return}d.newTn(n,(document.getElementById('tn-f')||{}).value,teams);d.S.tnform=false;d.render()}
  static tnAddMatch(d, id, team) {d.S.ntn=id;d.S.nf=null;if(team)d.S.nt=team;d.S.form=true;d.S.tnform=false;d.render();scrollTo(0,0)}
  static renameTn(d, id) {const t=d.S.tn.find(x=>x.id===id);if(!t)return;const n=prompt('Tournament name',t.name);if(n===null)return;const v=n.trim();if(!v)return;if(d.TNB.nameTaken(v,id)){alert('That tournament already exists.');return}d.TNB.rename(id,v);d.saveTn();d.render()}
  static delTn(d, id) {const t=d.S.tn.find(x=>x.id===id);if(!t)return;{const k=d.tnTeamIds(t,d.S.m.filter(m=>m.tid===id)).length;if(!confirm('Delete the tournament “'+t.name+'”'+(k>1?' for all its '+k+' teams':'')+'? Its matches stay and move to “No tournament”.'))return}d.S.m.forEach(m=>{if(m.tid===id)delete m.tid});d.TNB.remove(id);d.save();d.saveTn();d.render()}
  static setTn(d, v) {const m=CoachView.get(d,d.S.cur);if(v==='__new'){const n=(prompt('New tournament name','')||'').trim();if(!n){d.render();return}m.tid=d.newTn(n,d.ruleOf(m).id,m.hid?[m.hid]:undefined).id}else if(v){m.tid=v;const f=d.tnFmt(v);if(f&&!d.matchBusy(m)&&d.ruleOf(m).id!==f){m.fmt=f;m.rule=d.copy(d.getRule(f))}}else delete m.tid;d.save();d.render()}
}
