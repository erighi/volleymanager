/* legacy pieces for TacticalBoard (ui), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* ===== Tactical board: the class TacticalBoard; the old code gives the numbers of the home players on court ===== */
function tbNums(){const m=S.cur&&get(S.cur);let pos=[];try{if(m)pos=curLU(m,m.n).pos}catch(e){}
  return[1,2,3,4,5,6].map(p=>{const e=m&&m.lu.h.find(x=>x.pid===pos[p-1]);return e&&e.num?String(e.num):null})}
function openTB(){TacticalBoard.open(tbNums)}
function closeTB(){TacticalBoard.close()}
function tbTool(k){TacticalBoard.tool(k)}
function tbCol(c){TacticalBoard.colour(c)}
function tbUndo(){TacticalBoard.undo()}
function tbClear(){TacticalBoard.clear()}
function tbReset(){TacticalBoard.reset()}
