/**
 * ScoreLineup (views): what the score table's line-up step does: opening it (openLineup), picking a place on the court
 * (bpPick), switching a team to five players (bpFive), placing and clearing a player (bpPlace, bpClear) and starting the set
 * (startSetS). The methods get `d` (what the old code still owns) as first parameter: {S, render, saveSM, bset, f5, lineupDone, ruleFive, scLog}.
 * Moved here (1.66.19, slice 10). The old names stay as one-line wrappers in src/legacy/for-Lineup.js and for-SetPlay.js.
 */
class ScoreLineup {
  static openLineup(d, id) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;d.bset(m);d.S.sx=null;d.S.ts=null;d.S.rx=null;d.S.bp=null;d.S.mv={id,step:'lineup'};d.render();scrollTo(0,0)}
  static bpPick(d, t,p) {const m=d.S.sm.find(x=>x.id===d.S.mv.id);if(!m||d.bset(m).on||(p===6&&d.f5(d.bset(m),t)))return;d.S.bp={t,p};d.render()}
  static bpFive(d, t) {const m=d.S.sm.find(x=>x.id===d.S.mv.id);if(!m||!m.rule||!d.ruleFive(m.rule))return;const set=d.bset(m);if(set.on)return;
  set.f5=set.f5||{a:false,b:false};set.f5[t]=!set.f5[t];if(set.f5[t]){set.lu[t][5]=null;if(d.S.bp&&d.S.bp.t===t&&d.S.bp.p===6)d.S.bp=null}d.saveSM();d.render()}
  static bpPlace(d, n) {const m=d.S.sm.find(x=>x.id===d.S.mv.id),set=d.bset(m),{t,p}=d.S.bp;if(set.on)return;
  set.lu[t]=set.lu[t].map(x=>x===n?null:x);set.lu[t][p-1]=n;
  const nx=Lineup.nextEmptyAfter(set.lu[t],p,d.f5(set,t));d.S.bp=nx?{t,p:nx}:null;d.saveSM();if(d.lineupDone(m)){d.S.bp=null;d.S.mv.step='board';d.render();scrollTo(0,0);return}d.render()}
  static bpClear(d) {const m=d.S.sm.find(x=>x.id===d.S.mv.id),set=d.bset(m),{t,p}=d.S.bp;if(set.on)return;set.lu[t][p-1]=null;d.saveSM();d.render()}
  static startSetS(d) {const m=d.S.sm.find(x=>x.id===d.S.mv.id),set=d.bset(m);if(set.on)return;if(!d.lineupDone(m)){alert('Both teams need a full line-up: six players, or five where a team plays with five.');return}
  if(!confirm('Start set '+(m.cur+1)+' now? The start time is recorded, and the match details, rosters, toss and line-up are locked.'))return
  set.on=true;set.t0=Date.now();d.scLog(m,m.cur||0,{k:'start'});d.S.bp=null;d.S.mv.step='board';d.saveSM();d.render();scrollTo(0,0)}
}
