/* legacy pieces for SignaturePad (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Signatures (each team signs once its roster is complete) ===== */
const SGW=SignaturePad.W,SGH=SignaturePad.H;
function sigSvg(sig,sheet){return SignaturePad.view(sig,sheet)}
function sgPad(m,t){const sig=m.sig&&m.sig[t],show=!sig||(S.sg&&S.sg.id===m.id&&S.sg.t===t&&S.sg.redo);
  if(show&&(!S.sg||S.sg.id!==m.id||S.sg.t!==t))S.sg={id:m.id,t,d:'',redo:!!sig};
  return SignaturePad.rosterCard(m[t].name,t,sig,show?S.sg.d:null)}
function sgBind(){SignaturePad.bind(document.getElementById('sgpad'),()=>S.sg)}
function sgClear(){if(S.sg){S.sg.d='';render()}}
function sgRedo(t){const m=S.sm.find(x=>x.id===S.mv.id);S.sg={id:m.id,t,d:'',redo:true};render()}
function sgSave(t){const m=S.sm.find(x=>x.id===S.mv.id);if(!m||!S.sg||S.sg.t!==t)return;if(editLocked(m,'roster')){alert('The set has started, so the signatures can no longer be changed.');return}
  if(!teamReady(m[t])){alert('Complete and save the roster first.');return}
  if(!SignaturePad.enough(S.sg.d)){alert('Please sign in the box first.');return}
  m.sig=m.sig||{};m.sig[t]=SignaturePad.record(S.sg.d,Date.now());saveSM();S.sg=null;
  if(S.rx)S.rx.pv=t;scrollTo(0,0);render()}
const scSignName=(m,k)=>SignaturePad.signName(m,k);
function sgStartE(k){const m=S.sm.find(x=>x.id===S.mv.id);if(!m||!m.fin||m.fin.signed)return;S.sg={id:m.id,t:k,d:'',redo:true};render()}
function sgCancelE(){S.sg=null;render()}
function sgSaveE(k){const m=S.sm.find(x=>x.id===S.mv.id);if(!m||!m.fin||m.fin.signed||!S.sg||S.sg.t!==k)return;if(!SignaturePad.enough(S.sg.d)){alert('Please sign in the box first.');return}
  m.sigE=m.sigE||{};m.sigE[k]=SignaturePad.record(S.sg.d,Date.now());S.sg=null;saveSM();scLog(m,m.cur||0,{k:'sign',who:k});render()}
function signPad(m,k){const sig=m.sigE&&m.sigE[k],act=S.sg&&S.sg.id===m.id&&S.sg.t===k;
  return SignaturePad.finalCard(scSignName(m,k),k,FINREQ.includes(k),sig,act?S.sg.d:null,!!m.fin.signed)}
