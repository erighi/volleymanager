/* legacy pieces for Scoresheet (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Scoresheet (A5 landscape, one page) ===== */
function sheetHtml(m){return new Scoresheet(m,{state:i=>scState(m,i),mvp:()=>mvpTxt(m)}).html()}
function openSheet(id){ScoreOutput.openSheet(soDep(),id)}
function sheetView(){return ScoreOutput.sheetView(soDep())}
function fitNames(){Scoresheet.fitNames()}
function fitRight(){Scoresheet.fitRight()}
function fitSheet(){Scoresheet.fit()}
window.addEventListener('resize',fitSheet);
window.addEventListener('beforeprint',()=>{fitRight();fitNames()});
