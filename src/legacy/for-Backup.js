/* legacy pieces for Backup (infra), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
async function exportData(){await Backup.exportFile(LIB,SC,SKX)}
function applyBackup(d,mode){
  Backup.apply(LIB,d,mode,{saveScorer:saveSM,saveTours:saveStt,
    setScale:sc=>{SC=sc.map((x,i)=>({k:SCDEF[i].k,n:x.n||SCDEF[i].n,d:x.d||SCDEF[i].d}));Store.write(SK,SC)},
    setSkills:o=>{setSkx(o);saveSkx()},
    saveLists:()=>{save();saveP();saveT();saveR();saveTn()}});
  S.cur=null;S.team=null;S.edit=null;S.rd=null;render()}
function pickImport(mode){Backup.pick(mode)}
function importFile(inp){Backup.importFile(inp,d=>applyBackup(d,Backup.mode()),m=>alert(m),m=>confirm(m))}
