/**
 * ScoreForms (views): the score table's match form and tournament screens and what their buttons do: the match
 * form (smForm), reading it back (syncSx), saving, editing and deleting a match, the tournament form and list
 * (sttForm, sttList), saving and deleting a tournament, and the grouping of the match list by tournament (bySt).
 * The methods get `d` (what the old code still owns) as first parameter: {S, STB, BOOK, HDF, render, crumbs, ...}.
 * Moved here (1.66.17, slice 8); the opening and cancelling pieces newSM, smTnPick, newSMT, sxCancel, newStt, editStt, syncStt, sttRulePick joined in 1.66.21 (slice 12). The old names stay as one-line wrappers in src/legacy/for-Match.js and for-Tournament.js.
 */
class ScoreForms {
  static editSM(d, id) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;d.S.sx={id,tid:m.tid||'',rule:m.fmt,date:m.date,keep:m.rule,a:{name:m.a.name},b:{name:m.b.name},hd:Object.assign(d.HD0(),m.hd)};d.S.mv={id,step:'match'};d.S.ts=null;d.S.rx=null;d.render();scrollTo(0,0)}
  static syncSx(d) {const x=d.S.sx,g=i=>document.getElementById(i);if(!x||!g('sx-d'))return;x.rule=g('sx-r').value;x.date=g('sx-d').value;{const e=g('sx-tn');if(e)x.tid=e.value}x.a.name=g('sx-a-n').value;x.b.name=g('sx-b-n').value;x.hd=Object.assign(d.HD0(),x.hd);for(const k in x.hd){const e=g('sx-h-'+k);if(e)x.hd[k]=e.value}}
  static saveSMatch(d) {ScoreForms.syncSx(d);const x=d.S.sx,an=x.a.name.trim(),bn=x.b.name.trim();
  if(!an||!bn){alert('Enter both team names.');return}
  if(an.toLowerCase()===bn.toLowerCase()){alert('The two teams need different names.');return}
  if(x.id&&d.lockedM(x.id,'match')){alert('The set has started, so the match details can no longer be changed.');return}
  const old=x.id?d.S.sm.find(m=>m.id===x.id):null,R=x.keep&&old&&old.fmt===x.rule?x.keep:d.copy(d.getRule(x.rule));
  const m=Object.assign({},old||{},{id:old?old.id:'s'+Date.now().toString(36),fmt:x.rule,rule:R,date:x.date||d.todayS(),hd:Object.assign(d.HD0(),x.hd,{}),a:{name:an,pl:old?old.a.pl:[]},b:{name:bn,pl:old?old.b.pl:[]}});
  if(old){d.S.sm[d.S.sm.findIndex(y=>y.id===old.id)]=m}else{m.created=Date.now();d.S.sm.push(m)}
  for(const k in m.hd)m.hd[k]=String(m.hd[k]||'').trim();if(x.tid&&d.sttOf(x.tid))m.tid=x.tid;else delete m.tid;d.saveSM();d.S.sx=null;d.openMatch(m.id)}
  static delSMatch(d, id) {const m=d.S.sm.find(x=>x.id===id);if(m&&confirm(d.boardStarted(m)?'Delete '+m.a.name+' v '+m.b.name+'? Scoring has started and all of it will be lost.':'Delete '+m.a.name+' v '+m.b.name+'?')){d.S.sm=d.S.sm.filter(x=>x.id!==id);d.saveSM();d.render()}}
  static smForm(d) {const x=d.S.sx;{const m0=x.id&&d.S.sm.find(q=>q.id===x.id);if(m0&&d.editLocked(m0,'match'))return d.matchRO(m0)}
  const rules=d.allRules(),has=rules.some(r=>r.id===x.rule);
  const opts=rules.map(r=>`<option value="${Html.esc(r.id)}"${r.id===x.rule?' selected':''}>${Html.esc(r.name)}</option>`).join('')+(has?'':`<option value="${Html.esc(x.rule)}" selected>${Html.esc((x.keep||{}).name||'Saved rules')} (saved copy)</option>`);
  return`${d.crumbs(x.id&&d.S.sm.find(q=>q.id===x.id),'match')}<h1 style="margin-top:10px">${x.id?'Match':'New match'}</h1>
  <div class="card">${d.S.stt.length||x.tid?`<label for="sx-tn">Tournament (optional)</label><select id="sx-tn" onchange="smTnPick(this.value)"><option value="">No tournament</option>${d.S.stt.map(t=>`<option value="${Html.esc(t.id)}"${t.id===x.tid?' selected':''}>${Html.esc(t.name)}</option>`).join('')}</select>`:''}<label for="sx-r">Rules</label><select id="sx-r">${opts}</select><label for="sx-d">Date</label><input id="sx-d" type="date" value="${Html.esc(x.date)}"><div class="mut" style="margin-top:6px">Rule sets are created on the Rules tab. The match keeps its own copy of the rules.</div></div>
  <div class="card"><label for="sx-a-n">Team A name</label><input id="sx-a-n" autocomplete="off" value="${Html.esc(x.a.name)}" placeholder="Team name"><label for="sx-b-n">Team B name</label><input id="sx-b-n" autocomplete="off" value="${Html.esc(x.b.name)}" placeholder="Team name"></div>
  <div class="card"><b>Sheet header</b><div class="mut" style="margin-bottom:4px">Printed in the top table of the scoresheet. All optional.</div>${d.HDF.map(([k,l])=>`<label for="sx-h-${k}">${l}</label><input id="sx-h-${k}" autocomplete="off" value="${Html.esc((x.hd||{})[k]||'')}">`).join('')}</div>
  <div class="mut">The rosters are entered in the next step, when the teams hand them in.</div>
  <div style="margin-top:14px"><button class="pri" onclick="saveSMatch()">Save match</button></div>`}
  static saveSttForm(d) {d.syncStt();const td=d.S.td;if(!td)return;const n=td.name.trim();
  if(!n){alert('Enter a tournament name.');return}
  if(d.STB.nameTaken(n,td.id)){alert('That tournament already exists.');return}
  const rid=td.rule&&d.BOOK.has(td.rule)?td.rule:'';
  if(td.id){if(d.sttOf(td.id)){d.STB.rename(td.id,n);d.STB.setRule(td.id,rid)}}else d.STB.create(n,rid);
  d.saveStt();d.S.td=null;d.render();scrollTo(0,0)}
  static delStt(d, id) {const t=d.sttOf(id);if(!t)return;const k=d.S.sm.filter(m=>m.tid===id).length;
  if(!confirm('Delete the tournament \u201c'+t.name+'\u201d? '+(k?'Its '+k+' match'+(k===1?'':'es')+' stay and are no longer grouped.':'')))return;
  d.S.sm.forEach(m=>{if(m.tid===id)delete m.tid});d.STB.remove(id);d.saveSM();d.saveStt();d.S.td=null;d.render();scrollTo(0,0)}
  static sttForm(d) {const td=d.S.td,rules=d.allRules(),r=rules.find(x=>x.id===td.rule);
  const opts='<option value="">Choose later</option>'+rules.map(x=>`<option value="${Html.esc(x.id)}"${x.id===td.rule?' selected':''}>${Html.esc(x.name)}</option>`).join('');
  return`<div class="row sp"><button onclick="S.td=null;render()">Back</button>${td.id?`<button class="del" onclick="delStt('${td.id}')">Delete</button>`:''}</div><h1 style="margin-top:10px">${td.id?'Tournament':'New tournament'}</h1>
  <div class="card"><label for="st-n">Name</label><input id="st-n" autocomplete="off" value="${Html.esc(td.name)}" placeholder="Tournament name"><label for="st-r">Rules</label><select id="st-r" onchange="sttRulePick()">${opts}</select>${r&&r.pts?`<div class="mut" style="margin-top:8px;white-space:pre-line">Tournament points: ${Html.esc(r.pts)}</div>`:'<div class="mut" style="margin-top:8px">Rule sets are created on the Rules tab, where you can also describe how teams earn points.</div>'}</div>
  <div style="margin-top:14px"><button class="pri" onclick="saveSttForm()">Save tournament</button></div>`}
  static sttList(d) {if(d.S.td)return ScoreForms.sttForm(d);
  const L=d.STB.sortedByName();
  return`<div class="row sp"><h1 style="margin:0">Tournaments</h1><button class="pri" onclick="newStt()">New tournament</button></div>`+(L.length?L.map(t=>{const n=d.S.sm.filter(m=>m.tid===t.id).length,r=d.sttRule(t);
    return`<div class="card"><b>${Html.esc(t.name)}</b><div class="mut">${r?Html.esc(r.name):'No rules chosen'} \u00b7 ${n} match${n===1?'':'es'}</div>${r&&r.pts?`<div class="mut" style="margin-top:4px;white-space:pre-line">${Html.esc(r.pts)}</div>`:''}<div class="row" style="margin-top:8px"><button class="pri" onclick="newSMT('${t.id}')">New match</button><button onclick="editStt('${t.id}')">Edit</button><button class="del" onclick="delStt('${t.id}')">Delete</button></div></div>`}).join(''):`<div class="card"><b>No tournaments yet.</b><div class="mut">Create a tournament to group its matches together. Choose its rules once and each new match in the tournament starts with them.</div></div>`)}
  static bySt(d, L,fn) {const gs=d.STB.sortedByName().map(t=>[t,L.filter(m=>m.tid===t.id)]).filter(g=>g[1].length);
  if(!gs.length)return L.map(fn).join('');const rest=L.filter(m=>!d.sttOf(m.tid));
  return gs.map(([t,ms])=>`<h2 style="margin:16px 0 6px">${Html.esc(t.name)}</h2>`+ms.map(fn).join('')).join('')+(rest.length?`<h2 style="margin:16px 0 6px">No tournament</h2>`+rest.map(fn).join(''):'')}
  static newSM(d) {d.S.sx=d.SX0();d.S.mv=null;d.S.ts=null;d.S.rx=null;d.render();scrollTo(0,0)}
  static smTnPick(d, v) {ScoreForms.syncSx(d);const x=d.S.sx;if(!x)return;x.tid=v;const r=d.sttRule(d.sttOf(v));if(r)x.rule=r.id;d.render()}
  static newSMT(d, id) {d.S.stab='matches';ScoreForms.newSM(d);const r=d.sttRule(d.sttOf(id));d.S.sx.tid=id;if(r)d.S.sx.rule=r.id;d.render()}
  static sxCancel(d) {d.S.sx=null;d.S.mv=null;d.S.ts=null;d.S.rx=null;d.render();scrollTo(0,0)}
  static newStt(d) {d.S.td=d.STD0();d.render();scrollTo(0,0)}
  static editStt(d, id) {const t=d.sttOf(id);if(!t)return;d.S.td={id:t.id,name:t.name,rule:t.rule||''};d.render();scrollTo(0,0)}
  static syncStt(d) {const td=d.S.td,g=i=>document.getElementById(i);if(!td||!g('st-n'))return;td.name=g('st-n').value;td.rule=g('st-r').value}
  static sttRulePick(d) {ScoreForms.syncStt(d);d.render()}
}
