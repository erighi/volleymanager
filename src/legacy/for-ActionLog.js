/* legacy pieces for ActionLog (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function scLog(m,i,o){new ActionLog(m).add(i,o)}
const scLogger=m=>new ActionLog(m,{player:(t,n)=>scPn(m,t,n).replace(/&amp;/g,'&'),finish:r=>scFinTxt(m,r),signer:w=>scSignName(m,w)});
function scLogTxt(m,e){return scLogger(m).text(e)}
function scLogText(m){return scLogger(m).toText()}
function openLog(id){ScoreOutput.openLog(soDep(),id)}
function logView(){return ScoreOutput.logView(soDep())}
function lgCopy(){ScoreOutput.lgCopy(soDep())}
function lgDownload(){ScoreOutput.lgDownload(soDep())}
