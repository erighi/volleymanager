/* legacy pieces for SubstitutionRules (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
const subsUsed=(m,si)=>SubstitutionRules.used((m.sb||[]).filter(x=>x.s===si));
function subOpen(on,em){S.sb=on?(em?{out:null,em:1}:{out:null}):null;S.pm=on?'sub':null;render()}
function subPickPid(pid){const m=get(S.cur);if(!S.sb||m.done)return;const cl=curLU(m,m.n);if(!cl.pos.includes(pid))return;const st=subState(m,m.n),role=cl.rl[pid]||((m.lu.h.find(x=>x.pid===pid)||{}).role);if(S.sb.em){const why=SubstitutionRules.whyNotInjuryOut(pid,id=>pnp(m,id),{aLib:role==='Libero',regular:role!=='Libero'&&regularPossible(m,m.n,pid)});if(why){alert(why);return}}if(st.done.has(pid)&&role!=='Libero'&&!S.sb.em)return;if(S.sb.out!==pid){S.sb.out=pid;delete S.sb.role}render()}
function sbRole(m,out,inn){const v=S.sb&&S.sb.role;if(v==='own')return'';if(v)return v;const eo=m.lu.h.find(x=>x.pid===out),ei=m.lu.h.find(x=>x.pid===inn),ro=curLU(m,m.n).rl[out]||(eo&&eo.role)||'';return(ro==='Libero'||(ei&&ei.role==='Libero'))?'':ro}
function subOut(pid){if(S.sb){S.sb.out=pid;render()}}
const pnp=(m,pid)=>{const e=m.lu.h.find(x=>x.pid===pid);return e?(e.num?'#'+e.num:e.name):'?'};
/* ===== Shared: substitution rules. Used by the coach view and the score table. Players are opaque ids (a pid in the coach view, a shirt number in the score table); events are the substitutions of one team in one set, in order: {out,in,lib,em}. ===== */
function subRep(events){return SubstitutionRules.replay(events)}
function subWhy(st,A,B,lab,inj){return SubstitutionRules.whyNot(st,A,B,lab,inj)}
function libWhy(st,A,B,lab,inj,bIsLib){return SubstitutionRules.whyNotLibero(st,A,B,lab,inj,bIsLib)}
function emWhy(st,A,B,lab,inj,f){return SubstitutionRules.whyNotInjury(st,A,B,lab,inj,f)}
function subState(m,si){return subRep((m.sb||[]).filter(x=>x.s===si))}
const roleIn=(m,si,id)=>curLU(m,si).rl[id]||((m.lu.h.find(x=>x.pid===id)||{}).role)||'';
const injured=m=>SubstitutionRules.injured(m.sb||[]);
/* a regular substitution is still possible for out: substitutions left and a bench player (no libero) who may come in for him */
function regularPossible(m,si,out){const cl=curLU(m,si),bench=m.lu.h.filter(x=>!cl.pos.includes(x.pid)&&roleIn(m,si,x.pid)!=='Libero').map(x=>x.pid);return SubstitutionRules.canSubstitute((m.sb||[]).filter(x=>x.s===si),injured(m),out,bench,ruleSub(ruleOf(m)))}
function emCheck(m,out,inn,r){const ei=m.lu.h.find(x=>x.pid===inn);return emWhy(subState(m,m.n),out,inn,id=>pnp(m,id),injured(m),{aLib:roleIn(m,m.n,out)==='Libero',bLib:roleIn(m,m.n,inn)==='Libero'||!!(ei&&ei.role==='Libero')||r==='Libero',regular:regularPossible(m,m.n,out)})}
function subCheck(m,si,A,B){return subWhy(subState(m,si),A,B,id=>pnp(m,id),injured(m))}
function libCheck(m,si,A,B){return libWhy(subState(m,si),A,B,id=>pnp(m,id),injured(m),roleIn(m,si,B)==='Libero')}
function subIn(pid){const m=get(S.cur);if(m.done||!S.sb||!S.sb.out)return;const cl=curLU(m,m.n);
  if(!cl.pos.includes(S.sb.out)||cl.pos.includes(pid))return;const r=sbRole(m,S.sb.out,pid);
  if(S.sb.em){const msg=emCheck(m,S.sb.out,pid,r);if(msg){alert(msg);return}pushSub(m,S.sb.out,pid,false,r,true);S.sb=null;S.pm=null;save();render();return}
  if(!libSwap(m,S.sb.out,pid,r)){const msg=subCheck(m,m.n,S.sb.out,pid);if(msg){alert(msg);return}if(subsUsed(m,m.n)>=ruleSub(ruleOf(m))){alert('All substitutions for this set are used.');return}}else{const msg=libCheck(m,m.n,S.sb.out,pid);if(msg){alert(msg);return}}
  pushSub(m,S.sb.out,pid,false,r);S.sb=null;S.pm=null;save();render()}
const libsOf=m=>m.lu.h.filter(x=>x.role==='Libero').sort(CoachView.byNum);
const alOf=m=>Object.assign({on:false,role:'Middle blocker',lib:''},m.al||{});
function setAL(k,v){const m=get(S.cur);m.al=alOf(m);m.al[k]=k==='on'?!!v:v;save();render()}
const libSwap=(m,out,inn,r)=>{const rl=curLU(m,m.n).rl,eo=m.lu.h.find(x=>x.pid===out),ei=m.lu.h.find(x=>x.pid===inn);return SubstitutionRules.isLiberoSwap(rl[out]||(eo&&eo.role),r||(ei&&ei.role))};
function pushSub(m,out,inn,au,r,em){const ei=m.lu.h.find(x=>x.pid===inn),lib=!em&&libSwap(m,out,inn,r),[x,y]=sc(m,m.n);
  const e={s:m.n,k:m.log.filter(e=>e.s===m.n).length,out,in:inn,lib:lib?1:0,sc:[x,y],q:(m.q=(m.q||0)+1)};if(au)e.au=1;if(em)e.em=1;if(r&&(!ei||r!==ei.role))e.r=r;(m.sb=m.sb||[]).push(e)}
function autoLib(m){const al=alOf(m);if(!al.on)return;const libs=libsOf(m);if(!libs.length)return;const lib=libs.find(x=>x.pid===al.lib)||libs[0];
  for(let pass=0;pass<2;pass++){const cl=curLU(m,m.n),pos=cl.pos,li=pos.indexOf(lib.pid);
    if(li>=0){if((li>=1&&li<=3)||(li===0&&cl.serving)){const w=(cl.was[lib.pid]||[]).slice(-1)[0];let back=w&&!pos.includes(w)&&m.lu.h.some(x=>x.pid===w)?w:null;
      if(!back){const c=m.lu.h.find(x=>x.role===al.role&&!pos.includes(x.pid));back=c&&c.pid}
      if(back)pushSub(m,lib.pid,back,true)}}
    else{const i=(cl.serving?[4,5]:[0,4,5]).find(i=>{const e=m.lu.h.find(x=>x.pid===pos[i]);return e&&(cl.rl[pos[i]]||e.role)===al.role});if(i!==undefined)pushSub(m,pos[i],lib.pid,true)}}}
function libOut(){const m=get(S.cur),cl=curLU(m,m.n),L=libsOf(m),on=cl.pos.find(id=>L.some(x=>x.pid===id)),w=on&&(cl.was[on]||[]).slice(-1)[0];if(m.done||!on||!w||cl.pos.includes(w))return;pushSub(m,on,w,false);save();render()}
function libSetup(m,lk){const L=libsOf(m);if(!L.length)return'';const al=alOf(m),sel=L.find(x=>x.pid===al.lib)||L[0];
  return`<h2 style="margin-top:8px">Libero</h2><div class="card"><div class="row sp"><b>Auto swap libero</b><div class="seg" role="group" aria-label="Auto libero">${[[true,'On'],[false,'Off']].map(([v,l])=>`<button aria-pressed="${al.on===v}" onclick="setAL('on',${v})"${lk?' disabled':''}>${l}</button>`).join('')}</div></div><label for="al-r">Libero replaces</label><select id="al-r"${lk?' disabled':''} onchange="setAL('role',this.value)">${ROLES.filter(r=>r!=='Libero').map(r=>`<option${al.role===r?' selected':''}>${r}</option>`).join('')}</select>${L.length>1?`<label for="al-l">Libero</label><select id="al-l"${lk?' disabled':''} onchange="setAL('lib',this.value)">${L.map(x=>`<option value="${x.pid}"${x.pid===sel.pid?' selected':''}>${x.num?'#'+esc(x.num)+' ':''}${esc(x.name)}</option>`).join('')}</select>`:''}<div class="mut" style="margin-top:8px">The libero comes on for the chosen role when that player is in the back row, and goes off when the rotation brings the slot to the front row. The server is not replaced while your team is serving. Libero swaps do not count as substitutions. On the Scout page you can change any swap by hand.</div></div>`}
const scSubMax=m=>new RuleSet(m.rule).substitutionsPerSet();
/* who can leave and who can enter: a bench player enters once in a set; a substitute can only be replaced by the starter he replaced; a starter comes back once; the rule set limits the substitutions per set */
function scSubOpts(m,set,t,st){const sub=(set.subs||[]).filter(e=>e.t===t),inj=new Set((set.f5m||[]).filter(e=>e.t===t).map(e=>String(e.lost))),
    court=st.pos[t].filter(x=>x!=null).map(String),pool=(m[t].pl||[]).filter(p=>!p.lib&&p.n!=null&&String(p.n)!=='').map(p=>String(p.n)).filter(x=>!court.includes(x));
  return SubstitutionRules.options(sub.map(e=>({out:String(e.out),in:String(e.inn)})),inj,court,pool,scSubMax(m),A=>!!st.col[t][A])}
