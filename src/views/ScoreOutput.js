/**
 * ScoreOutput (views): the score table's two output pages: the scoresheet (openSheet, sheetView) and the action log
 * (openLog, logView, lgCopy, lgDownload). The methods get `d` (what the old code still owns) as first parameter:
 * {S, render, scorerMatches, crumbs, sheetHtml, scLogTxt, scLogText}. Moved here (1.66.20, slice 11).
 * The old names stay as one-line wrappers in src/legacy/for-Scoresheet.js and for-ActionLog.js.
 */
class ScoreOutput {
  static openSheet(d, id) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;d.S.sx=null;d.S.ts=null;d.S.rx=null;d.S.bp=null;d.S.mv={id,step:'sheet'};d.render();scrollTo(0,0)}
  static sheetView(d) {const m=d.S.sm.find(x=>x.id===d.S.mv.id);if(!m){d.S.mv=null;return d.scorerMatches()}
  return`${d.crumbs(m,'sheet')}<div class="row sp"><button class="pri" onclick="window.print()">Print / save as PDF</button></div><div class="mut" style="margin:6px 0">A5 landscape, one page. In the print dialog choose Save as PDF, margins none, scale 100%. This is a preview and fills in as the match is recorded.</div><div class="sheetwrap">${d.sheetHtml(m)}</div>`}
  static openLog(d, id) {const m=d.S.sm.find(x=>x.id===id);if(!m)return;d.S.sx=null;d.S.ts=null;d.S.rx=null;d.S.bp=null;d.S.lgmsg='';d.S.mv={id,step:'log'};d.render();scrollTo(0,0)}
  static logView(d) {const m=d.S.sm.find(x=>x.id===d.S.mv.id);if(!m){d.S.mv=null;return d.scorerMatches()}const L=new ActionLog(m).all();
  let h=d.crumbs(m,'log')+`<h1 style="margin-top:10px">Action log</h1><div class="mut">${Html.esc(m.a.name)} v ${Html.esc(m.b.name)}</div><div class="mut" style="margin-top:6px">Every action is recorded here with its time, including points that were undone or removed. This log is separate from the scoresheet and its entries cannot be edited.</div><div class="row" style="margin:10px 0"><button class="pri" onclick="lgCopy()">Copy log</button><button onclick="lgDownload()">Download .txt</button></div>${d.S.lgmsg?`<div class="mut" role="status">${Html.esc(d.S.lgmsg)}</div>`:''}`;
  if(!L.length)return h+`<div class="card"><b>No actions yet.</b><div class="mut">Actions are logged from the start of the first set.</div></div>`;
  let cur=-1;L.forEach(e=>{if(e.set!==cur){cur=e.set;h+=`<h2 style="margin:16px 0 4px">Set ${cur+1}</h2>`}h+=`<div class="lg"><span class="lgt">${Fmt.clockSeconds(e.ts)}</span><span>${Html.esc(d.scLogTxt(m,e))}</span></div>`});return h}
  static lgCopy(d) {const m=d.S.mv&&d.S.sm.find(x=>x.id===d.S.mv.id);if(!m)return;const txt=d.scLogText(m),done=()=>{d.S.lgmsg='Log copied to the clipboard.';d.render()},fail=()=>{d.S.lgmsg='Copy is not available here. Use Download .txt instead.';d.render()};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,fail);else fail()}
  static lgDownload(d) {const m=d.S.mv&&d.S.sm.find(x=>x.id===d.S.mv.id);if(!m)return;try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([d.scLogText(m)],{type:'text/plain'}));a.download=new ActionLog(m).fileName();document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}catch(e){d.S.lgmsg='Download is not available here. Use Copy log instead.';d.render()}}
}
