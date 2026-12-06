/**
 * ScoreSteps (views): what the score table's roster step and toss step do: opening them, reading the roster form back
 * (syncRx), saving one team's roster or both (commitTeam, rxTeam, saveRoster, rxNext), and choosing, saving and clearing
 * the toss (tsWin, tsPick, tsOther, tsSave, tsClear, tsBack, tsLk tells whether it is locked).
 * The methods get `d` (what the old code still owns) as first parameter: {S, saveSM, render, editLocked, tbLocked, teamReady, ...}.
 * Moved here (1.66.18, slice 9). The old names stay as one-line wrappers in src/legacy/for-Roster.js and for-CourtSides.js.
 */
class ScoreSteps {
  static rxNext(d) {const x=d.S.rx,m=x&&d.S.sm.find(q=>q.id===x.id);if(!m)return;const t=x.pv,o=d.oppT(t);x.pv=null;
  if(d.rosterDone(m)){d.S.rx=null;ScoreSteps.openToss(d,m.id);return}
  if(!d.teamDone(m,o))x.t=o;scrollTo(0,0);d.render()}
  static rxSide(d, m,t) {return new Roster(m).editorRows(t)}
  static openRoster(d, id,t) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;d.S.sg=null;d.S.sx=null;d.S.ts=null;d.S.mv={id,step:'roster'};
  const tt=t||(d.S.rx&&d.S.rx.id===id?d.S.rx.t:null)||(d.teamReady(m.a)&&!d.teamReady(m.b)?'b':'a');
  d.S.rx={id,t:tt,a:ScoreSteps.rxSide(d,m,'a'),b:ScoreSteps.rxSide(d,m,'b')};d.render();scrollTo(0,0)}
  static syncRx(d) {const x=d.S.rx,g=i=>document.getElementById(i);if(!x)return;const t=x.t;if(!g('rx-'+t+'-0-n'))return;
  x[t].pl=x[t].pl.map((p,i)=>({n:g('rx-'+t+'-'+i+'-n').value,name:g('rx-'+t+'-'+i+'-m').value}));x[t].lb=x[t].lb.map((p,i)=>({n:g('rx-'+t+'-L'+i+'-n').value,name:g('rx-'+t+'-L'+i+'-m').value}));
  const r=document.querySelector('input[name="rx-'+t+'-cap"]:checked');x[t].cap=r?+r.value:-1}
  static commitTeam(d, ask) {ScoreSteps.syncRx(d);const x=d.S.rx,m=d.S.sm.find(q=>q.id===x.id);if(!m)return false;if(d.editLocked(m,'roster')){alert('The set has started, so the rosters can no longer be changed.');return false}const t=x.t,nm=m[t].name;
  const r=Roster.build(x[t],nm);if(r.error){alert(r.error);return false}const L=r.list;
  if(ask&&d.teamReady({pl:L})&&!L.some(p=>p.lib)&&!confirm(nm+' has no libero. Continue without one?'))return false;
  if(new Roster(m).replace(t,L))alert(nm+': the roster changed, so its signature was removed. Please sign again.');d.saveSM();x[t]=ScoreSteps.rxSide(d,m,t);return true}
  static rxTeam(d, t) {const x=d.S.rx;if(!x||x.t===t)return;if(!ScoreSteps.commitTeam(d,false))return;x.t=t;d.render();scrollTo(0,0)}
  static saveRoster(d) {const x=d.S.rx,m=x&&d.S.sm.find(q=>q.id===x.id);if(!m)return;if(!ScoreSteps.commitTeam(d,true))return;const t=x.t,o=t==='a'?'b':'a';
  if(d.rosterDone(m)){d.S.rx=null;ScoreSteps.openToss(d,m.id);return}
  if(d.teamReady(m[t])&&!d.teamSigned(m,t)){alert(m[t].name+' roster saved. Now the team signs below.');d.render();return}
  if(d.teamDone(m,t)&&!d.teamDone(m,o)){alert(m[t].name+' roster saved. Now enter the '+m[o].name+' roster.');x.t=o;d.render();scrollTo(0,0);return}
  alert(m[t].name+' roster saved. It is complete with at least 6 players and a captain.');d.render()}
  static openToss(d, id,tb) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;if(!d.rosterDone(m)){alert('Complete both rosters and have both teams sign first.');return}
  const t=(tb?m.toss2:m.toss)||{};d.S.sx=null;d.S.rx=null;d.S.mv={id,step:'toss'};d.S.ts={id,tb:!!tb,w:t.w||null,c:t.c||null,o:t.o||null};d.render();scrollTo(0,0)}
  static tsLk(d) {const m=d.S.ts&&d.S.sm.find(x=>x.id===d.S.ts.id);return !!m&&(d.S.ts.tb?d.tbLocked(m):d.editLocked(m,'toss'))}
  static tsWin(d, t) {if(ScoreSteps.tsLk(d))return;d.S.ts.w=t;d.S.ts.o=null;d.render()}
  static tsPick(d, c) {const ts=d.S.ts;if(ScoreSteps.tsLk(d))return;if((c==='L'||c==='R')!==(ts.c==='L'||ts.c==='R'))ts.o=null;if(ts.c!==c)ts.o=null;ts.c=c;d.render()}
  static tsOther(d, o) {if(ScoreSteps.tsLk(d))return;d.S.ts.o=o;d.render()}
  static tsBack(d) {d.S.ts=null;d.S.sx=null;d.S.rx=null;d.S.mv=null;d.render();scrollTo(0,0)}
  static tsClear(d) {const ts=d.S.ts,m=d.S.sm.find(x=>x.id===ts.id);if(!m||ScoreSteps.tsLk(d))return;const k=ts.tb?'toss2':'toss';if(m[k]&&confirm('Remove the recorded toss?')){delete m[k];d.saveSM();d.S.ts={id:m.id,tb:ts.tb,w:null,c:null,o:null}}d.render()}
  static tsSave(d) {const ts=d.S.ts,m=d.S.sm.find(x=>x.id===ts.id),r=d.tossRes(ts);if(!m)return;if(ScoreSteps.tsLk(d)){alert('The set has started, so the toss can no longer be changed.');return}if(!r){alert('Complete all the steps of the toss first.');return}
  m[ts.tb?'toss2':'toss']={w:ts.w,c:ts.c,o:ts.o,serve:r.serve,sides:r.sides};d.saveSM();d.S.ts=null;d.S.mv={id:m.id,step:'lineup'};d.render();scrollTo(0,0)}
}
