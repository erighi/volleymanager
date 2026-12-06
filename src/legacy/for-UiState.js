/* legacy pieces for UiState (app), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
/* S: the old single state object, now a thin alias over two parts: the data lists (Library: S.m, S.p, S.t, S.r, S.sm, S.tn, S.stt) and the screen state (UiState: everything else). It goes when the screens are classes that get both parts. */
const UI=App.ui(),LIB=App.library(),DATA=Library.aliases(),ROUTER=App.router();
let S=new Proxy(UI,{
  get:(t,k)=>k in DATA?LIB[DATA[k]]:t[k],
  set:(t,k,v)=>{if(k in DATA)LIB[DATA[k]]=v;else t[k]=v;return true},
  has:(t,k)=>k in DATA||k in t,
  deleteProperty:(t,k)=>k in DATA?false:delete t[k],
  ownKeys:t=>[...Reflect.ownKeys(t),...Object.keys(DATA)],
  getOwnPropertyDescriptor:(t,k)=>k in DATA?{value:LIB[DATA[k]],writable:true,enumerable:true,configurable:true}:Reflect.getOwnPropertyDescriptor(t,k)});
