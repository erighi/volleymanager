/* legacy pieces for Rotation (domain), moved from legacy.js in 1.65.6, text unchanged. They leave one by one; the file is deleted when empty. Load order: see index.html. */
function curLU(m,si){return Rotation.replay({positions:m.st[si],serve:(m.sv||{})[si],roles:m.rs&&m.rs[si],declarations:(m.f5||{})[si],subs:(m.sb||[]).filter(x=>x.s===si),points:m.log.filter(e=>e.s===si).map(e=>e.t)})}
function rotLU(d){const m=get(S.cur),si=curSet(m);if(setStarted(m,si))return;m.st[si]=Rotation.rotatePositions(m.st[si],d,f5s(m,si));CoachView.reAuto(cvDep(),m,si);save();render()}
/* ===== Scoring (score table): points, serve and rotation, replayed from the point log set.pts (the team that won each rally) ===== */
function scState(m,i){const set=m.sets[i];return Rotation.scoreState({set,five:{a:f5(set,'a'),b:f5(set,'b')},server:serveOfT(m,i),captain:{a:capNum(m,'a',set),b:capNum(m,'b',set)},teamCaptain:{a:rcapOf(m,'a'),b:rcapOf(m,'b')}})}
